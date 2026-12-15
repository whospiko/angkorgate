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

export function isValidLoginTemplate(value: unknown): value is LoginTemplateId {
    return (
        typeof value === 'string' &&
        (LOGIN_TEMPLATE_IDS as readonly string[]).includes(value)
    );
}

export function normalizeLogoSize(value: unknown): number | null {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        return null;
    }
    const rounded = Math.round(value);
    if (rounded < LOGO_SIZE_MIN || rounded > LOGO_SIZE_MAX) {
        return null;
    }
    return rounded;
}
