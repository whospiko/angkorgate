import * as fs from 'fs';
import * as path from 'path';
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';
import {
    applyResolvedKubernetesSecretToEnv,
    resolveKubernetesSecret,
    type KubernetesSecretConfigInput,
    type PersistedKubernetesSecretConfig,
} from './k8s-secret-resolver';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;
const TAG_LENGTH = 16;

export interface PersistedDatabaseConfig {
    type: 'postgres' | 'sqlite';
    host?: string;
    port?: number;
    username?: string;
    passwordEncrypted?: string;
    name?: string;
    ssl?: boolean;
    sqlitePath?: string;
}

export interface PersistedCacheConfig {
    provider: 'memory' | 'redis';
    host?: string;
    port?: number;
    passwordEncrypted?: string;
    db?: number;
    keyPrefix?: string;
}

export interface PersistedRuntimeConfig {
    version: 1;
    configuredAt: string;
    serverUrl?: string;
    database: PersistedDatabaseConfig;
    cache?: PersistedCacheConfig;
    kubernetesSecret?: PersistedKubernetesSecretConfig;
}

export interface SetupEnvInput {
    serverUrl?: string;
    kubernetesSecret?: KubernetesSecretConfigInput & {
        lastSyncedAt?: string;
        linkedKeys?: string[];
    };
    database: {
        type: 'postgres' | 'sqlite';
        host?: string;
        port?: number;
        username?: string;
        password?: string;
        name?: string;
        ssl?: boolean;
        sqlitePath?: string;
    };
    cache?: {
        provider: 'memory' | 'redis';
        host?: string;
        port?: number;
        password?: string;
        db?: number;
        keyPrefix?: string;
    };
}

function isWritableDir(dirPath: string): boolean {
    try {
        if (!fs.existsSync(dirPath)) {
            return false;
        }
        const stat = fs.statSync(dirPath);
        if (!stat.isDirectory()) {
            return false;
        }
        fs.accessSync(dirPath, fs.constants.W_OK);
        return true;
    } catch {
        return false;
    }
}

/**
 * Resolves the persistent data directory (`AG_DATA_DIR`, or `/data` if writable/present, else cwd).
 */
export function resolveDataDir(overrideDir?: string): string {
    if (overrideDir && overrideDir.trim()) {
        return path.resolve(overrideDir.trim());
    }
    const envDir = process.env.AG_DATA_DIR?.trim();
    if (envDir) {
        return path.resolve(envDir);
    }
    if (isWritableDir('/data')) {
        return '/data';
    }
    return process.cwd();
}

export function getSecretsFilePath(dataDir?: string): string {
    return path.join(resolveDataDir(dataDir), '.angkorgate-secrets.env');
}

export function getConfigFilePath(dataDir?: string): string {
    return path.join(resolveDataDir(dataDir), 'config.json');
}

function getEncryptionKeyBuffer(): Buffer {
    const keyHex = process.env.MFA_ENCRYPTION_KEY?.trim();
    if (!keyHex || !/^[0-9a-fA-F]{64}$/.test(keyHex)) {
        throw new Error(
            'MFA_ENCRYPTION_KEY must be a 64-char hex string (32 bytes) to encrypt or decrypt runtime config secrets.',
        );
    }
    return Buffer.from(keyHex, 'hex');
}

export function encryptRuntimeSecret(plaintext: string): string {
    const key = getEncryptionKeyBuffer();
    const iv = randomBytes(IV_LENGTH);
    const cipher = createCipheriv(ALGORITHM, key, iv);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptRuntimeSecret(payload: string): string {
    const parts = payload.split(':');
    if (parts.length !== 3) {
        throw new Error('Invalid encrypted secret payload format');
    }
    const [ivHex, tagHex, dataHex] = parts;
    const iv = Buffer.from(ivHex, 'hex');
    const tag = Buffer.from(tagHex, 'hex');
    const data = Buffer.from(dataHex, 'hex');

    if (iv.length !== IV_LENGTH || tag.length !== TAG_LENGTH) {
        throw new Error('Invalid encrypted secret IV or auth tag length');
    }

    const key = getEncryptionKeyBuffer();
    const decipher = createDecipheriv(ALGORITHM, key, iv, {
        authTagLength: TAG_LENGTH,
    });
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
    return decrypted.toString('utf8');
}

function loadSecretsEnvFile(secretsPath: string): void {
    if (!fs.existsSync(secretsPath)) {
        return;
    }
    const content = fs.readFileSync(secretsPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || line.startsWith('#')) continue;
        const eqIdx = line.indexOf('=');
        if (eqIdx <= 0) continue;
        const key = line.slice(0, eqIdx).trim();
        let val = line.slice(eqIdx + 1).trim();
        if (
            (val.startsWith('"') && val.endsWith('"')) ||
            (val.startsWith("'") && val.endsWith("'"))
        ) {
            val = val.slice(1, -1);
        }
        if (!process.env[key]) {
            process.env[key] = val;
        }
    }
}

/**
 * Ensures production JWT/MFA secrets exist in process.env and persists any
 * newly generated secrets to `<dataDir>/.angkorgate-secrets.env` (0600) for standalone runs.
 */
export function ensureProductionSecrets(dataDir?: string): void {
    if (process.env.NODE_ENV !== 'production') {
        return;
    }

    const resolvedDir = resolveDataDir(dataDir);
    const secretsPath = getSecretsFilePath(resolvedDir);
    loadSecretsEnvFile(secretsPath);

    const keys = ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'MFA_ENCRYPTION_KEY'] as const;
    let generated = false;
    for (const key of keys) {
        if (!process.env[key]?.trim()) {
            process.env[key] = randomBytes(32).toString('hex');
            generated = true;
        }
    }

    if (generated) {
        try {
            fs.mkdirSync(resolvedDir, { recursive: true });
            const lines = [
                `JWT_ACCESS_SECRET=${process.env.JWT_ACCESS_SECRET}`,
                `JWT_REFRESH_SECRET=${process.env.JWT_REFRESH_SECRET}`,
                `MFA_ENCRYPTION_KEY=${process.env.MFA_ENCRYPTION_KEY}`,
                '',
            ].join('\n');
            writeFileAtomic(secretsPath, lines, 0o600);
        } catch {
            // Non-fatal if dataDir is read-only; secrets remain in process.env for current process
        }
    }
}

function writeFileAtomic(targetPath: string, content: string, mode = 0o600): void {
    const dir = path.dirname(targetPath);
    fs.mkdirSync(dir, { recursive: true });
    const tmpPath = path.join(
        dir,
        `.${path.basename(targetPath)}.tmp.${process.pid}.${randomBytes(6).toString('hex')}`,
    );
    fs.writeFileSync(tmpPath, content, { encoding: 'utf8', mode });
    fs.chmodSync(tmpPath, mode);
    fs.renameSync(tmpPath, targetPath);
    fs.chmodSync(targetPath, mode);
}

/**
 * Normalizes a Server Base URL and validates http/https scheme.
 */
export function normalizeServerUrl(rawUrl: string): string {
    const trimmed = rawUrl.trim().replace(/\/+$/, '');
    let parsed: URL;
    try {
        parsed = new URL(trimmed);
    } catch {
        throw new Error(`Invalid serverUrl: ${rawUrl}`);
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new Error('serverUrl must use http:// or https://');
    }
    return trimmed;
}

/**
 * Applies `serverUrl` to `process.env` (`OIDC_ISSUER`, `APP_WEB_URL`, `CONSOLE_URL`,
 * `PUBLIC_CORE_URL`, `AG_PUBLIC_URL`, `WEBAUTHN_RP_ID`, `WEBAUTHN_ORIGINS`, and auto `COOKIE_SECURE`).
 */
export function applyServerUrlToEnv(
    serverUrl: string,
    options: { overwrite?: boolean } = {},
): void {
    const overwrite = options.overwrite ?? true;
    const normalized = normalizeServerUrl(serverUrl);
    const parsed = new URL(normalized);

    if (overwrite || !process.env.AG_PUBLIC_URL?.trim()) {
        if (overwrite || !process.env.OIDC_ISSUER?.trim()) {
            process.env.OIDC_ISSUER = `${normalized}/oidc`;
        }
        if (overwrite || !process.env.APP_WEB_URL?.trim()) {
            process.env.APP_WEB_URL = normalized;
        }
        if (overwrite || !process.env.CONSOLE_URL?.trim()) {
            process.env.CONSOLE_URL = normalized;
        }
        if (overwrite || !process.env.PUBLIC_CORE_URL?.trim()) {
            process.env.PUBLIC_CORE_URL = normalized;
        }
        process.env.AG_PUBLIC_URL = normalized;
        if (overwrite || !process.env.WEBAUTHN_RP_ID?.trim()) {
            process.env.WEBAUTHN_RP_ID = parsed.hostname;
        }

        const extraOrigins = [
            parsed.origin,
            process.env.CONSOLE_URL,
            process.env.SIGNIN_URL,
            process.env.PROFILE_URL,
            process.env.PUBLIC_CORE_URL,
        ]
            .map((v) => {
                try {
                    return v?.trim() ? new URL(v.trim()).origin : null;
                } catch {
                    return null;
                }
            })
            .filter((v): v is string => Boolean(v));

        const existingOrigins = (process.env.WEBAUTHN_ORIGINS || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
        process.env.WEBAUTHN_ORIGINS = Array.from(
            new Set([...extraOrigins, ...existingOrigins]),
        ).join(',');
    }

    const explicitCookieSecure = process.env.AG_EXPLICIT_COOKIE_SECURE === 'true';
    const autoCookieSecure = process.env.AG_COOKIE_SECURE_AUTO === 'true';
    if (!explicitCookieSecure && (!process.env.COOKIE_SECURE || autoCookieSecure)) {
        process.env.COOKIE_SECURE = parsed.protocol === 'https:' ? 'true' : 'false';
    }
}

/**
 * Applies setup configuration (database, cache, serverUrl) to `process.env`.
 */
export function applySetupEnvToProcessEnv(
    input: SetupEnvInput,
    options: { overwrite?: boolean } = {},
): void {
    const overwrite = options.overwrite ?? true;

    const hasExplicitDb =
        Boolean(process.env.DB_HOST?.trim()) || Boolean(process.env.DB_SQLITE_DATABASE?.trim());

    if (overwrite || !hasExplicitDb) {
        if (input.database.type === 'sqlite') {
            process.env.DB_TYPE = 'sqlite';
            process.env.DB_SQLITE_DATABASE =
                input.database.sqlitePath?.trim() || path.join(resolveDataDir(), 'angkorgate.sqlite');
            delete process.env.DB_HOST;
            delete process.env.DB_PORT;
            delete process.env.DB_USERNAME;
            delete process.env.DB_PASSWORD;
            delete process.env.DB_NAME;
            delete process.env.DB_SSL;
        } else {
            process.env.DB_TYPE = 'postgres';
            process.env.DB_HOST = input.database.host?.trim() || '127.0.0.1';
            process.env.DB_PORT = String(input.database.port ?? 5432);
            process.env.DB_USERNAME = input.database.username?.trim() || 'angkorgate';
            process.env.DB_PASSWORD = input.database.password ?? '';
            process.env.DB_NAME = input.database.name?.trim() || 'angkorgate';
            process.env.DB_SSL = input.database.ssl ? 'true' : 'false';
            delete process.env.DB_SQLITE_DATABASE;
        }
    }

    if (input.cache) {
        const hasExplicitRedis = Boolean(process.env.REDIS_HOST?.trim());
        if (overwrite || !hasExplicitRedis) {
            if (input.cache.provider === 'redis') {
                process.env.REDIS_ENABLED = 'true';
                process.env.REDIS_HOST = input.cache.host?.trim() || '127.0.0.1';
                process.env.REDIS_PORT = String(input.cache.port ?? 6379);
                if (input.cache.password) {
                    process.env.REDIS_PASSWORD = input.cache.password;
                } else {
                    delete process.env.REDIS_PASSWORD;
                }
                process.env.REDIS_DB = String(input.cache.db ?? 0);
                process.env.REDIS_KEY_PREFIX = input.cache.keyPrefix?.trim() || 'angkorgate:';
            } else {
                process.env.REDIS_ENABLED = 'false';
                delete process.env.REDIS_HOST;
                delete process.env.REDIS_PASSWORD;
            }
        }
    }

    if (input.serverUrl?.trim()) {
        applyServerUrlToEnv(input.serverUrl, { overwrite });
    }
}

/**
 * Persists setup configuration atomically to `<dataDir>/config.json` (`0600`),
 * encrypting database and Redis passwords with AES-256-GCM using `MFA_ENCRYPTION_KEY`.
 */
export function saveRuntimeConfigFile(
    input: SetupEnvInput,
    dataDir?: string,
): PersistedRuntimeConfig {
    const resolvedDir = resolveDataDir(dataDir);
    const configPath = getConfigFilePath(resolvedDir);

    const database: PersistedDatabaseConfig =
        input.database.type === 'sqlite'
            ? {
                  type: 'sqlite',
                  sqlitePath:
                      input.database.sqlitePath?.trim() ||
                      path.join(resolvedDir, 'angkorgate.sqlite'),
              }
            : {
                  type: 'postgres',
                  host: input.database.host?.trim(),
                  port: input.database.port ?? 5432,
                  username: input.database.username?.trim(),
                  ...(input.database.password
                      ? { passwordEncrypted: encryptRuntimeSecret(input.database.password) }
                      : {}),
                  name: input.database.name?.trim(),
                  ssl: Boolean(input.database.ssl),
              };

    const cache: PersistedCacheConfig | undefined = input.cache
        ? input.cache.provider === 'redis'
            ? {
                  provider: 'redis',
                  host: input.cache.host?.trim(),
                  port: input.cache.port ?? 6379,
                  ...(input.cache.password
                      ? { passwordEncrypted: encryptRuntimeSecret(input.cache.password) }
                      : {}),
                  db: input.cache.db ?? 0,
                  keyPrefix: input.cache.keyPrefix?.trim() || 'angkorgate:',
              }
            : { provider: 'memory' }
        : undefined;

    let existing: PersistedRuntimeConfig | null = null;
    if (fs.existsSync(configPath)) {
        try {
            existing = JSON.parse(fs.readFileSync(configPath, 'utf8')) as PersistedRuntimeConfig;
        } catch {
            existing = null;
        }
    }

    let bearerTokenEncrypted: string | undefined;
    if (input.kubernetesSecret?.enabled) {
        if (
            input.kubernetesSecret.bearerToken !== undefined &&
            input.kubernetesSecret.bearerToken !== ''
        ) {
            bearerTokenEncrypted = encryptRuntimeSecret(input.kubernetesSecret.bearerToken);
        } else if (input.kubernetesSecret.keepExistingBearerToken) {
            bearerTokenEncrypted = existing?.kubernetesSecret?.bearerTokenEncrypted;
        }
    }

    const payload: PersistedRuntimeConfig = {
        version: 1,
        configuredAt: existing?.configuredAt || new Date().toISOString(),
        ...(input.serverUrl?.trim() ? { serverUrl: normalizeServerUrl(input.serverUrl) } : {}),
        database,
        ...(cache ? { cache } : {}),
        ...(input.kubernetesSecret?.enabled
            ? {
                  kubernetesSecret: {
                      enabled: true,
                      source: input.kubernetesSecret.source,
                      secretName: input.kubernetesSecret.secretName?.trim() || undefined,
                      namespace: input.kubernetesSecret.namespace?.trim() || undefined,
                      mountPath: input.kubernetesSecret.mountPath?.trim() || undefined,
                      apiServerUrl:
                          input.kubernetesSecret.apiServerUrl?.trim().replace(/\/+$/, '') ||
                          undefined,
                      bearerTokenEncrypted,
                      insecureSkipTlsVerify: Boolean(
                          input.kubernetesSecret.insecureSkipTlsVerify,
                      ),
                      keyMap: input.kubernetesSecret.keyMap,
                      lastSyncedAt:
                          input.kubernetesSecret.lastSyncedAt ||
                          existing?.kubernetesSecret?.lastSyncedAt ||
                          new Date().toISOString(),
                      linkedKeys:
                          input.kubernetesSecret.linkedKeys ||
                          existing?.kubernetesSecret?.linkedKeys ||
                          [],
                  },
              }
            : {}),
    };

    writeFileAtomic(configPath, `${JSON.stringify(payload, null, 2)}\n`, 0o600);
    return payload;
}

/**
 * Loads `<dataDir>/.angkorgate-secrets.env` and `<dataDir>/config.json` into `process.env`
 * BEFORE `AppModule` or any TypeORM entity module is imported.
 */
export function loadRuntimeEnv(dataDir?: string): PersistedRuntimeConfig | null {
    const resolvedDir = resolveDataDir(dataDir);
    loadSecretsEnvFile(getSecretsFilePath(resolvedDir));

    const configPath = getConfigFilePath(resolvedDir);
    if (!fs.existsSync(configPath)) {
        return null;
    }

    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as PersistedRuntimeConfig;

    if (process.env.NODE_ENV === 'production' && !process.env.CREATE_DEV_ADMIN) {
        process.env.CREATE_DEV_ADMIN = 'false';
    }

    const dbPassword = parsed.database?.passwordEncrypted
        ? decryptRuntimeSecret(parsed.database.passwordEncrypted)
        : undefined;
    const redisPassword = parsed.cache?.passwordEncrypted
        ? decryptRuntimeSecret(parsed.cache.passwordEncrypted)
        : undefined;

    applySetupEnvToProcessEnv(
        {
            serverUrl: parsed.serverUrl,
            database: {
                type: parsed.database.type,
                host: parsed.database.host,
                port: parsed.database.port,
                username: parsed.database.username,
                password: dbPassword,
                name: parsed.database.name,
                ssl: parsed.database.ssl,
                sqlitePath: parsed.database.sqlitePath,
            },
            cache: parsed.cache
                ? {
                      provider: parsed.cache.provider,
                      host: parsed.cache.host,
                      port: parsed.cache.port,
                      password: redisPassword,
                      db: parsed.cache.db,
                      keyPrefix: parsed.cache.keyPrefix,
                  }
                : undefined,
        },
        { overwrite: false },
    );

    return parsed;
}

/**
 * Returns true only when Core is running in production with zero-env Setup Mode enabled,
 * no persisted `/data/config.json`, and no explicit database env (`DB_HOST` or `DB_SQLITE_DATABASE`).
 */
export function isSetupModeRequired(dataDir?: string): boolean {
    if (process.env.NODE_ENV !== 'production') {
        return false;
    }
    if (process.env.AG_SETUP_MODE === 'false') {
        return false;
    }
    if (fs.existsSync(getConfigFilePath(dataDir))) {
        return false;
    }
    if (process.env.DB_HOST?.trim() || process.env.DB_SQLITE_DATABASE?.trim()) {
        return false;
    }
    return true;
}

export function readPersistedRuntimeConfig(dataDir?: string): PersistedRuntimeConfig | null {
    const configPath = getConfigFilePath(dataDir);
    if (!fs.existsSync(configPath)) {
        return null;
    }
    try {
        return JSON.parse(fs.readFileSync(configPath, 'utf8')) as PersistedRuntimeConfig;
    } catch {
        return null;
    }
}

export function decryptPersistedKubernetesBearerToken(
    cfg?: PersistedKubernetesSecretConfig,
): string | undefined {
    if (!cfg?.bearerTokenEncrypted) return undefined;
    try {
        return decryptRuntimeSecret(cfg.bearerTokenEncrypted) || undefined;
    } catch {
        return undefined;
    }
}

export async function hydrateRuntimeConfigWithKubernetesSecret(
    dataDir?: string,
): Promise<{
    synced: boolean;
    linkedKeys: string[];
    error?: string;
}> {
    const persisted = readPersistedRuntimeConfig(dataDir);
    const k8s = persisted?.kubernetesSecret;
    if (!k8s?.enabled) {
        return { synced: false, linkedKeys: [] };
    }

    try {
        const resolved = await resolveKubernetesSecret({
            enabled: true,
            source: k8s.source,
            secretName: k8s.secretName,
            namespace: k8s.namespace,
            mountPath: k8s.mountPath,
            apiServerUrl: k8s.apiServerUrl,
            bearerToken: decryptPersistedKubernetesBearerToken(k8s),
            insecureSkipTlsVerify: k8s.insecureSkipTlsVerify,
            keyMap: k8s.keyMap,
        });
        applyResolvedKubernetesSecretToEnv(resolved.mappedEnv, { overwrite: true });
        return {
            synced: true,
            linkedKeys: resolved.preview.mappedTargets,
        };
    } catch (error: unknown) {
        return {
            synced: false,
            linkedKeys: k8s.linkedKeys || [],
            error: error instanceof Error ? error.message : String(error),
        };
    }
}
