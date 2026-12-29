import {
    BadRequestException,
    Injectable,
    Logger,
    OnModuleInit,
    Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import * as path from 'path';
import { Repository } from 'typeorm';
import { CacheService } from '../../cache/cache.service';
import {
    applyResolvedKubernetesSecretToEnv,
    detectKubernetesEnvironment,
    resolveKubernetesSecret,
    type KubernetesSecretConfigInput,
} from '../../bootstrap/k8s-secret-resolver';
import {
    decryptPersistedKubernetesBearerToken,
    decryptRuntimeSecret,
    readPersistedRuntimeConfig,
    resolveDataDir,
    saveRuntimeConfigFile,
    type SetupEnvInput,
} from '../../bootstrap/runtime-env';
import type { SetupKubernetesSecretDto } from '../../setup/dto/kubernetes-secret.dto';
import {
    hasControlChars,
    validateSafeOutboundUrl,
    validateSafeWebOrigin,
} from '../../common/utils/url-security.util';

import { RuntimeSetting } from '../entities/runtime-setting.entity';
import {
    RUNTIME_SETTING_DEFINITIONS,
    RUNTIME_SETTING_MAP,
    RuntimeSettingCategory,
    RuntimeSettingInputType,
} from '../runtime-config.constants';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const SECRET_MASK = '••••••••';
const HEX_RE = /^[0-9a-fA-F]+$/;
const MAX_SETTINGS_BATCH = 60;
const MAX_SETTING_VALUE_LENGTH = 4096;
const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const NUMERIC_SETTING_BOUNDS: Record<
    string,
    { min: number; max: number; integer?: boolean }
> = {
    MAIL_PORT: { min: 1, max: 65535, integer: true },
    PASSWORDLESS_MAGIC_LINK_TTL_MINUTES: { min: 1, max: 1440, integer: true },
    PASSWORDLESS_OTP_TTL_MINUTES: { min: 1, max: 120, integer: true },
    PASSWORDLESS_COOLDOWN_SECONDS: { min: 10, max: 3600, integer: true },
    PASSWORDLESS_MAX_OTP_ATTEMPTS: { min: 1, max: 20, integer: true },
    JWT_ACCESS_TTL: { min: 60, max: 86400, integer: true },
    JWT_REFRESH_TTL: { min: 300, max: 31536000, integer: true },
    OIDC_ACCESS_TOKEN_TTL: { min: 60, max: 86400, integer: true },
    OIDC_REFRESH_TOKEN_TTL: { min: 300, max: 31536000, integer: true },
    OIDC_ID_TOKEN_TTL: { min: 60, max: 86400, integer: true },
};

const HOSTNAME_RE = /^[a-zA-Z0-9]([a-zA-Z0-9.-]{0,251}[a-zA-Z0-9])?$/;
const MAIL_HOST_RE = /^[a-zA-Z0-9._:-]{1,253}$/;
const MAIL_FROM_RE = /^([^\s<>@]+@[^\s<>@]+|[^<>]+<[^\s<>@]+@[^\s<>@]+>)$/;
const TWILIO_SID_RE = /^[A-Za-z0-9_-]{8,64}$/;
const TWILIO_FROM_RE = /^(\+?[1-9]\d{6,14}|[A-Za-z0-9_-]{2,15})$/;
const TELEGRAM_TOKEN_RE = /^\d{5,16}:[A-Za-z0-9_-]{20,64}$/;
const TELEGRAM_CHAT_ID_RE = /^(-?\d{5,20}|@[A-Za-z0-9_]{4,64})$/;
const POSITIVE_INT_RE = /^[1-9]\d{0,9}$/;

export interface RuntimeConfigAuditSummary {
    changedKeys: string[];
    secretKeysUpdated: string[];
    resetKeys: string[];
    changes: Record<string, { from: string | null; to: string | null }>;
}

export interface RuntimeSettingView {
    key: string;
    category: RuntimeSettingCategory;
    label: string;
    description: string;
    inputType: RuntimeSettingInputType;
    options?: string[];
    isSecret: boolean;
    hasSecret: boolean;
    value: string;
    defaultValue: string;
    placeholder?: string;
    source: 'database' | 'env' | 'default';
    updatedAt?: string;
}

@Injectable()
export class RuntimeConfigService implements OnModuleInit {
    private readonly logger = new Logger(RuntimeConfigService.name);
    private readonly cache = new Map<string, { value: string; updatedAt: Date }>();
    private readonly encryptionKey: Buffer;

    constructor(
        @InjectRepository(RuntimeSetting)
        private readonly repo: Repository<RuntimeSetting>,
        private readonly config: ConfigService,
        @Optional()
        private readonly cacheService?: CacheService,
    ) {
        const mfaHex = this.config.get<string>('MFA_ENCRYPTION_KEY')?.trim();
        if (mfaHex && /^[0-9a-fA-F]{64}$/.test(mfaHex)) {
            this.encryptionKey = Buffer.from(mfaHex, 'hex');
        } else {
            const jwtSecret = this.config.get<string>('JWT_ACCESS_SECRET')?.trim();
            const isProd =
                (this.config.get<string>('NODE_ENV') ?? process.env.NODE_ENV) ===
                'production';

            if (
                !jwtSecret ||
                jwtSecret === 'change_me_dev_jwt_access_secret_min_32_chars'
            ) {
                if (isProd) {
                    throw new Error(
                        'MFA_ENCRYPTION_KEY (64 hex chars) or a strong JWT_ACCESS_SECRET must be set in production to encrypt runtime secrets.',
                    );
                }
                this.logger.warn(
                    'Using development fallback key for RuntimeConfigService encryption. Set MFA_ENCRYPTION_KEY in production.',
                );
                this.encryptionKey = createHash('sha256')
                    .update('angkorgate-dev-runtime-config-fallback-key')
                    .digest();
            } else {
                this.encryptionKey = createHash('sha256').update(jwtSecret).digest();
            }
        }
    }

    async onModuleInit(): Promise<void> {
        await this.reload();
        await this.cacheService?.subscribe('runtime-config:reload', () => this.reload());
    }

    async reload(): Promise<void> {
        try {
            const rows = await this.repo.find();
            this.cache.clear();
            for (const row of rows) {
                if (row.value === null || row.value === undefined) continue;
                try {
                    const plain = row.isSecret ? this.decrypt(row.value) : row.value;
                    this.cache.set(row.key, { value: plain, updatedAt: row.updatedAt });
                } catch (err) {
                    this.logger.warn(`Failed to decrypt runtime setting "${row.key}": ${(err as Error).message}`);
                }
            }
        } catch (err) {
            // Table may not exist yet during early migration bootstrap
            this.logger.debug(`Runtime settings preload skipped: ${(err as Error).message}`);
        }
    }

    get(key: string, fallback?: string): string | undefined {
        const cached = this.cache.get(key);
        if (cached !== undefined && cached.value !== '') {
            return cached.value;
        }
        const envVal = process.env[key] ?? this.config.get<string>(key);
        if (envVal !== undefined && envVal !== '') {
            return String(envVal);
        }
        const def = RUNTIME_SETTING_MAP.get(key);
        if (fallback !== undefined) return fallback;
        return def?.defaultValue;
    }

    getNumber(key: string, fallback: number): number {
        const raw = this.get(key);
        if (raw === undefined || raw === '') return fallback;
        const parsed = Number(raw);
        return Number.isFinite(parsed) ? parsed : fallback;
    }

    getBoolean(key: string, fallback: boolean): boolean {
        const raw = this.get(key);
        if (raw === undefined || raw === '') return fallback;
        return raw.toLowerCase() === 'true' || raw === '1';
    }

    async getAllMasked(): Promise<RuntimeSettingView[]> {
        await this.reload();

        return RUNTIME_SETTING_DEFINITIONS.map((def) => {
            const dbEntry = this.cache.get(def.key);
            const envVal = process.env[def.key];

            let source: 'database' | 'env' | 'default' = 'default';
            let resolved = def.defaultValue;

            if (dbEntry !== undefined && dbEntry.value !== '') {
                source = 'database';
                resolved = dbEntry.value;
            } else if (envVal !== undefined && envVal !== '') {
                source = 'env';
                resolved = envVal;
            }

            const isSecret = Boolean(def.isSecret);
            const hasSecret = isSecret && resolved.length > 0;

            return {
                key: def.key,
                category: def.category,
                label: def.label,
                description: def.description,
                inputType: def.inputType,
                options: def.options,
                isSecret,
                hasSecret,
                value: isSecret ? (hasSecret ? SECRET_MASK : '') : resolved,
                defaultValue: def.defaultValue,
                placeholder: def.placeholder,
                source,
                updatedAt: dbEntry?.updatedAt?.toISOString(),
            };
        });
    }

    async updateSettings(
        updates: Record<string, string | number | boolean | null>,
        actorId: string,
    ): Promise<RuntimeSettingView[]> {
        const { settings } = await this.updateSettingsWithAudit(updates, actorId);
        return settings;
    }

    async updateSettingsWithAudit(
        updates: Record<string, string | number | boolean | null>,
        actorId: string,
    ): Promise<{
        settings: RuntimeSettingView[];
        auditSummary: RuntimeConfigAuditSummary;
    }> {
        if (!updates || typeof updates !== 'object' || Array.isArray(updates)) {
            throw new BadRequestException('Invalid settings payload.');
        }

        const entries = Object.entries(updates);
        if (entries.length === 0) {
            throw new BadRequestException('No settings provided to update.');
        }
        if (entries.length > MAX_SETTINGS_BATCH) {
            throw new BadRequestException(
                `Too many settings in a single update (max ${MAX_SETTINGS_BATCH}).`,
            );
        }

        const auditSummary: RuntimeConfigAuditSummary = {
            changedKeys: [],
            secretKeysUpdated: [],
            resetKeys: [],
            changes: {},
        };

        for (const [key, rawVal] of entries) {
            if (!Object.prototype.hasOwnProperty.call(updates, key) || FORBIDDEN_OBJECT_KEYS.has(key)) {
                throw new BadRequestException(`Invalid runtime setting key: "${key}"`);
            }

            const def = RUNTIME_SETTING_MAP.get(key);
            if (!def) {
                throw new BadRequestException(`Unknown runtime setting key: "${key}"`);
            }

            const previousVal = this.cache.get(key)?.value ?? null;

            // Null resets the DB override back to env/default
            if (rawVal === null) {
                await this.repo.delete({ key });
                this.cache.delete(key);
                auditSummary.changedKeys.push(key);
                auditSummary.resetKeys.push(key);
                auditSummary.changes[key] = {
                    from: def.isSecret ? (previousVal ? '[REDACTED]' : null) : previousVal,
                    to: '[RESET]',
                };
                continue;
            }

            if (
                typeof rawVal !== 'string' &&
                typeof rawVal !== 'number' &&
                typeof rawVal !== 'boolean'
            ) {
                throw new BadRequestException(`Setting "${key}" must be a primitive value.`);
            }

            const strVal = String(rawVal).trim();
            if (strVal.length > MAX_SETTING_VALUE_LENGTH) {
                throw new BadRequestException(
                    `Setting "${key}" exceeds maximum length of ${MAX_SETTING_VALUE_LENGTH} characters.`,
                );
            }

            // For secrets, ignore empty string or mask placeholder so existing secret is preserved
            if (def.isSecret && (strVal === '' || strVal === SECRET_MASK)) {
                continue;
            }

            if (hasControlChars(strVal)) {
                throw new BadRequestException(
                    `Setting "${key}" contains disallowed control characters or line breaks.`,
                );
            }

            this.validateSettingValue(key, def, strVal);

            const storedValue = def.isSecret ? this.encrypt(strVal) : strVal;

            await this.repo.save(
                this.repo.create({
                    key,
                    value: storedValue,
                    category: def.category,
                    isSecret: Boolean(def.isSecret),
                    updatedBy: actorId,
                }),
            );

            this.cache.set(key, { value: strVal, updatedAt: new Date() });

            auditSummary.changedKeys.push(key);
            if (def.isSecret) {
                auditSummary.secretKeysUpdated.push(key);
                auditSummary.changes[key] = {
                    from: previousVal ? '[REDACTED]' : null,
                    to: '[REDACTED]',
                };
            } else {
                auditSummary.changes[key] = {
                    from: previousVal,
                    to: strVal,
                };
            }
        }

        const settings = await this.getAllMasked();
        if (auditSummary.changedKeys.length > 0) {
            void this.cacheService?.publish('runtime-config:reload', {
                changedKeys: auditSummary.changedKeys,
            });
        }
        return { settings, auditSummary };
    }

    private validateSettingValue(
        key: string,
        def: {
            inputType: RuntimeSettingInputType;
            options?: string[];
        },
        strVal: string,
    ): void {
        if (def.inputType === 'boolean') {
            if (strVal !== 'true' && strVal !== 'false') {
                throw new BadRequestException(`Setting "${key}" must be "true" or "false".`);
            }
            return;
        }

        if (def.inputType === 'select' && def.options && !def.options.includes(strVal)) {
            throw new BadRequestException(
                `Setting "${key}" must be one of: ${def.options.join(', ')}`,
            );
        }

        if (def.inputType === 'number') {
            if (strVal === '') {
                throw new BadRequestException(`Setting "${key}" cannot be empty.`);
            }
            const parsed = Number(strVal);
            if (!Number.isFinite(parsed)) {
                throw new BadRequestException(`Setting "${key}" must be a valid number.`);
            }
            const bounds = NUMERIC_SETTING_BOUNDS[key];
            if (bounds) {
                if (bounds.integer && !Number.isInteger(parsed)) {
                    throw new BadRequestException(`Setting "${key}" must be an integer.`);
                }
                if (parsed < bounds.min || parsed > bounds.max) {
                    throw new BadRequestException(
                        `Setting "${key}" must be between ${bounds.min} and ${bounds.max}.`,
                    );
                }
            }
            return;
        }

        if (strVal === '') {
            return;
        }

        try {
            switch (key) {
                case 'MAIL_HOST':
                    if (!MAIL_HOST_RE.test(strVal)) {
                        throw new Error('MAIL_HOST must be a valid hostname or IP without spaces or slashes.');
                    }
                    break;
                case 'MAIL_FROM':
                    if (!MAIL_FROM_RE.test(strVal)) {
                        throw new Error('MAIL_FROM must be a valid email address or "Name <email@domain>".');
                    }
                    break;
                case 'TWILIO_ACCOUNT_SID':
                    if (!TWILIO_SID_RE.test(strVal)) {
                        throw new Error('TWILIO_ACCOUNT_SID contains invalid characters.');
                    }
                    break;
                case 'TWILIO_FROM_NUMBER':
                    if (!TWILIO_FROM_RE.test(strVal)) {
                        throw new Error('TWILIO_FROM_NUMBER must be an E.164 phone number or valid sender ID.');
                    }
                    break;
                case 'SMS_WEBHOOK_URL':
                    validateSafeOutboundUrl(strVal, {
                        label: 'SMS_WEBHOOK_URL',
                        requireHttpsInProd: true,
                        blockLoopbackInProd: true,
                    });
                    break;
                case 'TELEGRAM_LOGIN_BOT_TOKEN':
                case 'TELEGRAM_AUDIT_BOT_TOKEN':
                    if (!TELEGRAM_TOKEN_RE.test(strVal)) {
                        throw new Error(`${key} must match Telegram BotFather token format (<id>:<secret>).`);
                    }
                    break;
                case 'TELEGRAM_LOGIN_CHAT_ID':
                case 'TELEGRAM_AUDIT_CHAT_ID':
                    if (!TELEGRAM_CHAT_ID_RE.test(strVal)) {
                        throw new Error(`${key} must be a numeric chat ID (e.g. -100123456) or @username.`);
                    }
                    break;
                case 'TELEGRAM_LOGIN_THREAD_ID':
                case 'TELEGRAM_AUDIT_THREAD_ID': {
                    const threadId = Number(strVal);
                    if (!POSITIVE_INT_RE.test(strVal) || !Number.isSafeInteger(threadId) || threadId > 2147483647) {
                        throw new Error(`${key} must be a positive integer thread ID.`);
                    }
                    break;
                }
                case 'APP_WEB_URL':
                    validateSafeWebOrigin(strVal, {
                        label: 'APP_WEB_URL',
                        allowPath: true,
                    });
                    break;
                case 'WEBAUTHN_RP_ID':
                    if (!HOSTNAME_RE.test(strVal)) {
                        throw new Error('WEBAUTHN_RP_ID must be a valid domain name (without scheme or path).');
                    }
                    break;
                case 'WEBAUTHN_ORIGINS': {
                    const origins = strVal
                        .split(',')
                        .map((item) => item.trim())
                        .filter(Boolean);
                    if (origins.length === 0) {
                        throw new Error('WEBAUTHN_ORIGINS must contain at least one valid origin.');
                    }
                    for (const origin of origins) {
                        validateSafeWebOrigin(origin, {
                            label: 'WEBAUTHN_ORIGINS entry',
                            allowPath: false,
                        });
                    }
                    break;
                }
            }
        } catch (err) {
            throw new BadRequestException(
                err instanceof Error ? err.message : `Invalid value for "${key}".`,
            );
        }
    }

    async revealSecret(key: string): Promise<{ key: string; value: string }> {
        const def = RUNTIME_SETTING_MAP.get(key);
        if (!def) {
            throw new BadRequestException(`Unknown runtime setting key: "${key}"`);
        }
        if (!def.isSecret) {
            throw new BadRequestException(`Setting "${key}" is not a secret.`);
        }
        await this.reload();
        const value = this.get(key, '') ?? '';
        return { key, value };
    }

    private encrypt(plaintext: string): string {
        const iv = randomBytes(IV_LENGTH);
        const cipher = createCipheriv(ALGORITHM, this.encryptionKey, iv);
        const encrypted = Buffer.concat([
            cipher.update(plaintext, 'utf8'),
            cipher.final(),
        ]);
        const tag = cipher.getAuthTag();
        return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
    }

    private decrypt(payload: string): string {
        const parts = payload.split(':');
        if (parts.length !== 3) {
            throw new Error('Invalid encrypted payload');
        }
        const [ivHex, tagHex, dataHex] = parts;
        if (!HEX_RE.test(ivHex) || !HEX_RE.test(tagHex) || (dataHex.length > 0 && !HEX_RE.test(dataHex))) {
            throw new Error('Invalid encrypted hex payload');
        }
        const iv = Buffer.from(ivHex, 'hex');
        const tag = Buffer.from(tagHex, 'hex');
        const data = Buffer.from(dataHex, 'hex');
        if (iv.length !== IV_LENGTH || tag.length !== TAG_LENGTH) {
            throw new Error('Invalid IV or tag length');
        }
        const decipher = createDecipheriv(ALGORITHM, this.encryptionKey, iv, {
            authTagLength: TAG_LENGTH,
        });
        decipher.setAuthTag(tag);
        return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
    }

    getKubernetesSecretLink() {
        const dataDir = resolveDataDir();
        const persisted = readPersistedRuntimeConfig(dataDir);
        const env = detectKubernetesEnvironment();
        const k8s = persisted?.kubernetesSecret;

        return {
            dataDir,
            environment: env,
            link: {
                enabled: Boolean(k8s?.enabled),
                source: k8s?.source || 'k8s_api',
                secretName: k8s?.secretName || '',
                namespace: k8s?.namespace || env.detectedNamespace || '',
                mountPath: k8s?.mountPath || '/etc/secrets',
                apiServerUrl: k8s?.apiServerUrl || '',
                hasBearerToken: Boolean(k8s?.bearerTokenEncrypted),
                insecureSkipTlsVerify: Boolean(k8s?.insecureSkipTlsVerify),
                keyMap: k8s?.keyMap || {},
                lastSyncedAt: k8s?.lastSyncedAt ?? null,
                linkedKeys: k8s?.linkedKeys || [],
            },
        };
    }

    async testKubernetesSecretLink(dto: SetupKubernetesSecretDto) {
        const persisted = readPersistedRuntimeConfig();
        const existingToken = decryptPersistedKubernetesBearerToken(
            persisted?.kubernetesSecret,
        );
        const effectiveBearer =
            dto.bearerToken !== undefined && dto.bearerToken !== ''
                ? dto.bearerToken
                : dto.keepExistingBearerToken
                  ? existingToken
                  : undefined;
        try {
            const { preview } = await resolveKubernetesSecret({
                ...dto,
                enabled: true,
                bearerToken: effectiveBearer,
            });
            return preview;
        } catch (err) {
            throw new BadRequestException(
                err instanceof Error ? err.message : 'Kubernetes Secret check failed',
            );
        }
    }

    private buildBaseEnvInputFromActiveRuntime(): SetupEnvInput {
        const persisted = readPersistedRuntimeConfig();
        if (persisted) {
            const dbPassword = persisted.database?.passwordEncrypted
                ? (() => {
                      try {
                          return decryptRuntimeSecret(persisted.database.passwordEncrypted!);
                      } catch {
                          return undefined;
                      }
                  })()
                : undefined;
            const redisPassword = persisted.cache?.passwordEncrypted
                ? (() => {
                      try {
                          return decryptRuntimeSecret(persisted.cache.passwordEncrypted!);
                      } catch {
                          return undefined;
                      }
                  })()
                : undefined;
            return {
                serverUrl: persisted.serverUrl,
                database: {
                    type: persisted.database.type,
                    host: persisted.database.host,
                    port: persisted.database.port,
                    username: persisted.database.username,
                    password: dbPassword,
                    name: persisted.database.name,
                    ssl: persisted.database.ssl,
                    sqlitePath: persisted.database.sqlitePath,
                },
                cache: persisted.cache
                    ? {
                          provider: persisted.cache.provider,
                          host: persisted.cache.host,
                          port: persisted.cache.port,
                          password: redisPassword,
                          db: persisted.cache.db,
                          keyPrefix: persisted.cache.keyPrefix,
                      }
                    : undefined,
            };
        }

        const isPostgres =
            (process.env.DB_TYPE || '').trim().toLowerCase() === 'postgres' ||
            Boolean(process.env.DB_HOST?.trim());
        const redisEnabled = process.env.REDIS_ENABLED === 'true';

        return {
            serverUrl: process.env.AG_PUBLIC_URL || process.env.APP_WEB_URL,
            database: isPostgres
                ? {
                      type: 'postgres',
                      host: process.env.DB_HOST || 'postgres',
                      port: Number(process.env.DB_PORT || 5432),
                      username: process.env.DB_USERNAME || 'angkorgate',
                      password: process.env.DB_PASSWORD,
                      name: process.env.DB_DATABASE || process.env.DB_NAME || 'angkorgate',
                      ssl: process.env.DB_SSL === 'true',
                  }
                : {
                      type: 'sqlite',
                      sqlitePath:
                          process.env.DB_SQLITE_DATABASE ||
                          path.join(resolveDataDir(), 'angkorgate.sqlite'),
                  },
            cache: redisEnabled
                ? {
                      provider: 'redis',
                      host: process.env.REDIS_HOST || 'redis',
                      port: Number(process.env.REDIS_PORT || 6379),
                      password: process.env.REDIS_PASSWORD,
                      db: Number(process.env.REDIS_DB || 0),
                      keyPrefix: process.env.REDIS_KEY_PREFIX || 'angkorgate:',
                  }
                : { provider: 'memory' },
        };
    }

    async saveKubernetesSecretLink(dto: KubernetesSecretConfigInput) {
        const persisted = readPersistedRuntimeConfig();
        const existingToken = decryptPersistedKubernetesBearerToken(
            persisted?.kubernetesSecret,
        );
        const effectiveBearer =
            dto.bearerToken !== undefined && dto.bearerToken !== ''
                ? dto.bearerToken
                : dto.keepExistingBearerToken
                  ? existingToken
                  : undefined;

        let linkedKeys: string[] = [];
        let preview: Awaited<ReturnType<typeof resolveKubernetesSecret>>['preview'] | undefined;
        if (dto.enabled) {
            try {
                const resolved = await resolveKubernetesSecret({
                    ...dto,
                    enabled: true,
                    bearerToken: effectiveBearer,
                });
                linkedKeys = resolved.preview.mappedTargets;
                preview = resolved.preview;
                applyResolvedKubernetesSecretToEnv(resolved.mappedEnv, { overwrite: true });
            } catch (err) {
                throw new BadRequestException(
                    err instanceof Error ? err.message : 'Kubernetes Secret link failed',
                );
            }
        }

        const baseInput = this.buildBaseEnvInputFromActiveRuntime();
        saveRuntimeConfigFile({
            ...baseInput,
            ...(dto.enabled
                ? {
                      kubernetesSecret: {
                          ...dto,
                          lastSyncedAt: new Date().toISOString(),
                          linkedKeys,
                      },
                  }
                : {}),
        });
        await this.reload();

        return {
            saved: true,
            preview,
            ...this.getKubernetesSecretLink(),
        };
    }

    async syncKubernetesSecretLink() {
        const persisted = readPersistedRuntimeConfig();
        const k8s = persisted?.kubernetesSecret;
        if (!persisted || !k8s?.enabled) {
            throw new BadRequestException(
                'No Kubernetes Secret link is configured yet. Enable and save one first.',
            );
        }

        const existingToken = decryptPersistedKubernetesBearerToken(k8s);
        let resolved: Awaited<ReturnType<typeof resolveKubernetesSecret>>;
        try {
            resolved = await resolveKubernetesSecret({
                enabled: true,
                source: k8s.source,
                secretName: k8s.secretName,
                namespace: k8s.namespace,
                mountPath: k8s.mountPath,
                apiServerUrl: k8s.apiServerUrl,
                bearerToken: existingToken,
                insecureSkipTlsVerify: k8s.insecureSkipTlsVerify,
                keyMap: k8s.keyMap,
            });
        } catch (err) {
            throw new BadRequestException(
                err instanceof Error ? err.message : 'Failed to sync Kubernetes Secret',
            );
        }

        applyResolvedKubernetesSecretToEnv(resolved.mappedEnv, { overwrite: true });
        const baseInput = this.buildBaseEnvInputFromActiveRuntime();
        saveRuntimeConfigFile({
            ...baseInput,
            kubernetesSecret: {
                enabled: true,
                source: k8s.source,
                secretName: k8s.secretName,
                namespace: k8s.namespace,
                mountPath: k8s.mountPath,
                apiServerUrl: k8s.apiServerUrl,
                keepExistingBearerToken: true,
                insecureSkipTlsVerify: k8s.insecureSkipTlsVerify,
                keyMap: k8s.keyMap,
                lastSyncedAt: new Date().toISOString(),
                linkedKeys: resolved.preview.mappedTargets,
            },
        });
        await this.reload();

        return {
            synced: true,
            preview: resolved.preview,
            ...this.getKubernetesSecretLink(),
        };
    }
}
