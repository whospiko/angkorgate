import type { LoginTemplateId } from "./login-templates"

export const LOGIN_BLOCK_IDS = [
  "org-badge",
  "brand-header",
  "announcement",
  "credentials-form",
  "alternative-auth",
  "oauth-providers",
  "security-badges",
  "legal-footer",
] as const

export type LoginBlockId = (typeof LOGIN_BLOCK_IDS)[number]

export const SHOWCASE_BLOCK_IDS = [
  "hero-headline",
  "pipeline-card",
  "auth-factors",
  "trust-posture",
  "custom-feature",
] as const

export type ShowcaseBlockId = (typeof SHOWCASE_BLOCK_IDS)[number]

export type LoginBlockIconKey =
  | "building"
  | "sparkling"
  | "megaphone"
  | "key"
  | "fingerprint"
  | "global"
  | "shield"
  | "file"
  | "exchange"

export interface LoginBlockCatalogItem<TId extends string = LoginBlockId> {
  id: TId
  label: string
  description: string
  iconKey: LoginBlockIconKey
  canHide: boolean
  isOptionalAddon: boolean
}

export const LOGIN_BLOCK_CATALOG: readonly LoginBlockCatalogItem<LoginBlockId>[] =
  [
    {
      id: "org-badge",
      label: "Organization Badge",
      description: "Top organization pill & gateway status indicator.",
      iconKey: "building",
      canHide: true,
      isOptionalAddon: false,
    },
    {
      id: "brand-header",
      label: "Brand Header",
      description: "Logo mark, welcome headline, and subtitle copy.",
      iconKey: "sparkling",
      canHide: true,
      isOptionalAddon: false,
    },
    {
      id: "announcement",
      label: "Announcement Banner",
      description: "Optional notice banner for maintenance, SSO, or onboarding.",
      iconKey: "megaphone",
      canHide: true,
      isOptionalAddon: true,
    },
    {
      id: "credentials-form",
      label: "Email & Password Form",
      description: "Primary email/password inputs, forgot link, and submit CTA.",
      iconKey: "key",
      canHide: true,
      isOptionalAddon: false,
    },
    {
      id: "alternative-auth",
      label: "Passkeys & Magic Link",
      description: "WebAuthn biometric passkeys and passwordless OTP options.",
      iconKey: "fingerprint",
      canHide: true,
      isOptionalAddon: false,
    },
    {
      id: "oauth-providers",
      label: "Federated SSO / OAuth",
      description: "Configured external OAuth 2.0 & OIDC identity providers.",
      iconKey: "global",
      canHide: true,
      isOptionalAddon: false,
    },
    {
      id: "security-badges",
      label: "Security Trust Badges",
      description: "Optional assurance strip highlighting TLS, PKCE, and FIDO2.",
      iconKey: "shield",
      canHide: true,
      isOptionalAddon: true,
    },
    {
      id: "legal-footer",
      label: "Legal & Support Footer",
      description: "Terms of Service, Privacy Policy, custom footer, and email.",
      iconKey: "file",
      canHide: true,
      isOptionalAddon: false,
    },
  ] as const

export const SHOWCASE_BLOCK_CATALOG: readonly LoginBlockCatalogItem<ShowcaseBlockId>[] =
  [
    {
      id: "hero-headline",
      label: "Hero Headline",
      description: "Primary showcase title, gateway badge, and description.",
      iconKey: "sparkling",
      canHide: true,
      isOptionalAddon: false,
    },
    {
      id: "pipeline-card",
      label: "OIDC Pipeline Visual",
      description: "Architectural Verify -> Authorize -> Route flow motif.",
      iconKey: "exchange",
      canHide: true,
      isOptionalAddon: false,
    },
    {
      id: "auth-factors",
      label: "Auth Factors Matrix",
      description: "Live summary of enabled password, passkey, OTP, and SSO.",
      iconKey: "fingerprint",
      canHide: true,
      isOptionalAddon: false,
    },
    {
      id: "trust-posture",
      label: "Trust Posture",
      description: "Zero-trust token issuance and session guard highlights.",
      iconKey: "shield",
      canHide: true,
      isOptionalAddon: false,
    },
    {
      id: "custom-feature",
      label: "Organization Card",
      description: "Organization status bar, footer message, and support email.",
      iconKey: "building",
      canHide: true,
      isOptionalAddon: true,
    },
  ] as const

export const LOGIN_SPLIT_DIRECTIONS = [
  "showcase-left",
  "showcase-right",
] as const
export type LoginSplitDirection = (typeof LOGIN_SPLIT_DIRECTIONS)[number]

export const LOGIN_BACKGROUND_MODES = [
  "default",
  "aurora",
  "grid",
  "dots",
  "gradient",
  "solid",
] as const
export type LoginBackgroundMode = (typeof LOGIN_BACKGROUND_MODES)[number]

export const LOGIN_CARD_RADII = ["sharp", "rounded", "pill"] as const
export type LoginCardRadius = (typeof LOGIN_CARD_RADII)[number]

export const LOGIN_CARD_SHADOWS = ["flat", "soft", "elevated", "glow"] as const
export type LoginCardShadow = (typeof LOGIN_CARD_SHADOWS)[number]

export const LOGIN_CARD_WIDTHS = ["compact", "default", "wide"] as const
export type LoginCardWidth = (typeof LOGIN_CARD_WIDTHS)[number]

export const LOGIN_CARD_BLURS = ["none", "subtle", "frosted"] as const
export type LoginCardBlur = (typeof LOGIN_CARD_BLURS)[number]

export const LOGIN_BUTTON_STYLES = ["solid", "gradient", "outline"] as const
export type LoginButtonStyle = (typeof LOGIN_BUTTON_STYLES)[number]

export const LOGIN_ANNOUNCEMENT_TONES = ["info", "warning", "success"] as const
export type LoginAnnouncementTone = (typeof LOGIN_ANNOUNCEMENT_TONES)[number]

export interface LoginTemplateStyleConfig {
  accentColor?: string | null
  backgroundMode?: LoginBackgroundMode
  backgroundColor?: string | null
  backgroundSecondaryColor?: string | null
  cardBackgroundColor?: string | null
  cardRadius?: LoginCardRadius
  cardShadow?: LoginCardShadow
  cardWidth?: LoginCardWidth
  cardBlur?: LoginCardBlur
  buttonStyle?: LoginButtonStyle
  cardX?: number | null
  cardY?: number | null
}

export type LoginTemplateStyle = LoginTemplateStyleConfig

export interface LoginTemplateCopyConfig {
  customHeading?: string | null
  customSubheading?: string | null
  submitLabel?: string | null
  announcementText?: string | null
  announcementTone?: LoginAnnouncementTone
  customFooterText?: string | null
  showForgotPassword?: boolean
}

export interface LoginTemplateCustomization {
  blockOrder?: LoginBlockId[]
  hiddenBlocks?: LoginBlockId[]
  showcaseOrder?: ShowcaseBlockId[]
  hiddenShowcaseBlocks?: ShowcaseBlockId[]
  splitDirection?: LoginSplitDirection
  style?: LoginTemplateStyleConfig
  copy?: LoginTemplateCopyConfig
}

export type LoginCustomizationMap = Partial<
  Record<LoginTemplateId, LoginTemplateCustomization>
>

export interface ResolvedLoginTemplateStyle {
  accentColor: string | null
  backgroundMode: LoginBackgroundMode
  backgroundColor: string | null
  backgroundSecondaryColor: string | null
  cardBackgroundColor: string | null
  cardRadius: LoginCardRadius
  cardShadow: LoginCardShadow
  cardWidth: LoginCardWidth
  cardBlur: LoginCardBlur
  buttonStyle: LoginButtonStyle
  cardX: number
  cardY: number
}

export const DEFAULT_STYLE: ResolvedLoginTemplateStyle = {
  accentColor: null,
  backgroundMode: "default",
  backgroundColor: null,
  backgroundSecondaryColor: null,
  cardBackgroundColor: null,
  cardRadius: "sharp",
  cardShadow: "flat",
  cardWidth: "default",
  cardBlur: "none",
  buttonStyle: "solid",
  cardX: 50,
  cardY: 50,
}

export interface ResolvedLoginTemplateCopy {
  customHeading: string | null
  customSubheading: string | null
  submitLabel: string | null
  announcementText: string | null
  announcementTone: LoginAnnouncementTone
  customFooterText: string | null
  showForgotPassword: boolean
}

export interface ResolvedLoginTemplateCustomization {
  blockOrder: LoginBlockId[]
  hiddenBlocks: LoginBlockId[]
  showcaseOrder: ShowcaseBlockId[]
  hiddenShowcaseBlocks: ShowcaseBlockId[]
  splitDirection: LoginSplitDirection
  style: ResolvedLoginTemplateStyle
  copy: ResolvedLoginTemplateCopy
}

export const DEFAULT_LOGIN_BLOCK_ORDER: readonly LoginBlockId[] = [
  "org-badge",
  "brand-header",
  "credentials-form",
  "alternative-auth",
  "oauth-providers",
  "legal-footer",
] as const

export const DEFAULT_HIDDEN_LOGIN_BLOCKS: readonly LoginBlockId[] = [
  "announcement",
  "security-badges",
] as const

const HEX_COLOR_RE = /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})$/

export function isLoginBlockId(value: unknown): value is LoginBlockId {
  return (
    typeof value === "string" &&
    (LOGIN_BLOCK_IDS as readonly string[]).includes(value)
  )
}

export function isShowcaseBlockId(value: unknown): value is ShowcaseBlockId {
  return (
    typeof value === "string" &&
    (SHOWCASE_BLOCK_IDS as readonly string[]).includes(value)
  )
}

export function sanitizeHexColor(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return HEX_COLOR_RE.test(trimmed) ? trimmed : null
}

/**
 * Returns normalized 0..1 WCAG relative luminance for a `#RRGGBB`/`#RGB` hex color.
 */
export function getHexLuminance(hexColor: string): number | null {
  const sanitized = sanitizeHexColor(hexColor)
  if (!sanitized) return null
  const raw = sanitized.slice(1)
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : raw
  const r = parseInt(full.slice(0, 2), 16) / 255
  const g = parseInt(full.slice(2, 4), 16) / 255
  const b = parseInt(full.slice(4, 6), 16) / 255
  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
}

/**
 * Returns true when a valid `#RRGGBB`/`#RGB` color should use dark text/ink.
 */
export function isLightHexColor(hexColor: string): boolean {
  const lum = getHexLuminance(hexColor)
  return lum !== null && lum > 0.45
}

/**
 * Computes accessible foreground hex (`#ffffff` or `#111827`) for a valid `#RRGGBB`/`#RGB` color.
 */
export function getContrastingHexForeground(hexColor: string): string {
  return isLightHexColor(hexColor) ? "#111827" : "#ffffff"
}

export function getDefaultTemplateCustomization(
  templateId: LoginTemplateId
): ResolvedLoginTemplateCustomization {
  const base: ResolvedLoginTemplateCustomization = {
    blockOrder: [...DEFAULT_LOGIN_BLOCK_ORDER],
    hiddenBlocks: [...DEFAULT_HIDDEN_LOGIN_BLOCKS],
    showcaseOrder: ["hero-headline", "pipeline-card"],
    hiddenShowcaseBlocks: ["auth-factors", "trust-posture", "custom-feature"],
    splitDirection: "showcase-left",
    style: { ...DEFAULT_STYLE },
    copy: {
      customHeading: null,
      customSubheading: null,
      submitLabel: null,
      announcementText: null,
      announcementTone: "info",
      customFooterText: null,
      showForgotPassword: true,
    },
  }

  switch (templateId) {
    case "split-editorial":
      return {
        ...base,
        showcaseOrder: ["hero-headline", "pipeline-card"],
        hiddenShowcaseBlocks: [
          "auth-factors",
          "trust-posture",
          "custom-feature",
        ],
        splitDirection: "showcase-left",
        style: {
          ...base.style,
          backgroundMode: "grid",
          cardShadow: "flat",
        },
      }
    case "glass-aurora":
      return {
        ...base,
        style: {
          ...base.style,
          backgroundMode: "aurora",
        },
      }
    case "enterprise-bento":
      return {
        ...base,
        showcaseOrder: [
          "hero-headline",
          "auth-factors",
          "trust-posture",
          "custom-feature",
        ],
        hiddenShowcaseBlocks: ["pipeline-card"],
        splitDirection: "showcase-right",
        style: {
          ...base.style,
          backgroundMode: "default",
        },
      }
    case "terminal-cyber":
      return {
        ...base,
        style: {
          ...base.style,
          backgroundMode: "grid",
        },
      }
    case "minimal":
    default:
      return base
  }
}

function isOneOf<T extends string>(
  value: unknown,
  allowed: readonly T[]
): value is T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
}

function dedupeValidIds<T extends string>(
  input: unknown,
  guard: (v: unknown) => v is T
): T[] {
  if (!Array.isArray(input)) return []
  const seen = new Set<T>()
  const out: T[] = []
  for (const item of input) {
    if (guard(item) && !seen.has(item)) {
      seen.add(item)
      out.push(item)
    }
  }
  return out
}

function clampCardCoordinate(value: unknown, fallback: number): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fallback
  }
  return Math.min(100, Math.max(0, value))
}

function sanitizeOptionalText(value: unknown): string | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function isSingleCustomizationObject(
  value: LoginCustomizationMap | LoginTemplateCustomization
): value is LoginTemplateCustomization {
  return (
    "blockOrder" in value ||
    "hiddenBlocks" in value ||
    "showcaseOrder" in value ||
    "hiddenShowcaseBlocks" in value ||
    "splitDirection" in value ||
    "style" in value ||
    "copy" in value
  )
}

export function extractTemplateCustomization(
  templateId: LoginTemplateId,
  mapOrOverride?: LoginCustomizationMap | LoginTemplateCustomization | null
): LoginTemplateCustomization | null {
  if (!mapOrOverride || typeof mapOrOverride !== "object") {
    return null
  }
  if (isSingleCustomizationObject(mapOrOverride)) {
    return mapOrOverride
  }
  const entry = (mapOrOverride as LoginCustomizationMap)[templateId]
  return entry && typeof entry === "object" ? entry : null
}

export function resolveEffectiveCustomization(
  templateId: LoginTemplateId,
  mapOrOverride?: LoginCustomizationMap | LoginTemplateCustomization | null
): ResolvedLoginTemplateCustomization {
  const defaults = getDefaultTemplateCustomization(templateId)
  const raw = extractTemplateCustomization(templateId, mapOrOverride)
  if (!raw) {
    return defaults
  }

  const hiddenBlocks = raw.hiddenBlocks
    ? dedupeValidIds(raw.hiddenBlocks, isLoginBlockId)
    : defaults.hiddenBlocks

  const rawBlockOrder = dedupeValidIds(raw.blockOrder, isLoginBlockId)
  const blockOrder =
    rawBlockOrder.length > 0 ? [...rawBlockOrder] : [...defaults.blockOrder]

  // Ensure any unhidden block is present in blockOrder so toggling an addon on renders it immediately
  const hiddenSet = new Set(hiddenBlocks)
  const orderSet = new Set(blockOrder)
  for (const id of LOGIN_BLOCK_IDS) {
    if (!hiddenSet.has(id) && !orderSet.has(id)) {
      if (id === "announcement") {
        const headerIdx = blockOrder.indexOf("brand-header")
        if (headerIdx >= 0) {
          blockOrder.splice(headerIdx + 1, 0, id)
        } else {
          blockOrder.unshift(id)
        }
      } else if (id === "security-badges") {
        const footerIdx = blockOrder.indexOf("legal-footer")
        if (footerIdx >= 0) {
          blockOrder.splice(footerIdx, 0, id)
        } else {
          blockOrder.push(id)
        }
      } else {
        blockOrder.push(id)
      }
      orderSet.add(id)
    }
  }

  const hiddenShowcaseBlocks = raw.hiddenShowcaseBlocks
    ? dedupeValidIds(raw.hiddenShowcaseBlocks, isShowcaseBlockId)
    : defaults.hiddenShowcaseBlocks

  const rawShowcaseOrder = dedupeValidIds(raw.showcaseOrder, isShowcaseBlockId)
  const showcaseOrder =
    rawShowcaseOrder.length > 0
      ? [...rawShowcaseOrder]
      : [...defaults.showcaseOrder]

  const hiddenShowcaseSet = new Set(hiddenShowcaseBlocks)
  const showcaseOrderSet = new Set(showcaseOrder)
  for (const id of SHOWCASE_BLOCK_IDS) {
    if (!hiddenShowcaseSet.has(id) && !showcaseOrderSet.has(id)) {
      showcaseOrder.push(id)
      showcaseOrderSet.add(id)
    }
  }

  const styleInput = raw.style ?? {}
  const copyInput = raw.copy ?? {}

  return {
    blockOrder,
    hiddenBlocks,
    showcaseOrder,
    hiddenShowcaseBlocks,
    splitDirection: isOneOf(raw.splitDirection, LOGIN_SPLIT_DIRECTIONS)
      ? raw.splitDirection
      : defaults.splitDirection,
    style: {
      accentColor:
        styleInput.accentColor === null
          ? null
          : (sanitizeHexColor(styleInput.accentColor) ??
            defaults.style.accentColor),
      backgroundMode: isOneOf(styleInput.backgroundMode, LOGIN_BACKGROUND_MODES)
        ? styleInput.backgroundMode
        : defaults.style.backgroundMode,
      backgroundColor:
        styleInput.backgroundColor === null
          ? null
          : (sanitizeHexColor(styleInput.backgroundColor) ??
            defaults.style.backgroundColor),
      backgroundSecondaryColor:
        styleInput.backgroundSecondaryColor === null
          ? null
          : (sanitizeHexColor(styleInput.backgroundSecondaryColor) ??
            defaults.style.backgroundSecondaryColor),
      cardBackgroundColor:
        styleInput.cardBackgroundColor === null
          ? null
          : (sanitizeHexColor(styleInput.cardBackgroundColor) ??
            defaults.style.cardBackgroundColor),
      cardRadius: isOneOf(styleInput.cardRadius, LOGIN_CARD_RADII)
        ? styleInput.cardRadius
        : defaults.style.cardRadius,
      cardShadow: isOneOf(styleInput.cardShadow, LOGIN_CARD_SHADOWS)
        ? styleInput.cardShadow
        : defaults.style.cardShadow,
      cardWidth: isOneOf(styleInput.cardWidth, LOGIN_CARD_WIDTHS)
        ? styleInput.cardWidth
        : defaults.style.cardWidth,
      cardBlur: isOneOf(styleInput.cardBlur, LOGIN_CARD_BLURS)
        ? styleInput.cardBlur
        : defaults.style.cardBlur,
      buttonStyle: isOneOf(styleInput.buttonStyle, LOGIN_BUTTON_STYLES)
        ? styleInput.buttonStyle
        : defaults.style.buttonStyle,
      cardX: clampCardCoordinate(styleInput.cardX, defaults.style.cardX),
      cardY: clampCardCoordinate(styleInput.cardY, defaults.style.cardY),
    },
    copy: {
      customHeading:
        copyInput.customHeading === null
          ? null
          : (sanitizeOptionalText(copyInput.customHeading) ??
            defaults.copy.customHeading),
      customSubheading:
        copyInput.customSubheading === null
          ? null
          : (sanitizeOptionalText(copyInput.customSubheading) ??
            defaults.copy.customSubheading),
      submitLabel:
        copyInput.submitLabel === null
          ? null
          : (sanitizeOptionalText(copyInput.submitLabel) ??
            defaults.copy.submitLabel),
      announcementText:
        copyInput.announcementText === null
          ? null
          : (sanitizeOptionalText(copyInput.announcementText) ??
            defaults.copy.announcementText),
      announcementTone: isOneOf(
        copyInput.announcementTone,
        LOGIN_ANNOUNCEMENT_TONES
      )
        ? copyInput.announcementTone
        : defaults.copy.announcementTone,
      customFooterText:
        copyInput.customFooterText === null
          ? null
          : (sanitizeOptionalText(copyInput.customFooterText) ??
            defaults.copy.customFooterText),
      showForgotPassword:
        typeof copyInput.showForgotPassword === "boolean"
          ? copyInput.showForgotPassword
          : defaults.copy.showForgotPassword,
    },
  }
}

export function hasCustomTemplateOverrides(
  templateId: LoginTemplateId,
  map?: LoginCustomizationMap | null
): boolean {
  const entry = map?.[templateId]
  if (!entry || typeof entry !== "object") return false
  if (Object.keys(entry).length === 0) return false
  const defaults = getDefaultTemplateCustomization(templateId)
  const resolved = resolveEffectiveCustomization(templateId, entry)
  return JSON.stringify(resolved) !== JSON.stringify(defaults)
}
