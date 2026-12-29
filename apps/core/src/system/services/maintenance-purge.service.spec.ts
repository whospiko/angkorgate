import { DataSource } from 'typeorm';
import { MaintenancePurgeService } from './maintenance-purge.service';

describe('MaintenancePurgeService', () => {
    it('purges expired oidc_sessions, refresh_tokens, login_attempts, and webhook_deliveries', async () => {
        const tables: string[] = [];
        const execute = jest.fn().mockResolvedValue({ affected: 3 });
        const where = jest.fn().mockReturnValue({ execute });
        const from = jest.fn((table: string) => {
            tables.push(table);
            return { where };
        });
        const del = jest.fn().mockReturnValue({ from });
        const createQueryBuilder = jest.fn().mockReturnValue({ delete: del });

        const service = new MaintenancePurgeService({ createQueryBuilder } as unknown as DataSource);
        const result = await service.runPurgeOnce(new Date('2026-12-30T00:00:00Z'));

        expect(result).toEqual({
            oidcPurged: true,
            refreshTokensDeleted: 3,
            loginAttemptsDeleted: 3,
            webhookDeliveriesDeleted: 3,
        });
        expect(tables).toEqual([
            'oidc_sessions',
            'refresh_tokens',
            'login_attempts',
            'webhook_deliveries',
        ]);
        expect(execute).toHaveBeenCalledTimes(4);
    });
});
