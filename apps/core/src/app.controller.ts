import { Controller, Get, HttpStatus, Optional, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { InjectDataSource } from '@nestjs/typeorm';
import { timingSafeEqual } from 'node:crypto';
import { type Request, type Response } from 'express';
import { type DataSource } from 'typeorm';
import { SkipTransform } from './common/decorators/skip-transform.decorator';
import { CacheService } from './cache/cache.service';
import { MetricsService } from './common/observability/metrics.service';

@ApiTags('System')
@Controller()
export class AppController {
  private readonly metricsFallback = new MetricsService();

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
  @SkipThrottle()
  @SkipTransform()
  @ApiOperation({ summary: 'Kubernetes liveness probe' })
  @ApiResponse({ status: 200, description: 'Process is alive' })
  liveness() {
    return { status: 'ok', uptimeSeconds: Math.floor(process.uptime()) };
  }

  @Get('health/ready')
  @SkipThrottle()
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

  @Get('metrics')
  @SkipThrottle()
  @SkipTransform()
  @ApiOperation({ summary: 'Prometheus-format operational metrics (protected in production)' })
  @ApiResponse({ status: 200, description: 'Prometheus text metrics exposition' })
  metrics(@Req() req: Request, @Res() res: Response) {
    const expectedToken = process.env.METRICS_TOKEN?.trim();
    const isProd = process.env.NODE_ENV === 'production';
    if (expectedToken) {
      const authHeader = String(req.headers.authorization || '');
      const provided = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      const a = Buffer.from(provided, 'utf8');
      const b = Buffer.from(expectedToken, 'utf8');
      if (a.length !== b.length || !timingSafeEqual(a, b)) {
        return res.status(HttpStatus.UNAUTHORIZED).json({ message: 'Invalid metrics token' });
      }
    } else if (isProd && process.env.METRICS_PUBLIC !== 'true') {
      return res
        .status(HttpStatus.FORBIDDEN)
        .json({ message: 'Metrics endpoint disabled in production without METRICS_TOKEN' });
    }

    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    return res.status(HttpStatus.OK).send(this.metricsFallback.renderPrometheus());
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
