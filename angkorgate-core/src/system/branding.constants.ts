export const LOGIN_TEMPLATE_IDS = [
    'minimal',
    'split-editorial',
    'glass-aurora',
    'enterprise-bento',
    'terminal-cyber',
] as const;

export type LoginTemplateId = (typeof LOGIN_TEMPLATE_IDS)[number];

export const DEFAULT_LOGIN_TEMPLATE: LoginTemplateId = 'minimal';

export function isValidLoginTemplate(value: unknown): value is LoginTemplateId {
    return (
        typeof value === 'string' &&
        (LOGIN_TEMPLATE_IDS as readonly string[]).includes(value)
    );
}
