import {
    CanActivate,
    ExecutionContext,
    ForbiddenException,
    Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RbacService } from '../services/rbac.service';
import { PERMISSIONS_KEY } from '../decorators/permissions.decorator';

@Injectable()
export class PermissionsGuard implements CanActivate {
    constructor(
        private readonly reflector: Reflector,
        private readonly rbac: RbacService,
    ) { }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const required = this.reflector.getAllAndOverride<string[]>(
            PERMISSIONS_KEY,
            [context.getHandler(), context.getClass()],
        );
        if (!required || required.length === 0) return true;

        const req = context.switchToHttp().getRequest();

        // 1. If request is authenticated via API Key, evaluate intersection with owner's live DB permissions
        if (req.apiKey) {
            if (!req.apiKey.userId) {
                throw new ForbiddenException('API Key is missing owning user');
            }
            const keyPerms = new Set<string>(req.apiKey.permissions || []);
            const ownerPerms = new Set(await this.rbac.getUserPermissions(req.apiKey.userId));
            const effectivePerms = new Set(
                Array.from(keyPerms).filter((p) => ownerPerms.has(p)),
            );

            const missing = required.filter((p) => !effectivePerms.has(p));
            if (missing.length > 0) {
                throw new ForbiddenException(
                    `API Key lacks required permissions: ${missing.join(', ')}`,
                );
            }
            return true;
        }

        // 2. Otherwise evaluate user DB permissions
        const userId = req.user?.id;
        if (!userId) throw new ForbiddenException('No authenticated user');

        const perms = await this.rbac.getUserPermissions(userId);
        const missing = required.filter((p) => !perms.includes(p));
        if (missing.length > 0) {
            throw new ForbiddenException(
                `Missing permissions: ${missing.join(', ')}`,
            );
        }
        return true;
    }
}