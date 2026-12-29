import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthenticatedUser } from '../../auth/interfaces/jwt-payload.interface';

export interface ApiKeyContext {
    id?: string;
    userId?: string;
    tenantId?: string | null;
    appCode?: string | null;
    permissions?: string[];
}

export interface ActorRequestContext {
    userId: string;
    roles: string[];
    tenantRef: string | null;
    apiKey?: ApiKeyContext;
}

export function extractRequestedTenantRef(req: Request): string | null {
    const headerId = req.headers['x-tenant-id'];
    const headerSlug = req.headers['x-tenant-slug'];
    const queryTenant = req.query?.tenant ?? req.query?.tenantId ?? req.query?.tenantSlug;
    const cookieHeader = req.headers.cookie;

    const rawHeaderId = Array.isArray(headerId) ? headerId[0] : headerId;
    if (typeof rawHeaderId === 'string' && rawHeaderId.trim()) {
        return rawHeaderId.trim();
    }

    const rawHeaderSlug = Array.isArray(headerSlug) ? headerSlug[0] : headerSlug;
    if (typeof rawHeaderSlug === 'string' && rawHeaderSlug.trim()) {
        return rawHeaderSlug.trim();
    }

    if (typeof queryTenant === 'string' && queryTenant.trim()) {
        return queryTenant.trim();
    }

    if (typeof cookieHeader === 'string' && cookieHeader.length > 0) {
        const parts = cookieHeader.split(';');
        for (const part of parts) {
            const idx = part.indexOf('=');
            if (idx <= 0) continue;
            const key = part.slice(0, idx).trim();
            if (key === 'angkorgate_tenant') {
                const rawVal = part.slice(idx + 1).trim();
                try {
                    const val = decodeURIComponent(rawVal);
                    if (val) return val;
                } catch {
                    // Ignore malformed percent-encoded cookie value
                }
            }
        }
    }

    const fromMiddleware = (req as Request & { tenantRef?: string | null }).tenantRef;
    return fromMiddleware?.trim() || null;
}

export const ActorScope = createParamDecorator(
    (_data: unknown, ctx: ExecutionContext): ActorRequestContext => {
        const req = ctx.switchToHttp().getRequest<
            Request & { user?: AuthenticatedUser; apiKey?: ApiKeyContext }
        >();
        const user = req.user;
        return {
            userId: user?.id || '',
            roles: Array.isArray(user?.roles) ? user.roles : [],
            tenantRef: extractRequestedTenantRef(req),
            apiKey: req.apiKey,
        };
    },
);
