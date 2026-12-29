import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { json, urlencoded } from 'express';

export interface ConfigureAppOptions {
    enableSwagger?: boolean;
}

export function shouldEnableSwagger(env: NodeJS.ProcessEnv = process.env): boolean {
    return env.NODE_ENV !== 'production' || env.ENABLE_SWAGGER === 'true';
}

const CORS_LOGGER = new Logger('CORS');

const SINGLE_ORIGIN_ENV_KEYS = [
    'AG_PUBLIC_URL',
    'PUBLIC_CORE_URL',
    'APP_WEB_URL',
    'CONSOLE_URL',
    'SIGNIN_URL',
    'PROFILE_URL',
] as const;

const CORS_ALLOWED_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];
const CORS_ALLOWED_HEADERS = [
    'Content-Type',
    'Authorization',
    'x-api-key',
    'X-Tenant-Id',
    'X-Tenant-Slug',
    'X-App-Code',
    'X-Requested-With',
    'Accept',
    'Origin',
];

function normalizeOriginEntry(raw: string): string | null {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (trimmed === '*') return '*';

    try {
        const parsed = new URL(trimmed);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            return null;
        }
        return parsed.origin;
    } catch {
        return null;
    }
}

export function buildAllowedCorsOrigins(env: NodeJS.ProcessEnv = process.env): {
    origins: Set<string>;
    hasWildcard: boolean;
} {
    const origins = new Set<string>();
    let hasWildcard = false;

    const addEntry = (raw: string | undefined, allowWildcard: boolean) => {
        if (!raw) return;
        const normalized = normalizeOriginEntry(raw);
        if (!normalized) return;
        if (normalized === '*') {
            if (allowWildcard) {
                hasWildcard = true;
            }
            return;
        }
        origins.add(normalized);
    };

    const rawCorsOrigins = env.CORS_ORIGINS?.trim();
    if (rawCorsOrigins) {
        for (const entry of rawCorsOrigins.split(',')) {
            addEntry(entry, true);
        }
    }

    for (const key of SINGLE_ORIGIN_ENV_KEYS) {
        addEntry(env[key], false);
    }

    const webauthnOrigins = env.WEBAUTHN_ORIGINS?.trim();
    if (webauthnOrigins) {
        for (const entry of webauthnOrigins.split(',')) {
            addEntry(entry, false);
        }
    }

    return { origins, hasWildcard };
}

function isStrictOriginMatch(origin: string, allowlist: Set<string>): boolean {
    if (!origin || origin !== origin.trim()) {
        return false;
    }

    try {
        const parsed = new URL(origin);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
            return false;
        }
        if (parsed.username || parsed.password || parsed.search || parsed.hash) {
            return false;
        }
        // Require exact lowercase canonical origin (rejects paths, trailing slashes, uppercase, userinfo, whitespace)
        if (origin !== parsed.origin) {
            return false;
        }
        return allowlist.has(origin);
    } catch {
        return false;
    }
}

export function resolveCorsOptions(env: NodeJS.ProcessEnv = process.env): CorsOptions {
    const isProd = env.NODE_ENV === 'production';
    const hasExplicitCorsEnv = Boolean(env.CORS_ORIGINS?.trim());

    if (!isProd && !hasExplicitCorsEnv) {
        return {
            origin: true,
            credentials: true,
            methods: CORS_ALLOWED_METHODS,
            allowedHeaders: CORS_ALLOWED_HEADERS,
        };
    }

    const { origins, hasWildcard } = buildAllowedCorsOrigins(env);

    // Never reflect arbitrary origins with credentials=true when '*' is explicitly configured.
    if (hasWildcard) {
        if (isProd) {
            CORS_LOGGER.warn(
                'CORS_ORIGINS includes "*" in production; disabling credentials for wildcard CORS.',
            );
        }
        return {
            origin: '*',
            credentials: false,
            methods: CORS_ALLOWED_METHODS,
            allowedHeaders: CORS_ALLOWED_HEADERS,
        };
    }

    return {
        origin: (origin, callback) => {
            if (origin === undefined) {
                callback(null, true);
                return;
            }
            if (isStrictOriginMatch(origin, origins)) {
                callback(null, true);
                return;
            }
            CORS_LOGGER.warn(`Blocked disallowed CORS origin: ${origin}`);
            callback(null, false);
        },
        credentials: true,
        methods: CORS_ALLOWED_METHODS,
        allowedHeaders: CORS_ALLOWED_HEADERS,
    };
}

const SWAGGER_AUTO_AUTH_JS = `
    window.addEventListener('load', function() {
      setTimeout(() => {
        const originalFetch = window.fetch;
        window.fetch = async function(...args) {
          const response = await originalFetch(...args);

          if (typeof args[0] === 'string' && args[0].includes('/login') && (response.status === 200 || response.status === 201)) {
            response.clone().json().then(data => {
              if (data && data.accessToken) {
                window.ui.authActions.authorize({
                  bearerAuth: {
                    name: 'bearerAuth',
                    schema: {
                      type: 'http',
                      in: 'header',
                      name: 'Authorization',
                      description: ''
                    },
                    value: data.accessToken
                  }
                });
                console.log('Swagger UI automatically authenticated.');
              }
            }).catch(err => console.error('Failed to parse login response', err));
          }
          return response;
        };
      }, 500);
    });
  `;

export function configureNestApp(
    app: INestApplication,
    options: ConfigureAppOptions = {},
): void {
    const expressInstance = app.getHttpAdapter().getInstance() as {
        set?: (setting: string, val: unknown) => void;
    };

    if (typeof expressInstance?.set === 'function') {
        const trustProxy = process.env.TRUST_PROXY;
        if (trustProxy === 'true') {
            expressInstance.set('trust proxy', true);
        } else if (trustProxy && /^\d+$/.test(trustProxy)) {
            expressInstance.set('trust proxy', parseInt(trustProxy, 10));
        } else if (trustProxy !== 'false') {
            expressInstance.set('trust proxy', 1);
        }
    }

    app.enableCors(resolveCorsOptions(process.env));

    if (options.enableSwagger !== false) {
        const config = new DocumentBuilder()
            .setTitle('AngkorGate IAM API')
            .setDescription(
                'Open-Source Identity and Access Management with OAuth 2.0, OpenID Connect 1.0, RBAC, and Multi-Tenancy.',
            )
            .setVersion('1.0')
            .addBearerAuth(
                {
                    type: 'http',
                    scheme: 'bearer',
                    bearerFormat: 'JWT',
                    name: 'JWT',
                    description: 'Enter JWT Bearer token',
                    in: 'header',
                },
                'bearerAuth',
            )
            .addApiKey(
                {
                    type: 'apiKey',
                    name: 'x-api-key',
                    in: 'header',
                    description: 'Developer API Key (ag_live_... / ag_test_...)',
                },
                'apiKeyAuth',
            )
            .addTag('Auth', 'Authentication, registration, tokens, and password management')
            .addTag('Auth - MFA', 'Multi-Factor Authentication (TOTP and backup codes)')
            .addTag('Auth - Email Change', 'Self-service email address change flow')
            .addTag('OIDC', 'OpenID Connect 1.0 & OAuth 2.0 Authorization Server Endpoints')
            .addTag('Apps', 'Client application management (OAuth / OIDC clients)')
            .addTag('Users', 'User management, status, and administration')
            .addTag('RBAC - Roles', 'Role management and assignment')
            .addTag('RBAC - Permissions', 'Permission catalog and user permission overrides')
            .addTag('OAuth Providers - Admin', 'External OAuth/social provider management')
            .addTag('OAuth Providers - Auth', 'External OAuth/social login endpoints')
            .addTag('Audit', 'Audit trail logs and query')
            .addTag('Cache', 'Distributed Redis & In-Memory Cache engine')
            .addTag('System', 'Health and system discovery')
            .build();

        const document = SwaggerModule.createDocument(app, config);
        SwaggerModule.setup('api', app, document, {
            customJsStr: SWAGGER_AUTO_AUTH_JS,
            swaggerOptions: {
                persistAuthorization: true,
            },
        });
    }

    app.use(json({ limit: '10mb' }));
    app.use(urlencoded({ limit: '10mb', extended: true }));

    app.useGlobalPipes(
        new ValidationPipe({
            whitelist: true,
            forbidNonWhitelisted: true,
            transform: true,
        }),
    );
}
