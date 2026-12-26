import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import {
    COLOR_MODE_IDS,
    LOGIN_TEMPLATE_IDS,
    LOGO_SIZE_MAX,
    LOGO_SIZE_MIN,
    SIDEBAR_LOGO_SIZE_MAX,
    SIDEBAR_LOGO_SIZE_MIN,
    UI_FONT_IDS,
    UI_MONO_FONT_IDS,
    UI_THEME_IDS,
} from '../branding.constants';
import { sanitizeLoginCustomizationMap } from '../login-customization';
import { UpdateBrandingDto } from './update-branding.dto';

describe('UpdateBrandingDto Validation', () => {
    it('passes when loginTemplate is omitted', async () => {
        const dto = plainToInstance(UpdateBrandingDto, {
            appName: 'AngkorGate',
        });

        const errors = await validate(dto);
        expect(errors).toHaveLength(0);
    });

    it.each(LOGIN_TEMPLATE_IDS)(
        'passes when loginTemplate is valid (%s)',
        async (templateId) => {
            const dto = plainToInstance(UpdateBrandingDto, {
                loginTemplate: templateId,
            });

            const errors = await validate(dto);
            expect(errors).toHaveLength(0);
        },
    );

    it.each(['unknown-template', '', 123, 'MINIMAL'])(
        'fails when loginTemplate is invalid (%p)',
        async (invalidTemplate) => {
            const dto = plainToInstance(UpdateBrandingDto, {
                loginTemplate: invalidTemplate,
            });

            const errors = await validate(dto);
            expect(errors.some((e) => e.property === 'loginTemplate')).toBe(true);
        },
    );

    it('passes when loginCustomization is null or a valid per-template map', async () => {
        const nullDto = plainToInstance(UpdateBrandingDto, {
            loginCustomization: null,
        });
        expect(await validate(nullDto)).toHaveLength(0);

        const validDto = plainToInstance(UpdateBrandingDto, {
            loginCustomization: {
                minimal: {
                    blockOrder: ['org-badge', 'brand-header', 'credentials-form', 'legal-footer'],
                    hiddenBlocks: ['announcement'],
                    style: {
                        accentColor: '#5865F2',
                        backgroundMode: 'aurora',
                        backgroundColor: '#0F172A',
                        backgroundSecondaryColor: '#1E1B4B',
                        cardBackgroundColor: '#111827',
                        cardRadius: 'rounded',
                        cardShadow: 'elevated',
                        cardWidth: 'default',
                        cardBlur: 'frosted',
                        buttonStyle: 'gradient',
                        cardX: 50,
                        cardY: 25,
                    },
                    copy: {
                        customHeading: 'Sign in to Acme',
                        customSubheading: null,
                        submitLabel: 'Continue',
                        announcementText: 'Maintenance tonight at 23:00 UTC',
                        announcementTone: 'warning',
                        customFooterText: 'Acme Corp',
                        showForgotPassword: true,
                    },
                },
                'split-editorial': {
                    splitDirection: 'showcase-right',
                    showcaseOrder: ['hero-headline', 'pipeline-card'],
                    hiddenShowcaseBlocks: ['custom-feature'],
                },
            },
        });
        expect(await validate(validDto)).toHaveLength(0);
    });

    it('rejects invalid template keys, block ids, and non-hex colors in loginCustomization', async () => {
        const badTemplateDto = plainToInstance(UpdateBrandingDto, {
            loginCustomization: {
                'unknown-template': {
                    style: { accentColor: '#5865F2' },
                },
            },
        });
        expect(
            (await validate(badTemplateDto)).some((e) => e.property === 'loginCustomization'),
        ).toBe(true);

        const badHexDto = plainToInstance(UpdateBrandingDto, {
            loginCustomization: {
                minimal: {
                    style: { accentColor: '#fff' },
                },
            },
        });
        expect(
            (await validate(badHexDto)).some((e) => e.property === 'loginCustomization'),
        ).toBe(true);

        const badSecondaryBgDto = plainToInstance(UpdateBrandingDto, {
            loginCustomization: {
                minimal: {
                    style: { backgroundSecondaryColor: 'not-a-hex' },
                },
            },
        });
        expect(
            (await validate(badSecondaryBgDto)).some((e) => e.property === 'loginCustomization'),
        ).toBe(true);

        const badBlockDto = plainToInstance(UpdateBrandingDto, {
            loginCustomization: {
                minimal: {
                    blockOrder: ['invalid-block'],
                },
            },
        });
        expect(
            (await validate(badBlockDto)).some((e) => e.property === 'loginCustomization'),
        ).toBe(true);
    });

    it('accepts valid cardX and cardY percentages (0..100 and null)', async () => {
        for (const [cardX, cardY] of [
            [0, 0],
            [50, 50],
            [100, 100],
            [12.5, 87.4],
            [null, null],
        ] as const) {
            const dto = plainToInstance(UpdateBrandingDto, {
                loginCustomization: {
                    minimal: {
                        style: { cardX, cardY },
                    },
                },
            });
            expect(await validate(dto)).toHaveLength(0);
        }
    });

    it.each([-1, -0.1, 100.1, 150, Number.NaN, Number.POSITIVE_INFINITY, '50', true])(
        'rejects invalid cardX or cardY value (%p)',
        async (badCoord) => {
            const dtoX = plainToInstance(UpdateBrandingDto, {
                loginCustomization: {
                    minimal: {
                        style: { cardX: badCoord },
                    },
                },
            });
            expect(
                (await validate(dtoX)).some((e) => e.property === 'loginCustomization'),
            ).toBe(true);

            const dtoY = plainToInstance(UpdateBrandingDto, {
                loginCustomization: {
                    minimal: {
                        style: { cardY: badCoord },
                    },
                },
            });
            expect(
                (await validate(dtoY)).some((e) => e.property === 'loginCustomization'),
            ).toBe(true);
        },
    );

    it('sanitizes cardX and cardY by rounding to integers clamped 0..100 while preserving null', () => {
        const sanitized = sanitizeLoginCustomizationMap({
            minimal: {
                style: {
                    cardX: 42.6,
                    cardY: -10,
                },
            },
            'terminal-cyber': {
                style: {
                    cardX: 120,
                    cardY: null,
                },
            },
        });

        expect(sanitized).toEqual({
            minimal: {
                style: {
                    cardX: 43,
                    cardY: 0,
                },
            },
            'terminal-cyber': {
                style: {
                    cardX: 100,
                    cardY: null,
                },
            },
        });
    });

    it('accepts valid logoSize integers (20..160) and null', async () => {
        for (const logoSize of [null, LOGO_SIZE_MIN, 48, LOGO_SIZE_MAX]) {
            const dto = plainToInstance(UpdateBrandingDto, { logoSize });
            expect(await validate(dto)).toHaveLength(0);
        }
    });

    it.each([
        LOGO_SIZE_MIN - 1,
        LOGO_SIZE_MAX + 1,
        0,
        -10,
        48.5,
        '48',
        '',
        true,
        Number.NaN,
    ])('rejects invalid logoSize value (%p)', async (badLogoSize) => {
        const dto = plainToInstance(UpdateBrandingDto, { logoSize: badLogoSize });
        const errors = await validate(dto);
        expect(errors.some((e) => e.property === 'logoSize')).toBe(true);
    });

    it('accepts valid sidebarLogoSize integers (16..80) and null', async () => {
        for (const sidebarLogoSize of [
            null,
            SIDEBAR_LOGO_SIZE_MIN,
            32,
            SIDEBAR_LOGO_SIZE_MAX,
        ]) {
            const dto = plainToInstance(UpdateBrandingDto, { sidebarLogoSize });
            expect(await validate(dto)).toHaveLength(0);
        }
    });

    it.each([
        SIDEBAR_LOGO_SIZE_MIN - 1,
        SIDEBAR_LOGO_SIZE_MAX + 1,
        0,
        -8,
        32.5,
        '32',
        '',
        true,
        Number.NaN,
    ])('rejects invalid sidebarLogoSize value (%p)', async (badSidebarSize) => {
        const dto = plainToInstance(UpdateBrandingDto, {
            sidebarLogoSize: badSidebarSize,
        });
        const errors = await validate(dto);
        expect(errors.some((e) => e.property === 'sidebarLogoSize')).toBe(true);
    });

    it('accepts valid global appearance fields (uiTheme, uiFont, uiMonoFont, colorMode)', async () => {
        for (const uiTheme of UI_THEME_IDS) {
            expect(await validate(plainToInstance(UpdateBrandingDto, { uiTheme }))).toHaveLength(0);
        }
        for (const uiFont of UI_FONT_IDS) {
            expect(await validate(plainToInstance(UpdateBrandingDto, { uiFont }))).toHaveLength(0);
        }
        for (const uiMonoFont of UI_MONO_FONT_IDS) {
            expect(await validate(plainToInstance(UpdateBrandingDto, { uiMonoFont }))).toHaveLength(0);
        }
        for (const colorMode of COLOR_MODE_IDS) {
            expect(await validate(plainToInstance(UpdateBrandingDto, { colorMode }))).toHaveLength(0);
        }
    });

    it('rejects invalid global appearance fields', async () => {
        const badTheme = await validate(plainToInstance(UpdateBrandingDto, { uiTheme: 'neon' }));
        expect(badTheme.some((e) => e.property === 'uiTheme')).toBe(true);

        const badFont = await validate(plainToInstance(UpdateBrandingDto, { uiFont: 'comic-sans' }));
        expect(badFont.some((e) => e.property === 'uiFont')).toBe(true);

        const badMono = await validate(plainToInstance(UpdateBrandingDto, { uiMonoFont: 'courier' }));
        expect(badMono.some((e) => e.property === 'uiMonoFont')).toBe(true);

        const badMode = await validate(plainToInstance(UpdateBrandingDto, { colorMode: 'auto' }));
        expect(badMode.some((e) => e.property === 'colorMode')).toBe(true);
    });
});
