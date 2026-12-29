import {
    assertSafeResolvedHost,
    isBlockedMetadataHostname,
    isBlockedMetadataOrLinkLocalIp,
    isLoopbackAddress,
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
        expect(isBlockedMetadataOrLinkLocalIp('::')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('0:0:0:0:0:0:0:0')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('fe80::1')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('fe80::1%eth0')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('fe90::1')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('febf:ffff:ffff:ffff:ffff:ffff:ffff:ffff')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('fec0::1')).toBe(false);
        expect(isBlockedMetadataOrLinkLocalIp('fd00:ec2::254')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('0fd00:0ec2::254')).toBe(false);
        expect(isBlockedMetadataOrLinkLocalIp('::ffff:169.254.169.254')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('::ffff:a9fe:a9fe')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('0:0:0:0:0:ffff:a9fe:a9fe')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('0000:0000:0000:0000:0000:ffff:169.254.169.254')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('::ffff:6464:64c8')).toBe(true); // 100.100.100.200
        expect(isBlockedMetadataOrLinkLocalIp('::ffff:0.0.0.0')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('::ffff:0:0')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('::ffff:8.8.8.8')).toBe(false);
        expect(isBlockedMetadataOrLinkLocalIp('::ffff:0808:0808')).toBe(false);
        expect(isBlockedMetadataHostname('metadata.google.internal')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('8.8.8.8')).toBe(false);
    });

    it('detects IPv4, IPv6, and IPv6-mapped IPv4 loopback addresses', () => {
        expect(isLoopbackAddress('localhost')).toBe(true);
        expect(isLoopbackAddress('sub.localhost')).toBe(true);
        expect(isLoopbackAddress('127.0.0.1')).toBe(true);
        expect(isLoopbackAddress('127.5.6.7')).toBe(true);
        expect(isLoopbackAddress('::1')).toBe(true);
        expect(isLoopbackAddress('0:0:0:0:0:0:0:1')).toBe(true);
        expect(isLoopbackAddress('::ffff:127.0.0.1')).toBe(true);
        expect(isLoopbackAddress('::ffff:7f00:1')).toBe(true);
        expect(isLoopbackAddress('0:0:0:0:0:ffff:7f00:0001')).toBe(true);
        expect(isLoopbackAddress('0:0:0:0:0:ffff:127.0.0.1')).toBe(true);
        expect(isLoopbackAddress('::ffff:8.8.8.8')).toBe(false);
        expect(isLoopbackAddress('example.com')).toBe(false);
    });

    it('blocks Node-normalized hex IPv6-mapped metadata and loopback URLs', async () => {
        expect(() =>
            validateSafeOutboundUrl('http://[::ffff:169.254.169.254]/latest/meta-data/'),
        ).toThrow(/blocked/i);
        expect(() =>
            validateSafeOutboundUrl('http://[::ffff:a9fe:a9fe]/latest/meta-data/'),
        ).toThrow(/blocked/i);
        expect(() =>
            validateSafeOutboundUrl('http://[0:0:0:0:0:ffff:169.254.169.254]/'),
        ).toThrow(/blocked/i);
        expect(() =>
            validateSafeOutboundUrl('http://[febf::1]/'),
        ).toThrow(/blocked/i);

        await expect(
            assertSafeResolvedHost(new URL('http://[::ffff:169.254.169.254]/')),
        ).rejects.toThrow(/blocked/i);
        await expect(
            assertSafeResolvedHost(new URL('http://[::ffff:a9fe:a9fe]/')),
        ).rejects.toThrow(/blocked/i);

        process.env.NODE_ENV = 'production';
        expect(() =>
            validateSafeOutboundUrl('https://[::ffff:127.0.0.1]/hook', {
                blockLoopbackInProd: true,
            }),
        ).toThrow(/loopback/i);
        expect(() =>
            validateSafeOutboundUrl('https://[0:0:0:0:0:ffff:7f00:1]/hook', {
                blockLoopbackInProd: true,
            }),
        ).toThrow(/loopback/i);
        await expect(
            assertSafeResolvedHost(new URL('https://[::ffff:127.0.0.1]/hook'), {
                blockLoopbackInProd: true,
            }),
        ).rejects.toThrow(/loopback/i);
        await expect(
            assertSafeResolvedHost(new URL('https://[::ffff:7f00:1]/hook'), {
                blockLoopbackInProd: true,
            }),
        ).rejects.toThrow(/loopback/i);
        await expect(
            assertSafeResolvedHost(new URL('https://[::1]/hook'), {
                blockLoopbackInProd: true,
            }),
        ).rejects.toThrow(/loopback/i);
    });

    it('blocks trailing-dot metadata/loopback hostnames and checks hostnames before DNS lookup', async () => {
        expect(isBlockedMetadataHostname('metadata.google.internal.')).toBe(true);
        expect(isBlockedMetadataHostname('metadata.')).toBe(true);
        expect(isBlockedMetadataHostname('foo.internal.cloudapp.net.')).toBe(true);
        expect(isLoopbackAddress('localhost.')).toBe(true);
        expect(isLoopbackAddress('sub.localhost.')).toBe(true);

        await expect(
            assertSafeResolvedHost(new URL('http://metadata.google.internal./computeMetadata/v1/')),
        ).rejects.toThrow(/blocked/i);
        await expect(
            assertSafeResolvedHost(new URL('http://metadata./')),
        ).rejects.toThrow(/blocked/i);

        process.env.NODE_ENV = 'production';
        await expect(
            assertSafeResolvedHost(new URL('https://localhost./hook'), {
                blockLoopbackInProd: true,
            }),
        ).rejects.toThrow(/loopback/i);
        await expect(
            assertSafeResolvedHost(new URL('https://sub.localhost./hook'), {
                blockLoopbackInProd: true,
            }),
        ).rejects.toThrow(/loopback/i);
    });

    it('blocks IPv4-compatible, NAT64, and 6to4 embedded metadata/loopback IPv6 addresses', () => {
        // IPv4-compatible (::/96)
        expect(isBlockedMetadataOrLinkLocalIp('::169.254.169.254')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('::a9fe:a9fe')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('::8.8.8.8')).toBe(false);
        expect(isLoopbackAddress('::127.0.0.1')).toBe(true);
        expect(isLoopbackAddress('::7f00:1')).toBe(true);
        expect(isLoopbackAddress('::8.8.8.8')).toBe(false);

        // NAT64 (64:ff9b::/96)
        expect(isBlockedMetadataOrLinkLocalIp('64:ff9b::169.254.169.254')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('64:ff9b::a9fe:a9fe')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('64:ff9b::8.8.8.8')).toBe(false);
        expect(isLoopbackAddress('64:ff9b::127.0.0.1')).toBe(true);
        expect(isLoopbackAddress('64:ff9b::7f00:1')).toBe(true);
        expect(isLoopbackAddress('64:ff9b::8.8.8.8')).toBe(false);

        // 6to4 (2002::/16)
        expect(isBlockedMetadataOrLinkLocalIp('2002:a9fe:a9fe::1')).toBe(true);
        expect(isBlockedMetadataOrLinkLocalIp('2002:6464:64c8::1')).toBe(true); // 100.100.100.200
        expect(isBlockedMetadataOrLinkLocalIp('2002:0808:0808::1')).toBe(false);
        expect(isLoopbackAddress('2002:7f00:0001::1')).toBe(true);
        expect(isLoopbackAddress('2002:0808:0808::1')).toBe(false);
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
