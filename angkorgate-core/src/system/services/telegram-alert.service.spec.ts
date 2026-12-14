import { BadRequestException } from '@nestjs/common';
import { RuntimeConfigService } from './runtime-config.service';
import {
    classifyMutationAction,
    escapeTelegramHtml,
    sanitizeTelegramDetails,
    TelegramAlertService,
} from './telegram-alert.service';

function makeRuntimeConfigStub(overrides: Record<string, string> = {}): RuntimeConfigService {
    const store: Record<string, string> = {
        TELEGRAM_LOGIN_BOT_ENABLED: 'false',
        TELEGRAM_LOGIN_BOT_TOKEN: '',
        TELEGRAM_LOGIN_CHAT_ID: '',
        TELEGRAM_LOGIN_THREAD_ID: '',
        TELEGRAM_LOGIN_ALERT_SUCCESS: 'true',
        TELEGRAM_LOGIN_ALERT_FAILURE: 'true',
        TELEGRAM_AUDIT_BOT_ENABLED: 'false',
        TELEGRAM_AUDIT_BOT_TOKEN: '',
        TELEGRAM_AUDIT_CHAT_ID: '',
        TELEGRAM_AUDIT_THREAD_ID: '',
        TELEGRAM_AUDIT_INCLUDE_DELETE: 'true',
        ...overrides,
    };

    return {
        get: jest.fn((key: string, fallback = '') => store[key] ?? fallback),
        getBoolean: jest.fn((key: string, fallback = false) => {
            const raw = store[key];
            if (raw === undefined || raw === '') return fallback;
            return raw.toLowerCase() === 'true' || raw === '1';
        }),
    } as unknown as RuntimeConfigService;
}

describe('TelegramAlertService helpers', () => {
    it('classifies create, update, and delete actions while excluding login and reveal events', () => {
        expect(classifyMutationAction('user.created')).toBe('CREATE');
        expect(classifyMutationAction('app.created')).toBe('CREATE');
        expect(classifyMutationAction('role.assigned')).toBe('CREATE');

        expect(classifyMutationAction('user.updated')).toBe('UPDATE');
        expect(classifyMutationAction('runtime_config.updated')).toBe('UPDATE');
        expect(classifyMutationAction('app.toggled')).toBe('UPDATE');

        expect(classifyMutationAction('api_key.revoked')).toBe('DELETE');
        expect(classifyMutationAction('role.deleted')).toBe('DELETE');
        expect(classifyMutationAction('user.deactivated')).toBe('DELETE');

        expect(classifyMutationAction('auth.login.success')).toBeNull();
        expect(classifyMutationAction('auth.login.failed')).toBeNull();
        expect(classifyMutationAction('auth.passwordless.verified')).toBeNull();
        expect(classifyMutationAction('auth.oauth.google.login')).toBeNull();
        expect(classifyMutationAction('app.secret_revealed')).toBeNull();
        expect(classifyMutationAction('step_up.verified')).toBeNull();
    });

    it('escapes HTML special characters and scrubs sensitive fields', () => {
        expect(escapeTelegramHtml('<script>a & b</script>')).toBe(
            '&lt;script&gt;a &amp; b&lt;/script&gt;',
        );

        const safe = sanitizeTelegramDetails({
            email: 'admin@angkorgate.local',
            password: 'super-secret-password',
            clientSecret: 'sec_123',
            token: 'tok_abc',
            apiKey: 'ak_xyz',
            roleCodes: ['ADMIN', 'OPS'],
        });

        expect(safe).toEqual({
            email: 'admin@angkorgate.local',
            roleCodes: 'ADMIN, OPS',
        });
    });
});

describe('TelegramAlertService dispatch', () => {
    const originalNodeEnv = process.env.NODE_ENV;
    const originalFetch = global.fetch;

    afterEach(() => {
        process.env.NODE_ENV = originalNodeEnv;
        global.fetch = originalFetch;
        jest.restoreAllMocks();
    });

    it('dispatches login success and failure messages when enabled and honors toggles', async () => {
        process.env.NODE_ENV = 'production';
        const fetchMock = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({ ok: true }),
        });
        global.fetch = fetchMock as unknown as typeof fetch;

        const config = makeRuntimeConfigStub({
            TELEGRAM_LOGIN_BOT_ENABLED: 'true',
            TELEGRAM_LOGIN_BOT_TOKEN: '12345:LOGIN_BOT',
            TELEGRAM_LOGIN_CHAT_ID: '-100999888',
            TELEGRAM_LOGIN_THREAD_ID: '42',
            TELEGRAM_LOGIN_ALERT_SUCCESS: 'true',
            TELEGRAM_LOGIN_ALERT_FAILURE: 'true',
        });
        const service = new TelegramAlertService(config);

        service.notifyLogin({
            outcome: 'success',
            method: 'password',
            identifier: 'admin@angkorgate.local',
            userId: 'user-1',
            ipAddress: '1.2.3.4',
        });

        service.notifyLogin({
            outcome: 'failure',
            method: 'passkey',
            identifier: 'hacker@example.com',
            reason: 'Invalid assertion',
            ipAddress: '9.8.7.6',
        });

        await Promise.resolve();
        await Promise.resolve();

        expect(fetchMock).toHaveBeenCalledTimes(2);
        const [firstUrl, firstInit] = fetchMock.mock.calls[0] as [string, RequestInit];
        expect(firstUrl).toBe('https://api.telegram.org/bot12345:LOGIN_BOT/sendMessage');
        const firstBody = JSON.parse(String(firstInit.body)) as Record<string, unknown>;
        expect(firstBody.chat_id).toBe('-100999888');
        expect(firstBody.message_thread_id).toBe(42);
        expect(String(firstBody.text)).toContain('Login Success');

        const secondBody = JSON.parse(
            String((fetchMock.mock.calls[1] as [string, RequestInit])[1].body),
        ) as Record<string, unknown>;
        expect(String(secondBody.text)).toContain('Login Failed');
        expect(String(secondBody.text)).toContain('Invalid assertion');
    });

    it('skips login success alerts when TELEGRAM_LOGIN_ALERT_SUCCESS is false', async () => {
        process.env.NODE_ENV = 'production';
        const fetchMock = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({ ok: true }),
        });
        global.fetch = fetchMock as unknown as typeof fetch;

        const service = new TelegramAlertService(
            makeRuntimeConfigStub({
                TELEGRAM_LOGIN_BOT_ENABLED: 'true',
                TELEGRAM_LOGIN_BOT_TOKEN: '12345:LOGIN_BOT',
                TELEGRAM_LOGIN_CHAT_ID: '-100999888',
                TELEGRAM_LOGIN_ALERT_SUCCESS: 'false',
                TELEGRAM_LOGIN_ALERT_FAILURE: 'true',
            }),
        );

        service.notifyLogin({ outcome: 'success', method: 'password' });
        service.notifyLogin({ outcome: 'failure', method: 'password', reason: 'Bad password' });
        await Promise.resolve();

        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('dispatches create/update alerts to audit bot and skips deletes when disabled', async () => {
        process.env.NODE_ENV = 'production';
        const fetchMock = jest.fn().mockResolvedValue({
            ok: true,
            status: 200,
            json: async () => ({ ok: true }),
        });
        global.fetch = fetchMock as unknown as typeof fetch;

        const service = new TelegramAlertService(
            makeRuntimeConfigStub({
                TELEGRAM_AUDIT_BOT_ENABLED: 'true',
                TELEGRAM_AUDIT_BOT_TOKEN: '99999:AUDIT_BOT',
                TELEGRAM_AUDIT_CHAT_ID: '-100111222',
                TELEGRAM_AUDIT_INCLUDE_DELETE: 'false',
            }),
        );

        service.notifyAuditMutation({
            action: 'app.created',
            entity: 'app_setting',
            entityId: 'clinic-web',
            actorId: 'admin-1',
            newValue: { name: 'Clinic Portal', clientSecret: 'never-send' },
        });
        service.notifyAuditMutation({
            action: 'app.deleted',
            entity: 'app_setting',
            entityId: 'old-app',
        });
        service.notifyAuditMutation({
            action: 'auth.login.failed',
            entity: 'user',
            entityId: 'user-1',
        });

        await Promise.resolve();

        expect(fetchMock).toHaveBeenCalledTimes(1);
        const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
        expect(url).toBe('https://api.telegram.org/bot99999:AUDIT_BOT/sendMessage');
        const body = JSON.parse(String(init.body)) as Record<string, unknown>;
        expect(String(body.text)).toContain('CREATE');
        expect(String(body.text)).toContain('Clinic Portal');
        expect(String(body.text)).not.toContain('never-send');
    });

    it('validates config and surfaces Telegram errors on sendTestAlert', async () => {
        const unconfigured = new TelegramAlertService(makeRuntimeConfigStub());
        await expect(unconfigured.sendTestAlert('login')).rejects.toThrow(BadRequestException);

        const fetchMock = jest
            .fn()
            .mockResolvedValueOnce({
                ok: true,
                status: 200,
                json: async () => ({ ok: true }),
            })
            .mockResolvedValueOnce({
                ok: false,
                status: 400,
                json: async () => ({ ok: false, description: 'Bad Request: chat not found' }),
            });
        global.fetch = fetchMock as unknown as typeof fetch;

        const configured = new TelegramAlertService(
            makeRuntimeConfigStub({
                TELEGRAM_AUDIT_BOT_ENABLED: 'true',
                TELEGRAM_AUDIT_BOT_TOKEN: '99999:AUDIT_BOT',
                TELEGRAM_AUDIT_CHAT_ID: '-100111222',
            }),
        );

        const ok = await configured.sendTestAlert('audit');
        expect(ok.message).toContain('-100111222');

        await expect(configured.sendTestAlert('audit')).rejects.toThrow(
            /chat not found/,
        );
    });
});
