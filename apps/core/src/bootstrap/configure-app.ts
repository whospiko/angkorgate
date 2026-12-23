import { INestApplication, ValidationPipe } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { json, urlencoded } from 'express';

export interface ConfigureAppOptions {
    enableSwagger?: boolean;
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

    app.enableCors({
        origin: true,
        credentials: true,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: [
            'Content-Type',
            'Authorization',
            'x-api-key',
            'X-Tenant-Id',
            'X-Tenant-Slug',
            'X-App-Code',
            'X-Requested-With',
            'Accept',
            'Origin',
        ],
    });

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
            .addTag('Employees', 'Employee, position, department, and schedule management')
            .addTag('Employees - Self Service', 'Authenticated employee self-service profile, schedules, leaves, and attendance')
            .addTag('Attendance Policies', 'Dynamic check-in/out shift, IP allowlist, and geofencing policies')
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
