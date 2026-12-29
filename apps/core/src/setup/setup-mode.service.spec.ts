import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
} from '@nestjs/common';
import * as fs from 'fs';
import * as http from 'http';
import * as os from 'os';
import * as path from 'path';
import { resolveKubernetesSecret } from '../bootstrap/k8s-secret-resolver';
import {
    applyServerUrlToEnv,
    ensureProductionSecrets,
    getConfigFilePath,
    getSecretsFilePath,
    hydrateRuntimeConfigWithKubernetesSecret,
    isSetupModeRequired,
    loadRuntimeEnv,
    readPersistedRuntimeConfig,
    resolveDataDir,
    saveRuntimeConfigFile,
} from '../bootstrap/runtime-env';
import { SetupAppModule } from './setup-app.module';
import { SetupController } from './setup.controller';
import { SetupModeService, type SetupDrivers, type SetupRuntimeBridge } from './setup-mode.service';
import { SystemController } from '../system/controllers/system.controller';

describe('runtime-env and SetupModeService', () => {
    const savedEnv = { ...process.env };
    let tempDir: string;

    const restoreEnv = () => {
        for (const key of Object.keys(process.env)) {
            if (!(key in savedEnv)) {
                delete process.env[key];
            }
        }
        for (const [key, value] of Object.entries(savedEnv)) {
            if (value === undefined) {
                delete process.env[key];
            } else {
                process.env[key] = value;
            }
        }
    };

    beforeEach(() => {
        restoreEnv();
        tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'angkorgate-setup-test-'));
        process.env.AG_DATA_DIR = tempDir;
        process.env.MFA_ENCRYPTION_KEY =
            '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    });

    afterEach(() => {
        restoreEnv();
        fs.rmSync(tempDir, { recursive: true, force: true });
    });

    describe('resolveDataDir & isSetupModeRequired', () => {
        it('resolves AG_DATA_DIR when set', () => {
            expect(resolveDataDir()).toBe(path.resolve(tempDir));
        });

        it('returns false when NODE_ENV is not production', () => {
            process.env.NODE_ENV = 'development';
            expect(isSetupModeRequired(tempDir)).toBe(false);
        });

        it('returns true in production with no config.json and no explicit DB env', () => {
            process.env.NODE_ENV = 'production';
            delete process.env.DB_HOST;
            delete process.env.DB_SQLITE_DATABASE;
            delete process.env.AG_SETUP_MODE;
            expect(isSetupModeRequired(tempDir)).toBe(true);
        });

        it('returns false when AG_SETUP_MODE=false', () => {
            process.env.NODE_ENV = 'production';
            process.env.AG_SETUP_MODE = 'false';
            expect(isSetupModeRequired(tempDir)).toBe(false);
        });

        it('returns false when DB_HOST is set in production', () => {
            process.env.NODE_ENV = 'production';
            process.env.DB_HOST = 'angkorgate-db';
            expect(isSetupModeRequired(tempDir)).toBe(false);
        });

        it('returns false when DB_TYPE=sqlite and DB_SQLITE_DATABASE are set in production', () => {
            process.env.NODE_ENV = 'production';
            process.env.DB_TYPE = 'sqlite';
            process.env.DB_SQLITE_DATABASE = '/data/angkorgate.sqlite';
            expect(isSetupModeRequired(tempDir)).toBe(false);
        });

        it('returns false when config.json already exists', () => {
            process.env.NODE_ENV = 'production';
            fs.writeFileSync(getConfigFilePath(tempDir), '{"version":1}', 'utf8');
            expect(isSetupModeRequired(tempDir)).toBe(false);
        });
    });

    describe('persistence, encryption, and COOKIE_SECURE derivation', () => {
        it('persists config.json with 0600 permissions, encrypted secrets, and restores env on loadRuntimeEnv', () => {
            saveRuntimeConfigFile(
                {
                    serverUrl: 'https://auth.example.com/',
                    database: {
                        type: 'postgres',
                        host: 'angkorgate-db',
                        port: 5432,
                        username: 'angkorgate',
                        password: 'super-secret-db-password',
                        name: 'angkorgate',
                        ssl: true,
                    },
                    cache: {
                        provider: 'redis',
                        host: 'angkorgate-redis',
                        port: 6379,
                        password: 'super-secret-redis-password',
                        db: 2,
                        keyPrefix: 'ag:',
                    },
                },
                tempDir,
            );

            const configPath = getConfigFilePath(tempDir);
            const raw = fs.readFileSync(configPath, 'utf8');
            expect(raw).not.toContain('super-secret-db-password');
            expect(raw).not.toContain('super-secret-redis-password');

            const mode = fs.statSync(configPath).mode & 0o777;
            expect(mode).toBe(0o600);

            // Simulate container restart with entrypoint defaults
            process.env.REDIS_ENABLED = 'false';
            process.env.COOKIE_SECURE = 'false';
            process.env.AG_COOKIE_SECURE_AUTO = 'true';
            delete process.env.DB_HOST;
            delete process.env.DB_PASSWORD;
            delete process.env.REDIS_HOST;
            delete process.env.REDIS_PASSWORD;
            delete process.env.AG_PUBLIC_URL;

            const loaded = loadRuntimeEnv(tempDir);
            expect(loaded?.database.type).toBe('postgres');
            expect(process.env.DB_TYPE).toBe('postgres');
            expect(process.env.DB_HOST).toBe('angkorgate-db');
            expect(process.env.DB_PASSWORD).toBe('super-secret-db-password');
            expect(process.env.DB_SSL).toBe('true');
            expect(process.env.REDIS_ENABLED).toBe('true');
            expect(process.env.REDIS_HOST).toBe('angkorgate-redis');
            expect(process.env.REDIS_PASSWORD).toBe('super-secret-redis-password');
            expect(process.env.REDIS_DB).toBe('2');
            expect(process.env.REDIS_KEY_PREFIX).toBe('ag:');
            expect(process.env.OIDC_ISSUER).toBe('https://auth.example.com/oidc');
            expect(process.env.APP_WEB_URL).toBe('https://auth.example.com');
            expect(process.env.CONSOLE_URL).toBe('https://auth.example.com');
            expect(process.env.PUBLIC_CORE_URL).toBe('https://auth.example.com');
            expect(process.env.AG_PUBLIC_URL).toBe('https://auth.example.com');
            expect(process.env.WEBAUTHN_RP_ID).toBe('auth.example.com');
            expect(process.env.COOKIE_SECURE).toBe('true');
        });

        it('preserves explicit COOKIE_SECURE when AG_COOKIE_SECURE_AUTO is not true', () => {
            process.env.COOKIE_SECURE = 'false';
            delete process.env.AG_COOKIE_SECURE_AUTO;
            applyServerUrlToEnv('https://auth.example.com');
            expect(process.env.COOKIE_SECURE).toBe('false');
        });

        it('loads .angkorgate-secrets.env without overwriting existing process.env secrets', () => {
            fs.writeFileSync(
                getSecretsFilePath(tempDir),
                'JWT_ACCESS_SECRET=from-file\nJWT_REFRESH_SECRET=refresh-from-file\n',
                'utf8',
            );
            process.env.JWT_ACCESS_SECRET = 'explicit-override';
            delete process.env.JWT_REFRESH_SECRET;

            loadRuntimeEnv(tempDir);

            expect(process.env.JWT_ACCESS_SECRET).toBe('explicit-override');
            expect(process.env.JWT_REFRESH_SECRET).toBe('refresh-from-file');
        });

        it('ensureProductionSecrets generates and persists missing secrets in production', () => {
            process.env.NODE_ENV = 'production';
            delete process.env.JWT_ACCESS_SECRET;
            delete process.env.JWT_REFRESH_SECRET;
            delete process.env.MFA_ENCRYPTION_KEY;

            ensureProductionSecrets(tempDir);

            expect(process.env.JWT_ACCESS_SECRET).toMatch(/^[0-9a-f]{64}$/);
            expect(process.env.JWT_REFRESH_SECRET).toMatch(/^[0-9a-f]{64}$/);
            expect(process.env.MFA_ENCRYPTION_KEY).toMatch(/^[0-9a-f]{64}$/);
            expect(fs.existsSync(getSecretsFilePath(tempDir))).toBe(true);
        });
    });

    describe('SetupModeService', () => {
        it('SetupAppModule does not statically import AppModule or TypeORM entities', () => {
            expect(SetupAppModule).toBeDefined();
            const imports = Reflect.getMetadata('imports', SetupAppModule) ?? [];
            expect(imports).toHaveLength(0);
        });

        it('returns setupMode: true and defaults from getSetupStatus', () => {
            const service = new SetupModeService();
            const status = service.getSetupStatus();
            expect(status.isInitialized).toBe(false);
            expect(status.requiresAdmin).toBe(true);
            expect(status.setupMode).toBe(true);
            expect(status.logoSize).toBeNull();
            expect(status.sidebarLogoSize).toBeNull();
            expect(status.defaults?.sqlitePath).toBe(path.join(tempDir, 'angkorgate.sqlite'));
        });

        it('returns minimal as default loginTemplate, null loginCustomization, and null logoSize in getDefaultBranding', () => {
            const service = new SetupModeService();
            const branding = service.getDefaultBranding();
            expect(branding.appName).toBe('AngkorGate');
            expect(branding.logoSize).toBeNull();
            expect(branding.sidebarLogoSize).toBeNull();
            expect(branding.loginTemplate).toBe('minimal');
            expect(branding.loginCustomization).toBeNull();
            expect(branding.uiTheme).toBe('entra-slate');
            expect(branding.uiFont).toBe('google-sans');
            expect(branding.uiMonoFont).toBe('jetbrains-mono');
            expect(branding.colorMode).toBe('dark');
        });

        it('tests a real SQLite path and creates parent directories', async () => {
            const service = new SetupModeService();
            const sqliteFile = path.join(tempDir, 'nested', 'db.sqlite');
            const res = await service.testConnection({
                target: 'database',
                database: { type: 'sqlite', sqlitePath: sqliteFile },
            });

            expect(res.ok).toBe(true);
            expect(res.target).toBe('database');
            expect(res.version).toMatch(/^SQLite /);
            expect(fs.existsSync(sqliteFile)).toBe(true);
        });

        it('blocks SQLite path traversal, outside absolute paths, and symlink escapes', async () => {
            const service = new SetupModeService();

            const travRes = await service.testConnection({
                target: 'database',
                database: { type: 'sqlite', sqlitePath: '../../escape.sqlite' },
            });
            expect(travRes.ok).toBe(false);
            expect(travRes.message).toMatch(/inside the data directory/i);

            const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), 'angkorgate-outside-'));
            try {
                const absRes = await service.testConnection({
                    target: 'database',
                    database: { type: 'sqlite', sqlitePath: path.join(outsideDir, 'evil.sqlite') },
                });
                expect(absRes.ok).toBe(false);
                expect(absRes.message).toMatch(/inside the data directory/i);

                const symlinkPath = path.join(tempDir, 'escape-link');
                fs.symlinkSync(outsideDir, symlinkPath);
                const symRes = await service.testConnection({
                    target: 'database',
                    database: { type: 'sqlite', sqlitePath: path.join(symlinkPath, 'sym.sqlite') },
                });
                expect(symRes.ok).toBe(false);
                expect(symRes.message).toMatch(/inside the data directory/i);
                expect(fs.existsSync(path.join(outsideDir, 'sym.sqlite'))).toBe(false);

                // Dangling file symlink pointing outside dataDir (target does not exist yet)
                const danglingTarget = path.join(outsideDir, 'nonexistent-created.sqlite');
                const danglingLink = path.join(tempDir, 'link-dangling.sqlite');
                fs.symlinkSync(danglingTarget, danglingLink);
                const danglingRes = await service.testConnection({
                    target: 'database',
                    database: { type: 'sqlite', sqlitePath: danglingLink },
                });
                expect(danglingRes.ok).toBe(false);
                expect(danglingRes.message).toMatch(/inside the data directory/i);
                expect(fs.existsSync(danglingTarget)).toBe(false);

                // Reject dataDir itself (rawPath = ".")
                const dotRes = await service.testConnection({
                    target: 'database',
                    database: { type: 'sqlite', sqlitePath: '.' },
                });
                expect(dotRes.ok).toBe(false);
                expect(dotRes.message).toMatch(/inside the data directory/i);
            } finally {
                fs.rmSync(outsideDir, { recursive: true, force: true });
            }
        });

        it('tests PostgreSQL and Redis and masks passwords if connection fails', async () => {
            const drivers: Partial<SetupDrivers> = {
                testPostgres: jest
                    .fn()
                    .mockRejectedValue(new Error('auth failed for password pg-secret-xyz')),
                testRedis: jest.fn().mockResolvedValue({ version: 'Redis 7.2.4' }),
            };
            const service = new SetupModeService(undefined, drivers);

            const pgRes = await service.testConnection({
                target: 'database',
                database: {
                    type: 'postgres',
                    host: 'angkorgate-db',
                    port: 5432,
                    username: 'angkorgate',
                    password: 'pg-secret-xyz',
                    name: 'angkorgate',
                },
            });
            expect(pgRes.ok).toBe(false);
            expect(pgRes.message).not.toContain('pg-secret-xyz');
            expect(pgRes.message).toContain('***');

            const redisRes = await service.testConnection({
                target: 'redis',
                redis: { host: 'angkorgate-redis', port: 6379, db: 0 },
            });
            expect(redisRes.ok).toBe(true);
            expect(redisRes.version).toBe('Redis 7.2.4');
        });

        it('validates missing host on testConnection', async () => {
            const service = new SetupModeService();
            await expect(
                service.testConnection({
                    target: 'database',
                    database: { type: 'postgres', host: '' },
                }),
            ).rejects.toThrow(BadRequestException);

            await expect(
                service.testConnection({
                    target: 'redis',
                    redis: { host: '' },
                }),
            ).rejects.toThrow(BadRequestException);
        });

        it('executes full PostgreSQL + Redis setup, runs migrations, persists config.json, and swaps handler', async () => {
            const switchToLive = jest.fn();
            const closeSetupApp = jest.fn().mockResolvedValue(undefined);
            const bridge: SetupRuntimeBridge = { switchToLive, closeSetupApp };

            const liveHandler = jest.fn();
            const closeLiveApp = jest.fn().mockResolvedValue(undefined);
            const fakeSetupResult = {
                success: true,
                message: 'AngkorGate initial setup completed successfully.',
                user: { id: 'u-1', email: 'admin@example.com', roles: ['ADMIN'] },
                tokens: { accessToken: 'acc', refreshToken: 'ref' },
                branding: {
                    appName: 'Acme IAM',
                    logoSize: null,
                    sidebarLogoSize: null,
                    allowedDashboardRoles: ['ADMIN'],
                    enableErpHrModules: true,
                    sidebarGroupRoles: {},
                    loginTemplate: 'minimal',
                    loginCustomization: null,
                },
            };

            const drivers: Partial<SetupDrivers> = {
                testPostgres: jest.fn().mockResolvedValue({ version: 'PostgreSQL 16.2' }),
                runPostgresMigrations: jest.fn().mockResolvedValue(undefined),
                testRedis: jest.fn().mockResolvedValue({ version: 'Redis 7.2.4' }),
                bootLiveAndExecuteSetup: jest.fn().mockImplementation(async () => {
                    // Verify DB_TYPE and URL env were applied BEFORE AppModule boots
                    expect(process.env.DB_TYPE).toBe('postgres');
                    expect(process.env.DB_HOST).toBe('angkorgate-db');
                    expect(process.env.REDIS_ENABLED).toBe('true');
                    expect(process.env.OIDC_ISSUER).toBe('https://auth.acme.test/oidc');
                    return { liveHandler, closeLiveApp, result: fakeSetupResult };
                }),
            };

            const service = new SetupModeService(bridge, drivers);
            const res = await service.completeSetup({
                adminEmail: 'admin@example.com',
                adminPassword: 'Password123!',
                appName: 'Acme IAM',
                serverUrl: 'https://auth.acme.test',
                database: {
                    type: 'postgres',
                    host: 'angkorgate-db',
                    port: 5432,
                    username: 'angkorgate',
                    password: 'db-password',
                    name: 'angkorgate',
                    ssl: false,
                },
                cache: {
                    provider: 'redis',
                    host: 'angkorgate-redis',
                    port: 6379,
                    password: 'redis-password',
                    db: 1,
                    keyPrefix: 'acme:',
                },
            });

            expect(res).toEqual(fakeSetupResult);
            expect(drivers.runPostgresMigrations).toHaveBeenCalledTimes(1);
            expect(switchToLive).toHaveBeenCalledWith(liveHandler);
            expect(fs.existsSync(getConfigFilePath(tempDir))).toBe(true);

            // Subsequent calls are permanently locked
            await expect(
                service.testConnection({
                    target: 'database',
                    database: { type: 'sqlite' },
                }),
            ).rejects.toThrow(ForbiddenException);
            await expect(
                service.completeSetup({
                    adminEmail: 'admin@example.com',
                    adminPassword: 'Password123!',
                    appName: 'Acme IAM',
                }),
            ).rejects.toThrow(ForbiddenException);
        });

        it('enforces concurrency mutex and rolls back env if live setup fails', async () => {
            const switchToLive = jest.fn();
            const bridge: SetupRuntimeBridge = {
                switchToLive,
                closeSetupApp: jest.fn().mockResolvedValue(undefined),
            };

            let releasePending!: () => void;
            const pendingGate = new Promise<void>((resolve) => {
                releasePending = resolve;
            });

            const drivers: Partial<SetupDrivers> = {
                testSqlite: jest.fn().mockResolvedValue({
                    version: 'SQLite 3.45.0',
                    resolvedPath: path.join(tempDir, 'angkorgate.sqlite'),
                }),
                bootLiveAndExecuteSetup: jest.fn().mockImplementation(async () => {
                    await pendingGate;
                    throw new Error('Admin already exists');
                }),
            };

            const service = new SetupModeService(bridge, drivers);

            const firstCall = service.completeSetup({
                adminEmail: 'admin@example.com',
                adminPassword: 'Password123!',
                appName: 'AngkorGate',
                database: { type: 'sqlite', sqlitePath: path.join(tempDir, 'angkorgate.sqlite') },
            });

            // Wait a microtask so firstCall enters bootLiveAndExecuteSetup
            await new Promise((r) => setImmediate(r));

            await expect(
                service.completeSetup({
                    adminEmail: 'admin@example.com',
                    adminPassword: 'Password123!',
                    appName: 'AngkorGate',
                }),
            ).rejects.toThrow(ConflictException);

            releasePending();
            await expect(firstCall).rejects.toThrow('Admin already exists');

            // config.json must NOT be written and switchToLive must NOT be called
            expect(fs.existsSync(getConfigFilePath(tempDir))).toBe(false);
            expect(switchToLive).not.toHaveBeenCalled();
            expect(process.env.DB_SQLITE_DATABASE).toBeUndefined();
        });

        it('locks POST /system/setup/test-connection in live SystemController', async () => {
            const controller = new SystemController(
                {} as never,
                {} as never,
                {} as never,
                {} as never,
                {} as never,
                {} as never,
            );
            await expect(controller.testSetupConnection()).rejects.toThrow(ForbiddenException);
        });

        it('normalizes multi-hop x-forwarded-for IPs in SetupController and SystemController for Postgres INET columns', async () => {
            const completeSetup = jest.fn().mockResolvedValue({ success: true });
            const setupController = new SetupController({ completeSetup } as never);
            const executeInitialSetup = jest.fn().mockResolvedValue({ success: true });
            const systemController = new SystemController(
                { executeInitialSetup } as never,
                {} as never,
                {} as never,
                {} as never,
                {} as never,
                {} as never,
            );

            const req = {
                headers: {
                    'x-forwarded-for': '203.0.113.50, 172.18.0.1',
                    'user-agent': 'jest-proxy-test',
                },
                socket: { remoteAddress: '::ffff:127.0.0.1' },
            } as never;

            await setupController.executeSetup({} as never, req);
            expect(completeSetup).toHaveBeenCalledWith(
                {},
                { ip: '203.0.113.50', userAgent: 'jest-proxy-test' },
            );

            await systemController.executeSetup({} as never, req);
            expect(executeInitialSetup).toHaveBeenCalledWith(
                {},
                { ip: '203.0.113.50', userAgent: 'jest-proxy-test' },
            );
        });

        it('links a Kubernetes Secret during Setup Mode without leaking raw secrets and rehydrates on boot', async () => {
            const k8sServer = http.createServer((req, res) => {
                if (
                    req.url === '/api/v1/namespaces/angkorgate-uat/secrets/angkorgate-uat-secrets' &&
                    req.headers.authorization === 'Bearer ag-sa-token'
                ) {
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(
                        JSON.stringify({
                            kind: 'Secret',
                            data: {
                                DB_PASSWORD: Buffer.from('k8s_pg_secret_pw').toString('base64'),
                                REDIS_PASSWORD: Buffer.from('k8s_redis_secret_pw').toString('base64'),
                                JWT_ACCESS_SECRET: Buffer.from('k8s_jwt_access_secret_value').toString('base64'),
                            },
                        }),
                    );
                    return;
                }
                res.writeHead(403, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ message: 'Forbidden' }));
            });

            await new Promise<void>((resolve) =>
                k8sServer.listen(0, '127.0.0.1', () => resolve()),
            );
            const addr = k8sServer.address() as { port: number };
            const apiUrl = `http://127.0.0.1:${addr.port}`;

            try {
                process.env.AG_DATA_DIR = tempDir;
                process.env.MFA_ENCRYPTION_KEY = 'b'.repeat(64);
                const liveBootMock = jest.fn(async () => ({
                    liveHandler: (() => undefined) as never,
                    closeLiveApp: async () => undefined,
                    result: {
                        success: true,
                        message: 'Setup completed',
                        user: { id: 'admin-1', email: 'admin@angkorgate.local', roles: ['SUPER_ADMIN'] },
                        tokens: { accessToken: 'tok' },
                        branding: { appName: 'AngkorGate' } as never,
                    },
                }));
                const testPostgresMock = jest.fn(async () => ({ version: 'PostgreSQL 16.4' }));
                const runMigrationsMock = jest.fn(async () => undefined);
                const svc = new SetupModeService(undefined, {
                    testPostgres: testPostgresMock,
                    runPostgresMigrations: runMigrationsMock,
                    testRedis: jest.fn(async () => ({ version: '7.2.4' })),
                    bootLiveAndExecuteSetup: liveBootMock,
                });

                const preview = await svc.testKubernetesSecret({
                    enabled: true,
                    source: 'k8s_api',
                    secretName: 'angkorgate-uat-secrets',
                    namespace: 'angkorgate-uat',
                    apiServerUrl: apiUrl,
                    bearerToken: 'ag-sa-token',
                });

                expect(preview.ok).toBe(true);
                expect(preview.safeSuggestedConfig.database.hasPassword).toBe(true);
                expect(preview.safeSuggestedConfig.cache.hasPassword).toBe(true);
                const serialized = JSON.stringify(preview);
                expect(serialized).not.toContain('k8s_pg_secret_pw');
                expect(serialized).not.toContain('k8s_redis_secret_pw');
                expect(serialized).not.toContain('k8s_jwt_access_secret_value');

                await svc.completeSetup({
                    adminEmail: 'admin@angkorgate.local',
                    adminPassword: 'StrongPassword123!',
                    appName: 'AngkorGate',
                    database: {
                        type: 'postgres',
                        host: 'postgres',
                        port: 5432,
                        username: 'angkorgate',
                        name: 'angkorgate',
                    },
                    cache: {
                        provider: 'redis',
                        host: 'redis',
                        port: 6379,
                    },
                    kubernetesSecret: {
                        enabled: true,
                        source: 'k8s_api',
                        secretName: 'angkorgate-uat-secrets',
                        namespace: 'angkorgate-uat',
                        apiServerUrl: apiUrl,
                        bearerToken: 'ag-sa-token',
                    },
                });

                expect(testPostgresMock).toHaveBeenCalledWith(
                    expect.objectContaining({ password: 'k8s_pg_secret_pw' }),
                );

                const persistedRaw = fs.readFileSync(getConfigFilePath(tempDir), 'utf8');
                expect(persistedRaw).not.toContain('ag-sa-token');
                expect(persistedRaw).not.toContain('k8s_pg_secret_pw');
                expect(readPersistedRuntimeConfig(tempDir)?.kubernetesSecret?.secretName).toBe(
                    'angkorgate-uat-secrets',
                );

                delete process.env.DB_PASSWORD;
                delete process.env.JWT_ACCESS_SECRET;
                const syncResult = await hydrateRuntimeConfigWithKubernetesSecret(tempDir);
                expect(syncResult.synced).toBe(true);
                expect(process.env.DB_PASSWORD).toBe('k8s_pg_secret_pw');
                expect(process.env.JWT_ACCESS_SECRET).toBe('k8s_jwt_access_secret_value');

                const mountDir = path.join(tempDir, 'k8s-mounted');
                fs.mkdirSync(path.join(mountDir, '..data'), { recursive: true });
                fs.writeFileSync(path.join(mountDir, 'REDIS_PASSWORD'), 'mounted_redis_999\n');
                const mounted = await resolveKubernetesSecret({
                    enabled: true,
                    source: 'mounted_dir',
                    mountPath: mountDir,
                });
                expect(mounted.mappedEnv.REDIS_PASSWORD).toBe('mounted_redis_999');
            } finally {
                await new Promise<void>((resolve) => k8sServer.close(() => resolve()));
            }
        });
    });
});
