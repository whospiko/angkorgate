import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { UnauthorizedException } from '@nestjs/common';
import { MfaService } from './mfa.service';
import { UserMfa } from '../entities/user-mfa.entity';
import { MfaBackupCode } from '../entities/mfa-backup-code.entity';
import { EncryptionService } from './encryption.service';
import { createMockRepository } from '../../../test/mocks/repository.mock';
import * as bcrypt from 'bcrypt';
import { UsersService } from '../../users/services/users.service';
import { AuditService } from '../../audit/services/audit.service';
import { CacheService } from '../../cache/cache.service';

describe('MfaService', () => {
    let service: MfaService;
    let mfaRepo: ReturnType<typeof createMockRepository>;
    let backupRepo: ReturnType<typeof createMockRepository>;
    let users: Partial<jest.Mocked<UsersService>>;
    let encryption: jest.Mocked<EncryptionService>;

    beforeEach(async () => {
        mfaRepo = createMockRepository<UserMfa>();
        backupRepo = createMockRepository<MfaBackupCode>();
        users = {
            findByIdOrFail: jest.fn(),
            getPasswordHashForAuth: jest.fn(),
        };
        encryption = {
            encrypt: jest.fn((s) => `enc(${s})`),
            decrypt: jest.fn((s) => s.replace(/^enc\((.*)\)$/, '$1')),
        } as never;

        const module = await Test.createTestingModule({
            providers: [
                MfaService,
                { provide: getRepositoryToken(UserMfa), useValue: mfaRepo },
                { provide: getRepositoryToken(MfaBackupCode), useValue: backupRepo },
                { provide: EncryptionService, useValue: encryption },
                { provide: UsersService, useValue: users },
                { provide: AuditService, useValue: { log: jest.fn() } },
                { provide: ConfigService, useValue: { get: jest.fn() } },
            ],
        }).compile();

        service = module.get(MfaService);
    });

    describe('isEnabled', () => {
        it('returns true when user has enabled MFA', async () => {
            mfaRepo.findOne.mockResolvedValue({ isEnabled: true } as never);
            expect(await service.isEnabled('u1')).toBe(true);
        });

        it('returns false when no MFA record', async () => {
            mfaRepo.findOne.mockResolvedValue(null);
            expect(await service.isEnabled('u1')).toBe(false);
        });
    });

    describe('setup', () => {
        it('rejects wrong password', async () => {
            users.findByIdOrFail!.mockResolvedValue({
                id: 'u1',
                email: 'a@b.com',
            } as never);
            users.getPasswordHashForAuth!.mockResolvedValue(
                await bcrypt.hash('Correct!', 4),
            );

            await expect(
                service.setup('u1', 'Wrong!'),
            ).rejects.toThrow(UnauthorizedException);
        });

        it('rejects if MFA already enabled', async () => {
            users.findByIdOrFail!.mockResolvedValue({ id: 'u1', email: 'a@b.com' } as never);
            users.getPasswordHashForAuth!.mockResolvedValue(
                await bcrypt.hash('Password!', 4),
            );
            mfaRepo.findOne.mockResolvedValue({ isEnabled: true } as never);

            await expect(
                service.setup('u1', 'Password!'),
            ).rejects.toThrow('already enabled');
        });
    });

    describe('verifyCodeOrBackup', () => {
        it('returns valid=false when MFA not enabled', async () => {
            mfaRepo.findOne.mockResolvedValue(null);
            const result = await service.verifyCodeOrBackup('u1', '123456');
            expect(result.valid).toBe(false);
        });

        it('blocks replaying the same backup code when atomic update affects 0 rows', async () => {
            const hash = await bcrypt.hash('ABCD2345EF', 4);
            mfaRepo.findOne.mockResolvedValue({
                id: 'm1',
                userId: 'u1',
                isEnabled: true,
                secretEncrypted: 'enc(secret)',
            } as never);
            backupRepo.count.mockResolvedValue(1);
            backupRepo.find.mockResolvedValue([
                { id: 'b1', userId: 'u1', codeHash: hash, usedAt: null },
            ] as never);
            backupRepo.update
                .mockResolvedValueOnce({ affected: 1 } as never)
                .mockResolvedValueOnce({ affected: 0 } as never);

            const first = await service.verifyCodeOrBackup('u1', 'ABCD2345EF');
            expect(first).toEqual({ valid: true, method: 'backup_code', remaining: 0 });

            const second = await service.verifyCodeOrBackup('u1', 'ABCD2345EF');
            expect(second.valid).toBe(false);
        });

        it('delegates TOTP replay protection atomically to CacheService.setIfNotExists', async () => {
            const setIfNotExists = jest
                .fn()
                .mockResolvedValueOnce(true)
                .mockResolvedValueOnce(false);
            const cacheMock = { setIfNotExists } as unknown as CacheService;
            const mfaWithCache = new MfaService(
                mfaRepo as any,
                backupRepo as any,
                encryption,
                users as any,
                { log: jest.fn() } as any,
                { get: jest.fn() } as any,
                cacheMock,
            );

            const first = await (mfaWithCache as any).claimTotpCode('u1', '123456');
            const second = await (mfaWithCache as any).claimTotpCode('u1', '123456');

            expect(first).toBe(true);
            expect(second).toBe(false);
            expect(setIfNotExists).toHaveBeenCalledWith('mfa:totp_used:u1:123456', true, 90);
        });
    });
});