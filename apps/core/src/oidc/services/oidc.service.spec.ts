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
    let appsService: { canUserAccessApp: jest.Mock; findByCode: jest.Mock };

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
            findByCode: jest.fn().mockResolvedValue({ appCode: 'test-client', rbacMode: 'APP_LOCAL' }),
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

    it('emits rbac_mode and auto-includes permissions in CENTRALIZED mode even when only roles scope is requested', async () => {
        await service.onModuleInit();
        usersService.findById.mockResolvedValue({
            id: 'user-1',
            email: 'doctor@clinic.test',
            isEmailVerified: true,
            phone: null,
            isPhoneVerified: false,
        });
        rbacService.getUserRoleCodes.mockResolvedValue(['DOCTOR']);
        rbacService.getUserPermissions.mockResolvedValue(['clinic:patients:read', 'clinic:patients:write']);
        appsService.findByCode.mockResolvedValue({ appCode: 'angkorsmile-web', rbacMode: 'CENTRALIZED' });

        const findAccount = (service as any).savedConfiguration.findAccount;
        const account = await findAccount(
            { oidc: { client: { clientId: 'angkorsmile-web' } } },
            'user-1',
        );
        const claims = await account.claims('id_token', 'openid profile roles');
        expect(claims.rbac_mode).toBe('CENTRALIZED');
        expect(claims['https://angkorgate.com/rbac_mode']).toBe('CENTRALIZED');
        expect(claims.roles).toEqual(['DOCTOR']);
        expect(claims.permissions).toEqual(['clinic:patients:read', 'clinic:patients:write']);
        expect(claims['https://angkorgate.com/permissions']).toEqual([
            'clinic:patients:read',
            'clinic:patients:write',
        ]);

        const customizer = (service as any).savedConfiguration.formats.customizers.jwt;
        const jwtPayload: Record<string, unknown> = {};
        await customizer(
            { oidc: { client: { clientId: 'angkorsmile-web' } } },
            { accountId: 'user-1', scope: 'openid roles', clientId: 'angkorsmile-web' },
            { payload: jwtPayload },
        );
        expect(jwtPayload.rbac_mode).toBe('CENTRALIZED');
        expect(jwtPayload.permissions).toEqual(['clinic:patients:read', 'clinic:patients:write']);
    });

    it('keeps permissions omitted in APP_LOCAL mode when permissions scope is not requested', async () => {
        await service.onModuleInit();
        usersService.findById.mockResolvedValue({
            id: 'user-1',
            email: 'staff@sc.test',
            isEmailVerified: true,
            phone: null,
            isPhoneVerified: false,
        });
        rbacService.getUserRoleCodes.mockResolvedValue(['SHORT_COURSE_STAFF']);
        rbacService.getUserPermissions.mockResolvedValue(['sc:courses:read']);
        appsService.findByCode.mockResolvedValue({ appCode: 'cs-short-course', rbacMode: 'APP_LOCAL' });

        const findAccount = (service as any).savedConfiguration.findAccount;
        const account = await findAccount(
            { oidc: { client: { clientId: 'cs-short-course' } } },
            'user-1',
        );
        const claims = await account.claims('id_token', 'openid roles');
        expect(claims.rbac_mode).toBe('APP_LOCAL');
        expect(claims.roles).toEqual(['SHORT_COURSE_STAFF']);
        expect(claims.permissions).toBeUndefined();
    });

    it('emits picture claim in OIDC profile scope using user avatarUrl or fallback cute seed', async () => {
        await service.onModuleInit();
        usersService.findById.mockResolvedValue({
            id: 'user-cute-1',
            email: 'cute@angkorgate.local',
            avatarUrl: '/auth/avatars/cute/cute-9988776655443322.svg',
            isEmailVerified: true,
            phone: null,
            isPhoneVerified: false,
        });
        rbacService.getUserRoleCodes.mockResolvedValue(['GUEST']);
        rbacService.getUserPermissions.mockResolvedValue([]);

        const findAccount = (service as any).savedConfiguration.findAccount;
        const account = await findAccount(
            { oidc: { client: { clientId: 'test-client' } } },
            'user-cute-1',
        );
        const claims = await account.claims('id_token', 'openid profile');
        expect(claims.picture).toBe('http://localhost:8080/auth/avatars/cute/cute-9988776655443322.svg');
    });

    it('configures select_account prompt when multiple accounts exist and respects prompt=none', async () => {
        await service.onModuleInit();
        const policy = (service as any).savedConfiguration.interactions.policy;
        const selectPrompt = policy.get('select_account');
        expect(selectPrompt).toBeDefined();

        const multiCheck = selectPrompt.checks.get('multiple_accounts');
        expect(multiCheck).toBeDefined();

        // Triggers when >1 signed-in account and active session exists
        expect(
            await multiCheck.check({
                oidc: { prompts: new Set(), session: { accountId: 'u-1' }, result: null },
                cookies: { get: () => '2' },
            }),
        ).toBe(true);

        // Does NOT trigger during prompt=none silent SSO
        expect(
            await multiCheck.check({
                oidc: { prompts: new Set(['none']), session: { accountId: 'u-1' }, result: null },
                cookies: { get: () => '3' },
            }),
        ).toBe(false);

        // Does NOT trigger when user already completed selection in this interaction
        expect(
            await multiCheck.check({
                oidc: {
                    prompts: new Set(['select_account']),
                    session: { accountId: 'u-1' },
                    result: { select_account: {}, login: { accountId: 'u-2', remember: true } },
                },
                cookies: { get: () => '2' },
            }),
        ).toBe(false);

        expect(
            service.buildLoginInteractionResult(
                { prompt: { name: 'select_account' }, params: {} },
                'u-2',
            ),
        ).toEqual({
            select_account: {},
            login: { accountId: 'u-2', remember: true },
        });
    });

    it('scopes roles, app_roles, and permissions claims to signing-in clientId for multi-app accounts', async () => {
        await service.onModuleInit();
        const getUserAppRoleCodes = jest.fn(async (_uid: string, appCode: string) =>
            appCode === 'clinic-app' ? ['CLINIC_ADMIN'] : appCode === 'sc-app' ? ['SC_VIEWER'] : [],
        );
        (rbacService as any).getUserAppRoleCodes = getUserAppRoleCodes;

        usersService.findById.mockResolvedValue({
            id: 'user-multi',
            email: 'hengkakada@krongdevs.org',
            isEmailVerified: true,
            phone: null,
            isPhoneVerified: false,
        });
        rbacService.getUserRoleCodes.mockImplementation(async (_uid: string, appCode?: string) => {
            if (appCode === 'clinic-app') return ['SUPER_ADMIN', 'CLINIC_ADMIN'];
            if (appCode === 'sc-app') return ['SUPER_ADMIN', 'SC_VIEWER'];
            return ['SUPER_ADMIN', 'CLINIC_ADMIN', 'SC_VIEWER'];
        });
        rbacService.getUserPermissions.mockImplementation(async (_uid: string, appCode?: string) => {
            if (appCode === 'clinic-app') return ['clinic:read'];
            if (appCode === 'sc-app') return ['sc:read'];
            return ['clinic:read', 'sc:read'];
        });
        appsService.findByCode.mockResolvedValue({ appCode: 'clinic-app', rbacMode: 'CENTRALIZED' });

        const findAccount = (service as any).savedConfiguration.findAccount;
        const clinicAccount = await findAccount(
            { oidc: { client: { clientId: 'clinic-app' } } },
            'user-multi',
        );
        const clinicClaims = await clinicAccount.claims('id_token', 'openid roles permissions');
        expect(clinicClaims.roles).toEqual(['SUPER_ADMIN', 'CLINIC_ADMIN']);
        expect(clinicClaims.app_roles).toEqual(['CLINIC_ADMIN']);
        expect(clinicClaims['https://angkorgate.com/app_roles']).toEqual(['CLINIC_ADMIN']);
        expect(clinicClaims.permissions).toEqual(['clinic:read']);

        const customizer = (service as any).savedConfiguration.formats.customizers.jwt;
        const scPayload: Record<string, unknown> = {};
        await customizer(
            { oidc: { client: { clientId: 'sc-app' } } },
            { accountId: 'user-multi', scope: 'openid roles permissions', clientId: 'sc-app' },
            { payload: scPayload },
        );
        expect(scPayload.roles).toEqual(['SUPER_ADMIN', 'SC_VIEWER']);
        expect(scPayload.app_roles).toEqual(['SC_VIEWER']);
        expect(scPayload.permissions).toEqual(['sc:read']);

        // Console client keeps full unscoped roles & permissions
        const consolePayload: Record<string, unknown> = {};
        await customizer(
            { oidc: { client: { clientId: 'angkorgate-console' } } },
            {
                accountId: 'user-multi',
                scope: 'openid roles permissions',
                clientId: 'angkorgate-console',
            },
            { payload: consolePayload },
        );
        expect(consolePayload.roles).toEqual(['SUPER_ADMIN', 'CLINIC_ADMIN', 'SC_VIEWER']);
        expect(consolePayload.app_roles).toBeUndefined();
    });

    it('enforces clientBasedCORS against client origins and requires PKCE for public clients', async () => {
        await service.onModuleInit();
        const cfg = (service as any).savedConfiguration;
        const client = {
            redirectUris: ['https://app.example.com/callback'],
            postLogoutRedirectUris: ['https://app.example.com/logout'],
            clientAuthMethod: 'none',
            require_pkce: false,
        };
        expect(cfg.clientBasedCORS({}, 'https://app.example.com', client)).toBe(true);
        expect(cfg.clientBasedCORS({}, 'https://evil.example.com', client)).toBe(false);
        expect(cfg.pkce.required({}, client)).toBe(true);
        expect(cfg.pkce.required({}, { clientAuthMethod: 'client_secret_basic', require_pkce: false })).toBe(false);
    });

    it('does not include all claims when scope is empty and fails closed without cookie secret in production', async () => {
        await service.onModuleInit();
        usersService.findById.mockResolvedValue({
            id: 'user-empty-scope',
            email: 'secret@example.com',
            isEmailVerified: true,
            phone: '+85512345678',
            isPhoneVerified: true,
        });
        rbacService.getUserRoleCodes.mockResolvedValue(['ADMIN']);
        rbacService.getUserPermissions.mockResolvedValue(['*:*']);

        const findAccount = (service as any).savedConfiguration.findAccount;
        const account = await findAccount({ oidc: { client: { clientId: 'test-client' } } }, 'user-empty-scope');
        const claims = await account.claims('id_token', '');
        expect(claims).toEqual({ sub: 'user-empty-scope' });

        const prevEnv = process.env.NODE_ENV;
        process.env.NODE_ENV = 'production';
        try {
            config.get.mockImplementation((key: string) => {
                if (key === 'OIDC_ISSUER') return 'https://auth.example.com/oidc';
                return null;
            });
            await expect(service.onModuleInit()).rejects.toThrow(/OIDC_COOKIE_SECRET/);
        } finally {
            process.env.NODE_ENV = prevEnv;
        }
    });
});
