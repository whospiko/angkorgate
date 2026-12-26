export type UiThemeId =
  | "entra-slate"
  | "linear-midnight"
  | "tokyo-night"
  | "catppuccin"
  | "supabase-emerald"

export interface UiThemeSwatchSet {
  bg: string
  sidebar: string
  card: string
  primary: string
  border: string
  fg: string
}

export interface UiThemeDefinition {
  id: UiThemeId
  name: string
  badge: string
  tagline: string
  inspiration: string
  light: UiThemeSwatchSet
  dark: UiThemeSwatchSet
}

export const DEFAULT_UI_THEME: UiThemeId = "entra-slate"
export const UI_THEME_STORAGE_KEY = "angkorgate_ui_theme"

export const UI_THEMES: readonly UiThemeDefinition[] = [
  {
    id: "entra-slate",
    name: "Entra Slate",
    badge: "Default",
    tagline: "Crisp enterprise cobalt & neutral slate",
    inspiration: "Microsoft Entra / Azure",
    light: {
      bg: "#FAF9F8",
      sidebar: "#F3F2F1",
      card: "#FFFFFF",
      primary: "#0F6CBD",
      border: "#E1DFDD",
      fg: "#201F1E",
    },
    dark: {
      bg: "#141414",
      sidebar: "#1B1A19",
      card: "#1F1F1F",
      primary: "#4F9DFD",
      border: "#323130",
      fg: "#F3F2F1",
    },
  },
  {
    id: "linear-midnight",
    name: "Linear Midnight",
    badge: "SaaS",
    tagline: "Ultra-sharp obsidian zinc & electric indigo",
    inspiration: "Linear / Raycast",
    light: {
      bg: "#FAFAFC",
      sidebar: "#F4F4F8",
      card: "#FFFFFF",
      primary: "#5E6AD2",
      border: "#E4E4EE",
      fg: "#14141F",
    },
    dark: {
      bg: "#09090D",
      sidebar: "#0E0E14",
      card: "#12121A",
      primary: "#7C86FF",
      border: "#232332",
      fg: "#F4F4F8",
    },
  },
  {
    id: "tokyo-night",
    name: "Tokyo Night",
    badge: "Iconic",
    tagline: "Cool twilight indigo & vibrant electric blue",
    inspiration: "Tokyo Night",
    light: {
      bg: "#F2F4FB",
      sidebar: "#E9ECF7",
      card: "#FFFFFF",
      primary: "#3D59A1",
      border: "#D4DAF0",
      fg: "#1F2335",
    },
    dark: {
      bg: "#1A1B26",
      sidebar: "#16161E",
      card: "#24283B",
      primary: "#7AA2F7",
      border: "#292E42",
      fg: "#C0CAF5",
    },
  },
  {
    id: "catppuccin",
    name: "Catppuccin",
    badge: "Mocha",
    tagline: "Warm velvety twilight & signature mauve",
    inspiration: "Catppuccin Latte / Mocha",
    light: {
      bg: "#EFF1F5",
      sidebar: "#E6E9EF",
      card: "#FFFFFF",
      primary: "#8839EF",
      border: "#CCD0DA",
      fg: "#4C4F69",
    },
    dark: {
      bg: "#1E1E2E",
      sidebar: "#181825",
      card: "#242438",
      primary: "#CBA6F7",
      border: "#313244",
      fg: "#CDD6F4",
    },
  },
  {
    id: "supabase-emerald",
    name: "Supabase Emerald",
    badge: "Emerald",
    tagline: "Deep graphite surfaces & crisp emerald glow",
    inspiration: "Supabase Studio",
    light: {
      bg: "#F8FAFC",
      sidebar: "#F1F5F9",
      card: "#FFFFFF",
      primary: "#047857",
      border: "#DCE5E1",
      fg: "#0F172A",
    },
    dark: {
      bg: "#111315",
      sidebar: "#0C0E10",
      card: "#171A1D",
      primary: "#3ECF8E",
      border: "#24292E",
      fg: "#EDEDEF",
    },
  },
] as const

export type ColorModeId = "light" | "dark" | "system"

export const COLOR_MODES: readonly ColorModeId[] = [
  "light",
  "dark",
  "system",
] as const

export const DEFAULT_COLOR_MODE: ColorModeId = "dark"
export const COLOR_MODE_STORAGE_KEY = "theme"

export interface GlobalAppearanceConfig {
  uiTheme: UiThemeId
  uiFont: string
  uiMonoFont: string
  colorMode: ColorModeId
}

export function isColorModeId(value: unknown): value is ColorModeId {
  return (
    typeof value === "string" &&
    (COLOR_MODES as readonly string[]).includes(value)
  )
}

export function resolveColorModeId(value?: string | null): ColorModeId {
  const trimmed = value?.trim().toLowerCase()
  return isColorModeId(trimmed) ? trimmed : DEFAULT_COLOR_MODE
}

export function isUiThemeId(value: unknown): value is UiThemeId {
  return (
    typeof value === "string" &&
    UI_THEMES.some((theme) => theme.id === value)
  )
}

export function resolveUiThemeId(value?: string | null): UiThemeId {
  const trimmed = value?.trim()
  return isUiThemeId(trimmed) ? trimmed : DEFAULT_UI_THEME
}

export function getUiThemeDefinition(id?: string | null): UiThemeDefinition {
  const resolved = resolveUiThemeId(id)
  return UI_THEMES.find((t) => t.id === resolved) ?? UI_THEMES[0]
}

export function getUiThemePreloadScript(serverTheme?: UiThemeId | null): string {
  const validIds = JSON.stringify(UI_THEMES.map((t) => t.id))
  if (serverTheme && isUiThemeId(serverTheme)) {
    const encoded = JSON.stringify(serverTheme)
    const key = JSON.stringify(UI_THEME_STORAGE_KEY)
    return `try{document.documentElement.dataset.uiTheme=${encoded};localStorage.setItem(${key},${encoded});}catch(e){document.documentElement.dataset.uiTheme=${encoded};}`
  }
  return `try{var v=localStorage.getItem(${JSON.stringify(
    UI_THEME_STORAGE_KEY
  )});var a=${validIds};document.documentElement.dataset.uiTheme=a.indexOf(v)!==-1?v:${JSON.stringify(
    DEFAULT_UI_THEME
  )};}catch(e){document.documentElement.dataset.uiTheme=${JSON.stringify(
    DEFAULT_UI_THEME
  )};}`
}

export function getColorModePreloadScript(
  serverColorMode?: ColorModeId | null
): string {
  const mode = resolveColorModeId(serverColorMode)
  const modeJson = JSON.stringify(mode)
  const keyJson = JSON.stringify(COLOR_MODE_STORAGE_KEY)
  return `try{var m=${modeJson};localStorage.setItem(${keyJson},m);var d=m==="system"?window.matchMedia("(prefers-color-scheme: dark)").matches:m==="dark";var r=document.documentElement;r.classList.toggle("dark",d);r.classList.toggle("light",!d);r.style.colorScheme=d?"dark":"light";}catch(e){}`
}
