import { ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsArray,
    IsBoolean,
    IsEmail,
    IsIn,
    IsInt,
    IsObject,
    IsOptional,
    IsString,
    Max,
    MaxLength,
    Min,
    MinLength,
    Validate,
    ValidateIf,
    type ValidationArguments,
    ValidatorConstraint,
    type ValidatorConstraintInterface,
} from 'class-validator';
import {
    COLOR_MODE_IDS,
    DEFAULT_COLOR_MODE,
    DEFAULT_LOGIN_TEMPLATE,
    DEFAULT_UI_FONT,
    DEFAULT_UI_MONO_FONT,
    DEFAULT_UI_THEME,
    LOGIN_TEMPLATE_IDS,
    LOGO_SIZE_MAX,
    LOGO_SIZE_MIN,
    SIDEBAR_LOGO_SIZE_MAX,
    SIDEBAR_LOGO_SIZE_MIN,
    UI_FONT_IDS,
    UI_MONO_FONT_IDS,
    UI_THEME_IDS,
    type ColorModeId,
    type LoginTemplateId,
    type UiFontId,
    type UiMonoFontId,
    type UiThemeId,
} from '../branding.constants';
import {
    type LoginCustomizationMap,
    validateLoginCustomizationMap,
} from '../login-customization';

@ValidatorConstraint({ name: 'isLoginCustomizationMap', async: false })
export class IsLoginCustomizationMapConstraint
    implements ValidatorConstraintInterface
{
    validate(value: unknown): boolean {
        return validateLoginCustomizationMap(value) === null;
    }

    defaultMessage(args: ValidationArguments): string {
        return (
            validateLoginCustomizationMap(args.value) ??
            'loginCustomization must be a valid template customization map'
        );
    }
}

export class UpdateBrandingDto {
    @ApiPropertyOptional({ description: 'Application display name', example: 'AngkorGate' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.appName))
    @IsString()
    @MinLength(2)
    @MaxLength(100)
    appName?: string;

    @ApiPropertyOptional({ description: 'Application tagline or subtitle' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.appDescription))
    @IsString()
    @MaxLength(255)
    appDescription?: string;

    @ApiPropertyOptional({ description: 'Application logo image URL or base64 data URI' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.logoUrl))
    @IsString()
    logoUrl?: string;

    @ApiPropertyOptional({
        description: `Custom login logo size in pixels (${LOGO_SIZE_MIN}..${LOGO_SIZE_MAX}), or null to reset to default`,
        minimum: LOGO_SIZE_MIN,
        maximum: LOGO_SIZE_MAX,
        nullable: true,
        example: 48,
    })
    @IsOptional()
    @IsInt({ message: 'logoSize must be an integer number of pixels' })
    @Min(LOGO_SIZE_MIN, { message: `logoSize must be at least ${LOGO_SIZE_MIN}px` })
    @Max(LOGO_SIZE_MAX, { message: `logoSize must be at most ${LOGO_SIZE_MAX}px` })
    logoSize?: number | null;

    @ApiPropertyOptional({
        description: `Custom sidebar & header logo size in pixels (${SIDEBAR_LOGO_SIZE_MIN}..${SIDEBAR_LOGO_SIZE_MAX}), or null to reset to default`,
        minimum: SIDEBAR_LOGO_SIZE_MIN,
        maximum: SIDEBAR_LOGO_SIZE_MAX,
        nullable: true,
        example: 32,
    })
    @IsOptional()
    @IsInt({ message: 'sidebarLogoSize must be an integer number of pixels' })
    @Min(SIDEBAR_LOGO_SIZE_MIN, { message: `sidebarLogoSize must be at least ${SIDEBAR_LOGO_SIZE_MIN}px` })
    @Max(SIDEBAR_LOGO_SIZE_MAX, { message: `sidebarLogoSize must be at most ${SIDEBAR_LOGO_SIZE_MAX}px` })
    sidebarLogoSize?: number | null;

    @ApiPropertyOptional({ description: 'Application favicon URL or base64 data URI' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.faviconUrl))
    @IsString()
    faviconUrl?: string;

    @ApiPropertyOptional({ description: 'Organization or Company name' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.organizationName))
    @IsString()
    @MaxLength(150)
    organizationName?: string;

    @ApiPropertyOptional({ description: 'Support contact email' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.supportEmail))
    @IsEmail({}, { message: 'Please provide a valid support email address' })
    supportEmail?: string;

    @ApiPropertyOptional({ description: 'Footer copyright or credit text' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.footerText))
    @IsString()
    @MaxLength(255)
    footerText?: string;

    @ApiPropertyOptional({ description: 'Allowed role codes permitted to access the administrative dashboard', example: ['ADMIN'], isArray: true })
    @IsOptional()
    @IsString({ each: true })
    allowedDashboardRoles?: string[];

    @ApiPropertyOptional({ description: 'Allow users to self-register globally when not scoped to a specific application', default: true })
    @IsOptional()
    @IsBoolean()
    allowSelfRegistration?: boolean;

    @ApiPropertyOptional({ description: 'Require email verification after global self-registration before login', default: true })
    @IsOptional()
    @IsBoolean()
    requireEmailVerificationOnRegister?: boolean;

    @ApiPropertyOptional({ description: 'Default role codes assigned upon global self-registration', example: ['GUEST'], isArray: true })
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    defaultRegisterRoles?: string[];

    @ApiPropertyOptional({ description: 'Legacy compatibility flag. HR/Workforce modules moved out of AngkorGate IAM into companion AngkorHR.', default: false, deprecated: true })
    @IsOptional()
    @IsBoolean()
    enableErpHrModules?: boolean;

    @ApiPropertyOptional({
        description: 'Optional per-section role allowlist controlling which roles see each console sidebar group',
        example: { identity: ['SUPER_ADMIN', 'ADMIN', 'DEVELOPER'], operations: ['SUPER_ADMIN', 'ADMIN'] },
    })
    @IsOptional()
    @IsObject()
    sidebarGroupRoles?: Record<string, string[]>;

    @ApiPropertyOptional({
        description: 'Active login page template identifier',
        enum: LOGIN_TEMPLATE_IDS,
        default: DEFAULT_LOGIN_TEMPLATE,
        example: DEFAULT_LOGIN_TEMPLATE,
    })
    @IsOptional()
    @IsIn(LOGIN_TEMPLATE_IDS, {
        message: `loginTemplate must be one of: ${LOGIN_TEMPLATE_IDS.join(', ')}`,
    })
    loginTemplate?: LoginTemplateId;

    @ApiPropertyOptional({
        description: 'Per-template Drag-and-Drop page customization map keyed by LoginTemplateId',
        nullable: true,
        example: null,
    })
    @IsOptional()
    @Validate(IsLoginCustomizationMapConstraint)
    loginCustomization?: LoginCustomizationMap | null;

    @ApiPropertyOptional({
        description: 'Global interface palette theme applied across all browsers',
        enum: UI_THEME_IDS,
        default: DEFAULT_UI_THEME,
        example: DEFAULT_UI_THEME,
    })
    @IsOptional()
    @IsIn(UI_THEME_IDS, {
        message: `uiTheme must be one of: ${UI_THEME_IDS.join(', ')}`,
    })
    uiTheme?: UiThemeId;

    @ApiPropertyOptional({
        description: 'Global interface UI font applied across all browsers',
        enum: UI_FONT_IDS,
        default: DEFAULT_UI_FONT,
        example: DEFAULT_UI_FONT,
    })
    @IsOptional()
    @IsIn(UI_FONT_IDS, {
        message: `uiFont must be one of: ${UI_FONT_IDS.join(', ')}`,
    })
    uiFont?: UiFontId;

    @ApiPropertyOptional({
        description: 'Global monospace font applied across all browsers',
        enum: UI_MONO_FONT_IDS,
        default: DEFAULT_UI_MONO_FONT,
        example: DEFAULT_UI_MONO_FONT,
    })
    @IsOptional()
    @IsIn(UI_MONO_FONT_IDS, {
        message: `uiMonoFont must be one of: ${UI_MONO_FONT_IDS.join(', ')}`,
    })
    uiMonoFont?: UiMonoFontId;

    @ApiPropertyOptional({
        description: 'Global color mode applied across all browsers',
        enum: COLOR_MODE_IDS,
        default: DEFAULT_COLOR_MODE,
        example: DEFAULT_COLOR_MODE,
    })
    @IsOptional()
    @IsIn(COLOR_MODE_IDS, {
        message: `colorMode must be one of: ${COLOR_MODE_IDS.join(', ')}`,
    })
    colorMode?: ColorModeId;
}
