import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { createHash } from 'crypto';
import { Request } from 'express';

@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
    protected async getTracker(req: Record<string, any>): Promise<string> {
        const path = typeof req.path === 'string' ? req.path : '';
        const isSensitiveAuthRoute =
            path.startsWith('/auth/') ||
            path.startsWith('/oidc/') ||
            path.startsWith('/mfa/');
        const rawApiKey = req.headers?.['x-api-key'];
        const apiKey =
            typeof rawApiKey === 'string'
                ? rawApiKey.trim()
                : Array.isArray(rawApiKey)
                  ? String(rawApiKey[0] ?? '').trim()
                  : '';

        if (!isSensitiveAuthRoute && apiKey) {
            const digest = createHash('sha256').update(apiKey).digest('hex').slice(0, 16);
            return `apikey:${digest}`;
        }

        if (Array.isArray(req.ips) && req.ips.length > 0) {
            return String(req.ips[0]);
        }
        return String(req.ip ?? 'unknown');
    }

    protected async shouldSkip(context: ExecutionContext): Promise<boolean> {
        if (process.env.NODE_ENV !== 'test') return false;
        const req = context.switchToHttp().getRequest<Request>();
        // In test mode, skip login and MFA so repeated loginAs() / enableMfa() in tests don't hit 429,
        // while allowing other throttled routes (e.g. register) to be tested for 429.
        return (req.path?.includes('/login') || req.path?.includes('/mfa')) ?? false;
    }
}
