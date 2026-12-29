import { Controller, Get, HttpStatus, Optional, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { InjectDataSource } from '@nestjs/typeorm';
import { type Response } from 'express';
import { type DataSource } from 'typeorm';
import { SkipTransform } from './common/decorators/skip-transform.decorator';
import { CacheService } from './cache/cache.service';

@ApiTags('System')
@Controller()
export class AppController {
  constructor(
    @Optional()
    private readonly cacheService?: CacheService,
    @Optional()
    @InjectDataSource()
    private readonly dataSource?: DataSource,
  ) { }

  @Get()
  @SkipTransform()
  @ApiOperation({ summary: 'System health check probe' })
  @ApiResponse({ status: 200, description: 'Service is healthy and responding' })
  health() {
    return {
      status: 'ok',
      cache: this.cacheService?.getStatus() ?? {
        provider: 'memory',
        connected: false,
        enabled: false,
        prefix: 'angkorgate:',
      },
    };
  }

  @Get('health/live')
  @SkipTransform()
  @ApiOperation({ summary: 'Kubernetes liveness probe' })
  @ApiResponse({ status: 200, description: 'Process is alive' })
  liveness() {
    return { status: 'ok', uptimeSeconds: Math.floor(process.uptime()) };
  }

  @Get('health/ready')
  @SkipTransform()
  @ApiOperation({ summary: 'Kubernetes readiness probe (checks database and Redis when enabled)' })
  @ApiResponse({ status: 200, description: 'Service is ready to accept traffic' })
  @ApiResponse({ status: 503, description: 'Database or required Redis dependency is unavailable' })
  async readiness(@Res() res: Response) {
    let dbOk = true;
    if (this.dataSource) {
      try {
        await this.dataSource.query('SELECT 1');
      } catch {
        dbOk = false;
      }
    }

    const cacheStatus = this.cacheService?.getStatus() ?? {
      provider: 'memory',
      connected: false,
      enabled: false,
      prefix: 'angkorgate:',
    };
    const redisRequired = cacheStatus.enabled;
    const redisOk = !redisRequired || Boolean(await this.cacheService?.ping());

    const ready = dbOk && redisOk;
    return res.status(ready ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE).json({
      status: ready ? 'ready' : 'not_ready',
      checks: {
        database: dbOk ? 'up' : 'down',
        redis: redisRequired ? (redisOk ? 'up' : 'down') : 'disabled',
      },
    });
  }

  @Get('cache/status')
  @ApiTags('Cache')
  @ApiOperation({ summary: 'Get Redis & In-Memory cache operational status' })
  @ApiResponse({ status: 200, description: 'Cache status metrics' })
  cacheStatus() {
    return this.cacheService?.getStatus() ?? {
      provider: 'memory',
      connected: false,
      enabled: false,
      prefix: 'angkorgate:',
    };
  }

  @Get('.well-known/openid-configuration')
  @SkipTransform()
  @ApiOperation({ summary: 'Redirect root OIDC discovery to /oidc/.well-known/openid-configuration' })
  @ApiResponse({ status: 302, description: 'Redirect to OIDC discovery endpoint' })
  rootDiscovery(@Res() res: Response) {
    return res.redirect('/oidc/.well-known/openid-configuration');
  }
}
