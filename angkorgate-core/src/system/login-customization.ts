import {
    isValidLoginTemplate,
    type LoginTemplateId,
} from './branding.constants';

export const LOGIN_BLOCK_IDS = [
    'org-badge',
    'brand-header',
    'announcement',
    'credentials-form',
    'alternative-auth',
    'oauth-providers',
    'security-badges',
    'legal-footer',
] as const;

export type LoginBlockId = (typeof LOGIN_BLOCK_IDS)[number];

export const SHOWCASE_BLOCK_IDS = [
    'hero-headline',
    'pipeline-card',
    'auth-factors',
    'trust-posture',
    'custom-feature',
] as const;

export type ShowcaseBlockId = (typeof SHOWCASE_BLOCK_IDS)[number];

export const SPLIT_DIRECTIONS = ['showcase-left', 'showcase-right'] as const;
export type SplitDirection = (typeof SPLIT_DIRECTIONS)[number];

export const LOGIN_BACKGROUND_MODES = [
    'default',
    'aurora',
    'grid',
    'dots',
    'gradient',
    'solid',
] as const;
export type LoginBackgroundMode = (typeof LOGIN_BACKGROUND_MODES)[number];

export const LOGIN_CARD_RADII = ['sharp', 'rounded', 'pill'] as const;
export type LoginCardRadius = (typeof LOGIN_CARD_RADII)[number];

export const LOGIN_CARD_SHADOWS = ['flat', 'soft', 'elevated', 'glow'] as const;
export type LoginCardShadow = (typeof LOGIN_CARD_SHADOWS)[number];

export const LOGIN_CARD_WIDTHS = ['compact', 'default', 'wide'] as const;
export type LoginCardWidth = (typeof LOGIN_CARD_WIDTHS)[number];

export const LOGIN_CARD_BLURS = ['none', 'subtle', 'frosted'] as const;
export type LoginCardBlur = (typeof LOGIN_CARD_BLURS)[number];

export const LOGIN_BUTTON_STYLES = ['solid', 'gradient', 'outline'] as const;
export type LoginButtonStyle = (typeof LOGIN_BUTTON_STYLES)[number];

export const ANNOUNCEMENT_TONES = ['info', 'warning', 'success'] as const;
export type AnnouncementTone = (typeof ANNOUNCEMENT_TONES)[number];

export interface LoginTemplateStyle {
    accentColor?: string | null;
    backgroundMode?: LoginBackgroundMode;
    backgroundColor?: string | null;
    backgroundSecondaryColor?: string | null;
    cardBackgroundColor?: string | null;
    cardRadius?: LoginCardRadius;
    cardShadow?: LoginCardShadow;
    cardWidth?: LoginCardWidth;
    cardBlur?: LoginCardBlur;
    buttonStyle?: LoginButtonStyle;
    cardX?: number | null;
    cardY?: number | null;
}

export interface LoginTemplateCopy {
    customHeading?: string | null;
    customSubheading?: string | null;
    submitLabel?: string | null;
    announcementText?: string | null;
    announcementTone?: AnnouncementTone;
    customFooterText?: string | null;
    showForgotPassword?: boolean;
}

export interface LoginTemplateCustomization {
    blockOrder?: LoginBlockId[];
    hiddenBlocks?: LoginBlockId[];
    showcaseOrder?: ShowcaseBlockId[];
    hiddenShowcaseBlocks?: ShowcaseBlockId[];
    splitDirection?: SplitDirection;
    style?: LoginTemplateStyle;
    copy?: LoginTemplateCopy;
}

export type LoginCustomizationMap = Partial<
    Record<LoginTemplateId, LoginTemplateCustomization>
>;

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const ALLOWED_ENTRY_KEYS = new Set([
    'blockOrder',
    'hiddenBlocks',
    'showcaseOrder',
    'hiddenShowcaseBlocks',
    'splitDirection',
    'style',
    'copy',
]);

const ALLOWED_STYLE_KEYS = new Set([
    'accentColor',
    'backgroundMode',
    'backgroundColor',
    'backgroundSecondaryColor',
    'cardBackgroundColor',
    'cardRadius',
    'cardShadow',
    'cardWidth',
    'cardBlur',
    'buttonStyle',
    'cardX',
    'cardY',
]);

const ALLOWED_COPY_KEYS = new Set([
    'customHeading',
    'customSubheading',
    'submitLabel',
    'announcementText',
    'announcementTone',
    'customFooterText',
    'showForgotPassword',
]);

function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
    return typeof value === 'string' && (allowed as readonly string[]).includes(value);
}

function validateIdList<T extends string>(
    value: unknown,
    allowed: readonly T[],
    path: string,
): string | null {
    if (!Array.isArray(value)) {
        return `${path} must be an array`;
    }
    for (const item of value) {
        if (!isOneOf(item, allowed)) {
            return `${path} contains invalid value "${String(item)}"`;
        }
    }
    return null;
}

function validateOptionalNullableString(
    value: unknown,
    path: string,
    maxLength: number,
): string | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'string') {
        return `${path} must be a string or null`;
    }
    if (value.length > maxLength) {
        return `${path} must be at most ${maxLength} characters`;
    }
    return null;
}

function validateOptionalHexColor(value: unknown, path: string): string | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'string' || !HEX_COLOR_RE.test(value)) {
        return `${path} must be a valid #RRGGBB hex color`;
    }
    return null;
}

function validateOptionalPercentage(value: unknown, path: string): string | null {
    if (value === undefined || value === null) return null;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) {
        return `${path} must be a finite number between 0 and 100, or null`;
    }
    return null;
}

/**
 * Validates a loginCustomization payload and returns the first human-readable error, or null if valid.
 */
export function validateLoginCustomizationMap(value: unknown): string | null {
    if (value === undefined || value === null) return null;
    if (!isPlainObject(value)) {
        return 'loginCustomization must be an object or null';
    }

    for (const [templateKey, rawEntry] of Object.entries(value)) {
        if (!isValidLoginTemplate(templateKey)) {
            return `loginCustomization contains unsupported template key "${templateKey}"`;
        }
        if (rawEntry === null || rawEntry === undefined) {
            continue;
        }
        if (!isPlainObject(rawEntry)) {
            return `loginCustomization.${templateKey} must be an object`;
        }

        for (const entryKey of Object.keys(rawEntry)) {
            if (!ALLOWED_ENTRY_KEYS.has(entryKey)) {
                return `loginCustomization.${templateKey}.${entryKey} is not an allowed property`;
            }
        }

        if (rawEntry.blockOrder !== undefined) {
            const err = validateIdList(
                rawEntry.blockOrder,
                LOGIN_BLOCK_IDS,
                `loginCustomization.${templateKey}.blockOrder`,
            );
            if (err) return err;
        }
        if (rawEntry.hiddenBlocks !== undefined) {
            const err = validateIdList(
                rawEntry.hiddenBlocks,
                LOGIN_BLOCK_IDS,
                `loginCustomization.${templateKey}.hiddenBlocks`,
            );
            if (err) return err;
        }
        if (rawEntry.showcaseOrder !== undefined) {
            const err = validateIdList(
                rawEntry.showcaseOrder,
                SHOWCASE_BLOCK_IDS,
                `loginCustomization.${templateKey}.showcaseOrder`,
            );
            if (err) return err;
        }
        if (rawEntry.hiddenShowcaseBlocks !== undefined) {
            const err = validateIdList(
                rawEntry.hiddenShowcaseBlocks,
                SHOWCASE_BLOCK_IDS,
                `loginCustomization.${templateKey}.hiddenShowcaseBlocks`,
            );
            if (err) return err;
        }
        if (
            rawEntry.splitDirection !== undefined &&
            !isOneOf(rawEntry.splitDirection, SPLIT_DIRECTIONS)
        ) {
            return `loginCustomization.${templateKey}.splitDirection must be one of: ${SPLIT_DIRECTIONS.join(', ')}`;
        }

        if (rawEntry.style !== undefined) {
            if (!isPlainObject(rawEntry.style)) {
                return `loginCustomization.${templateKey}.style must be an object`;
            }
            for (const styleKey of Object.keys(rawEntry.style)) {
                if (!ALLOWED_STYLE_KEYS.has(styleKey)) {
                    return `loginCustomization.${templateKey}.style.${styleKey} is not an allowed property`;
                }
            }
            const s = rawEntry.style;
            const accentErr = validateOptionalHexColor(
                s.accentColor,
                `loginCustomization.${templateKey}.style.accentColor`,
            );
            if (accentErr) return accentErr;
            const bgColorErr = validateOptionalHexColor(
                s.backgroundColor,
                `loginCustomization.${templateKey}.style.backgroundColor`,
            );
            if (bgColorErr) return bgColorErr;
            const bgSecondaryErr = validateOptionalHexColor(
                s.backgroundSecondaryColor,
                `loginCustomization.${templateKey}.style.backgroundSecondaryColor`,
            );
            if (bgSecondaryErr) return bgSecondaryErr;
            const cardBgErr = validateOptionalHexColor(
                s.cardBackgroundColor,
                `loginCustomization.${templateKey}.style.cardBackgroundColor`,
            );
            if (cardBgErr) return cardBgErr;

            if (s.backgroundMode !== undefined && !isOneOf(s.backgroundMode, LOGIN_BACKGROUND_MODES)) {
                return `loginCustomization.${templateKey}.style.backgroundMode is invalid`;
            }
            if (s.cardRadius !== undefined && !isOneOf(s.cardRadius, LOGIN_CARD_RADII)) {
                return `loginCustomization.${templateKey}.style.cardRadius is invalid`;
            }
            if (s.cardShadow !== undefined && !isOneOf(s.cardShadow, LOGIN_CARD_SHADOWS)) {
                return `loginCustomization.${templateKey}.style.cardShadow is invalid`;
            }
            if (s.cardWidth !== undefined && !isOneOf(s.cardWidth, LOGIN_CARD_WIDTHS)) {
                return `loginCustomization.${templateKey}.style.cardWidth is invalid`;
            }
            if (s.cardBlur !== undefined && !isOneOf(s.cardBlur, LOGIN_CARD_BLURS)) {
                return `loginCustomization.${templateKey}.style.cardBlur is invalid`;
            }
            if (s.buttonStyle !== undefined && !isOneOf(s.buttonStyle, LOGIN_BUTTON_STYLES)) {
                return `loginCustomization.${templateKey}.style.buttonStyle is invalid`;
            }
            const cardXErr = validateOptionalPercentage(
                s.cardX,
                `loginCustomization.${templateKey}.style.cardX`,
            );
            if (cardXErr) return cardXErr;
            const cardYErr = validateOptionalPercentage(
                s.cardY,
                `loginCustomization.${templateKey}.style.cardY`,
            );
            if (cardYErr) return cardYErr;
        }

        if (rawEntry.copy !== undefined) {
            if (!isPlainObject(rawEntry.copy)) {
                return `loginCustomization.${templateKey}.copy must be an object`;
            }
            for (const copyKey of Object.keys(rawEntry.copy)) {
                if (!ALLOWED_COPY_KEYS.has(copyKey)) {
                    return `loginCustomization.${templateKey}.copy.${copyKey} is not an allowed property`;
                }
            }
            const c = rawEntry.copy;
            for (const [field, maxLen] of [
                ['customHeading', 200],
                ['customSubheading', 300],
                ['submitLabel', 80],
                ['announcementText', 500],
                ['customFooterText', 255],
            ] as const) {
                const err = validateOptionalNullableString(
                    c[field],
                    `loginCustomization.${templateKey}.copy.${field}`,
                    maxLen,
                );
                if (err) return err;
            }
            if (
                c.announcementTone !== undefined &&
                !isOneOf(c.announcementTone, ANNOUNCEMENT_TONES)
            ) {
                return `loginCustomization.${templateKey}.copy.announcementTone is invalid`;
            }
            if (c.showForgotPassword !== undefined && typeof c.showForgotPassword !== 'boolean') {
                return `loginCustomization.${templateKey}.copy.showForgotPassword must be a boolean`;
            }
        }
    }

    return null;
}

function dedupeValidIds<T extends string>(
    list: unknown,
    allowed: readonly T[],
): T[] | undefined {
    if (!Array.isArray(list)) return undefined;
    const seen = new Set<T>();
    for (const item of list) {
        if (isOneOf(item, allowed)) {
            seen.add(item);
        }
    }
    return Array.from(seen);
}

function sanitizePercentage(value: unknown): number | null | undefined {
    if (value === null) return null;
    if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
    const clamped = Math.min(100, Math.max(0, Math.round(value)));
    return clamped === 0 ? 0 : clamped;
}

/**
 * Sanitizes and normalizes a validated loginCustomization map for persistence.
 */
export function sanitizeLoginCustomizationMap(
    value: LoginCustomizationMap | null | undefined,
): LoginCustomizationMap | null {
    if (!value || !isPlainObject(value)) return null;

    const sanitized: LoginCustomizationMap = {};
    for (const [templateKey, rawEntry] of Object.entries(value)) {
        if (!isValidLoginTemplate(templateKey) || !isPlainObject(rawEntry)) {
            continue;
        }
        const entry: LoginTemplateCustomization = {};
        if (rawEntry.blockOrder !== undefined) {
            entry.blockOrder = dedupeValidIds(rawEntry.blockOrder, LOGIN_BLOCK_IDS);
        }
        if (rawEntry.hiddenBlocks !== undefined) {
            entry.hiddenBlocks = dedupeValidIds(rawEntry.hiddenBlocks, LOGIN_BLOCK_IDS);
        }
        if (rawEntry.showcaseOrder !== undefined) {
            entry.showcaseOrder = dedupeValidIds(rawEntry.showcaseOrder, SHOWCASE_BLOCK_IDS);
        }
        if (rawEntry.hiddenShowcaseBlocks !== undefined) {
            entry.hiddenShowcaseBlocks = dedupeValidIds(
                rawEntry.hiddenShowcaseBlocks,
                SHOWCASE_BLOCK_IDS,
            );
        }
        if (isOneOf(rawEntry.splitDirection, SPLIT_DIRECTIONS)) {
            entry.splitDirection = rawEntry.splitDirection;
        }
        if (isPlainObject(rawEntry.style)) {
            const style: LoginTemplateStyle = {};
            const s = rawEntry.style;
            if (s.accentColor === null || (typeof s.accentColor === 'string' && HEX_COLOR_RE.test(s.accentColor))) {
                style.accentColor = s.accentColor;
            }
            if (isOneOf(s.backgroundMode, LOGIN_BACKGROUND_MODES)) {
                style.backgroundMode = s.backgroundMode;
            }
            if (
                s.backgroundColor === null ||
                (typeof s.backgroundColor === 'string' && HEX_COLOR_RE.test(s.backgroundColor))
            ) {
                style.backgroundColor = s.backgroundColor;
            }
            if (
                s.backgroundSecondaryColor === null ||
                (typeof s.backgroundSecondaryColor === 'string' &&
                    HEX_COLOR_RE.test(s.backgroundSecondaryColor))
            ) {
                style.backgroundSecondaryColor = s.backgroundSecondaryColor;
            }
            if (
                s.cardBackgroundColor === null ||
                (typeof s.cardBackgroundColor === 'string' &&
                    HEX_COLOR_RE.test(s.cardBackgroundColor))
            ) {
                style.cardBackgroundColor = s.cardBackgroundColor;
            }
            if (isOneOf(s.cardRadius, LOGIN_CARD_RADII)) style.cardRadius = s.cardRadius;
            if (isOneOf(s.cardShadow, LOGIN_CARD_SHADOWS)) style.cardShadow = s.cardShadow;
            if (isOneOf(s.cardWidth, LOGIN_CARD_WIDTHS)) style.cardWidth = s.cardWidth;
            if (isOneOf(s.cardBlur, LOGIN_CARD_BLURS)) style.cardBlur = s.cardBlur;
            if (isOneOf(s.buttonStyle, LOGIN_BUTTON_STYLES)) style.buttonStyle = s.buttonStyle;
            const cardX = sanitizePercentage(s.cardX);
            if (cardX !== undefined) style.cardX = cardX;
            const cardY = sanitizePercentage(s.cardY);
            if (cardY !== undefined) style.cardY = cardY;
            if (Object.keys(style).length > 0) {
                entry.style = style;
            }
        }
        if (isPlainObject(rawEntry.copy)) {
            const copy: LoginTemplateCopy = {};
            const c = rawEntry.copy;
            for (const field of [
                'customHeading',
                'customSubheading',
                'submitLabel',
                'announcementText',
                'customFooterText',
            ] as const) {
                if (c[field] === null) {
                    copy[field] = null;
                } else if (typeof c[field] === 'string') {
                    const trimmed = c[field].trim();
                    copy[field] = trimmed.length > 0 ? trimmed : null;
                }
            }
            if (isOneOf(c.announcementTone, ANNOUNCEMENT_TONES)) {
                copy.announcementTone = c.announcementTone;
            }
            if (typeof c.showForgotPassword === 'boolean') {
                copy.showForgotPassword = c.showForgotPassword;
            }
            if (Object.keys(copy).length > 0) {
                entry.copy = copy;
            }
        }

        if (Object.keys(entry).length > 0) {
            sanitized[templateKey] = entry;
        }
    }

    return Object.keys(sanitized).length > 0 ? sanitized : null;
}
