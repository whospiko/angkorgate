import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SystemConfig } from '../entities/system-config.entity';
import {
    COLOR_MODE_IDS,
    DEFAULT_COLOR_MODE,
    DEFAULT_LOGIN_TEMPLATE,
    DEFAULT_UI_FONT,
    DEFAULT_UI_MONO_FONT,
    DEFAULT_UI_THEME,
    isValidLoginTemplate,
    LOGIN_TEMPLATE_IDS,
    LOGO_SIZE_MAX,
    LOGO_SIZE_MIN,
    normalizeLogoSize,
    normalizeSidebarLogoSize,
    resolveColorMode,
    resolveUiFont,
    resolveUiMonoFont,
    resolveUiTheme,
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
import type { LoginCustomizationMap } from '../login-customization';

export class BrandingResponseDto {
    @ApiProperty({ description: 'Application display name', example: 'AngkorGate' })
    appName: string;

    @ApiPropertyOptional({ description: 'Application tagline or subtitle' })
    appDescription?: string | null;

    @ApiPropertyOptional({ description: 'Application logo image URL or data URI' })
    logoUrl?: string | null;

    @ApiPropertyOptional({
        description: `Custom login logo size in pixels (${LOGO_SIZE_MIN}..${LOGO_SIZE_MAX}) or null when unset`,
        minimum: LOGO_SIZE_MIN,
        maximum: LOGO_SIZE_MAX,
        nullable: true,
        example: null,
    })
    logoSize?: number | null;

    @ApiPropertyOptional({
        description: `Custom sidebar & header logo size in pixels (${SIDEBAR_LOGO_SIZE_MIN}..${SIDEBAR_LOGO_SIZE_MAX}) or null when unset`,
        minimum: SIDEBAR_LOGO_SIZE_MIN,
        maximum: SIDEBAR_LOGO_SIZE_MAX,
        nullable: true,
        example: null,
    })
    sidebarLogoSize?: number | null;

    @ApiPropertyOptional({ description: 'Application favicon URL or data URI' })
    faviconUrl?: string | null;

    @ApiPropertyOptional({ description: 'Organization name' })
    organizationName?: string | null;

    @ApiPropertyOptional({ description: 'Support email' })
    supportEmail?: string | null;

    @ApiPropertyOptional({ description: 'Footer copyright or credit text' })
    footerText?: string | null;

    @ApiProperty({ description: 'Allowed role codes permitted to access the administrative dashboard', example: ['ADMIN'], isArray: true })
    allowedDashboardRoles: string[];

    @ApiProperty({ description: 'Whether global self-registration is enabled', default: true })
    allowSelfRegistration: boolean;

    @ApiProperty({ description: 'Whether email verification is required on global self-registration', default: true })
    requireEmailVerificationOnRegister: boolean;

    @ApiProperty({ description: 'Default role codes assigned on global self-registration', example: ['GUEST'], isArray: true })
    defaultRegisterRoles: string[];

    @ApiProperty({ description: 'Whether ERP & HR modules are enabled in the console', default: true })
    enableErpHrModules: boolean;

    @ApiProperty({ description: 'Per-section role allowlist for console sidebar visibility', example: {} })
    sidebarGroupRoles: Record<string, string[]>;

    @ApiProperty({
        description: 'Active login page template identifier',
        enum: LOGIN_TEMPLATE_IDS,
        default: DEFAULT_LOGIN_TEMPLATE,
        example: DEFAULT_LOGIN_TEMPLATE,
    })
    loginTemplate: LoginTemplateId;

    @ApiPropertyOptional({
        description: 'Per-template Drag-and-Drop page customization map keyed by LoginTemplateId',
        nullable: true,
        example: null,
    })
    loginCustomization?: LoginCustomizationMap | null;

    @ApiProperty({
        description: 'Global interface palette theme applied across all browsers',
        enum: UI_THEME_IDS,
        default: DEFAULT_UI_THEME,
        example: DEFAULT_UI_THEME,
    })
    uiTheme: UiThemeId;

    @ApiProperty({
        description: 'Global interface UI font applied across all browsers',
        enum: UI_FONT_IDS,
        default: DEFAULT_UI_FONT,
        example: DEFAULT_UI_FONT,
    })
    uiFont: UiFontId;

    @ApiProperty({
        description: 'Global monospace font applied across all browsers',
        enum: UI_MONO_FONT_IDS,
        default: DEFAULT_UI_MONO_FONT,
        example: DEFAULT_UI_MONO_FONT,
    })
    uiMonoFont: UiMonoFontId;

    @ApiProperty({
        description: 'Global color mode applied across all browsers',
        enum: COLOR_MODE_IDS,
        default: DEFAULT_COLOR_MODE,
        example: DEFAULT_COLOR_MODE,
    })
    colorMode: ColorModeId;

    static fromEntity(config: SystemConfig): BrandingResponseDto {
        return {
            appName: config.appName,
            appDescription: config.appDescription ?? null,
            logoUrl: config.logoUrl ?? null,
            logoSize: normalizeLogoSize(config.logoSize),
            sidebarLogoSize: normalizeSidebarLogoSize(config.sidebarLogoSize),
            faviconUrl: config.faviconUrl ?? null,
            organizationName: config.organizationName ?? null,
            supportEmail: config.supportEmail ?? null,
            footerText: config.footerText ?? null,
            allowedDashboardRoles: (config.allowedDashboardRoles && config.allowedDashboardRoles.length > 0)
                ? config.allowedDashboardRoles
                : ['ADMIN'],
            allowSelfRegistration: config.allowSelfRegistration ?? true,
            requireEmailVerificationOnRegister: config.requireEmailVerificationOnRegister ?? true,
            defaultRegisterRoles: (config.defaultRegisterRoles && config.defaultRegisterRoles.length > 0)
                ? config.defaultRegisterRoles
                : ['GUEST'],
            enableErpHrModules: config.enableErpHrModules ?? false,
            sidebarGroupRoles: config.sidebarGroupRoles ?? {},
            loginTemplate: isValidLoginTemplate(config.loginTemplate)
                ? config.loginTemplate
                : DEFAULT_LOGIN_TEMPLATE,
            loginCustomization: config.loginCustomization ?? null,
            uiTheme: resolveUiTheme(config.uiTheme),
            uiFont: resolveUiFont(config.uiFont),
            uiMonoFont: resolveUiMonoFont(config.uiMonoFont),
            colorMode: resolveColorMode(config.colorMode),
        };
    }
}
