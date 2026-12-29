import { MiddlewareConsumer, Module, NestModule, OnApplicationBootstrap } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AppController } from './app.controller';
import { UsersModule } from './users/users.module';
import { CommonModule } from './common/common.module';
import { RbacModule } from './rbac/rbac.module';
import { AuthModule } from './auth/auth.module';
import { AuditModule } from './audit/audit.module';
import configuration from './config/configuration';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { AuditInterceptor } from './audit/interceptor/audit.interceptor';
import { NotificationsModule } from './notifications/notifications.module';
import { ThrottlerModule } from '@nestjs/throttler';
import { OauthModule } from './oauth/oauth.module';
import { AppsModule } from './apps/apps.module';
import { ScopesModule } from './scopes/scopes.module';
import { OidcModule } from './oidc/oidc.module';
import { CacheModule } from './cache/cache.module';
import { CacheService } from './cache/cache.service';
import { RedisThrottlerStorage } from './common/throttler/redis-throttler.storage';
import { WebhooksModule } from './webhooks/webhooks.module';
import { SystemModule } from './system/system.module';
import { RuntimeConfigModule } from './system/runtime-config.module';
import { ApiKeysModule } from './api-keys/api-keys.module';
import { AppContextMiddleware } from './apps/middleware/app-context.middleware';
import { TenantsModule } from './tenants/tenants.module';
import { TenantContextMiddleware } from './tenants/middleware/tenant-context.middleware';
import { DeveloperRequestsModule } from './developer-requests/developer-requests.module';
import { OauthConfigService } from './oauth/services/oauth-config.service';
import { DevBootstrapService } from './system/services/dev-bootstrap.service';
import { isSqlite } from './common/utils/db-types.util';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { RequestIdMiddleware } from './common/middleware/request-id.middleware';
import { AppThrottlerGuard } from './common/guards/app-throttler.guard';
import { MaintenanceMiddleware } from './system/middleware/maintenance.middleware';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, load: [configuration] }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const dbType = config.get<string>('database.type') || (isSqlite() ? 'sqlite' : 'postgres');
        if (dbType === 'sqlite') {
          return {
            type: 'better-sqlite3',
            database: config.get<string>('database.sqliteStorage') || './dev.sqlite',
            autoLoadEntities: true,
            synchronize: true, // auto create schema on dev boot
            logging: config.get<boolean>('database.logging') ?? false,
          };
        }
        const positiveIntEnv = (key: string, fallback: number): number => {
          const parsed = parseInt(process.env[key] || '', 10);
          return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
        };
        const sslEnabled = config.get<boolean>('database.ssl') ?? false;
        return {
          type: 'postgres',
          host: config.get('database.host'),
          port: config.get<number>('database.port'),
          username: config.get('database.username'),
          password: config.get('database.password'),
          database: config.get('database.name'),
          extra: {
            max: positiveIntEnv('DB_POOL_MAX', 20),
            min: positiveIntEnv('DB_POOL_MIN', 2),
            idleTimeoutMillis: positiveIntEnv('DB_POOL_IDLE_TIMEOUT_MS', 30_000),
            connectionTimeoutMillis: positiveIntEnv('DB_CONNECTION_TIMEOUT_MS', 10_000),
            statement_timeout: positiveIntEnv('DB_STATEMENT_TIMEOUT_MS', 30_000),
          },
          ...(sslEnabled
            ? { ssl: { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' } }
            : {}),
          autoLoadEntities: true,
          synchronize: false, // we use migrations for PostgreSQL
          logging: config.get<boolean>('database.logging') ?? false,
        };
      },
    }),
    ThrottlerModule.forRootAsync({
      imports: [CacheModule],
      inject: [CacheService],
      useFactory: (cacheService: CacheService) => ({
        throttlers: [
          {
            name: 'default',
            ttl: 60_000,
            limit: Math.max(60, Number(process.env.THROTTLE_LIMIT) || 300),
          }, // global default: 300 req/min/tracker (auth routes override with stricter @Throttle)
        ],
        storage: new RedisThrottlerStorage(cacheService),
      }),
    }),
    UsersModule,
    CommonModule,
    RbacModule,
    AuthModule,
    AuditModule,
    NotificationsModule,
    OauthModule,
    AppsModule,
    ScopesModule,
    OidcModule,
    CacheModule,
    WebhooksModule,
    RuntimeConfigModule,
    SystemModule,
    ApiKeysModule,
    TenantsModule,
    DeveloperRequestsModule,
  ],
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
    { provide: APP_GUARD, useClass: AppThrottlerGuard },
  ],
  controllers: [AppController],
})
export class AppModule implements NestModule, OnApplicationBootstrap {
  constructor(
    private readonly oauthConfig: OauthConfigService,
    private readonly devBootstrap: DevBootstrapService,
  ) { }

  configure(consumer: MiddlewareConsumer) {
    consumer.apply(RequestIdMiddleware).forRoutes('*');
    consumer.apply(TenantContextMiddleware).forRoutes('*');
    consumer.apply(AppContextMiddleware).forRoutes('*');
    consumer.apply(MaintenanceMiddleware).forRoutes('*');
  }

  async onApplicationBootstrap() {
    await this.devBootstrap.bootstrap();
    await this.oauthConfig.seedFromEnv();
  }
}
