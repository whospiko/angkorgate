import {
    buildCuteAvatarPath,
    generateCuteAvatarSeed,
    generateDefaultCuteAvatarPath,
    isSafeAvatarUrl,
    normalizeCuteAvatarSeed,
    renderCuteAvatarSvg,
    resolveAvatarUrl,
} from './cute-avatar.util';

describe('cute-avatar.util', () => {
    it('generates unique seeds and avatar paths on each call', () => {
        const paths = new Set(
            Array.from({ length: 25 }, () => generateDefaultCuteAvatarPath()),
        );
        expect(paths.size).toBe(25);
        for (const p of paths) {
            expect(p).toMatch(/^\/auth\/avatars\/cute\/cute-[0-9a-f]{16}\.svg$/);
        }
    });

    it('renders deterministic, safe, cute SVG markup with high visual variety', () => {
        const seed = generateCuteAvatarSeed();
        const svgA = renderCuteAvatarSvg(seed);
        const svgB = renderCuteAvatarSvg(seed);

        expect(svgA).toBe(svgB);
        expect(svgA).toContain('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"');
        expect(svgA).not.toContain('<script');

        const variants = new Set(
            Array.from({ length: 40 }, (_, i) => renderCuteAvatarSvg(`account-${i}-${seed}`)),
        );
        expect(variants.size).toBe(40);
    });

    it('normalizes valid seeds and rejects unsafe inputs', () => {
        expect(normalizeCuteAvatarSeed('cute-abc_123.svg')).toBe('cute-abc_123');
        expect(normalizeCuteAvatarSeed('user-uuid-1')).toBe('user-uuid-1');
        expect(normalizeCuteAvatarSeed('../etc/passwd')).toBeNull();
        expect(normalizeCuteAvatarSeed('<script>alert(1)</script>')).toBeNull();
        expect(normalizeCuteAvatarSeed('')).toBeNull();
    });

    it('validates avatar URLs safely', () => {
        expect(isSafeAvatarUrl('/auth/avatars/cute/cute-1234.svg')).toBe(true);
        expect(isSafeAvatarUrl('https://cdn.example.com/a.png')).toBe(true);
        expect(isSafeAvatarUrl('http://localhost:8080/auth/avatars/cute/x.svg')).toBe(true);
        expect(isSafeAvatarUrl('javascript:alert(1)')).toBe(false);
        expect(isSafeAvatarUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
        expect(isSafeAvatarUrl('/etc/passwd')).toBe(false);
    });

    it('resolves relative avatar paths against explicit or configured public origin', () => {
        expect(
            resolveAvatarUrl('/auth/avatars/cute/cute-123.svg', 'https://auth.example.com'),
        ).toBe('https://auth.example.com/auth/avatars/cute/cute-123.svg');
        expect(
            resolveAvatarUrl('https://lh3.googleusercontent.com/photo.jpg', 'https://auth.example.com'),
        ).toBe('https://lh3.googleusercontent.com/photo.jpg');
        expect(buildCuteAvatarPath('my-seed')).toBe('/auth/avatars/cute/my-seed.svg');
    });
});
