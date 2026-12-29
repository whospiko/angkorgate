import * as dns from 'node:dns/promises';
import * as net from 'node:net';

const CONTROL_CHARS_RE = /[\x00-\x1F\x7F]/;

class UnsafeOutboundHostError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'UnsafeOutboundHostError';
    }
}

export function hasControlChars(value: string): boolean {
    return CONTROL_CHARS_RE.test(value);
}

function normalizeHost(hostname: string): string {
    return hostname.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
}

function stripIpv6ZoneId(ip: string): string {
    const zoneIdx = ip.indexOf('%');
    return zoneIdx === -1 ? ip : ip.slice(0, zoneIdx);
}

/**
 * Parses a valid IPv6 address (compressed, expanded, or with trailing dotted-quad IPv4)
 * into exactly 8 16-bit unsigned integer hextets.
 */
function parseIpv6Hextets(ip: string): number[] | null {
    const withoutZone = stripIpv6ZoneId(ip);
    if (!net.isIPv6(withoutZone)) return null;

    const halves = withoutZone.split('::');
    if (halves.length > 2) return null;

    const parseGroups = (part: string): number[] | null => {
        if (!part) return [];
        const rawGroups = part.split(':');
        const result: number[] = [];
        for (let i = 0; i < rawGroups.length; i++) {
            const g = rawGroups[i];
            if (g.includes('.')) {
                // Dotted-quad IPv4 suffix is only valid as the final segment
                if (i !== rawGroups.length - 1 || !net.isIPv4(g)) return null;
                const [a, b, c, d] = g.split('.').map(Number);
                result.push(((a << 8) | b) & 0xffff, ((c << 8) | d) & 0xffff);
            } else {
                const value = parseInt(g, 16);
                if (Number.isNaN(value) || value < 0 || value > 0xffff) return null;
                result.push(value);
            }
        }
        return result;
    };

    const left = parseGroups(halves[0]);
    if (!left) return null;

    if (halves.length === 1) {
        return left.length === 8 ? left : null;
    }

    const right = parseGroups(halves[1]);
    if (!right) return null;

    const missing = 8 - left.length - right.length;
    if (missing < 0) return null;

    return [...left, ...new Array<number>(missing).fill(0), ...right];
}

function formatIpv4FromHextets(hi: number, lo: number): string {
    const a = (hi >> 8) & 0xff;
    const b = hi & 0xff;
    const c = (lo >> 8) & 0xff;
    const d = lo & 0xff;
    return `${a}.${b}.${c}.${d}`;
}

/**
 * Extracts an embedded IPv4 address from IPv6 embedding schemes:
 * - IPv4-mapped:     ::ffff:0:0/96  (dotted-quad, hex, or expanded)
 * - IPv4-compatible: ::/96          (excluding :: and ::1)
 * - NAT64:           64:ff9b::/96
 * - 6to4:            2002::/16      (hextets 1 and 2)
 */
function extractEmbeddedIpv4(hextets: number[]): string | null {
    const prefixZero5 =
        hextets[0] === 0 &&
        hextets[1] === 0 &&
        hextets[2] === 0 &&
        hextets[3] === 0 &&
        hextets[4] === 0;

    if (prefixZero5 && hextets[5] === 0xffff) {
        return formatIpv4FromHextets(hextets[6], hextets[7]);
    }
    if (prefixZero5 && hextets[5] === 0 && !(hextets[6] === 0 && hextets[7] <= 1)) {
        return formatIpv4FromHextets(hextets[6], hextets[7]);
    }
    if (
        hextets[0] === 0x0064 &&
        hextets[1] === 0xff9b &&
        hextets[2] === 0 &&
        hextets[3] === 0 &&
        hextets[4] === 0 &&
        hextets[5] === 0
    ) {
        return formatIpv4FromHextets(hextets[6], hextets[7]);
    }
    if (hextets[0] === 0x2002) {
        return formatIpv4FromHextets(hextets[1], hextets[2]);
    }

    return null;
}

/**
 * Checks whether an IP address (v4 or v6) belongs to cloud metadata,
 * unspecified, or link-local ranges that must never be contacted via SSRF.
 */
export function isBlockedMetadataOrLinkLocalIp(ip: string): boolean {
    const clean = normalizeHost(ip);
    if (!clean) return true;

    if (net.isIPv4(clean)) {
        const octets = clean.split('.').map(Number);
        const [a, b] = octets;
        // 0.0.0.0/8 (unspecified), 169.254.0.0/16 (AWS/Azure/GCP link-local metadata), 100.100.100.200 (Alibaba metadata)
        if (a === 0) return true;
        if (a === 169 && b === 254) return true;
        if (clean === '100.100.100.200') return true;
        return false;
    }

    const hextets = parseIpv6Hextets(clean);
    if (hextets) {
        // :: (unspecified)
        if (hextets.every((h) => h === 0)) return true;
        // fe80::/10 (IPv6 link-local: fe80:: through febf::)
        if ((hextets[0] & 0xffc0) === 0xfe80) return true;
        // fd00:ec2::/32 (AWS IPv6 Instance Metadata Service)
        if (hextets[0] === 0xfd00 && hextets[1] === 0x0ec2) return true;
        // Embedded IPv4 (IPv4-mapped, IPv4-compatible, NAT64, 6to4)
        const embeddedIpv4 = extractEmbeddedIpv4(hextets);
        if (embeddedIpv4) {
            return isBlockedMetadataOrLinkLocalIp(embeddedIpv4);
        }
    }

    return false;
}

export function isLoopbackAddress(hostnameOrIp: string): boolean {
    const clean = normalizeHost(hostnameOrIp);
    if (!clean) return false;
    if (clean === 'localhost' || clean.endsWith('.localhost')) return true;
    if (net.isIPv4(clean)) {
        return clean.startsWith('127.');
    }
    const hextets = parseIpv6Hextets(clean);
    if (hextets) {
        // ::1 (IPv6 loopback, including expanded 0:0:0:0:0:0:0:1)
        if (hextets.slice(0, 7).every((h) => h === 0) && hextets[7] === 1) return true;
        // Embedded IPv4 (IPv4-mapped, IPv4-compatible, NAT64, 6to4)
        const embeddedIpv4 = extractEmbeddedIpv4(hextets);
        if (embeddedIpv4) {
            return isLoopbackAddress(embeddedIpv4);
        }
    }
    return false;
}

export function isBlockedMetadataHostname(hostname: string): boolean {
    const clean = normalizeHost(hostname);
    if (!clean) return true;
    if (
        clean === 'metadata.google.internal' ||
        clean === 'metadata.goog' ||
        clean === 'metadata' ||
        clean.endsWith('.internal.cloudapp.net')
    ) {
        return true;
    }
    return isBlockedMetadataOrLinkLocalIp(clean);
}

/**
 * Validates an external URL used for webhooks or API calls (prevents SSRF to metadata/loopback).
 */
export function validateSafeOutboundUrl(
    raw: string,
    options: {
        label?: string;
        requireHttpsInProd?: boolean;
        blockLoopbackInProd?: boolean;
    } = {},
): URL {
    const label = options.label || 'URL';
    const trimmed = raw.trim();
    if (!trimmed || hasControlChars(trimmed)) {
        throw new Error(`${label} contains invalid control characters.`);
    }

    let parsed: URL;
    try {
        parsed = new URL(trimmed);
    } catch {
        throw new Error(`${label} must be a valid URL.`);
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error(`${label} must use http:// or https://.`);
    }

    if (parsed.username || parsed.password) {
        throw new Error(`${label} must not contain embedded credentials.`);
    }

    const isProd = process.env.NODE_ENV === 'production';
    if (isProd && options.requireHttpsInProd && parsed.protocol !== 'https:' && !isLoopbackAddress(parsed.hostname)) {
        throw new Error(`${label} must use https:// in production.`);
    }

    if (isBlockedMetadataHostname(parsed.hostname)) {
        throw new Error(`${label} points to a blocked metadata or link-local address.`);
    }

    if (isProd && options.blockLoopbackInProd && isLoopbackAddress(parsed.hostname)) {
        throw new Error(`${label} cannot point to loopback/localhost in production.`);
    }

    return parsed;
}

/**
 * Runtime DNS rebinding check prior to outbound webhook fetch.
 */
export async function assertSafeResolvedHost(
    url: URL,
    options: { blockLoopbackInProd?: boolean; label?: string } = {},
): Promise<void> {
    const label = options.label || 'URL';
    const host = normalizeHost(url.hostname);
    const ipCandidate = stripIpv6ZoneId(host);
    const isProd = process.env.NODE_ENV === 'production';

    if (net.isIP(ipCandidate)) {
        if (isBlockedMetadataOrLinkLocalIp(ipCandidate)) {
            throw new UnsafeOutboundHostError(`${label} points to a blocked metadata or link-local IP.`);
        }
        if (isProd && options.blockLoopbackInProd && isLoopbackAddress(ipCandidate)) {
            throw new UnsafeOutboundHostError(`${label} cannot resolve to loopback in production.`);
        }
        return;
    }

    if (isBlockedMetadataHostname(host)) {
        throw new UnsafeOutboundHostError(`${label} points to a blocked metadata or link-local address.`);
    }
    if (isProd && options.blockLoopbackInProd && isLoopbackAddress(host)) {
        throw new UnsafeOutboundHostError(`${label} cannot resolve to loopback in production.`);
    }

    try {
        const records = await dns.lookup(host, { all: true });
        for (const rec of records) {
            if (isBlockedMetadataOrLinkLocalIp(rec.address)) {
                throw new UnsafeOutboundHostError(`${label} resolved to a blocked metadata or link-local IP.`);
            }
            if (isProd && options.blockLoopbackInProd && isLoopbackAddress(rec.address)) {
                throw new UnsafeOutboundHostError(`${label} resolved to a loopback address in production.`);
            }
        }
    } catch (err) {
        if (err instanceof UnsafeOutboundHostError) {
            throw err;
        }
        // If DNS fails in offline unit tests or transient lookup, let fetch handle connectivity
    }
}

/**
 * Validates an HTTP(S) web URL or strict origin (no credentials, query, or fragment).
 */
export function validateSafeWebOrigin(
    raw: string,
    options: { label?: string; allowPath?: boolean } = {},
): URL {
    const label = options.label || 'URL';
    const trimmed = raw.trim();
    if (!trimmed || hasControlChars(trimmed)) {
        throw new Error(`${label} contains invalid characters.`);
    }

    let parsed: URL;
    try {
        parsed = new URL(trimmed);
    } catch {
        throw new Error(`${label} must be a valid http(s):// URL.`);
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        throw new Error(`${label} must use http:// or https://.`);
    }
    if (parsed.username || parsed.password) {
        throw new Error(`${label} must not contain embedded credentials.`);
    }
    if (parsed.search || parsed.hash) {
        throw new Error(`${label} must not include query parameters or URL fragments.`);
    }
    if (!options.allowPath && parsed.pathname !== '/') {
        throw new Error(`${label} must be a pure origin without a path (e.g. https://auth.example.com).`);
    }
    if (isBlockedMetadataHostname(parsed.hostname)) {
        throw new Error(`${label} points to a blocked metadata or link-local address.`);
    }

    return parsed;
}
