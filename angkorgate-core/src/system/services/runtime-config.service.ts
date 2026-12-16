import {
    BadRequestException,
    Injectable,
    Logger,
    OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';
import * as path from 'path';
import { Repository } from 'typeorm';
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
    ) {
        const mfaHex = this.config.get<string>('MFA_ENCRYPTION_KEY');
        if (mfaHex && /^[0-9a-fA-F]{64}$/.test(mfaHex)) {
            this.encryptionKey = Buffer.from(mfaHex, 'hex');
        } else {
            const secret =
                this.config.get<string>('JWT_ACCESS_SECRET') ??
                'angkorgate-dev-runtime-config-fallback-key';
            this.encryptionKey = createHash('sha256').update(secret).digest();
        }
    }

    async onModuleInit(): Promise<void> {
        await this.reload();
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
        const entries = Object.entries(updates);
        if (entries.length === 0) {
            throw new BadRequestException('No settings provided to update.');
        }

        for (const [key, rawVal] of entries) {
            const def = RUNTIME_SETTING_MAP.get(key);
            if (!def) {
                throw new BadRequestException(`Unknown runtime setting key: "${key}"`);
            }

            // Null resets the DB override back to env/default
            if (rawVal === null) {
                await this.repo.delete({ key });
                this.cache.delete(key);
                continue;
            }

            const strVal = String(rawVal).trim();

            // For secrets, ignore empty string or mask placeholder so existing secret is preserved
            if (def.isSecret && (strVal === '' || strVal === SECRET_MASK)) {
                continue;
            }

            if (def.inputType === 'number' && strVal !== '' && !Number.isFinite(Number(strVal))) {
                throw new BadRequestException(`Setting "${key}" must be a valid number.`);
            }

            if (def.inputType === 'select' && def.options && !def.options.includes(strVal)) {
                throw new BadRequestException(
                    `Setting "${key}" must be one of: ${def.options.join(', ')}`,
                );
            }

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
        }

        return this.getAllMasked();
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
