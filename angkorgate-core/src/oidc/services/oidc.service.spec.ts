import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { OidcService } from './oidc.service';
import { OidcAdapterService } from '../adapters/oidc.adapter';
import { UsersService } from '../../users/services/users.service';
import { RbacService } from '../../rbac/services/rbac.service';
import { AppsService } from '../../apps/apps.service';

describe('OidcService', () => {
    let service: OidcService;
    let config: { get: jest.Mock };
    let adapterService: { createAdapter: jest.Mock };
    let usersService: { findById: jest.Mock };
    let rbacService: { getUserRoleCodes: jest.Mock; getUserPermissions: jest.Mock };
    let appsService: { canUserAccessApp: jest.Mock };

    beforeEach(async () => {
        config = {
            get: jest.fn((key: string) => {
                if (key === 'OIDC_ISSUER') return 'http://localhost:8080/oidc';
                if (key === 'JWT_ACCESS_SECRET') return 'test-jwt-secret-with-at-least-32-chars';
                if (key === 'OIDC_CLIENT_ID') return 'test-client';
                if (key === 'OIDC_CLIENT_SECRET') return 'test-secret';
                return null;
            }),
        };

        adapterService = {
            createAdapter: jest.fn(),
        };

        usersService = {
            findById: jest.fn(),
        };

        rbacService = {
            getUserRoleCodes: jest.fn(),
            getUserPermissions: jest.fn(),
        };

        appsService = {
            canUserAccessApp: jest.fn().mockResolvedValue(true),
        };

        const module = await Test.createTestingModule({
            providers: [
                OidcService,
                { provide: ConfigService, useValue: config },
                { provide: OidcAdapterService, useValue: adapterService },
                { provide: UsersService, useValue: usersService },
                { provide: RbacService, useValue: rbacService },
                { provide: AppsService, useValue: appsService },
            ],
        }).compile();

        service = module.get(OidcService);
    });

    it('initializes OidcService and provider on module init', async () => {
        await service.onModuleInit();
        expect(service.oidc).toBeDefined();
        expect(service.oidc.issuer).toBe('http://localhost:8080/oidc');
    });

    it('returns callback handler from provider', async () => {
        await service.onModuleInit();
        const callback = service.callback();
        expect(typeof callback).toBe('function');
    });

    it('resolves and clamps OIDC token TTLs safely', () => {
        expect(service.getOidcTtl('OIDC_ACCESS_TOKEN_TTL', 3600, 60, 86400)).toBe(3600);
        expect(service.getOidcTtl('OIDC_REFRESH_TOKEN_TTL', 15552000, 300, 31536000)).toBe(15552000);

        config.get.mockImplementation((key: string) => {
            if (key === 'OIDC_ACCESS_TOKEN_TTL') return '10'; // below min 60
            if (key === 'OIDC_REFRESH_TOKEN_TTL') return '99999999'; // above max 31536000
            if (key === 'OIDC_ID_TOKEN_TTL') return '1800';
            return null;
        });

        expect(service.getOidcTtl('OIDC_ACCESS_TOKEN_TTL', 3600, 60, 86400)).toBe(60);
        expect(service.getOidcTtl('OIDC_REFRESH_TOKEN_TTL', 1209600, 300, 31536000)).toBe(31536000);
        expect(service.getOidcTtl('OIDC_ID_TOKEN_TTL', 3600, 60, 86400)).toBe(1800);
    });

    it('configures app_access_denied check in login interaction policy and blocks unassigned silent SSO', async () => {
        await service.onModuleInit();
        const policy = (service as any).savedConfiguration.interactions.policy;
        const loginPrompt = policy.get('login');
        const check = loginPrompt.checks.get('app_access_denied');
        expect(check).toBeDefined();

        appsService.canUserAccessApp.mockResolvedValueOnce(false).mockResolvedValueOnce(true);

        const deniedCtx: any = {
            oidc: {
                session: { accountId: 'user-1' },
                client: { clientId: 'clinic-prod' },
            },
        };
        expect(await check.check(deniedCtx)).toBe(true); // REQUEST_PROMPT

        const allowedCtx: any = {
            oidc: {
                session: { accountId: 'user-1' },
                client: { clientId: 'shortcourse' },
            },
        };
        expect(await check.check(allowedCtx)).toBe(false); // NO_NEED_TO_PROMPT
    });

    it('returns undefined in loadExistingGrant when user lacks access to client app', async () => {
        await service.onModuleInit();
        const loadExistingGrant = (service as any).savedConfiguration.loadExistingGrant;
        appsService.canUserAccessApp.mockResolvedValueOnce(false);

        const ctx: any = {
            oidc: {
                session: { accountId: 'user-1', grantIdFor: jest.fn(() => 'grant-1') },
                client: { clientId: 'angkorgate-console' },
                params: { scope: 'openid' },
                provider: { Grant: { find: jest.fn() } },
            },
        };

        const grant = await loadExistingGrant(ctx);
        expect(grant).toBeUndefined();
        expect(ctx.oidc.provider.Grant.find).not.toHaveBeenCalled();
    });

    it('checkUserAccessForInteraction inspects interaction client_id', async () => {
        await service.onModuleInit();
        jest.spyOn(service.oidc.Interaction, 'find').mockResolvedValue({
            params: { client_id: 'clinic-prod' },
        } as any);
        appsService.canUserAccessApp.mockResolvedValueOnce(false);

        const res = await service.checkUserAccessForInteraction('uid-1', 'user-1');
        expect(res).toEqual({ allowed: false, clientId: 'clinic-prod' });
    });
});
