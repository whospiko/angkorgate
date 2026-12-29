import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from './permissions.guard';
import type { RbacService } from '../services/rbac.service';

describe('PermissionsGuard', () => {
    let reflector: jest.Mocked<Reflector>;
    let rbac: { getUserPermissions: jest.Mock };
    let guard: PermissionsGuard;

    const makeContext = (req: Record<string, unknown>): ExecutionContext =>
        ({
            getHandler: () => ({}),
            getClass: () => ({}),
            switchToHttp: () => ({ getRequest: () => req }),
        }) as unknown as ExecutionContext;

    beforeEach(() => {
        reflector = {
            getAllAndOverride: jest.fn(),
        } as unknown as jest.Mocked<Reflector>;
        rbac = {
            getUserPermissions: jest.fn(),
        };
        guard = new PermissionsGuard(reflector, rbac as unknown as RbacService);
    });

    it('intersects API key permissions with the owning user live DB permissions', async () => {
        reflector.getAllAndOverride.mockReturnValue(['user:write']);
        rbac.getUserPermissions.mockResolvedValue(['user:read']);

        await expect(
            guard.canActivate(
                makeContext({
                    apiKey: { userId: 'owner-1', permissions: ['user:read', 'user:write'] },
                }),
            ),
        ).rejects.toThrow(ForbiddenException);
        expect(rbac.getUserPermissions).toHaveBeenCalledWith('owner-1');
    });

    it('allows API key when both key and owner hold required permissions', async () => {
        reflector.getAllAndOverride.mockReturnValue(['user:read']);
        rbac.getUserPermissions.mockResolvedValue(['user:read', 'role:read']);

        await expect(
            guard.canActivate(
                makeContext({
                    apiKey: { userId: 'owner-1', permissions: ['user:read'] },
                }),
            ),
        ).resolves.toBe(true);
    });

    it('fails closed when API key is missing owning userId', async () => {
        reflector.getAllAndOverride.mockReturnValue(['user:read']);

        await expect(
            guard.canActivate(
                makeContext({
                    apiKey: { permissions: ['user:read'] },
                }),
            ),
        ).rejects.toThrow(ForbiddenException);
        expect(rbac.getUserPermissions).not.toHaveBeenCalled();
    });
});
