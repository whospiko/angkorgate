import { CallHandler, ExecutionContext } from '@nestjs/common';
import { lastValueFrom, of } from 'rxjs';
import { FieldProjectionInterceptor } from './field-projection.interceptor';

function createContext(req: Record<string, unknown>): ExecutionContext {
    return {
        switchToHttp: () => ({
            getRequest: () => req,
        }),
    } as unknown as ExecutionContext;
}

describe('FieldProjectionInterceptor', () => {
    const interceptor = new FieldProjectionInterceptor();

    it('projects paginated user list fields using API key policy intersected with ?fields=', async () => {
        const ctx = createContext({
            path: '/users',
            query: { fields: 'id,email,phone' },
            apiKey: {
                fieldProjections: {
                    users: ['id', 'email', 'fullName'],
                },
            },
        });
        const next: CallHandler = {
            handle: () =>
                of({
                    data: [
                        {
                            id: 'u1',
                            email: 'dara@angkorgate.local',
                            fullName: 'Dara Sok',
                            phone: '+855123456',
                            failedAttempts: 0,
                        },
                    ],
                    total: 1,
                    page: 1,
                    limit: 20,
                }),
        };

        const result = (await lastValueFrom(interceptor.intercept(ctx, next))) as {
            data: Record<string, unknown>[];
            total: number;
        };

        expect(result.total).toBe(1);
        expect(result.data[0]).toEqual({
            id: 'u1',
            email: 'dara@angkorgate.local',
        });
        expect(result.data[0].phone).toBeUndefined();
        expect(result.data[0].fullName).toBeUndefined();
    });

    it('supports sparse ?fields= projection on JWT /users/:id requests without API key', async () => {
        const ctx = createContext({
            path: '/users/u1',
            query: { fields: 'id,fullName,isActive' },
        });
        const next: CallHandler = {
            handle: () =>
                of({
                    id: 'u1',
                    email: 'dara@angkorgate.local',
                    fullName: 'Dara Sok',
                    isActive: true,
                    phone: '+855123456',
                }),
        };

        const result = (await lastValueFrom(interceptor.intercept(ctx, next))) as Record<
            string,
            unknown
        >;
        expect(result).toEqual({
            id: 'u1',
            fullName: 'Dara Sok',
            isActive: true,
        });
    });

    it('projects array responses such as /rbac/roles', async () => {
        const ctx = createContext({
            path: '/rbac/roles',
            query: {},
            apiKey: {
                fieldProjections: {
                    roles: ['id', 'code'],
                },
            },
        });
        const next: CallHandler = {
            handle: () =>
                of([
                    { id: 'r1', code: 'DEVELOPER', description: 'App engineer' },
                ]),
        };

        const result = (await lastValueFrom(interceptor.intercept(ctx, next))) as Record<
            string,
            unknown
        >[];
        expect(result).toEqual([{ id: 'r1', code: 'DEVELOPER' }]);
    });
});
