import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { resolveKubernetesSecret } from '../bootstrap/k8s-secret-resolver';
import { PermissionsGuard } from '../rbac/guards/permissions.guard';
import { RolesGuard } from '../rbac/guards/roles.guard';
import { AuditService } from '../audit/services/audit.service';
import { MailService } from '../notifications/services/mail.service';
import { SmsService } from '../notifications/services/sms.service';
import { DevOutboxService } from '../notifications/services/dev-outbox.service';
import { StepUpService } from '../auth/services/step-up.service';
import { SystemController } from './controllers/system.controller';
import { RuntimeConfigService } from './services/runtime-config.service';
import { SystemService } from './services/system.service';
import { TelegramAlertService } from './services/telegram-alert.service';

describe('SystemController & K8s Secret Security', () => {
    let controller: SystemController;
    let stepUp: { assertVerified: jest.Mock };
    let runtimeConfig: {
        updateSettingsWithAudit: jest.Mock;
        testKubernetesSecretLink: jest.Mock;
        saveKubernetesSecretLink: jest.Mock;
        syncKubernetesSecretLink: jest.Mock;
        revealSecret: jest.Mock;
    };
    let auditService: { log: jest.Mock };

    beforeEach(async () => {
        stepUp = {
            assertVerified: jest.fn(async () => undefined),
        };
        runtimeConfig = {
            updateSettingsWithAudit: jest.fn(async () => ({
                settings: [],
                auditSummary: {
                    changedKeys: ['MAIL_PROVIDER', 'MAIL_PASS'],
                    secretKeysUpdated: ['MAIL_PASS'],
                    resetKeys: [],
                    changes: {
                        MAIL_PROVIDER: { from: 'console', to: 'smtp' },
                        MAIL_PASS: { from: '[REDACTED]', to: '[REDACTED]' },
                    },
                },
            })),
            testKubernetesSecretLink: jest.fn(async () => ({ ok: true })),
            saveKubernetesSecretLink: jest.fn(async () => ({ saved: true, link: {} })),
            syncKubernetesSecretLink: jest.fn(async () => ({
                synced: true,
                link: { secretName: 'ag-sec', source: 'k8s_api', linkedKeys: [] },
            })),
            revealSecret: jest.fn(async () => ({ key: 'MAIL_PASS', value: 'secret' })),
        };
        auditService = { log: jest.fn(async () => undefined) };

        const moduleRef = await Test.createTestingModule({
            controllers: [SystemController],
            providers: [
                { provide: SystemService, useValue: {} },
                { provide: RuntimeConfigService, useValue: runtimeConfig },
                { provide: TelegramAlertService, useValue: {} },
                { provide: MailService, useValue: {} },
                { provide: SmsService, useValue: {} },
                { provide: DevOutboxService, useValue: {} },
                { provide: AuditService, useValue: auditService },
                { provide: StepUpService, useValue: stepUp },
            ],
        })
            .overrideGuard(PermissionsGuard)
            .useValue({ canActivate: () => true })
            .overrideGuard(RolesGuard)
            .useValue({ canActivate: () => true })
            .compile();

        controller = moduleRef.get(SystemController);
    });

    it('enforces Step-Up verification and logs resolved actorId on PATCH /system/runtime-config', async () => {
        stepUp.assertVerified.mockRejectedValueOnce(
            new ForbiddenException('Step-up verification required'),
        );

        const req = {
            headers: { 'user-agent': 'jest-test' },
            ip: '127.0.0.1',
            socket: { remoteAddress: '127.0.0.1' },
        } as never;

        await expect(
            controller.updateRuntimeConfig(
                { settings: { MAIL_PROVIDER: 'smtp' } },
                { id: 'admin-user-123', email: 'admin@angkorgate.local', phone: null, roles: ['ADMIN'] },
                req,
            ),
        ).rejects.toThrow(ForbiddenException);
        expect(runtimeConfig.updateSettingsWithAudit).not.toHaveBeenCalled();

        await controller.updateRuntimeConfig(
            { settings: { MAIL_PROVIDER: 'smtp', MAIL_PASS: 'top-secret' } },
            { id: 'admin-user-123', email: 'admin@angkorgate.local', phone: null, roles: ['ADMIN'] },
            req,
        );

        expect(stepUp.assertVerified).toHaveBeenCalledWith(
            'admin-user-123',
            expect.stringContaining('runtime environment'),
        );
        expect(runtimeConfig.updateSettingsWithAudit).toHaveBeenCalledWith(
            { MAIL_PROVIDER: 'smtp', MAIL_PASS: 'top-secret' },
            'admin-user-123',
        );
        expect(auditService.log).toHaveBeenCalledWith(
            expect.objectContaining({
                actorId: 'admin-user-123',
                action: 'system.runtime_config.updated',
                newValue: expect.objectContaining({
                    keys: ['MAIL_PROVIDER', 'MAIL_PASS'],
                    secretKeysUpdated: ['MAIL_PASS'],
                }),
            }),
        );
    });

    it('enforces Step-Up verification on Kubernetes Secret test, save, sync, and cache purge', async () => {
        stepUp.assertVerified.mockRejectedValue(
            new ForbiddenException('Step-up required'),
        );
        const user = { id: 'admin-user-123', email: 'a@b.c', phone: null, roles: ['ADMIN'] };
        const req = { headers: {}, ip: '127.0.0.1', socket: { remoteAddress: '127.0.0.1' } } as never;

        await expect(
            controller.testKubernetesSecretLink({ enabled: true, source: 'pod_env' }, user),
        ).rejects.toThrow(ForbiddenException);
        await expect(
            controller.saveKubernetesSecretLink({ enabled: true, source: 'pod_env' }, user, req),
        ).rejects.toThrow(ForbiddenException);
        await expect(
            controller.syncKubernetesSecretLink(user, req),
        ).rejects.toThrow(ForbiddenException);
        await expect(controller.purgeCache(user, req)).rejects.toThrow(ForbiddenException);
    });

    it('blocks mounted_dir traversal outside allowlist and blocks SA directory', async () => {
        await expect(
            resolveKubernetesSecret({
                enabled: true,
                source: 'mounted_dir',
                mountPath: '/var/run/secrets/kubernetes.io/serviceaccount',
            }),
        ).rejects.toThrow(/ServiceAccount/i);

        await expect(
            resolveKubernetesSecret({
                enabled: true,
                source: 'mounted_dir',
                mountPath: '/etc',
            }),
        ).rejects.toThrow(/outside allowed secret directories/i);

        // Symlink escape inside a test temp dir should be skipped cleanly
        const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ag-sec-k8s-'));
        try {
            const outsideFile = path.join(os.tmpdir(), `ag-outside-${Date.now()}.txt`);
            fs.writeFileSync(outsideFile, 'leaked-secret');
            fs.symlinkSync(outsideFile, path.join(tmpDir, 'JWT_ACCESS_SECRET'));

            const resolved = await resolveKubernetesSecret({
                enabled: true,
                source: 'mounted_dir',
                mountPath: tmpDir,
            });
            expect(resolved.mappedEnv.JWT_ACCESS_SECRET).toBeUndefined();
            fs.rmSync(outsideFile, { force: true });
        } finally {
            fs.rmSync(tmpDir, { recursive: true, force: true });
        }
    });

    it('prevents sending in-cluster SA token to custom apiServerUrl or metadata IP', async () => {
        await expect(
            resolveKubernetesSecret({
                enabled: true,
                source: 'k8s_api',
                secretName: 'my-secret',
                namespace: 'default',
                apiServerUrl: 'http://169.254.169.254',
                bearerToken: 'tok',
            }),
        ).rejects.toThrow(/metadata/i);

        await expect(
            resolveKubernetesSecret({
                enabled: true,
                source: 'k8s_api',
                secretName: 'my-secret',
                namespace: 'default',
                apiServerUrl: 'https://evil-k8s.attacker.com',
            }),
        ).rejects.toThrow(/Bearer token is required/i);
    });
});
