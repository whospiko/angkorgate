export type UiFontId =
  | "google-sans"
  | "inter"
  | "geist"
  | "plus-jakarta"
  | "ibm-plex"
  | "kantumruy-pro"

export type UiMonoFontId =
  | "jetbrains-mono"
  | "geist-mono"
  | "fira-code"
  | "ibm-plex-mono"

export interface UiFontDefinition {
  id: UiFontId
  name: string
  badge: string
  tagline: string
  inspiration: string
  sample: string
  khmerSample: string
  cssStack: string
  supportsKhmer: boolean
}

export interface UiMonoFontDefinition {
  id: UiMonoFontId
  name: string
  badge: string
  tagline: string
  sample: string
  cssStack: string
}

export const DEFAULT_UI_FONT: UiFontId = "google-sans"
export const DEFAULT_UI_MONO_FONT: UiMonoFontId = "jetbrains-mono"

export const UI_FONT_STORAGE_KEY = "angkorgate_ui_font"
export const UI_MONO_FONT_STORAGE_KEY = "angkorgate_ui_mono_font"

export const UI_FONTS: readonly UiFontDefinition[] = [
  {
    id: "google-sans",
    name: "Google Sans",
    badge: "Default",
    tagline: "Crisp geometric product sans with Khmer support",
    inspiration: "Google Workspace",
    sample: "Aa Bb 0123",
    khmerSample: "ក ខ គ ឃ",
    cssStack:
      "var(--font-face-google-sans), var(--font-face-kantumruy-pro), ui-sans-serif, system-ui, sans-serif",
    supportsKhmer: true,
  },
  {
    id: "inter",
    name: "Inter",
    badge: "Modern",
    tagline: "Neutral high-legibility interface standard",
    inspiration: "Linear / Stripe / GitHub",
    sample: "Aa Bb 0123",
    khmerSample: "ក ខ គ ឃ",
    cssStack:
      "var(--font-face-inter), var(--font-face-kantumruy-pro), ui-sans-serif, system-ui, sans-serif",
    supportsKhmer: false,
  },
  {
    id: "geist",
    name: "Geist",
    badge: "Sharp",
    tagline: "Precision technical product typography",
    inspiration: "Vercel / Next.js",
    sample: "Aa Bb 0123",
    khmerSample: "ក ខ គ ឃ",
    cssStack:
      "var(--font-face-geist), var(--font-face-kantumruy-pro), ui-sans-serif, system-ui, sans-serif",
    supportsKhmer: false,
  },
  {
    id: "plus-jakarta",
    name: "Plus Jakarta Sans",
    badge: "Friendly",
    tagline: "Contemporary warm geometric SaaS sans",
    inspiration: "Modern SaaS",
    sample: "Aa Bb 0123",
    khmerSample: "ក ខ គ ឃ",
    cssStack:
      "var(--font-face-plus-jakarta), var(--font-face-kantumruy-pro), ui-sans-serif, system-ui, sans-serif",
    supportsKhmer: false,
  },
  {
    id: "ibm-plex",
    name: "IBM Plex Sans",
    badge: "Enterprise",
    tagline: "Structured engineering & console clarity",
    inspiration: "IBM Carbon",
    sample: "Aa Bb 0123",
    khmerSample: "ក ខ គ ឃ",
    cssStack:
      "var(--font-face-ibm-plex), var(--font-face-kantumruy-pro), ui-sans-serif, system-ui, sans-serif",
    supportsKhmer: false,
  },
  {
    id: "kantumruy-pro",
    name: "Kantumruy Pro",
    badge: "Khmer",
    tagline: "Native Khmer & Latin bilingual harmony",
    inspiration: "KH / EN Workspaces",
    sample: "Aa Bb 0123",
    khmerSample: "សួស្តី អង្គរហ្គេត",
    cssStack:
      "var(--font-face-kantumruy-pro), var(--font-face-google-sans), ui-sans-serif, system-ui, sans-serif",
    supportsKhmer: true,
  },
] as const

export const UI_MONO_FONTS: readonly UiMonoFontDefinition[] = [
  {
    id: "jetbrains-mono",
    name: "JetBrains Mono",
    badge: "Default",
    tagline: "Crisp developer monospace for IDs & logs",
    sample: "0O 1lI {} => != ::",
    cssStack:
      "var(--font-face-jetbrains-mono), ui-monospace, SFMono-Regular, monospace",
  },
  {
    id: "geist-mono",
    name: "Geist Mono",
    badge: "Minimal",
    tagline: "Clean geometric technical monospace",
    sample: "0O 1lI {} => != ::",
    cssStack:
      "var(--font-face-geist-mono), ui-monospace, SFMono-Regular, monospace",
  },
  {
    id: "fira-code",
    name: "Fira Code",
    badge: "Classic",
    tagline: "Balanced coding mono with ligature support",
    sample: "0O 1lI {} => != ::",
    cssStack:
      "var(--font-face-fira-code), ui-monospace, SFMono-Regular, monospace",
  },
  {
    id: "ibm-plex-mono",
    name: "IBM Plex Mono",
    badge: "Technical",
    tagline: "Industrial engineering monospace clarity",
    sample: "0O 1lI [] => != ::",
    cssStack:
      "var(--font-face-ibm-plex-mono), ui-monospace, SFMono-Regular, monospace",
  },
] as const

export function isUiFontId(value: unknown): value is UiFontId {
  return (
    typeof value === "string" && UI_FONTS.some((font) => font.id === value)
  )
}

export function resolveUiFontId(value?: string | null): UiFontId {
  const trimmed = value?.trim()
  return isUiFontId(trimmed) ? trimmed : DEFAULT_UI_FONT
}

export function getUiFontDefinition(id?: string | null): UiFontDefinition {
  const resolved = resolveUiFontId(id)
  return UI_FONTS.find((f) => f.id === resolved) ?? UI_FONTS[0]
}

export function isUiMonoFontId(value: unknown): value is UiMonoFontId {
  return (
    typeof value === "string" &&
    UI_MONO_FONTS.some((font) => font.id === value)
  )
}

export function resolveUiMonoFontId(value?: string | null): UiMonoFontId {
  const trimmed = value?.trim()
  return isUiMonoFontId(trimmed) ? trimmed : DEFAULT_UI_MONO_FONT
}

export function getUiMonoFontDefinition(
  id?: string | null
): UiMonoFontDefinition {
  const resolved = resolveUiMonoFontId(id)
  return UI_MONO_FONTS.find((f) => f.id === resolved) ?? UI_MONO_FONTS[0]
}

export function getUiFontPreloadScript(
  serverUiFont?: UiFontId | null,
  serverMonoFont?: UiMonoFontId | null
): string {
  if (serverUiFont && isUiFontId(serverUiFont) && serverMonoFont && isUiMonoFontId(serverMonoFont)) {
    const uiJson = JSON.stringify(serverUiFont)
    const monoJson = JSON.stringify(serverMonoFont)
    const uiKey = JSON.stringify(UI_FONT_STORAGE_KEY)
    const monoKey = JSON.stringify(UI_MONO_FONT_STORAGE_KEY)
    return `try{document.documentElement.dataset.uiFont=${uiJson};document.documentElement.dataset.uiMonoFont=${monoJson};localStorage.setItem(${uiKey},${uiJson});localStorage.setItem(${monoKey},${monoJson});}catch(e){document.documentElement.dataset.uiFont=${uiJson};document.documentElement.dataset.uiMonoFont=${monoJson};}`
  }
  const validUiIds = JSON.stringify(UI_FONTS.map((f) => f.id))
  const validMonoIds = JSON.stringify(UI_MONO_FONTS.map((f) => f.id))
  return `try{var uf=localStorage.getItem(${JSON.stringify(
    UI_FONT_STORAGE_KEY
  )});var ua=${validUiIds};document.documentElement.dataset.uiFont=ua.indexOf(uf)!==-1?uf:${JSON.stringify(
    DEFAULT_UI_FONT
  )};var mf=localStorage.getItem(${JSON.stringify(
    UI_MONO_FONT_STORAGE_KEY
  )});var ma=${validMonoIds};document.documentElement.dataset.uiMonoFont=ma.indexOf(mf)!==-1?mf:${JSON.stringify(
    DEFAULT_UI_MONO_FONT
  )};}catch(e){document.documentElement.dataset.uiFont=${JSON.stringify(
    DEFAULT_UI_FONT
  )};document.documentElement.dataset.uiMonoFont=${JSON.stringify(
    DEFAULT_UI_MONO_FONT
  )};}`
}
