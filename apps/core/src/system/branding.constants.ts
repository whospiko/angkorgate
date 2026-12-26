export const LOGIN_TEMPLATE_IDS = [
    'minimal',
    'split-editorial',
    'glass-aurora',
    'enterprise-bento',
    'terminal-cyber',
] as const;

export type LoginTemplateId = (typeof LOGIN_TEMPLATE_IDS)[number];

export const DEFAULT_LOGIN_TEMPLATE: LoginTemplateId = 'minimal';

export const UI_THEME_IDS = [
    'entra-slate',
    'linear-midnight',
    'tokyo-night',
    'catppuccin',
    'supabase-emerald',
] as const;

export type UiThemeId = (typeof UI_THEME_IDS)[number];

export const DEFAULT_UI_THEME: UiThemeId = 'entra-slate';

export const UI_FONT_IDS = [
    'google-sans',
    'inter',
    'geist',
    'plus-jakarta',
    'ibm-plex',
    'kantumruy-pro',
] as const;

export type UiFontId = (typeof UI_FONT_IDS)[number];

export const DEFAULT_UI_FONT: UiFontId = 'google-sans';

export const UI_MONO_FONT_IDS = [
    'jetbrains-mono',
    'geist-mono',
    'fira-code',
    'ibm-plex-mono',
] as const;

export type UiMonoFontId = (typeof UI_MONO_FONT_IDS)[number];

export const DEFAULT_UI_MONO_FONT: UiMonoFontId = 'jetbrains-mono';

export const COLOR_MODE_IDS = ['light', 'dark', 'system'] as const;

export type ColorModeId = (typeof COLOR_MODE_IDS)[number];

export const DEFAULT_COLOR_MODE: ColorModeId = 'dark';

export const LOGO_SIZE_MIN = 20;
export const LOGO_SIZE_MAX = 160;
export const DEFAULT_LOGO_SIZE: number | null = null;

export const SIDEBAR_LOGO_SIZE_MIN = 16;
export const SIDEBAR_LOGO_SIZE_MAX = 80;
export const DEFAULT_SIDEBAR_LOGO_SIZE: number | null = null;

export function isValidLoginTemplate(value: unknown): value is LoginTemplateId {
    return (
        typeof value === 'string' &&
        (LOGIN_TEMPLATE_IDS as readonly string[]).includes(value)
    );
}

export function isValidUiTheme(value: unknown): value is UiThemeId {
    return (
        typeof value === 'string' &&
        (UI_THEME_IDS as readonly string[]).includes(value)
    );
}

export function resolveUiTheme(value: unknown): UiThemeId {
    return isValidUiTheme(value) ? value : DEFAULT_UI_THEME;
}

export function isValidUiFont(value: unknown): value is UiFontId {
    return (
        typeof value === 'string' &&
        (UI_FONT_IDS as readonly string[]).includes(value)
    );
}

export function resolveUiFont(value: unknown): UiFontId {
    return isValidUiFont(value) ? value : DEFAULT_UI_FONT;
}

export function isValidUiMonoFont(value: unknown): value is UiMonoFontId {
    return (
        typeof value === 'string' &&
        (UI_MONO_FONT_IDS as readonly string[]).includes(value)
    );
}

export function resolveUiMonoFont(value: unknown): UiMonoFontId {
    return isValidUiMonoFont(value) ? value : DEFAULT_UI_MONO_FONT;
}

export function isValidColorMode(value: unknown): value is ColorModeId {
    return (
        typeof value === 'string' &&
        (COLOR_MODE_IDS as readonly string[]).includes(value)
    );
}

export function resolveColorMode(value: unknown): ColorModeId {
    return isValidColorMode(value) ? value : DEFAULT_COLOR_MODE;
}

function normalizeBoundedLogoSize(
    value: unknown,
    min: number,
    max: number,
): number | null {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        return null;
    }
    const rounded = Math.round(value);
    if (rounded < min || rounded > max) {
        return null;
    }
    return rounded;
}

export function normalizeLogoSize(value: unknown): number | null {
    return normalizeBoundedLogoSize(value, LOGO_SIZE_MIN, LOGO_SIZE_MAX);
}

export function normalizeSidebarLogoSize(value: unknown): number | null {
    return normalizeBoundedLogoSize(
        value,
        SIDEBAR_LOGO_SIZE_MIN,
        SIDEBAR_LOGO_SIZE_MAX,
    );
}
