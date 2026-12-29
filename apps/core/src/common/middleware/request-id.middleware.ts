import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { randomUUID } from 'crypto';
import { recordHttpMetric } from '../observability/metrics.service';

@Injectable()
export class RequestIdMiddleware implements NestMiddleware {
    use(req: Request & { requestId?: string; startTime?: number }, res: Response, next: NextFunction) {
        const incoming = req.headers['x-request-id'];
        const requestId =
            (Array.isArray(incoming) ? incoming[0] : incoming) ?? randomUUID();
        const startTime = Date.now();
        req.requestId = requestId;
        req.startTime = startTime;

        // Echo back so clients can correlate
        res.setHeader('X-Request-Id', requestId);

        res.on('finish', () => {
            const durationMs = Date.now() - startTime;
            recordHttpMetric(req.method, res.statusCode, durationMs);

            const useJsonLogs =
                process.env.LOG_FORMAT === 'json' ||
                (process.env.NODE_ENV === 'production' && process.env.LOG_FORMAT !== 'text');
            if (useJsonLogs) {
                const rawUrl = req.originalUrl || req.url || '/';
                const pathOnly = rawUrl.split('?')[0];
                process.stdout.write(
                    `${JSON.stringify({
                        timestamp: new Date().toISOString(),
                        level: res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info',
                        type: 'http_access',
                        requestId,
                        method: req.method,
                        path: pathOnly,
                        statusCode: res.statusCode,
                        durationMs,
                    })}\n`,
                );
            }
        });

        next();
    }
}