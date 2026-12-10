import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { LOGIN_TEMPLATE_IDS } from '../branding.constants';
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
                        backgroundColor: null,
                        cardRadius: 'rounded',
                        cardShadow: 'elevated',
                        cardWidth: 'default',
                        cardBlur: 'frosted',
                        buttonStyle: 'gradient',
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
});
