import * as fs from 'fs';
import * as http from 'http';
import * as https from 'https';
import * as path from 'path';

export type KubernetesSecretSource = 'k8s_api' | 'mounted_dir' | 'pod_env';

export interface KubernetesSecretConfigInput {
    enabled: boolean;
    source: KubernetesSecretSource;
    secretName?: string;
    namespace?: string;
    mountPath?: string;
    apiServerUrl?: string;
    bearerToken?: string;
    keepExistingBearerToken?: boolean;
    insecureSkipTlsVerify?: boolean;
    keyMap?: Record<string, string>;
}

export interface PersistedKubernetesSecretConfig {
    enabled: boolean;
    source: KubernetesSecretSource;
    secretName?: string;
    namespace?: string;
    mountPath?: string;
    apiServerUrl?: string;
    bearerTokenEncrypted?: string;
    insecureSkipTlsVerify?: boolean;
    keyMap?: Record<string, string>;
    lastSyncedAt?: string;
    linkedKeys?: string[];
}

export interface KubernetesEnvironmentHint {
    inCluster: boolean;
    detectedNamespace: string | null;
    apiServerUrl: string | null;
    defaultMountExists: boolean;
    defaultMountPath: string;
    presentEnvKeys: string[];
}

export interface KubernetesSecretSafePreview {
    ok: true;
    source: KubernetesSecretSource;
    secretName: string;
    namespace?: string;
    mountPath?: string;
    apiServerUrl?: string;
    discoveredKeys: string[];
    mappedTargets: string[];
    safeSuggestedConfig: {
        serverUrl?: string;
        database: {
            type?: 'postgres' | 'sqlite';
            host?: string;
            port?: number;
            username?: string;
            name?: string;
            ssl?: boolean;
            sqlitePath?: string;
            hasPassword: boolean;
            hasDatabaseUrl: boolean;
        };
        cache: {
            provider?: 'memory' | 'redis';
            host?: string;
            port?: number;
            db?: number;
            keyPrefix?: string;
            hasPassword: boolean;
        };
        adminEmail?: string;
        hasJwtSecrets: boolean;
        hasEncryptionSecrets: boolean;
    };
    message: string;
}

const SA_DIR = '/var/run/secrets/kubernetes.io/serviceaccount';
const DEFAULT_MOUNT_DIR = '/etc/secrets';
const K8S_TIMEOUT_MS = 5000;

export const ANGKORGATE_SECRET_TARGET_KEYS = [
    'DATABASE_URL',
    'DB_TYPE',
    'DB_HOST',
    'DB_PORT',
    'DB_USERNAME',
    'DB_PASSWORD',
    'DB_DATABASE',
    'DB_NAME',
    'DB_SSL',
    'DB_SQLITE_DATABASE',
    'REDIS_ENABLED',
    'REDIS_HOST',
    'REDIS_PORT',
    'REDIS_PASSWORD',
    'REDIS_DB',
    'REDIS_KEY_PREFIX',
    'JWT_ACCESS_SECRET',
    'JWT_REFRESH_SECRET',
    'OIDC_KEY_ENCRYPTION_SECRET',
    'MFA_ENCRYPTION_KEY',
    'AG_PUBLIC_URL',
    'PUBLIC_CORE_URL',
    'APP_WEB_URL',
    'CONSOLE_URL',
    'CORS_ORIGINS',
    'COOKIE_SECURE',
    'INITIAL_ADMIN_EMAIL',
    'INITIAL_ADMIN_PASSWORD',
    'SMTP_HOST',
    'SMTP_PORT',
    'SMTP_USER',
    'SMTP_PASS',
    'SMTP_FROM',
    'TELEGRAM_BOT_TOKEN',
    'TELEGRAM_CHAT_ID',
    'TELEGRAM_AUDIT_BOT_TOKEN',
    'TELEGRAM_AUDIT_CHAT_ID',
    'SMS_API_KEY',
    'SMS_API_SECRET',
] as const;

export function detectKubernetesEnvironment(): KubernetesEnvironmentHint {
    const tokenPath = path.join(SA_DIR, 'token');
    const nsPath = path.join(SA_DIR, 'namespace');
    const serviceHost = process.env.KUBERNETES_SERVICE_HOST?.trim();
    const servicePort = process.env.KUBERNETES_SERVICE_PORT?.trim() || '443';

    const inCluster = Boolean(serviceHost && fs.existsSync(tokenPath));
    let detectedNamespace: string | null = null;
    try {
        if (fs.existsSync(nsPath)) {
            detectedNamespace = fs.readFileSync(nsPath, 'utf8').trim() || null;
        }
    } catch {
        detectedNamespace = null;
    }

    const defaultMountExists = (() => {
        try {
            return fs.existsSync(DEFAULT_MOUNT_DIR) && fs.statSync(DEFAULT_MOUNT_DIR).isDirectory();
        } catch {
            return false;
        }
    })();

    const presentEnvKeys = ANGKORGATE_SECRET_TARGET_KEYS.filter((k) =>
        Boolean(process.env[k]?.trim()),
    );

    return {
        inCluster,
        detectedNamespace,
        apiServerUrl: serviceHost ? `https://${serviceHost}:${servicePort}` : null,
        defaultMountExists,
        defaultMountPath: DEFAULT_MOUNT_DIR,
        presentEnvKeys,
    };
}

function readInClusterCredentials(): {
    apiBaseUrl: string;
    token?: string;
    caCert?: string;
    namespace?: string;
} {
    const host = process.env.KUBERNETES_SERVICE_HOST?.trim() || 'kubernetes.default.svc';
    const port = process.env.KUBERNETES_SERVICE_PORT?.trim() || '443';
    const tokenPath = path.join(SA_DIR, 'token');
    const caPath = path.join(SA_DIR, 'ca.crt');
    const nsPath = path.join(SA_DIR, 'namespace');

    const token = fs.existsSync(tokenPath) ? fs.readFileSync(tokenPath, 'utf8').trim() : undefined;
    const caCert = fs.existsSync(caPath) ? fs.readFileSync(caPath, 'utf8') : undefined;
    const namespace = fs.existsSync(nsPath) ? fs.readFileSync(nsPath, 'utf8').trim() : undefined;

    return {
        apiBaseUrl: `https://${host}:${port}`,
        token,
        caCert,
        namespace,
    };
}

function requestKubernetesApiJson(
    targetUrl: string,
    options: {
        token?: string;
        caCert?: string;
        insecureSkipTlsVerify?: boolean;
    },
): Promise<{ statusCode: number; body: string }> {
    const parsed = new URL(targetUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error('Kubernetes API URL must use http:// or https://');
    }

    const isHttps = parsed.protocol === 'https:';
    const requester = isHttps ? https.request : http.request;

    return new Promise((resolve, reject) => {
        const req = requester(
            {
                protocol: parsed.protocol,
                hostname: parsed.hostname,
                port: parsed.port || (isHttps ? 443 : 80),
                path: `${parsed.pathname}${parsed.search}`,
                method: 'GET',
                timeout: K8S_TIMEOUT_MS,
                headers: {
                    Accept: 'application/json',
                    ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
                },
                ...(isHttps
                    ? {
                          ca: options.caCert,
                          rejectUnauthorized: !options.insecureSkipTlsVerify,
                      }
                    : {}),
            },
            (res) => {
                const chunks: Buffer[] = [];
                res.on('data', (chunk: Buffer) => chunks.push(chunk));
                res.on('end', () => {
                    resolve({
                        statusCode: res.statusCode || 0,
                        body: Buffer.concat(chunks).toString('utf8'),
                    });
                });
            },
        );

        req.on('timeout', () => {
            req.destroy(new Error(`Kubernetes API request timed out after ${K8S_TIMEOUT_MS}ms`));
        });
        req.on('error', (err) => {
            const msg = err instanceof Error ? err.message : String(err);
            reject(new Error(options.token ? msg.split(options.token).join('***') : msg));
        });
        req.end();
    });
}

function normalizeKeyMap(raw?: Record<string, string>): Record<string, string> {
    if (!raw || typeof raw !== 'object') return {};
    const clean: Record<string, string> = {};
    for (const [targetKey, secretKey] of Object.entries(raw)) {
        const t = targetKey.trim();
        const s = typeof secretKey === 'string' ? secretKey.trim() : '';
        if (t && s) {
            clean[t] = s;
        }
    }
    return clean;
}

export function mapRawSecretEntriesToAngkorGateEnv(
    rawEntries: Record<string, string>,
    customKeyMap?: Record<string, string>,
): Record<string, string> {
    const keyMap = normalizeKeyMap(customKeyMap);
    const mapped: Record<string, string> = {};

    for (const targetKey of ANGKORGATE_SECRET_TARGET_KEYS) {
        const sourceKey = keyMap[targetKey] || targetKey;
        if (rawEntries[sourceKey] !== undefined) {
            mapped[targetKey] = rawEntries[sourceKey];
        }
    }

    for (const [targetKey, sourceKey] of Object.entries(keyMap)) {
        if (mapped[targetKey] === undefined && rawEntries[sourceKey] !== undefined) {
            mapped[targetKey] = rawEntries[sourceKey];
        }
    }

    if (mapped.DB_NAME && !mapped.DB_DATABASE) {
        mapped.DB_DATABASE = mapped.DB_NAME;
    }

    return mapped;
}

export async function resolveKubernetesSecret(
    input: KubernetesSecretConfigInput,
): Promise<{
    rawEntries: Record<string, string>;
    mappedEnv: Record<string, string>;
    preview: KubernetesSecretSafePreview;
}> {
    const source: KubernetesSecretSource = input.source || 'k8s_api';
    const secretName = input.secretName?.trim() || '';
    const rawEntries: Record<string, string> = {};
    let resolvedNamespace = input.namespace?.trim() || undefined;
    let resolvedMountPath = input.mountPath?.trim() || undefined;
    let resolvedApiUrl = input.apiServerUrl?.trim().replace(/\/+$/, '') || undefined;

    if (source === 'k8s_api') {
        if (!secretName) {
            throw new Error('Kubernetes Secret name is required (e.g. angkorgate-secrets).');
        }

        const inCluster = readInClusterCredentials();
        const token = input.bearerToken?.trim() || inCluster.token;
        const apiBase = resolvedApiUrl || inCluster.apiBaseUrl;
        const ns = resolvedNamespace || inCluster.namespace || 'default';
        resolvedNamespace = ns;
        resolvedApiUrl = apiBase;

        const secretEndpoint = `${apiBase}/api/v1/namespaces/${encodeURIComponent(ns)}/secrets/${encodeURIComponent(secretName)}`;
        const response = await requestKubernetesApiJson(secretEndpoint, {
            token,
            caCert: inCluster.caCert,
            insecureSkipTlsVerify: input.insecureSkipTlsVerify,
        });

        if (response.statusCode === 401 || response.statusCode === 403) {
            throw new Error(
                `Kubernetes API denied access (HTTP ${response.statusCode}) to Secret "${secretName}" in namespace "${ns}". Grant ServiceAccount Role permission: verbs=["get"], resources=["secrets"], resourceNames=["${secretName}"].`,
            );
        }
        if (response.statusCode === 404) {
            throw new Error(
                `Kubernetes Secret "${secretName}" was not found in namespace "${ns}".`,
            );
        }
        if (response.statusCode < 200 || response.statusCode >= 300) {
            throw new Error(
                `Kubernetes API returned HTTP ${response.statusCode} when reading Secret "${secretName}".`,
            );
        }

        let parsedSecret: {
            data?: Record<string, string>;
            stringData?: Record<string, string>;
        };
        try {
            parsedSecret = JSON.parse(response.body) as typeof parsedSecret;
        } catch {
            throw new Error('Kubernetes API returned invalid JSON payload for Secret.');
        }

        if (parsedSecret.data && typeof parsedSecret.data === 'object') {
            for (const [k, b64] of Object.entries(parsedSecret.data)) {
                if (typeof b64 === 'string') {
                    rawEntries[k] = Buffer.from(b64, 'base64').toString('utf8');
                }
            }
        }
        if (parsedSecret.stringData && typeof parsedSecret.stringData === 'object') {
            for (const [k, v] of Object.entries(parsedSecret.stringData)) {
                if (typeof v === 'string') {
                    rawEntries[k] = v;
                }
            }
        }
    } else if (source === 'mounted_dir') {
        const dir = path.resolve(resolvedMountPath || DEFAULT_MOUNT_DIR);
        resolvedMountPath = dir;
        if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
            throw new Error(`Mounted Secret directory does not exist: ${dir}`);
        }
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            if (entry.name.startsWith('.')) continue;
            const fullPath = path.join(dir, entry.name);
            try {
                if (fs.statSync(fullPath).isFile()) {
                    rawEntries[entry.name] = fs.readFileSync(fullPath, 'utf8').replace(/\r?\n$/, '');
                }
            } catch {
                // Ignore unreadable entries
            }
        }
    } else if (source === 'pod_env') {
        const targetKeys = new Set<string>([
            ...ANGKORGATE_SECRET_TARGET_KEYS,
            ...Object.values(normalizeKeyMap(input.keyMap)),
        ]);
        for (const k of targetKeys) {
            if (process.env[k] !== undefined && process.env[k] !== '') {
                rawEntries[k] = process.env[k]!;
            }
        }
    } else {
        throw new Error(`Unsupported Kubernetes Secret source "${String(source)}"`);
    }

    const discoveredKeys = Object.keys(rawEntries).sort();
    const mappedEnv = mapRawSecretEntriesToAngkorGateEnv(rawEntries, input.keyMap);
    const mappedTargets = Object.keys(mappedEnv).sort();

    let parsedDbUrl:
        | {
              host?: string;
              port?: number;
              username?: string;
              name?: string;
              ssl?: boolean;
              hasPassword?: boolean;
          }
        | undefined;
    if (mappedEnv.DATABASE_URL) {
        try {
            const u = new URL(mappedEnv.DATABASE_URL);
            parsedDbUrl = {
                host: u.hostname || undefined,
                port: u.port ? Number(u.port) : undefined,
                username: u.username ? decodeURIComponent(u.username) : undefined,
                name: u.pathname ? u.pathname.replace(/^\//, '') : undefined,
                ssl: u.searchParams.get('sslmode') === 'require',
                hasPassword: Boolean(u.password),
            };
        } catch {
            parsedDbUrl = undefined;
        }
    }

    const dbTypeRaw = (mappedEnv.DB_TYPE || '').trim().toLowerCase();
    const inferredDbType: 'postgres' | 'sqlite' | undefined =
        dbTypeRaw === 'postgres' || dbTypeRaw === 'postgresql' || mappedEnv.DATABASE_URL || mappedEnv.DB_HOST
            ? 'postgres'
            : dbTypeRaw === 'sqlite' || dbTypeRaw === 'better-sqlite3' || mappedEnv.DB_SQLITE_DATABASE
              ? 'sqlite'
              : undefined;

    const redisEnabledRaw = (mappedEnv.REDIS_ENABLED || '').trim().toLowerCase();
    const inferredCacheProvider: 'memory' | 'redis' | undefined =
        redisEnabledRaw === 'true' || Boolean(mappedEnv.REDIS_HOST)
            ? 'redis'
            : redisEnabledRaw === 'false'
              ? 'memory'
              : undefined;

    const label =
        source === 'k8s_api'
            ? `${secretName} (${resolvedNamespace || 'default'})`
            : source === 'mounted_dir'
              ? resolvedMountPath || DEFAULT_MOUNT_DIR
              : secretName || 'Pod envFrom';

    return {
        rawEntries,
        mappedEnv,
        preview: {
            ok: true,
            source,
            secretName:
                secretName ||
                (source === 'pod_env'
                    ? 'pod-env'
                    : path.basename(resolvedMountPath || DEFAULT_MOUNT_DIR)),
            namespace: resolvedNamespace,
            mountPath: resolvedMountPath,
            apiServerUrl: source === 'k8s_api' ? resolvedApiUrl : undefined,
            discoveredKeys,
            mappedTargets,
            safeSuggestedConfig: {
                serverUrl: (
                    mappedEnv.AG_PUBLIC_URL ||
                    mappedEnv.PUBLIC_CORE_URL ||
                    mappedEnv.APP_WEB_URL ||
                    mappedEnv.CONSOLE_URL
                )
                    ?.trim()
                    .replace(/\/+$/, '') || undefined,
                database: {
                    type: inferredDbType,
                    host: mappedEnv.DB_HOST?.trim() || parsedDbUrl?.host,
                    port: mappedEnv.DB_PORT ? Number(mappedEnv.DB_PORT) : parsedDbUrl?.port,
                    username: mappedEnv.DB_USERNAME?.trim() || parsedDbUrl?.username,
                    name:
                        mappedEnv.DB_DATABASE?.trim() ||
                        mappedEnv.DB_NAME?.trim() ||
                        parsedDbUrl?.name,
                    ssl:
                        mappedEnv.DB_SSL !== undefined
                            ? mappedEnv.DB_SSL.trim().toLowerCase() === 'true'
                            : parsedDbUrl?.ssl,
                    sqlitePath: mappedEnv.DB_SQLITE_DATABASE?.trim() || undefined,
                    hasPassword: Boolean(mappedEnv.DB_PASSWORD || parsedDbUrl?.hasPassword),
                    hasDatabaseUrl: Boolean(mappedEnv.DATABASE_URL),
                },
                cache: {
                    provider: inferredCacheProvider,
                    host: mappedEnv.REDIS_HOST?.trim() || undefined,
                    port: mappedEnv.REDIS_PORT ? Number(mappedEnv.REDIS_PORT) : undefined,
                    db: mappedEnv.REDIS_DB !== undefined ? Number(mappedEnv.REDIS_DB) : undefined,
                    keyPrefix: mappedEnv.REDIS_KEY_PREFIX?.trim() || undefined,
                    hasPassword: Boolean(mappedEnv.REDIS_PASSWORD),
                },
                adminEmail: mappedEnv.INITIAL_ADMIN_EMAIL?.trim() || undefined,
                hasJwtSecrets: Boolean(mappedEnv.JWT_ACCESS_SECRET && mappedEnv.JWT_REFRESH_SECRET),
                hasEncryptionSecrets: Boolean(
                    mappedEnv.MFA_ENCRYPTION_KEY || mappedEnv.OIDC_KEY_ENCRYPTION_SECRET,
                ),
            },
            message:
                discoveredKeys.length > 0
                    ? `Linked ${discoveredKeys.length} key(s) from ${label} (${mappedTargets.length} mapped to AngkorGate).`
                    : `Connected to ${label}, but no keys were found yet.`,
        },
    };
}

export function applyResolvedKubernetesSecretToEnv(
    mappedEnv: Record<string, string>,
    options: { overwrite?: boolean } = {},
): void {
    const overwrite = options.overwrite ?? true;
    for (const [key, value] of Object.entries(mappedEnv)) {
        if (value === undefined) continue;
        if (overwrite || process.env[key] === undefined || process.env[key] === '') {
            process.env[key] = value;
        }
    }
}

export async function resolveOptionalKubernetesSecretPayload(
    k8s?: KubernetesSecretConfigInput,
    existingPersistedBearerToken?: string,
): Promise<{
    mappedEnv: Record<string, string>;
    preview?: KubernetesSecretSafePreview;
}> {
    if (!k8s?.enabled) {
        return { mappedEnv: {} };
    }

    const effectiveBearer =
        k8s.bearerToken !== undefined && k8s.bearerToken !== ''
            ? k8s.bearerToken
            : k8s.keepExistingBearerToken
              ? existingPersistedBearerToken
              : undefined;

    const resolved = await resolveKubernetesSecret({
        ...k8s,
        bearerToken: effectiveBearer,
    });
    return {
        mappedEnv: resolved.mappedEnv,
        preview: resolved.preview,
    };
}
