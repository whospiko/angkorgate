import { randomBytes } from 'crypto';

export const CUTE_AVATAR_ROUTE_PREFIX = '/auth/avatars/cute/';
const SAFE_SEED_RE = /^[a-zA-Z0-9._-]{1,128}$/;

interface BgTheme {
    name: string;
    from: string;
    to: string;
    accent: string;
}

interface CoatPalette {
    body: string;
    shade: string;
    innerEar: string;
    muzzle: string;
    outline: string;
}

type CuteSpecies =
    | 'cat'
    | 'bunny'
    | 'bear'
    | 'puppy'
    | 'panda'
    | 'fox'
    | 'frog'
    | 'chick'
    | 'axolotl'
    | 'penguin'
    | 'koala'
    | 'hamster';

type EyeStyle = 'sparkle' | 'happy' | 'wink' | 'cozy' | 'starry' | 'shiny';
type MouthStyle = 'kitty' | 'smile' | 'happy_open' | 'tiny_o' | 'grin' | 'shy';
type AccessoryStyle =
    | 'none'
    | 'sprout'
    | 'bow'
    | 'crown'
    | 'star_clip'
    | 'flower'
    | 'beret'
    | 'glasses'
    | 'bandaid'
    | 'sparkles';

type BgMotif = 'dots' | 'stars' | 'hearts' | 'bubbles';

const BG_THEMES: ReadonlyArray<BgTheme> = [
    { name: 'sakura', from: '#FFE8F0', to: '#FFC7DC', accent: '#FF9EC2' },
    { name: 'sky', from: '#E2F6FF', to: '#BDE8FF', accent: '#8CD3FF' },
    { name: 'peach', from: '#FFECE0', to: '#FFD0B5', accent: '#FFA97F' },
    { name: 'lavender', from: '#F1E8FF', to: '#DAC6FF', accent: '#BA98FF' },
    { name: 'matcha', from: '#E9F8E2', to: '#CAEEBA', accent: '#98D97C' },
    { name: 'buttercup', from: '#FFF7D6', to: '#FFE599', accent: '#FFD15C' },
    { name: 'berry', from: '#FCE5F8', to: '#F5C4EE', accent: '#E895DC' },
    { name: 'aqua', from: '#DFFCF5', to: '#B5F3E4', accent: '#7CE2CA' },
    { name: 'periwinkle', from: '#E6EEFF', to: '#C5D8FF', accent: '#96B8FF' },
    { name: 'coral', from: '#FFE5E3', to: '#FFC2BE', accent: '#FF938C' },
    { name: 'pistachio', from: '#EEFCE4', to: '#D3F3BE', accent: '#A6DF84' },
    { name: 'apricot', from: '#FFF1DE', to: '#FFDAB0', accent: '#FFB970' },
];

const SPECIES_LIST: ReadonlyArray<CuteSpecies> = [
    'cat',
    'bunny',
    'bear',
    'puppy',
    'panda',
    'fox',
    'frog',
    'chick',
    'axolotl',
    'penguin',
    'koala',
    'hamster',
];

const EYE_STYLES: ReadonlyArray<EyeStyle> = [
    'sparkle',
    'happy',
    'wink',
    'cozy',
    'starry',
    'shiny',
];

const MOUTH_STYLES: ReadonlyArray<MouthStyle> = [
    'kitty',
    'smile',
    'happy_open',
    'tiny_o',
    'grin',
    'shy',
];

const ACCESSORIES: ReadonlyArray<AccessoryStyle> = [
    'none',
    'none',
    'sprout',
    'bow',
    'crown',
    'star_clip',
    'flower',
    'beret',
    'glasses',
    'bandaid',
    'sparkles',
];

const BG_MOTIFS: ReadonlyArray<BgMotif> = ['dots', 'stars', 'hearts', 'bubbles'];

const SPECIES_PALETTES: Record<CuteSpecies, ReadonlyArray<CoatPalette>> = {
    cat: [
        { body: '#FFFDF9', shade: '#F4EDE2', innerEar: '#FFB7C8', muzzle: '#FFFFFF', outline: '#433845' },
        { body: '#FFD5A8', shade: '#F6BC82', innerEar: '#FFA5B8', muzzle: '#FFF4E6', outline: '#4A362C' },
        { body: '#D9DCE8', shade: '#BFC4D6', innerEar: '#FFB5C6', muzzle: '#F6F7FB', outline: '#3B3D4A' },
        { body: '#E9D7FF', shade: '#D4B8FA', innerEar: '#FFAEC9', muzzle: '#FAF5FF', outline: '#413454' },
    ],
    bunny: [
        { body: '#FFFFFF', shade: '#F3EDF4', innerEar: '#FFB4C8', muzzle: '#FFFFFF', outline: '#463A48' },
        { body: '#FFE0EA', shade: '#F8C5D6', innerEar: '#FF9AB8', muzzle: '#FFF5F8', outline: '#4E3740' },
        { body: '#E9D9C8', shade: '#D6C0AA', innerEar: '#F7B0C0', muzzle: '#FAF3EC', outline: '#4A3B31' },
        { body: '#DFEEFF', shade: '#C4DCFA', innerEar: '#FFB7CC', muzzle: '#F4F9FF', outline: '#384152' },
    ],
    bear: [
        { body: '#D69F72', shade: '#BE8456', innerEar: '#F3C9A6', muzzle: '#FFF0DD', outline: '#453023' },
        { body: '#F3D2B3', shade: '#E0B995', innerEar: '#F9B8C4', muzzle: '#FFF8F0', outline: '#4B392C' },
        { body: '#A47558', shade: '#8A5D42', innerEar: '#DFB092', muzzle: '#F7E3D0', outline: '#3B271C' },
        { body: '#FFFDFB', shade: '#EAEFF5', innerEar: '#FFB9CA', muzzle: '#FFFFFF', outline: '#3E424D' },
    ],
    puppy: [
        { body: '#F7C98E', shade: '#E5B06E', innerEar: '#E29674', muzzle: '#FFF6E8', outline: '#493424' },
        { body: '#FFF7EA', shade: '#EFE1CC', innerEar: '#E5B399', muzzle: '#FFFFFF', outline: '#4A3B30' },
        { body: '#C89572', shade: '#AF7A57', innerEar: '#935F41', muzzle: '#F8E7D6', outline: '#412D21' },
    ],
    panda: [
        { body: '#FFFFFF', shade: '#ECEFF4', innerEar: '#444654', muzzle: '#FFFFFF', outline: '#343642' },
        { body: '#FFF7FA', shade: '#F3E8EE', innerEar: '#534859', muzzle: '#FFFFFF', outline: '#3D3542' },
    ],
    fox: [
        { body: '#FF9F68', shade: '#EB834B', innerEar: '#4B342C', muzzle: '#FFF7EE', outline: '#492E22' },
        { body: '#FFB899', shade: '#F19B77', innerEar: '#5E3D35', muzzle: '#FFF9F4', outline: '#4C322A' },
        { body: '#FFD9B3', shade: '#F0C092', innerEar: '#7C5343', muzzle: '#FFFFFF', outline: '#4B3629' },
    ],
    frog: [
        { body: '#9FE68A', shade: '#81D16B', innerEar: '#C3F4B2', muzzle: '#DCF9CF', outline: '#2F4D2A' },
        { body: '#B5EE9C', shade: '#95DA7B', innerEar: '#D7F8C7', muzzle: '#E9FCE0', outline: '#33522D' },
        { body: '#8CE2C0', shade: '#6ECBA6', innerEar: '#BDF4DE', muzzle: '#DCFAF0', outline: '#284C3F' },
    ],
    chick: [
        { body: '#FFE57F', shade: '#F7D054', innerEar: '#FFF3B8', muzzle: '#FF9F43', outline: '#4D3B1F' },
        { body: '#FFF0A8', shade: '#FFE07D', innerEar: '#FFF8D6', muzzle: '#FFA94D', outline: '#4D3D23' },
        { body: '#FFD6B5', shade: '#F7BC8E', innerEar: '#FFEAD9', muzzle: '#FF8A4C', outline: '#4E3727' },
    ],
    axolotl: [
        { body: '#FFC7DC', shade: '#F6A9C6', innerEar: '#FF7EA8', muzzle: '#FFEAF2', outline: '#523242' },
        { body: '#D9EEFF', shade: '#B6DBFA', innerEar: '#FF98B9', muzzle: '#F2F9FF', outline: '#394659' },
        { body: '#E5D4FF', shade: '#CEB6FA', innerEar: '#FF90BD', muzzle: '#F7F0FF', outline: '#443659' },
    ],
    penguin: [
        { body: '#6D85AD', shade: '#566E96', innerEar: '#FFFFFF', muzzle: '#FFB046', outline: '#2E3A4F' },
        { body: '#8EB7E5', shade: '#729FD2', innerEar: '#FFFFFF', muzzle: '#FFB54C', outline: '#2E4057' },
        { body: '#A799D8', shade: '#8C7CC4', innerEar: '#FFFFFF', muzzle: '#FFB046', outline: '#3A3454' },
    ],
    koala: [
        { body: '#B8C1CC', shade: '#9FAAB8', innerEar: '#F6EDF2', muzzle: '#4D5564', outline: '#383E4A' },
        { body: '#CBBFE0', shade: '#B4A5CF', innerEar: '#FFF2F7', muzzle: '#534966', outline: '#3E364D' },
    ],
    hamster: [
        { body: '#FFD9A8', shade: '#F2C082', innerEar: '#FFB7C5', muzzle: '#FFF6EB', outline: '#4B3829' },
        { body: '#F7E7D4', shade: '#E5D0B8', innerEar: '#FFB8C8', muzzle: '#FFFFFF', outline: '#4A3C31' },
        { body: '#FFC9BA', shade: '#F2AE9B', innerEar: '#FF9BB3', muzzle: '#FFF3EF', outline: '#4D332D' },
    ],
};

function fnv1aHash(input: string): number {
    let hash = 2166136261;
    for (let i = 0; i < input.length; i++) {
        hash ^= input.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

function createPrng(seed: string): () => number {
    let state = fnv1aHash(seed) || 1;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let t = Math.imul(state ^ (state >>> 15), 1 | state);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function pick<T>(rng: () => number, items: ReadonlyArray<T>): T {
    return items[Math.floor(rng() * items.length) % items.length];
}

export function generateCuteAvatarSeed(): string {
    return `cute-${randomBytes(8).toString('hex')}`;
}

export function normalizeCuteAvatarSeed(raw: string): string | null {
    const trimmed = raw.trim().replace(/\.svg$/i, '');
    if (!trimmed || !SAFE_SEED_RE.test(trimmed)) {
        return null;
    }
    return trimmed;
}

export function buildCuteAvatarPath(seed: string): string {
    const normalized = normalizeCuteAvatarSeed(seed) ?? generateCuteAvatarSeed();
    return `${CUTE_AVATAR_ROUTE_PREFIX}${encodeURIComponent(normalized)}.svg`;
}

export function generateDefaultCuteAvatarPath(): string {
    return buildCuteAvatarPath(generateCuteAvatarSeed());
}

export function isSafeAvatarUrl(value: string): boolean {
    const trimmed = value.trim();
    if (!trimmed || trimmed.length > 2048) return false;
    if (/[\r\n\0]/.test(trimmed)) return false;
    if (trimmed.startsWith('/auth/avatars/')) {
        return /^\/auth\/avatars\/cute\/[a-zA-Z0-9._-]+(?:\.svg)?$/.test(trimmed);
    }
    try {
        const parsed = new URL(trimmed);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
    } catch {
        return false;
    }
}

export function resolvePublicCoreOrigin(): string | null {
    const direct =
        process.env.AG_PUBLIC_URL?.trim() ||
        process.env.PUBLIC_CORE_URL?.trim();
    if (direct && /^https?:\/\//i.test(direct)) {
        return direct.replace(/\/+$/, '');
    }

    const oidcIssuer = process.env.OIDC_ISSUER?.trim();
    if (oidcIssuer && /^https?:\/\//i.test(oidcIssuer)) {
        try {
            return new URL(oidcIssuer).origin;
        } catch {
            // Fall through
        }
    }

    return null;
}

export function resolveAvatarUrl(
    avatarUrl: string | null | undefined,
    explicitOrigin?: string | null,
): string | null {
    if (!avatarUrl || !avatarUrl.trim()) return null;
    const trimmed = avatarUrl.trim();
    if (!trimmed.startsWith('/')) {
        return trimmed;
    }
    const origin = (explicitOrigin ?? resolvePublicCoreOrigin())?.replace(/\/+$/, '');
    return origin ? `${origin}${trimmed}` : trimmed;
}

function renderBackgroundMotif(motif: BgMotif, color: string): string {
    switch (motif) {
        case 'stars':
            return `<g fill="${color}" opacity="0.55">
                <path d="M22 20l1.8 4.2L28 26l-4.2 1.8L22 32l-1.8-4.2L16 26l4.2-1.8Z"/>
                <path d="M98 22l1.4 3.1 3.1 1.4-3.1 1.4-1.4 3.1-1.4-3.1-3.1-1.4 3.1-1.4Z"/>
                <path d="M18 92l1.2 2.8 2.8 1.2-2.8 1.2-1.2 2.8-1.2-2.8-2.8-1.2 2.8-1.2Z"/>
                <path d="M101 94l1.5 3.3 3.3 1.5-3.3 1.5-1.5 3.3-1.5-3.3-3.3-1.5 3.3-1.5Z"/>
            </g>`;
        case 'hearts':
            return `<g fill="${color}" opacity="0.45">
                <path d="M20 26c-2.2-2.6-6-1.2-6 1.8 0 2.5 3.3 4.8 6 7 2.7-2.2 6-4.5 6-7 0-3-3.8-4.4-6-1.8Z"/>
                <path d="M99 23c-1.8-2.1-4.8-1-4.8 1.4 0 2 2.6 3.8 4.8 5.6 2.2-1.8 4.8-3.6 4.8-5.6 0-2.4-3-3.5-4.8-1.4Z"/>
                <circle cx="19" cy="96" r="3"/>
                <circle cx="100" cy="94" r="3.5"/>
            </g>`;
        case 'bubbles':
            return `<g fill="#FFFFFF" opacity="0.42">
                <circle cx="20" cy="24" r="6"/>
                <circle cx="100" cy="28" r="5"/>
                <circle cx="17" cy="92" r="4.5"/>
                <circle cx="102" cy="92" r="6.5"/>
                <circle cx="94" cy="18" r="2.5"/>
            </g>`;
        case 'dots':
        default:
            return `<g fill="${color}" opacity="0.45">
                <circle cx="18" cy="22" r="2.8"/>
                <circle cx="28" cy="16" r="1.8"/>
                <circle cx="99" cy="22" r="3"/>
                <circle cx="105" cy="34" r="1.8"/>
                <circle cx="16" cy="93" r="2.6"/>
                <circle cx="102" cy="95" r="2.8"/>
            </g>`;
    }
}

function renderEyes(style: EyeStyle, outline: string): string {
    switch (style) {
        case 'happy':
            return `<g stroke="${outline}" stroke-width="2.9" stroke-linecap="round" fill="none">
                <path d="M39 67c2.4-4.2 7.6-4.2 10 0"/>
                <path d="M71 67c2.4-4.2 7.6-4.2 10 0"/>
            </g>`;
        case 'wink':
            return `<g>
                <circle cx="44" cy="65" r="5.1" fill="${outline}"/>
                <circle cx="42.4" cy="63.1" r="1.9" fill="#FFFFFF"/>
                <circle cx="46" cy="66.8" r="0.95" fill="#FFFFFF"/>
                <path d="M71 66.5c2.4-4.1 7.6-4.1 10 0" stroke="${outline}" stroke-width="2.9" stroke-linecap="round" fill="none"/>
            </g>`;
        case 'cozy':
            return `<g stroke="${outline}" stroke-width="2.8" stroke-linecap="round" fill="none">
                <path d="M39 64.5c2.5 3.6 7.5 3.6 10 0"/>
                <path d="M71 64.5c2.5 3.6 7.5 3.6 10 0"/>
            </g>`;
        case 'starry':
            return `<g>
                <circle cx="44" cy="65" r="5.4" fill="${outline}"/>
                <path d="M44 60.8l.9 2.3 2.3.9-2.3.9-.9 2.3-.9-2.3-2.3-.9 2.3-.9Z" fill="#FFFFFF"/>
                <circle cx="76" cy="65" r="5.4" fill="${outline}"/>
                <path d="M76 60.8l.9 2.3 2.3.9-2.3.9-.9 2.3-.9-2.3-2.3-.9 2.3-.9Z" fill="#FFFFFF"/>
            </g>`;
        case 'shiny':
            return `<g>
                <circle cx="44" cy="65" r="5.8" fill="${outline}"/>
                <circle cx="42" cy="62.7" r="2.2" fill="#FFFFFF"/>
                <circle cx="46.2" cy="67" r="1.1" fill="#FFFFFF"/>
                <circle cx="76" cy="65" r="5.8" fill="${outline}"/>
                <circle cx="74" cy="62.7" r="2.2" fill="#FFFFFF"/>
                <circle cx="78.2" cy="67" r="1.1" fill="#FFFFFF"/>
            </g>`;
        case 'sparkle':
        default:
            return `<g>
                <circle cx="44" cy="65" r="5" fill="${outline}"/>
                <circle cx="42.4" cy="63.1" r="1.8" fill="#FFFFFF"/>
                <circle cx="45.8" cy="66.6" r="0.9" fill="#FFFFFF"/>
                <circle cx="76" cy="65" r="5" fill="${outline}"/>
                <circle cx="74.4" cy="63.1" r="1.8" fill="#FFFFFF"/>
                <circle cx="77.8" cy="66.6" r="0.9" fill="#FFFFFF"/>
            </g>`;
    }
}

function renderMouth(style: MouthStyle, outline: string): string {
    switch (style) {
        case 'kitty':
            return `<path d="M53.5 76.2c1.8 2.6 5.1 2.5 6.5-.2 1.4 2.7 4.7 2.8 6.5.2" stroke="${outline}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
        case 'happy_open':
            return `<g>
                <path d="M54 75.5c1.6 5.6 10.4 5.6 12 0Z" fill="${outline}" stroke="${outline}" stroke-width="1.4" stroke-linejoin="round"/>
                <path d="M56.5 79.2c2 1.5 5 1.5 7 0-1-1.5-6-1.5-7 0Z" fill="#FF8FA8"/>
            </g>`;
        case 'tiny_o':
            return `<ellipse cx="60" cy="77.5" rx="2.6" ry="3.1" fill="#FF8FA8" stroke="${outline}" stroke-width="1.8"/>`;
        case 'grin':
            return `<path d="M52 75.5c2.6 4.4 13.4 4.4 16 0" stroke="${outline}" stroke-width="2.3" stroke-linecap="round" fill="none"/>`;
        case 'shy':
            return `<path d="M56 77.2c2.2 1.8 5.8 1.8 8 0" stroke="${outline}" stroke-width="2.2" stroke-linecap="round" fill="none"/>`;
        case 'smile':
        default:
            return `<path d="M54.5 76c2.2 3.3 8.8 3.3 11 0" stroke="${outline}" stroke-width="2.3" stroke-linecap="round" fill="none"/>`;
    }
}

function renderAccessory(
    accessory: AccessoryStyle,
    outline: string,
    accent: string,
    species: CuteSpecies,
): string {
    const topY = species === 'bunny' || species === 'fox' ? 35 : 31;
    switch (accessory) {
        case 'sprout':
            return `<g>
                <path d="M60 ${topY + 4}c0-6 1-10 3-13" stroke="#539E46" stroke-width="2.4" stroke-linecap="round" fill="none"/>
                <ellipse cx="55.5" cy="${topY - 9}" rx="5.5" ry="3.2" transform="rotate(-24 55.5 ${topY - 9})" fill="#7DD967" stroke="#47873B" stroke-width="1.5"/>
                <ellipse cx="65.5" cy="${topY - 10}" rx="5.5" ry="3.2" transform="rotate(22 65.5 ${topY - 10})" fill="#9BE885" stroke="#47873B" stroke-width="1.5"/>
            </g>`;
        case 'bow':
            return `<g transform="translate(80, ${topY + 5}) rotate(14)">
                <path d="M0 0L-9 -5c-2 3-2 7 0 10L0 0Z" fill="#FF85B3" stroke="${outline}" stroke-width="1.5" stroke-linejoin="round"/>
                <path d="M0 0L9 -5c2 3 2 7 0 10L0 0Z" fill="#FF85B3" stroke="${outline}" stroke-width="1.5" stroke-linejoin="round"/>
                <circle cx="0" cy="0" r="3.2" fill="#FFB8D2" stroke="${outline}" stroke-width="1.5"/>
            </g>`;
        case 'crown':
            return `<g transform="translate(60, ${topY - 1})">
                <path d="M-11 4L-13 -7 -5 -1 0 -9 5 -1 13 -7 11 4Z" fill="#FFD65A" stroke="${outline}" stroke-width="1.7" stroke-linejoin="round"/>
                <circle cx="-13" cy="-8" r="1.7" fill="#FF85B3"/>
                <circle cx="0" cy="-10" r="1.9" fill="#70C6FF"/>
                <circle cx="13" cy="-8" r="1.7" fill="#FF85B3"/>
            </g>`;
        case 'star_clip':
            return `<g transform="translate(79, ${topY + 11}) rotate(10)">
                <path d="M0-6.5l1.9 4 4.4.6-3.2 3.1.8 4.4L0 3.5l-3.9 2.1.8-4.4-3.2-3.1 4.4-.6Z" fill="#FFE066" stroke="${outline}" stroke-width="1.5" stroke-linejoin="round"/>
            </g>`;
        case 'flower':
            return `<g transform="translate(40, ${topY + 9})">
                <circle cx="0" cy="-4.5" r="3.4" fill="#FF9EC7" stroke="${outline}" stroke-width="1.2"/>
                <circle cx="4.3" cy="-1.4" r="3.4" fill="#FFB3D3" stroke="${outline}" stroke-width="1.2"/>
                <circle cx="2.7" cy="3.6" r="3.4" fill="#FF9EC7" stroke="${outline}" stroke-width="1.2"/>
                <circle cx="-2.7" cy="3.6" r="3.4" fill="#FFB3D3" stroke="${outline}" stroke-width="1.2"/>
                <circle cx="-4.3" cy="-1.4" r="3.4" fill="#FF9EC7" stroke="${outline}" stroke-width="1.2"/>
                <circle cx="0" cy="0" r="2.7" fill="#FFE066" stroke="${outline}" stroke-width="1.2"/>
            </g>`;
        case 'beret':
            return `<g transform="translate(57, ${topY + 1}) rotate(-8)">
                <path d="M-16 3c0-8 32-11 32-1 0 3.5-7 5-16 5s-16-1.5-16-4Z" fill="${accent}" stroke="${outline}" stroke-width="1.8"/>
                <path d="M0-6c1-2.5 3-3.5 4.5-3.2" stroke="${outline}" stroke-width="1.8" stroke-linecap="round" fill="none"/>
            </g>`;
        case 'glasses':
            return `<g stroke="${outline}" stroke-width="1.9" fill="rgba(255,255,255,0.22)">
                <circle cx="44" cy="65" r="9.4"/>
                <circle cx="76" cy="65" r="9.4"/>
                <path d="M53.4 64.5c2-1.4 11.2-1.4 13.2 0" fill="none"/>
            </g>`;
        case 'bandaid':
            return `<g transform="translate(82, 74) rotate(-22)">
                <rect x="-7" y="-3.2" width="14" height="6.4" rx="2.6" fill="#FFE5B4" stroke="${outline}" stroke-width="1.3"/>
                <line x1="-2.5" y1="-2.6" x2="-2.5" y2="2.6" stroke="#E8B979" stroke-width="1"/>
                <line x1="2.5" y1="-2.6" x2="2.5" y2="2.6" stroke="#E8B979" stroke-width="1"/>
            </g>`;
        case 'sparkles':
            return `<g fill="#FFFFFF" stroke="${outline}" stroke-width="1">
                <path d="M26 42l1.6 3.6 3.6 1.6-3.6 1.6L26 52.4l-1.6-3.6-3.6-1.6 3.6-1.6Z"/>
                <path d="M94 38l1.3 2.9 2.9 1.3-2.9 1.3-1.3 2.9-1.3-2.9-2.9-1.3 2.9-1.3Z"/>
            </g>`;
        case 'none':
        default:
            return '';
    }
}

function renderCharacterBase(
    species: CuteSpecies,
    palette: CoatPalette,
    eyeStyle: EyeStyle,
    mouthStyle: MouthStyle,
    rng: () => number,
): string {
    const { body, shade, innerEar, muzzle, outline } = palette;
    const blush = `<g fill="#FF8FA8" opacity="0.62">
        <ellipse cx="34.5" cy="73.5" rx="6.2" ry="3.5"/>
        <ellipse cx="85.5" cy="73.5" rx="6.2" ry="3.5"/>
    </g>`;

    const bodyShoulder = `<ellipse cx="60" cy="112" rx="28" ry="18" fill="${shade}" stroke="${outline}" stroke-width="2.3"/>`;

    switch (species) {
        case 'cat': {
            const hasStripes = rng() > 0.45;
            return `<g>
                ${bodyShoulder}
                <path d="M29 52L25 24l20 14Z" fill="${body}" stroke="${outline}" stroke-width="2.3" stroke-linejoin="round"/>
                <path d="M91 52L95 24 75 38Z" fill="${body}" stroke="${outline}" stroke-width="2.3" stroke-linejoin="round"/>
                <path d="M31 47l-2-15 12 9Z" fill="${innerEar}"/>
                <path d="M89 47l2-15-12 9Z" fill="${innerEar}"/>
                <ellipse cx="60" cy="67" rx="35" ry="30.5" fill="${body}" stroke="${outline}" stroke-width="2.3"/>
                <ellipse cx="60" cy="76" rx="14" ry="10" fill="${muzzle}" opacity="0.7"/>
                ${hasStripes ? `<path d="M55 38v7M60 36.8v8.5M65 38v7" stroke="${shade}" stroke-width="2.6" stroke-linecap="round"/>` : ''}
                ${blush}
                ${renderEyes(eyeStyle, outline)}
                <polygon points="57.2,70.5 62.8,70.5 60,73.8" fill="#FF8FA8"/>
                ${renderMouth(mouthStyle, outline)}
                <g stroke="${outline}" stroke-width="1.5" stroke-linecap="round" opacity="0.6">
                    <line x1="22" y1="69" x2="31" y2="70.5"/><line x1="22" y1="74.5" x2="31" y2="74"/>
                    <line x1="98" y1="69" x2="89" y2="70.5"/><line x1="98" y1="74.5" x2="89" y2="74"/>
                </g>
            </g>`;
        }
        case 'bunny': {
            const floppyRight = rng() > 0.55;
            return `<g>
                ${bodyShoulder}
                <g transform="rotate(-8 43 32)">
                    <ellipse cx="43" cy="29" rx="9" ry="20" fill="${body}" stroke="${outline}" stroke-width="2.3"/>
                    <ellipse cx="43" cy="30" rx="4.8" ry="13.5" fill="${innerEar}"/>
                </g>
                <g transform="rotate(${floppyRight ? 26 : 8} 77 32)">
                    <ellipse cx="77" cy="29" rx="9" ry="20" fill="${body}" stroke="${outline}" stroke-width="2.3"/>
                    <ellipse cx="77" cy="30" rx="4.8" ry="13.5" fill="${innerEar}"/>
                </g>
                <ellipse cx="60" cy="68" rx="34.5" ry="29.5" fill="${body}" stroke="${outline}" stroke-width="2.3"/>
                ${blush}
                ${renderEyes(eyeStyle, outline)}
                <ellipse cx="60" cy="71.2" rx="2.7" ry="2" fill="#FF8FA8"/>
                ${renderMouth(mouthStyle, outline)}
            </g>`;
        }
        case 'bear':
            return `<g>
                ${bodyShoulder}
                <circle cx="32" cy="40" r="11.5" fill="${body}" stroke="${outline}" stroke-width="2.3"/>
                <circle cx="32" cy="40" r="6" fill="${innerEar}"/>
                <circle cx="88" cy="40" r="11.5" fill="${body}" stroke="${outline}" stroke-width="2.3"/>
                <circle cx="88" cy="40" r="6" fill="${innerEar}"/>
                <ellipse cx="60" cy="67" rx="35.5" ry="30.5" fill="${body}" stroke="${outline}" stroke-width="2.3"/>
                <ellipse cx="60" cy="75.5" rx="14.5" ry="11" fill="${muzzle}"/>
                ${blush}
                ${renderEyes(eyeStyle, outline)}
                <ellipse cx="60" cy="71" rx="3.8" ry="2.7" fill="${outline}"/>
                ${renderMouth(mouthStyle, outline)}
            </g>`;
        case 'puppy': {
            const floppyEars = rng() > 0.45;
            return `<g>
                ${bodyShoulder}
                ${
                    floppyEars
                        ? `<g>
                            <ellipse cx="27" cy="59" rx="9" ry="17" transform="rotate(14 27 59)" fill="${innerEar}" stroke="${outline}" stroke-width="2.3"/>
                            <ellipse cx="93" cy="59" rx="9" ry="17" transform="rotate(-14 93 59)" fill="${innerEar}" stroke="${outline}" stroke-width="2.3"/>
                          </g>`
                        : `<g>
                            <path d="M29 52L26 25l19 14Z" fill="${body}" stroke="${outline}" stroke-width="2.3" stroke-linejoin="round"/>
                            <path d="M91 52L94 25 75 39Z" fill="${body}" stroke="${outline}" stroke-width="2.3" stroke-linejoin="round"/>
                            <path d="M31 46l-1.5-13 11 8Z" fill="${innerEar}"/>
                            <path d="M89 46l1.5-13-11 8Z" fill="${innerEar}"/>
                          </g>`
                }
                <ellipse cx="60" cy="67" rx="35" ry="30" fill="${body}" stroke="${outline}" stroke-width="2.3"/>
                <path d="M28 74c5-9 17-9 32-9s27 0 32 9c-4 13-16 22-32 22S32 87 28 74Z" fill="${muzzle}" opacity="0.88"/>
                <ellipse cx="45" cy="54" rx="3.6" ry="2.3" fill="${muzzle}"/>
                <ellipse cx="75" cy="54" rx="3.6" ry="2.3" fill="${muzzle}"/>
                ${blush}
                ${renderEyes(eyeStyle, outline)}
                <ellipse cx="60" cy="70.8" rx="3.9" ry="2.8" fill="${outline}"/>
                ${renderMouth(mouthStyle, outline)}
            </g>`;
        }
        case 'panda':
            return `<g>
                ${bodyShoulder}
                <circle cx="31" cy="39" r="11.5" fill="${innerEar}" stroke="${outline}" stroke-width="2.3"/>
                <circle cx="89" cy="39" r="11.5" fill="${innerEar}" stroke="${outline}" stroke-width="2.3"/>
                <ellipse cx="60" cy="67" rx="35.5" ry="30" fill="${body}" stroke="${outline}" stroke-width="2.3"/>
                <ellipse cx="43.5" cy="65.5" rx="10.2" ry="8.5" transform="rotate(-18 43.5 65.5)" fill="${innerEar}" opacity="0.88"/>
                <ellipse cx="76.5" cy="65.5" rx="10.2" ry="8.5" transform="rotate(18 76.5 65.5)" fill="${innerEar}" opacity="0.88"/>
                ${blush}
                ${renderEyes(eyeStyle === 'sparkle' || eyeStyle === 'shiny' || eyeStyle === 'starry' ? 'shiny' : eyeStyle, '#1F2029')}
                <circle cx="42" cy="62.8" r="2.2" fill="#FFFFFF"/>
                <circle cx="74" cy="62.8" r="2.2" fill="#FFFFFF"/>
                <ellipse cx="60" cy="71.2" rx="3.5" ry="2.4" fill="${outline}"/>
                ${renderMouth(mouthStyle, outline)}
            </g>`;
        case 'fox':
            return `<g>
                ${bodyShoulder}
                <path d="M28 53L23 22l22 15Z" fill="${body}" stroke="${outline}" stroke-width="2.3" stroke-linejoin="round"/>
                <path d="M92 53L97 22 75 37Z" fill="${body}" stroke="${outline}" stroke-width="2.3" stroke-linejoin="round"/>
                <path d="M30 46l-3-16 14 10Z" fill="${innerEar}"/>
                <path d="M90 46l3-16-14 10Z" fill="${innerEar}"/>
                <ellipse cx="60" cy="67.5" rx="35" ry="29.5" fill="${body}" stroke="${outline}" stroke-width="2.3"/>
                <path d="M26 70c8-6 18-3 34 4 16-7 26-10 34-4-3 15-16 26-34 26S29 85 26 70Z" fill="${muzzle}"/>
                ${blush}
                ${renderEyes(eyeStyle, outline)}
                <polygon points="57,70.5 63,70.5 60,74" fill="${outline}"/>
                ${renderMouth(mouthStyle, outline)}
            </g>`;
        case 'frog':
            return `<g>
                ${bodyShoulder}
                <circle cx="41" cy="44" r="12.5" fill="${body}" stroke="${outline}" stroke-width="2.3"/>
                <circle cx="79" cy="44" r="12.5" fill="${body}" stroke="${outline}" stroke-width="2.3"/>
                <ellipse cx="60" cy="69" rx="36" ry="27.5" fill="${body}" stroke="${outline}" stroke-width="2.3"/>
                <ellipse cx="60" cy="79" rx="22" ry="13" fill="${muzzle}"/>
                ${blush}
                <g transform="translate(0, -14)">
                    ${renderEyes(eyeStyle, outline)}
                </g>
                <circle cx="55.5" cy="70" r="1.4" fill="${outline}" opacity="0.5"/>
                <circle cx="64.5" cy="70" r="1.4" fill="${outline}" opacity="0.5"/>
                ${renderMouth(mouthStyle, outline)}
            </g>`;
        case 'chick':
            return `<g>
                ${bodyShoulder}
                <path d="M55 37c-2-7 3-11 6-6 2-6 8-5 6 3 3-3 6 0 3 5" fill="${body}" stroke="${outline}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
                <ellipse cx="60" cy="67.5" rx="34.5" ry="30" fill="${body}" stroke="${outline}" stroke-width="2.3"/>
                ${blush}
                ${renderEyes(eyeStyle, outline)}
                <polygon points="55.5,71 64.5,71 60,76.5" fill="${muzzle}" stroke="${outline}" stroke-width="1.6" stroke-linejoin="round"/>
                <path d="M56 79c2.4 2.2 5.6 2.2 8 0" stroke="${outline}" stroke-width="1.8" stroke-linecap="round" fill="none"/>
            </g>`;
        case 'axolotl':
            return `<g>
                ${bodyShoulder}
                <g fill="${innerEar}" stroke="${outline}" stroke-width="1.9" stroke-linecap="round">
                    <ellipse cx="22" cy="57" rx="8.5" ry="4" transform="rotate(-24 22 57)"/>
                    <ellipse cx="20" cy="66" rx="9" ry="4" transform="rotate(-6 20 66)"/>
                    <ellipse cx="23" cy="75" rx="8.5" ry="4" transform="rotate(14 23 75)"/>
                    <ellipse cx="98" cy="57" rx="8.5" ry="4" transform="rotate(24 98 57)"/>
                    <ellipse cx="100" cy="66" rx="9" ry="4" transform="rotate(6 100 66)"/>
                    <ellipse cx="97" cy="75" rx="8.5" ry="4" transform="rotate(-14 97 75)"/>
                </g>
                <ellipse cx="60" cy="67" rx="34" ry="29" fill="${body}" stroke="${outline}" stroke-width="2.3"/>
                <ellipse cx="60" cy="76" rx="22" ry="13" fill="${muzzle}" opacity="0.55"/>
                ${blush}
                ${renderEyes(eyeStyle, outline)}
                ${renderMouth(mouthStyle === 'kitty' ? 'smile' : mouthStyle, outline)}
            </g>`;
        case 'penguin':
            return `<g>
                ${bodyShoulder}
                <ellipse cx="60" cy="67" rx="34.5" ry="30.5" fill="${body}" stroke="${outline}" stroke-width="2.3"/>
                <path d="M31 66c0-13 11-20 19-16 4 2 7 5 10 8 3-3 6-6 10-8 8-4 19 3 19 16 0 16-12 27-29 27S31 82 31 66Z" fill="${innerEar}"/>
                ${blush}
                ${renderEyes(eyeStyle, outline)}
                <ellipse cx="60" cy="72" rx="5.2" ry="3.4" fill="${muzzle}" stroke="${outline}" stroke-width="1.6"/>
                ${renderMouth(mouthStyle === 'happy_open' ? 'happy_open' : 'shy', outline)}
            </g>`;
        case 'koala':
            return `<g>
                ${bodyShoulder}
                <circle cx="27" cy="57" r="14" fill="${body}" stroke="${outline}" stroke-width="2.3"/>
                <circle cx="27" cy="57" r="8" fill="${innerEar}"/>
                <circle cx="93" cy="57" r="14" fill="${body}" stroke="${outline}" stroke-width="2.3"/>
                <circle cx="93" cy="57" r="8" fill="${innerEar}"/>
                <ellipse cx="60" cy="67" rx="33.5" ry="29.5" fill="${body}" stroke="${outline}" stroke-width="2.3"/>
                ${blush}
                ${renderEyes(eyeStyle, outline)}
                <ellipse cx="60" cy="70" rx="5" ry="6.8" fill="${muzzle}" stroke="${outline}" stroke-width="1.6"/>
                ${renderMouth(mouthStyle === 'kitty' ? 'smile' : mouthStyle, outline)}
            </g>`;
        case 'hamster':
        default:
            return `<g>
                ${bodyShoulder}
                <circle cx="32" cy="42" r="9.5" fill="${body}" stroke="${outline}" stroke-width="2.3"/>
                <circle cx="32" cy="42" r="5" fill="${innerEar}"/>
                <circle cx="88" cy="42" r="9.5" fill="${body}" stroke="${outline}" stroke-width="2.3"/>
                <circle cx="88" cy="42" r="5" fill="${innerEar}"/>
                <path d="M25 71c0-17 15-31 35-31s35 14 35 31c0 15-11 25-35 25S25 86 25 71Z" fill="${body}" stroke="${outline}" stroke-width="2.3"/>
                <ellipse cx="35" cy="76" rx="10" ry="7.5" fill="${muzzle}" opacity="0.78"/>
                <ellipse cx="85" cy="76" rx="10" ry="7.5" fill="${muzzle}" opacity="0.78"/>
                <ellipse cx="60" cy="78" rx="13" ry="10" fill="${muzzle}" opacity="0.88"/>
                ${blush}
                ${renderEyes(eyeStyle, outline)}
                <ellipse cx="60" cy="71" rx="2.7" ry="2" fill="#FF8FA8"/>
                ${renderMouth(mouthStyle, outline)}
            </g>`;
    }
}

export function renderCuteAvatarSvg(seed: string): string {
    const safeSeed = normalizeCuteAvatarSeed(seed) ?? 'angkorgate-cute';
    const rng = createPrng(safeSeed);

    const bg = pick(rng, BG_THEMES);
    const motif = pick(rng, BG_MOTIFS);
    const species = pick(rng, SPECIES_LIST);
    const palette = pick(rng, SPECIES_PALETTES[species]);
    const eyeStyle = pick(rng, EYE_STYLES);
    const mouthStyle = pick(rng, MOUTH_STYLES);
    const accessory = pick(rng, ACCESSORIES);
    const gradId = `bg-${fnv1aHash(safeSeed).toString(16)}`;

    const bgMotifMarkup = renderBackgroundMotif(motif, bg.accent);
    const characterMarkup = renderCharacterBase(species, palette, eyeStyle, mouthStyle, rng);
    const accessoryMarkup = renderAccessory(accessory, palette.outline, bg.accent, species);

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="120" height="120" role="img" aria-label="Cute AngkorGate avatar">
  <defs>
    <linearGradient id="${gradId}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bg.from}"/>
      <stop offset="100%" stop-color="${bg.to}"/>
    </linearGradient>
    <clipPath id="${gradId}-clip">
      <rect x="0" y="0" width="120" height="120"/>
    </clipPath>
  </defs>
  <g clip-path="url(#${gradId}-clip)">
    <rect x="0" y="0" width="120" height="120" fill="url(#${gradId})"/>
    ${bgMotifMarkup}
    ${characterMarkup}
    ${accessoryMarkup}
  </g>
</svg>`;
}
