import { Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { extractRequestedTenantRef } from '../decorators/actor-scope.decorator';

@Injectable()
export class TenantContextMiddleware implements NestMiddleware {
    use(req: Request & { tenantRef?: string | null }, _res: Response, next: NextFunction) {
        req.tenantRef = extractRequestedTenantRef(req);
        next();
    }
}
