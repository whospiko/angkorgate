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

    it('projects paginated employee list fields using API key policy intersected with ?fields=', async () => {
        const ctx = createContext({
            path: '/employees',
            query: { fields: 'id,employeeCode,nationalId' },
            apiKey: {
                fieldProjections: {
                    employees: ['id', 'employeeCode', 'fullName'],
                },
            },
        });
        const next: CallHandler = {
            handle: () =>
                of({
                    data: [
                        {
                            id: 'e1',
                            employeeCode: 'EMP-0001',
                            fullName: 'Dara Sok',
                            nationalId: 'CAM-999',
                            phone: '+855123456',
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
            id: 'e1',
            employeeCode: 'EMP-0001',
        });
        expect(result.data[0].nationalId).toBeUndefined();
        expect(result.data[0].fullName).toBeUndefined();
    });

    it('supports sparse ?fields= projection on JWT /employees/by-code/:code requests without API key', async () => {
        const ctx = createContext({
            path: '/employees/by-code/EMP-0001',
            query: { fields: 'employeeCode,fullName,employmentType' },
        });
        const next: CallHandler = {
            handle: () =>
                of({
                    id: 'e1',
                    employeeCode: 'EMP-0001',
                    fullName: 'Dara Sok',
                    employmentType: 'FULL_TIME',
                    phone: '+855123456',
                }),
        };

        const result = (await lastValueFrom(interceptor.intercept(ctx, next))) as Record<
            string,
            unknown
        >;
        expect(result).toEqual({
            employeeCode: 'EMP-0001',
            fullName: 'Dara Sok',
            employmentType: 'FULL_TIME',
        });
    });

    it('projects array responses such as /employees/:id/direct-reports', async () => {
        const ctx = createContext({
            path: '/employees/mgr-1/direct-reports',
            query: {},
            apiKey: {
                fieldProjections: {
                    employees: ['id', 'fullName'],
                },
            },
        });
        const next: CallHandler = {
            handle: () =>
                of([
                    { id: 'e2', fullName: 'Bopha', nationalId: 'CAM-111' },
                ]),
        };

        const result = (await lastValueFrom(interceptor.intercept(ctx, next))) as Record<
            string,
            unknown
        >[];
        expect(result).toEqual([{ id: 'e2', fullName: 'Bopha' }]);
    });
});
