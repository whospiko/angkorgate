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
});
