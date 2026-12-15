export const LOGIN_TEMPLATE_IDS = [
    'minimal',
    'split-editorial',
    'glass-aurora',
    'enterprise-bento',
    'terminal-cyber',
] as const;

export type LoginTemplateId = (typeof LOGIN_TEMPLATE_IDS)[number];

export const DEFAULT_LOGIN_TEMPLATE: LoginTemplateId = 'minimal';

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
