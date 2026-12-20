import * as dns from 'node:dns/promises';
import * as net from 'node:net';

const CONTROL_CHARS_RE = /[\x00-\x1F\x7F]/;

export function hasControlChars(value: string): boolean {
    return CONTROL_CHARS_RE.test(value);
}

function normalizeHost(hostname: string): string {
    return hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');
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

    if (net.isIPv6(clean)) {
        if (clean === '::' || clean === '0:0:0:0:0:0:0:0') return true;
        if (clean.startsWith('fe80:') || clean.startsWith('fd00:ec2:')) return true;
        if (clean.startsWith('::ffff:')) {
            return isBlockedMetadataOrLinkLocalIp(clean.slice('::ffff:'.length));
        }
    }

    return false;
}

export function isLoopbackAddress(hostnameOrIp: string): boolean {
    const clean = normalizeHost(hostnameOrIp);
    if (!clean) return false;
    if (clean === 'localhost' || clean.endsWith('.localhost')) return true;
    if (clean === '::1' || clean === '0:0:0:0:0:0:0:1') return true;
    if (net.isIPv4(clean)) {
        return clean.startsWith('127.');
    }
    if (clean.startsWith('::ffff:')) {
        return isLoopbackAddress(clean.slice('::ffff:'.length));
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
    if (net.isIP(host)) {
        if (isBlockedMetadataOrLinkLocalIp(host)) {
            throw new Error(`${label} points to a blocked metadata or link-local IP.`);
        }
        if (process.env.NODE_ENV === 'production' && options.blockLoopbackInProd && isLoopbackAddress(host)) {
            throw new Error(`${label} cannot resolve to loopback in production.`);
        }
        return;
    }

    try {
        const records = await dns.lookup(host, { all: true });
        for (const rec of records) {
            if (isBlockedMetadataOrLinkLocalIp(rec.address)) {
                throw new Error(`${label} resolved to a blocked metadata or link-local IP.`);
            }
            if (
                process.env.NODE_ENV === 'production' &&
                options.blockLoopbackInProd &&
                isLoopbackAddress(rec.address)
            ) {
                throw new Error(`${label} resolved to a loopback address in production.`);
            }
        }
    } catch (err) {
        if (err instanceof Error && err.message.includes('blocked')) {
            throw err;
        }
        if (err instanceof Error && err.message.includes('loopback')) {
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
