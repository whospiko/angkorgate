import {
    isBlockedMetadataHostname,
    isBlockedMetadataOrLinkLocalIp,
    validateSafeOutboundUrl,
    validateSafeWebOrigin,
} from './url-security.util';

describe('url-security.util', () => {
    const prevEnv = process.env.NODE_ENV;

    afterEach(() => {
        process.env.NODE_ENV = prevEnv;
    });

    it('blocks cloud metadata and link-local IP addresses', () => {
        expect(isBlockedMetadataOrLinkLocalIp('169.254.169.254')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('169.254.170.2')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('100.100.100.200')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('0.0.0.0')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('fe80::1')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('::ffff:169.254.169.254')).toBe(true);
        expect(isBlockedMetadataHostname('metadata.google.internal')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('8.8.8.8')).toBe(false);
    });

    it('blocks SSRF metadata, non-http protocols, credentials, and HTTP in production', () => {
        expect(() =>
            validateSafeOutboundUrl('http://169.254.169.254/latest/meta-data/'),
        ).toThrow();
        expect(() =>
            validateSafeOutboundUrl('http://metadata.google.internal/computeMetadata/v1/'),
        ).toThrow();
        expect(() =>
            validateSafeOutboundUrl('file:///etc/passwd'),
        ).toThrow();
        expect(() =>
            validateSafeOutboundUrl('https://user:pass@sms.example.com/hook'),
        ).toThrow();

        process.env.NODE_ENV = 'production';
        expect(() =>
            validateSafeOutboundUrl('http://sms.example.com/hook', {
                requireHttpsInProd: true,
            }),
        ).toThrow();
        expect(() =>
            validateSafeOutboundUrl('https://127.0.0.1:8080/hook', {
                blockLoopbackInProd: true,
            }),
        ).toThrow();
        expect(
            validateSafeOutboundUrl('https://sms-gateway.internal/send', {
                requireHttpsInProd: true,
                blockLoopbackInProd: true,
            }).hostname,
        ).toBe('sms-gateway.internal');
    });

    it('validates strict WebAuthn origins and rejects javascript:/credentials/query', () => {
        expect(() => validateSafeWebOrigin('javascript:alert(1)')).toThrow();
        expect(() =>
            validateSafeWebOrigin('https://auth.example.com/callback', { allowPath: false }),
        ).toThrow();
        expect(() =>
            validateSafeWebOrigin('https://auth.example.com?x=1', { allowPath: true }),
        ).toThrow();
        expect(
            validateSafeWebOrigin('https://auth.example.com', { allowPath: false }).origin,
        ).toBe('https://auth.example.com');
    });
});
