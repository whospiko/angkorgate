import type { CorsOptions } from '@nestjs/common/interfaces/external/cors-options.interface';
import {
    buildAllowedCorsOrigins,
    resolveCorsOptions,
    shouldEnableSwagger,
} from './configure-app';

type OriginCallback = (err: Error | null, allow?: boolean) => void;
type OriginFn = (requestOrigin: string | undefined, callback: OriginCallback) => void;

function checkOrigin(cors: CorsOptions, requestOrigin: string | undefined): Promise<boolean | undefined> {
    return new Promise((resolve, reject) => {
        const fn = cors.origin as OriginFn;
        fn(requestOrigin, (err, allow) => {
            if (err) {
                reject(err);
                return;
            }
            resolve(allow);
        });
    });
}

describe('configure-app CORS resolver', () => {
    it('allows arbitrary origins in non-production when CORS_ORIGINS is unset', () => {
        const cors = resolveCorsOptions({ NODE_ENV: 'development' });
        expect(cors.origin).toBe(true);
        expect(cors.credentials).toBe(true);
    });

    it('collects and normalizes allowed origins from CORS_ORIGINS and app URL env vars', () => {
        const { origins, hasWildcard } = buildAllowedCorsOrigins({
            NODE_ENV: 'production',
            CORS_ORIGINS: 'https://admin.example.com/, https://portal.example.com/subpath, invalid-url',
            AG_PUBLIC_URL: 'https://auth.example.com/oidc',
            PUBLIC_CORE_URL: 'https://core.example.com',
            APP_WEB_URL: 'https://app.example.com:443',
            CONSOLE_URL: 'https://console.example.com',
            SIGNIN_URL: 'https://signin.example.com/login',
            PROFILE_URL: 'https://profile.example.com/me',
            WEBAUTHN_ORIGINS: 'https://passkey.example.com, *',
        });

        expect(hasWildcard).toBe(false);
        expect(Array.from(origins).sort()).toEqual([
            'https://admin.example.com',
            'https://app.example.com',
            'https://auth.example.com',
            'https://console.example.com',
            'https://core.example.com',
            'https://passkey.example.com',
            'https://portal.example.com',
            'https://profile.example.com',
            'https://signin.example.com',
        ]);
    });

    it('allows requests with no Origin or matching allowlist and blocks disallowed origins in production', async () => {
        const cors = resolveCorsOptions({
            NODE_ENV: 'production',
            CORS_ORIGINS: 'https://allowed.example.com',
            CONSOLE_URL: 'https://console.example.com/dashboard',
        });

        expect(cors.credentials).toBe(true);
        expect(typeof cors.origin).toBe('function');

        await expect(checkOrigin(cors, undefined)).resolves.toBe(true);
        await expect(checkOrigin(cors, '')).resolves.toBe(false);
        await expect(checkOrigin(cors, 'https://allowed.example.com')).resolves.toBe(true);
        await expect(checkOrigin(cors, 'https://console.example.com')).resolves.toBe(true);
        await expect(checkOrigin(cors, 'https://evil.example.com')).resolves.toBe(false);
        await expect(checkOrigin(cors, 'http://allowed.example.com')).resolves.toBe(false);
        await expect(checkOrigin(cors, 'https://user:pass@allowed.example.com')).resolves.toBe(false);
        await expect(checkOrigin(cors, 'https://allowed.example.com/evil')).resolves.toBe(false);
        await expect(checkOrigin(cors, 'https://allowed.example.com/')).resolves.toBe(false);
        await expect(checkOrigin(cors, ' https://allowed.example.com')).resolves.toBe(false);
        await expect(checkOrigin(cors, 'HTTPS://ALLOWED.EXAMPLE.COM')).resolves.toBe(false);
        await expect(checkOrigin(cors, 'null')).resolves.toBe(false);
    });

    it('gates Swagger exposure via shouldEnableSwagger()', () => {
        expect(shouldEnableSwagger({ NODE_ENV: 'development' })).toBe(true);
        expect(shouldEnableSwagger({ NODE_ENV: 'test' })).toBe(true);
        expect(shouldEnableSwagger({ NODE_ENV: 'production' })).toBe(false);
        expect(shouldEnableSwagger({ NODE_ENV: 'production', ENABLE_SWAGGER: 'false' })).toBe(false);
        expect(shouldEnableSwagger({ NODE_ENV: 'production', ENABLE_SWAGGER: 'true' })).toBe(true);
    });

    it('disables credentials when wildcard "*" is explicitly configured in CORS_ORIGINS', () => {
        const cors = resolveCorsOptions({
            NODE_ENV: 'production',
            CORS_ORIGINS: '*',
            APP_WEB_URL: 'https://console.example.com',
        });

        expect(cors.origin).toBe('*');
        expect(cors.credentials).toBe(false);
    });
});
