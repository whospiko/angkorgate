import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    Inject,
    Injectable,
    Logger,
    Optional,
} from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import express from 'express';
import type { RequestListener } from 'http';
import * as fs from 'fs';
import * as path from 'path';
import Database from 'better-sqlite3';
import Redis from 'ioredis';
import { Client as PgClient } from 'pg';
import { configureNestApp, shouldEnableSwagger } from '../bootstrap/configure-app';
import {
    applySetupEnvToProcessEnv,
    normalizeServerUrl,
    resolveDataDir,
    saveRuntimeConfigFile,
    type SetupEnvInput,
} from '../bootstrap/runtime-env';
import {
    applyResolvedKubernetesSecretToEnv,
    detectKubernetesEnvironment,
    resolveKubernetesSecret,
    resolveOptionalKubernetesSecretPayload,
} from '../bootstrap/k8s-secret-resolver';
import type { SetupKubernetesSecretDto } from './dto/kubernetes-secret.dto';
import type { InitialSetupDto } from '../system/dto/initial-setup.dto';
import type { SetupStatusResponseDto } from '../system/dto/setup-status-response.dto';
import type { BrandingResponseDto } from '../system/dto/branding-response.dto';
import {
    DEFAULT_COLOR_MODE,
    DEFAULT_LOGIN_TEMPLATE,
    DEFAULT_LOGO_SIZE,
    DEFAULT_SIDEBAR_LOGO_SIZE,
    DEFAULT_UI_FONT,
    DEFAULT_UI_MONO_FONT,
    DEFAULT_UI_THEME,
} from '../system/branding.constants';
import type {
    SetupConnectionTestDto,
    SetupConnectionTestResult,
} from './dto/setup-connection-test.dto';

export const SETUP_RUNTIME_BRIDGE = Symbol('SETUP_RUNTIME_BRIDGE');
export const SETUP_DRIVERS = Symbol('SETUP_DRIVERS');

const CONNECTION_TIMEOUT_MS = 5000;

export interface SetupRuntimeBridge {
    switchToLive: (liveHandler: RequestListener) => void;
    closeSetupApp: () => Promise<void>;
}

export interface SetupExecutionContext {
    ip?: string;
    userAgent?: string;
}

export interface SetupPostgresConfig {
    host: string;
    port: number;
    username: string;
    password?: string;
    name: string;
    ssl: boolean;
}

export interface SetupDrivers {
    testPostgres: (cfg: SetupPostgresConfig) => Promise<{ version?: string }>;
    testSqlite: (sqlitePath: string) => Promise<{ version?: string; resolvedPath: string }>;
    testRedis: (cfg: {
        host: string;
        port: number;
        password?: string;
        db: number;
    }) => Promise<{ version?: string }>;
    runPostgresMigrations: (cfg: SetupPostgresConfig) => Promise<void>;
    bootLiveAndExecuteSetup: (
        dto: InitialSetupDto,
        ctx: SetupExecutionContext,
    ) => Promise<{
        liveHandler: RequestListener;
        closeLiveApp: () => Promise<void>;
        result: {
            success: boolean;
            message: string;
            user: { id: string; email: string | null; roles: string[] };
            tokens: unknown;
            branding: BrandingResponseDto;
        };
    }>;
}

function withTimeout<T>(promise: Promise<T>, ms: number, timeoutMessage: string): Promise<T> {
    let timer: NodeJS.Timeout | undefined;
    const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(timeoutMessage)), ms);
        if (timer.unref) {
            timer.unref();
        }
    });
    return Promise.race([promise, timeoutPromise]).finally(() => {
        if (timer) {
            clearTimeout(timer);
        }
    });
}

function sanitizeConnectionError(err: unknown, secrets: Array<string | undefined>): string {
    let msg = err instanceof Error ? err.message : String(err);
    for (const secret of secrets) {
        if (secret && secret.length > 0) {
            msg = msg.split(secret).join('***');
        }
    }
    return msg || 'Connection failed';
}

export function resolveSafeSqlitePath(
    rawPath: string,
    dataDir = resolveDataDir(),
    depth = 0,
): string {
    if (depth > 16) {
        throw new BadRequestException('SQLite path contains too many symbolic link hops.');
    }

    const trimmed = rawPath.trim();
    if (trimmed === ':memory:') {
        return ':memory:';
    }
    if (!trimmed || /[\x00-\x1F\x7F]/.test(trimmed)) {
        throw new BadRequestException('Invalid SQLite database path.');
    }

    const baseDir = path.resolve(dataDir);
    const realBaseDir = fs.existsSync(baseDir) ? fs.realpathSync(baseDir) : baseDir;
    const candidate = path.isAbsolute(trimmed)
        ? path.resolve(trimmed)
        : path.resolve(baseDir, trimmed);

    const isStrictlyInside = (target: string, root: string): boolean => {
        const rel = path.relative(root, target);
        return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
    };

    if (!isStrictlyInside(candidate, baseDir)) {
        throw new BadRequestException('SQLite path must stay inside the data directory.');
    }

    // Walk segments top-down with lstatSync so dangling symlinks and symlink dirs are caught
    const relFromBase = path.relative(baseDir, candidate);
    const segments = relFromBase.split(path.sep).filter(Boolean);
    let current = baseDir;
    for (let i = 0; i < segments.length; i++) {
        current = path.join(current, segments[i]);
        let stat: fs.Stats;
        try {
            stat = fs.lstatSync(current);
        } catch (err) {
            if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
                break;
            }
            throw err;
        }
        if (stat.isSymbolicLink()) {
            const linkTarget = fs.readlinkSync(current);
            const resolvedLink = path.isAbsolute(linkTarget)
                ? path.resolve(linkTarget)
                : path.resolve(path.dirname(current), linkTarget);
            const remaining = segments.slice(i + 1);
            const rewritten =
                remaining.length > 0 ? path.join(resolvedLink, ...remaining) : resolvedLink;
            return resolveSafeSqlitePath(rewritten, dataDir, depth + 1);
        }
    }

    // Double-check deepest existing ancestor realpath against realBaseDir
    let ancestor = candidate;
    const trailingSegments: string[] = [];
    while (true) {
        try {
            fs.lstatSync(ancestor);
            break;
        } catch (err) {
            if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
                const parent = path.dirname(ancestor);
                if (parent === ancestor) break;
                trailingSegments.unshift(path.basename(ancestor));
                ancestor = parent;
                continue;
            }
            throw err;
        }
    }

    try {
        const realAncestor = fs.realpathSync(ancestor);
        const realCandidate =
            trailingSegments.length > 0
                ? path.join(realAncestor, ...trailingSegments)
                : realAncestor;
        if (!isStrictlyInside(realCandidate, realBaseDir)) {
            throw new BadRequestException('SQLite path resolves outside the data directory.');
        }
    } catch (err) {
        if (err instanceof BadRequestException) throw err;
        if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
            throw err;
        }
    }

    return candidate;
}

const DEFAULT_DRIVERS: SetupDrivers = {
    async testPostgres(cfg) {
        const client = new PgClient({
            host: cfg.host,
            port: cfg.port,
            user: cfg.username,
            password: cfg.password,
            database: cfg.name,
            ...(cfg.ssl
                ? { ssl: { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' } }
                : {}),
            connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
            query_timeout: CONNECTION_TIMEOUT_MS,
            statement_timeout: CONNECTION_TIMEOUT_MS,
        });
        try {
            await withTimeout(
                client.connect(),
                CONNECTION_TIMEOUT_MS,
                `PostgreSQL connection timed out after ${CONNECTION_TIMEOUT_MS}ms`,
            );
            const res = await withTimeout(
                client.query<{ version?: string }>('SELECT version() AS version'),
                CONNECTION_TIMEOUT_MS,
                `PostgreSQL query timed out after ${CONNECTION_TIMEOUT_MS}ms`,
            );
            const rawVersion = res.rows[0]?.version;
            const version = typeof rawVersion === 'string' ? rawVersion.split(',')[0].trim() : undefined;
            return { version };
        } finally {
            await client.end().catch(() => undefined);
        }
    },

    async testSqlite(sqlitePath) {
        const resolvedPath = resolveSafeSqlitePath(sqlitePath);
        const isMemory = resolvedPath === ':memory:';
        if (!isMemory) {
            const parentDir = path.dirname(resolvedPath);
            fs.mkdirSync(parentDir, { recursive: true });
            fs.accessSync(parentDir, fs.constants.W_OK);
            if (fs.existsSync(resolvedPath)) {
                fs.accessSync(resolvedPath, fs.constants.W_OK);
            }
        }
        const db = new Database(resolvedPath, { timeout: CONNECTION_TIMEOUT_MS });
        try {
            const row = db.prepare('SELECT sqlite_version() AS version').get() as
                | { version?: string }
                | undefined;
            return {
                version: row?.version ? `SQLite ${row.version}` : 'SQLite',
                resolvedPath,
            };
        } finally {
            db.close();
        }
    },

    async testRedis(cfg) {
        const client = new Redis({
            host: cfg.host,
            port: cfg.port,
            password: cfg.password || undefined,
            db: cfg.db,
            lazyConnect: true,
            connectTimeout: CONNECTION_TIMEOUT_MS,
            maxRetriesPerRequest: 0,
            retryStrategy: () => null,
        });
        client.on('error', () => {
            // Prevent unhandled 'error' event crashes during probe
        });
        try {
            await withTimeout(
                (async () => {
                    await client.connect();
                    const pong = await client.ping();
                    if (pong !== 'PONG') {
                        throw new Error(`Unexpected Redis PING response: ${String(pong)}`);
                    }
                    const info = await client.info('server');
                    const match = info.match(/redis_version:([^\r\n]+)/);
                    return { version: match ? `Redis ${match[1].trim()}` : undefined };
                })(),
                CONNECTION_TIMEOUT_MS,
                `Redis connection timed out after ${CONNECTION_TIMEOUT_MS}ms`,
            );
            const info = await client.info('server').catch(() => '');
            const match = info.match(/redis_version:([^\r\n]+)/);
            return { version: match ? `Redis ${match[1].trim()}` : undefined };
        } finally {
            client.disconnect();
        }
    },

    async runPostgresMigrations(cfg) {
        const { DataSource } = await import('typeorm');
        const ds = new DataSource({
            type: 'postgres',
            host: cfg.host,
            port: cfg.port,
            username: cfg.username,
            password: cfg.password,
            database: cfg.name,
            ...(cfg.ssl
                ? { ssl: { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' } }
                : {}),
            entities: [],
            migrations: [path.join(__dirname, '..', 'database', 'migrations', '*{.ts,.js}')],
        });
        await ds.initialize();
        try {
            await ds.runMigrations();
        } finally {
            await ds.destroy().catch(() => undefined);
        }
    },

    async bootLiveAndExecuteSetup(dto, ctx) {
        const liveExpress = express();
        // Lazy require ensures TypeORM entities / isSqlite() are only evaluated AFTER DB_TYPE is set
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { AppModule } = require('../app.module') as typeof import('../app.module');
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { SystemService } = require('../system/services/system.service') as typeof import('../system/services/system.service');

        const liveApp = await NestFactory.create(AppModule, new ExpressAdapter(liveExpress));
        configureNestApp(liveApp, { enableSwagger: shouldEnableSwagger() });
        await liveApp.init();

        try {
            const result = await liveApp.get(SystemService).executeInitialSetup(dto, ctx);
            return {
                liveHandler: liveExpress,
                closeLiveApp: () => liveApp.close(),
                result,
            };
        } catch (err) {
            await liveApp.close().catch(() => undefined);
            throw err;
        }
    },
};

@Injectable()
export class SetupModeService {
    private readonly logger = new Logger(SetupModeService.name);
    private setupInProgress = false;
    private completed = false;
    private readonly drivers: SetupDrivers;

    constructor(
        @Optional()
        @Inject(SETUP_RUNTIME_BRIDGE)
        private readonly bridge?: SetupRuntimeBridge,
        @Optional()
        @Inject(SETUP_DRIVERS)
        driversOverride?: Partial<SetupDrivers>,
    ) {
        this.drivers = driversOverride ? { ...DEFAULT_DRIVERS, ...driversOverride } : DEFAULT_DRIVERS;
    }

    getSetupStatus(): SetupStatusResponseDto {
        const dataDir = resolveDataDir();
        const port = process.env.PORT ?? '8080';
        const defaultServerUrl =
            process.env.AG_PUBLIC_URL?.trim() ||
            process.env.APP_WEB_URL?.trim() ||
            process.env.CONSOLE_URL?.trim() ||
            `http://localhost:${port}`;

        return {
            isInitialized: false,
            requiresAdmin: true,
            appName: 'AngkorGate',
            logoUrl: null,
            logoSize: DEFAULT_LOGO_SIZE,
            sidebarLogoSize: DEFAULT_SIDEBAR_LOGO_SIZE,
            setupMode: true,
            kubernetes: detectKubernetesEnvironment(),
            defaults: {
                serverUrl: defaultServerUrl.replace(/\/+$/, ''),
                dbType: process.env.DB_TYPE === 'sqlite' ? 'sqlite' : 'postgres',
                sqlitePath:
                    process.env.DB_SQLITE_DATABASE?.trim() ||
                    path.join(dataDir, 'angkorgate.sqlite'),
                cacheProvider: process.env.REDIS_ENABLED === 'true' ? 'redis' : 'memory',
            },
        };
    }

    getDefaultBranding(): BrandingResponseDto {
        return {
            appName: 'AngkorGate',
            appDescription: 'Open-source Identity & Access Management (IAM)',
            logoUrl: null,
            logoSize: DEFAULT_LOGO_SIZE,
            sidebarLogoSize: DEFAULT_SIDEBAR_LOGO_SIZE,
            faviconUrl: null,
            organizationName: 'AngkorGate Team',
            supportEmail: null,
            footerText: '© 2026 AngkorGate Open Source',
            allowedDashboardRoles: ['ADMIN'],
            allowSelfRegistration: true,
            requireEmailVerificationOnRegister: true,
            defaultRegisterRoles: ['GUEST'],
            enableErpHrModules: false,
            sidebarGroupRoles: {},
            loginTemplate: DEFAULT_LOGIN_TEMPLATE,
            loginCustomization: null,
            uiTheme: DEFAULT_UI_THEME,
            uiFont: DEFAULT_UI_FONT,
            uiMonoFont: DEFAULT_UI_MONO_FONT,
            colorMode: DEFAULT_COLOR_MODE,
        };
    }

    getPublicAuthMethods(): {
        passkeyEnabled: boolean;
        magicLinkEnabled: boolean;
        emailOtpEnabled: boolean;
        smsOtpEnabled: boolean;
        registrationEnabled: boolean;
        emailVerificationRequired: boolean;
        app: null;
    } {
        return {
            passkeyEnabled: process.env.WEBAUTHN_ENABLED === 'true',
            magicLinkEnabled: process.env.PASSWORDLESS_MAGIC_LINK_ENABLED === 'true',
            emailOtpEnabled: process.env.PASSWORDLESS_EMAIL_OTP_ENABLED === 'true',
            smsOtpEnabled: process.env.PASSWORDLESS_SMS_OTP_ENABLED === 'true',
            registrationEnabled: true,
            emailVerificationRequired: true,
            app: null,
        };
    }

    async testKubernetesSecret(dto: SetupKubernetesSecretDto) {
        if (this.completed) {
            throw new ForbiddenException(
                'Kubernetes Secret inspection is only available during initial setup mode.',
            );
        }
        try {
            const { preview } = await resolveKubernetesSecret({
                ...dto,
                enabled: true,
            });
            return preview;
        } catch (err) {
            throw new BadRequestException(
                sanitizeConnectionError(err, [dto.bearerToken]),
            );
        }
    }

    async testConnection(dto: SetupConnectionTestDto): Promise<SetupConnectionTestResult> {
        if (this.completed) {
            throw new ForbiddenException(
                'Connection testing is only available during initial setup mode.',
            );
        }

        const startedAt = Date.now();
        let k8sEnv: Record<string, string> = {};
        if (dto.kubernetesSecret?.enabled) {
            try {
                const resolved = await resolveOptionalKubernetesSecretPayload(
                    dto.kubernetesSecret,
                );
                k8sEnv = resolved.mappedEnv;
            } catch (err) {
                return {
                    ok: false,
                    target: dto.target,
                    message: sanitizeConnectionError(err, [dto.kubernetesSecret.bearerToken]),
                    latencyMs: Date.now() - startedAt,
                };
            }
        }

        if (dto.target === 'database') {
            const db = dto.database;
            if (!db) {
                throw new BadRequestException('Database configuration is required.');
            }

            if (db.type === 'sqlite') {
                const sqlitePath =
                    db.sqlitePath?.trim() ||
                    k8sEnv.DB_SQLITE_DATABASE?.trim() ||
                    path.join(resolveDataDir(), 'angkorgate.sqlite');
                try {
                    const safeSqlitePath = resolveSafeSqlitePath(sqlitePath);
                    const info = await this.drivers.testSqlite(safeSqlitePath);
                    return {
                        ok: true,
                        target: 'database',
                        message: `SQLite storage ready (${info.resolvedPath}).`,
                        latencyMs: Date.now() - startedAt,
                        version: info.version,
                    };
                } catch (err) {
                    return {
                        ok: false,
                        target: 'database',
                        message: sanitizeConnectionError(err, []),
                        latencyMs: Date.now() - startedAt,
                    };
                }
            }

            const mergedDb = this.mergePostgresWithSecret(db, k8sEnv);
            const pgConfig = this.normalizePostgresConfig(mergedDb);
            try {
                const info = await this.drivers.testPostgres(pgConfig);
                return {
                    ok: true,
                    target: 'database',
                    message: `Connected to PostgreSQL at ${pgConfig.host}:${pgConfig.port}/${pgConfig.name}.`,
                    latencyMs: Date.now() - startedAt,
                    version: info.version,
                };
            } catch (err) {
                return {
                    ok: false,
                    target: 'database',
                    message: sanitizeConnectionError(err, [pgConfig.password]),
                    latencyMs: Date.now() - startedAt,
                };
            }
        }

        const redis = dto.redis;
        const mergedRedisHost = redis?.host?.trim() || k8sEnv.REDIS_HOST?.trim();
        if (!mergedRedisHost) {
            throw new BadRequestException('Redis host is required.');
        }

        const redisCfg = {
            host: mergedRedisHost,
            port: redis?.port ?? (k8sEnv.REDIS_PORT ? Number(k8sEnv.REDIS_PORT) : 6379),
            password: redis?.password || k8sEnv.REDIS_PASSWORD,
            db: redis?.db ?? (k8sEnv.REDIS_DB !== undefined ? Number(k8sEnv.REDIS_DB) : 0),
        };

        try {
            const info = await this.drivers.testRedis(redisCfg);
            return {
                ok: true,
                target: 'redis',
                message: `Connected to Redis at ${redisCfg.host}:${redisCfg.port}/${redisCfg.db}.`,
                latencyMs: Date.now() - startedAt,
                version: info.version,
            };
        } catch (err) {
            return {
                ok: false,
                target: 'redis',
                message: sanitizeConnectionError(err, [redisCfg.password]),
                latencyMs: Date.now() - startedAt,
            };
        }
    }

    async completeSetup(dto: InitialSetupDto, ctx: SetupExecutionContext = {}) {
        if (this.completed) {
            throw new ForbiddenException(
                'System setup has already been completed. This endpoint is permanently locked.',
            );
        }
        if (this.setupInProgress) {
            throw new ConflictException('Initial setup is already in progress. Please wait.');
        }

        this.setupInProgress = true;
        const envSnapshot = { ...process.env };

        try {
            let k8sMappedEnv: Record<string, string> = {};
            let k8sLinkedKeys: string[] = [];
            if (dto.kubernetesSecret?.enabled) {
                const resolved = await resolveOptionalKubernetesSecretPayload(
                    dto.kubernetesSecret,
                );
                k8sMappedEnv = resolved.mappedEnv;
                k8sLinkedKeys = resolved.preview?.mappedTargets || [];
            }

            const setupEnvInput = this.buildSetupEnvInput(dto, k8sMappedEnv, k8sLinkedKeys);

            // 1. Validate & test database connectivity
            if (setupEnvInput.database.type === 'postgres') {
                const pgConfig = this.normalizePostgresConfig(setupEnvInput.database);
                try {
                    await this.drivers.testPostgres(pgConfig);
                } catch (err) {
                    throw new BadRequestException(
                        `PostgreSQL connection failed: ${sanitizeConnectionError(err, [pgConfig.password])}`,
                    );
                }

                // 2. Run TypeORM migrations before booting AppModule
                this.logger.log(
                    `Running PostgreSQL migrations against ${pgConfig.host}:${pgConfig.port}/${pgConfig.name}...`,
                );
                await this.drivers.runPostgresMigrations(pgConfig);
            } else {
                const sqlitePath =
                    setupEnvInput.database.sqlitePath ||
                    path.join(resolveDataDir(), 'angkorgate.sqlite');
                try {
                    const safeSqlitePath = resolveSafeSqlitePath(sqlitePath);
                    setupEnvInput.database.sqlitePath = safeSqlitePath;
                    await this.drivers.testSqlite(safeSqlitePath);
                } catch (err) {
                    throw new BadRequestException(
                        `SQLite storage check failed: ${sanitizeConnectionError(err, [])}`,
                    );
                }
            }

            // 3. Test Redis connectivity if Redis is selected
            if (setupEnvInput.cache?.provider === 'redis') {
                const redisCfg = {
                    host: setupEnvInput.cache.host!,
                    port: setupEnvInput.cache.port ?? 6379,
                    password: setupEnvInput.cache.password,
                    db: setupEnvInput.cache.db ?? 0,
                };
                try {
                    await this.drivers.testRedis(redisCfg);
                } catch (err) {
                    throw new BadRequestException(
                        `Redis connection failed: ${sanitizeConnectionError(err, [redisCfg.password])}`,
                    );
                }
            }

            // 4. Apply K8s Secret, DB, Cache, and Server URL settings into process.env BEFORE importing AppModule
            if (dto.kubernetesSecret?.enabled) {
                applyResolvedKubernetesSecretToEnv(k8sMappedEnv, { overwrite: true });
            }
            applySetupEnvToProcessEnv(setupEnvInput, { overwrite: true });
            // Never seed dev users during Setup Mode; the real initial admin is created below.
            process.env.CREATE_DEV_ADMIN = 'false';

            // 5. Boot live Nest AppModule and execute SystemService.executeInitialSetup
            const liveBoot = await this.drivers.bootLiveAndExecuteSetup(dto, ctx);

            // 6. Atomically persist /data/config.json (0600, encrypted secrets),
            //    keeping DB/Redis passwords out of config.json when sourced from a K8s Secret.
            const configToPersist: SetupEnvInput = {
                ...setupEnvInput,
                database:
                    setupEnvInput.database.type === 'postgres' &&
                    !dto.database?.password &&
                    k8sMappedEnv.DB_PASSWORD
                        ? { ...setupEnvInput.database, password: undefined }
                        : setupEnvInput.database,
                cache:
                    setupEnvInput.cache?.provider === 'redis' &&
                    !dto.cache?.password &&
                    k8sMappedEnv.REDIS_PASSWORD
                        ? { ...setupEnvInput.cache, password: undefined }
                        : setupEnvInput.cache,
            };
            try {
                saveRuntimeConfigFile(configToPersist);
            } catch (err) {
                await liveBoot.closeLiveApp().catch(() => undefined);
                throw err;
            }

            // 7. Mark completed, hot-swap HTTP handler, and close SetupAppModule asynchronously
            this.completed = true;
            this.bridge?.switchToLive(liveBoot.liveHandler);

            if (this.bridge) {
                setImmediate(() => {
                    void this.bridge!.closeSetupApp().catch((err) => {
                        this.logger.warn(
                            `Failed to close SetupAppModule cleanly: ${(err as Error).message}`,
                        );
                    });
                });
            }

            this.logger.log('Initial setup completed; Core transitioned to Live Mode.');
            return liveBoot.result;
        } catch (err) {
            // Restore process.env on any failure before config.json is committed
            if (!this.completed) {
                this.restoreProcessEnv(envSnapshot);
            }
            throw err;
        } finally {
            this.setupInProgress = false;
        }
    }

    private mergePostgresWithSecret(
        db: {
            host?: string;
            port?: number;
            username?: string;
            password?: string;
            name?: string;
            ssl?: boolean;
        },
        k8sEnv: Record<string, string>,
    ) {
        let urlParsed:
            | {
                  host?: string;
                  port?: number;
                  username?: string;
                  password?: string;
                  name?: string;
                  ssl?: boolean;
              }
            | undefined;
        if (k8sEnv.DATABASE_URL) {
            try {
                const u = new URL(k8sEnv.DATABASE_URL);
                urlParsed = {
                    host: u.hostname || undefined,
                    port: u.port ? Number(u.port) : undefined,
                    username: u.username ? decodeURIComponent(u.username) : undefined,
                    password: u.password ? decodeURIComponent(u.password) : undefined,
                    name: u.pathname ? u.pathname.replace(/^\//, '') : undefined,
                    ssl: u.searchParams.get('sslmode') === 'require',
                };
            } catch {
                urlParsed = undefined;
            }
        }
        return {
            host: db.host?.trim() || k8sEnv.DB_HOST?.trim() || urlParsed?.host,
            port:
                db.port ??
                (k8sEnv.DB_PORT ? Number(k8sEnv.DB_PORT) : urlParsed?.port ?? 5432),
            username:
                db.username?.trim() || k8sEnv.DB_USERNAME?.trim() || urlParsed?.username,
            password: db.password || k8sEnv.DB_PASSWORD || urlParsed?.password,
            name:
                db.name?.trim() ||
                k8sEnv.DB_DATABASE?.trim() ||
                k8sEnv.DB_NAME?.trim() ||
                urlParsed?.name,
            ssl:
                db.ssl ??
                (k8sEnv.DB_SSL !== undefined
                    ? k8sEnv.DB_SSL.trim().toLowerCase() === 'true'
                    : Boolean(urlParsed?.ssl)),
        };
    }

    private normalizePostgresConfig(db: {
        host?: string;
        port?: number;
        username?: string;
        password?: string;
        name?: string;
        ssl?: boolean;
    }): SetupPostgresConfig {
        const host = db.host?.trim();
        const username = db.username?.trim();
        const name = db.name?.trim();
        if (!host || !username || !name) {
            throw new BadRequestException(
                'PostgreSQL host, username, and database name are required.',
            );
        }
        return {
            host,
            port: db.port ?? 5432,
            username,
            password: db.password,
            name,
            ssl: Boolean(db.ssl),
        };
    }

    private buildSetupEnvInput(
        dto: InitialSetupDto,
        k8sEnv: Record<string, string> = {},
        k8sLinkedKeys: string[] = [],
    ): SetupEnvInput {
        let normalizedServerUrl: string | undefined;
        if (dto.serverUrl?.trim()) {
            try {
                normalizedServerUrl = normalizeServerUrl(dto.serverUrl);
            } catch (err) {
                throw new BadRequestException((err as Error).message);
            }
        }

        const database: SetupEnvInput['database'] = dto.database
            ? dto.database.type === 'sqlite'
                ? {
                      type: 'sqlite',
                      sqlitePath:
                          dto.database.sqlitePath?.trim() ||
                          k8sEnv.DB_SQLITE_DATABASE?.trim() ||
                          path.join(resolveDataDir(), 'angkorgate.sqlite'),
                  }
                : {
                      type: 'postgres',
                      ...this.mergePostgresWithSecret(dto.database, k8sEnv),
                  }
            : {
                  type: 'sqlite',
                  sqlitePath:
                      k8sEnv.DB_SQLITE_DATABASE?.trim() ||
                      process.env.DB_SQLITE_DATABASE?.trim() ||
                      path.join(resolveDataDir(), 'angkorgate.sqlite'),
              };

        let cache: SetupEnvInput['cache'];
        if (dto.cache) {
            if (dto.cache.provider === 'redis') {
                const redisHost = dto.cache.host?.trim() || k8sEnv.REDIS_HOST?.trim();
                if (!redisHost) {
                    throw new BadRequestException('Redis host is required when Redis cache is selected.');
                }
                cache = {
                    provider: 'redis',
                    host: redisHost,
                    port:
                        dto.cache.port ??
                        (k8sEnv.REDIS_PORT ? Number(k8sEnv.REDIS_PORT) : 6379),
                    password: dto.cache.password || k8sEnv.REDIS_PASSWORD,
                    db:
                        dto.cache.db ??
                        (k8sEnv.REDIS_DB !== undefined ? Number(k8sEnv.REDIS_DB) : 0),
                    keyPrefix:
                        dto.cache.keyPrefix?.trim() ||
                        k8sEnv.REDIS_KEY_PREFIX?.trim() ||
                        'angkorgate:',
                };
            } else {
                cache = { provider: 'memory' };
            }
        }

        return {
            serverUrl: normalizedServerUrl,
            ...(dto.kubernetesSecret?.enabled
                ? {
                      kubernetesSecret: {
                          ...dto.kubernetesSecret,
                          lastSyncedAt: new Date().toISOString(),
                          linkedKeys: k8sLinkedKeys,
                      },
                  }
                : {}),
            database,
            cache,
        };
    }

    private restoreProcessEnv(snapshot: NodeJS.ProcessEnv): void {
        for (const key of Object.keys(process.env)) {
            if (!(key in snapshot)) {
                delete process.env[key];
            }
        }
        for (const [key, value] of Object.entries(snapshot)) {
            if (value === undefined) {
                delete process.env[key];
            } else {
                process.env[key] = value;
            }
        }
    }
}
