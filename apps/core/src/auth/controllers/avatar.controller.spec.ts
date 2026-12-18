import { BadRequestException } from '@nestjs/common';
import { AvatarController } from './avatar.controller';

describe('AvatarController', () => {
    let controller: AvatarController;

    beforeEach(() => {
        controller = new AvatarController();
    });

    it('renders SVG avatar with strict security and cache headers', () => {
        const headers = new Map<string, string>();
        const res = {
            setHeader: jest.fn((k: string, v: string) => headers.set(k, v)),
            status: jest.fn().mockReturnThis(),
            send: jest.fn(),
        } as any;

        controller.getCuteAvatar('cute-a1b2c3d4.svg', res);

        expect(res.status).toHaveBeenCalledWith(200);
        expect(headers.get('Content-Type')).toBe('image/svg+xml; charset=utf-8');
        expect(headers.get('X-Content-Type-Options')).toBe('nosniff');
        expect(headers.get('Content-Security-Policy')).toContain("default-src 'none'");
        expect(res.send).toHaveBeenCalledWith(expect.stringContaining('<svg'));
    });

    it('rejects invalid avatar seeds', () => {
        const res = {
            setHeader: jest.fn(),
            status: jest.fn().mockReturnThis(),
            send: jest.fn(),
        } as any;

        expect(() => controller.getCuteAvatar('..%2Fbad', res)).toThrow(BadRequestException);
    });
});
