import { colTimestamptz } from '../../common/utils/db-types.util';
import {
    Column,
    CreateDateColumn,
    Entity,
    PrimaryColumn,
    UpdateDateColumn,
} from 'typeorm';
import {
    DEFAULT_COLOR_MODE,
    DEFAULT_LOGIN_TEMPLATE,
    DEFAULT_UI_FONT,
    DEFAULT_UI_MONO_FONT,
    DEFAULT_UI_THEME,
    type ColorModeId,
    type LoginTemplateId,
    type UiFontId,
    type UiMonoFontId,
    type UiThemeId,
} from '../branding.constants';
import type { LoginCustomizationMap } from '../login-customization';

@Entity('system_configs')
export class SystemConfig {
    @PrimaryColumn({ type: 'varchar', length: 50, default: 'default' })
    id: string;

    @Column({ name: 'is_initialized', type: 'boolean', default: false })
    isInitialized: boolean;

    @Column({ name: 'app_name', type: 'varchar', length: 100, default: 'AngkorGate' })
    appName: string;

    @Column({ name: 'app_description', type: 'varchar', length: 255, nullable: true })
    appDescription?: string | null;

    @Column({ name: 'logo_url', type: 'text', nullable: true })
    logoUrl?: string | null;

    @Column({ name: 'logo_size', type: 'int', nullable: true })
    logoSize?: number | null;

    @Column({ name: 'sidebar_logo_size', type: 'int', nullable: true })
    sidebarLogoSize?: number | null;

    @Column({ name: 'favicon_url', type: 'text', nullable: true })
    faviconUrl?: string | null;

    @Column({ name: 'organization_name', type: 'varchar', length: 150, nullable: true })
    organizationName?: string | null;

    @Column({ name: 'support_email', type: 'varchar', length: 150, nullable: true })
    supportEmail?: string | null;

    @Column({ name: 'footer_text', type: 'varchar', length: 255, nullable: true })
    footerText?: string | null;

    @Column({ name: 'allowed_dashboard_roles', type: 'simple-array', nullable: true })
    allowedDashboardRoles?: string[];

    @Column({ name: 'allow_self_registration', type: 'boolean', default: true })
    allowSelfRegistration: boolean;

    @Column({ name: 'require_email_verification_on_register', type: 'boolean', default: true })
    requireEmailVerificationOnRegister: boolean;

    @Column({ name: 'default_register_roles', type: 'simple-array', nullable: true })
    defaultRegisterRoles?: string[];

    @Column({ name: 'enable_erp_hr_modules', type: 'boolean', default: false })
    enableErpHrModules: boolean;

    @Column({ name: 'sidebar_group_roles', type: 'simple-json', nullable: true })
    sidebarGroupRoles?: Record<string, string[]> | null;

    @Column({ name: 'login_template', type: 'varchar', length: 64, default: DEFAULT_LOGIN_TEMPLATE })
    loginTemplate: LoginTemplateId;

    @Column({ name: 'login_customization', type: 'simple-json', nullable: true })
    loginCustomization?: LoginCustomizationMap | null;

    @Column({ name: 'ui_theme', type: 'varchar', length: 64, default: DEFAULT_UI_THEME })
    uiTheme: UiThemeId;

    @Column({ name: 'ui_font', type: 'varchar', length: 64, default: DEFAULT_UI_FONT })
    uiFont: UiFontId;

    @Column({ name: 'ui_mono_font', type: 'varchar', length: 64, default: DEFAULT_UI_MONO_FONT })
    uiMonoFont: UiMonoFontId;

    @Column({ name: 'color_mode', type: 'varchar', length: 16, default: DEFAULT_COLOR_MODE })
    colorMode: ColorModeId;

    @CreateDateColumn({ name: 'created_at', type: colTimestamptz() })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at', type: colTimestamptz() })
    updatedAt: Date;
}
