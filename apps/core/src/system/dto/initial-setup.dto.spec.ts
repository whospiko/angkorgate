import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { InitialSetupDto } from './initial-setup.dto';

describe('InitialSetupDto Validation', () => {
    it('passes with valid admin credentials, app name, and confirmPassword present', async () => {
        const dto = plainToInstance(InitialSetupDto, {
            adminEmail: 'piko@angkorgate.com',
            adminPassword: 'SuperPassword123!',
            confirmPassword: 'SuperPassword123!',
            adminName: 'Piko',
            appName: 'AngkorGate Customize',
            logoUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
            organizationName: 'AngkorGate Company',
            supportEmail: '',
            footerText: '',
        });

        const errors = await validate(dto);
        expect(errors.length).toBe(0);
    });

    it('fails when email is invalid', async () => {
        const dto = plainToInstance(InitialSetupDto, {
            adminEmail: 'invalid-email',
            adminPassword: 'SuperPassword123!',
            appName: 'AngkorGate',
        });

        const errors = await validate(dto);
        expect(errors.some((e) => e.property === 'adminEmail')).toBe(true);
    });

    it('fails when password is too short', async () => {
        const dto = plainToInstance(InitialSetupDto, {
            adminEmail: 'piko@angkorgate.com',
            adminPassword: 'short',
            appName: 'AngkorGate',
        });

        const errors = await validate(dto);
        expect(errors.some((e) => e.property === 'adminPassword')).toBe(true);
    });

    it('accepts optional serverUrl (including localhost), database, and cache fields', async () => {
        const dto = plainToInstance(InitialSetupDto, {
            adminEmail: 'piko@angkorgate.com',
            adminPassword: 'SuperPassword123!',
            appName: 'AngkorGate',
            serverUrl: 'http://localhost:8080',
            database: {
                type: 'postgres',
                host: 'angkorgate-db',
                port: 5432,
                username: 'angkorgate',
                password: 'secret',
                name: 'angkorgate',
                ssl: false,
            },
            cache: {
                provider: 'redis',
                host: 'angkorgate-redis',
                port: 6379,
                db: 0,
                keyPrefix: 'angkorgate:',
            },
        });

        const errors = await validate(dto);
        expect(errors.length).toBe(0);
    });

    it('rejects invalid serverUrl without http/https protocol', async () => {
        const dto = plainToInstance(InitialSetupDto, {
            adminEmail: 'piko@angkorgate.com',
            adminPassword: 'SuperPassword123!',
            appName: 'AngkorGate',
            serverUrl: 'ftp://auth.example.com',
        });

        const errors = await validate(dto);
        expect(errors.some((e) => e.property === 'serverUrl')).toBe(true);
    });

    it('accepts optional logoSize within 20..160 or null, and rejects out-of-range values', async () => {
        for (const logoSize of [null, 20, 64, 160]) {
            const validDto = plainToInstance(InitialSetupDto, {
                adminEmail: 'piko@angkorgate.com',
                adminPassword: 'SuperPassword123!',
                appName: 'AngkorGate',
                logoSize,
            });
            expect(await validate(validDto)).toHaveLength(0);
        }

        for (const badSize of [19, 161, 32.5, '48']) {
            const invalidDto = plainToInstance(InitialSetupDto, {
                adminEmail: 'piko@angkorgate.com',
                adminPassword: 'SuperPassword123!',
                appName: 'AngkorGate',
                logoSize: badSize,
            });
            const errors = await validate(invalidDto);
            expect(errors.some((e) => e.property === 'logoSize')).toBe(true);
        }
    });

    it('accepts optional sidebarLogoSize within 16..80 or null, and rejects out-of-range values', async () => {
        for (const sidebarLogoSize of [null, 16, 32, 80]) {
            const validDto = plainToInstance(InitialSetupDto, {
                adminEmail: 'piko@angkorgate.com',
                adminPassword: 'SuperPassword123!',
                appName: 'AngkorGate',
                sidebarLogoSize,
            });
            expect(await validate(validDto)).toHaveLength(0);
        }

        for (const badSize of [15, 81, 24.5, '32']) {
            const invalidDto = plainToInstance(InitialSetupDto, {
                adminEmail: 'piko@angkorgate.com',
                adminPassword: 'SuperPassword123!',
                appName: 'AngkorGate',
                sidebarLogoSize: badSize,
            });
            const errors = await validate(invalidDto);
            expect(errors.some((e) => e.property === 'sidebarLogoSize')).toBe(true);
        }
    });
});
