"use client"

import * as React from "react"
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes"
import {
  COLOR_MODE_STORAGE_KEY,
  DEFAULT_COLOR_MODE,
  DEFAULT_UI_THEME,
  UI_THEMES,
  UI_THEME_STORAGE_KEY,
  resolveColorModeId,
  resolveUiThemeId,
  type ColorModeId,
  type UiThemeDefinition,
  type UiThemeId,
} from "@/lib/ui-themes"
import {
  DEFAULT_UI_FONT,
  DEFAULT_UI_MONO_FONT,
  UI_FONTS,
  UI_FONT_STORAGE_KEY,
  UI_MONO_FONTS,
  UI_MONO_FONT_STORAGE_KEY,
  resolveUiFontId,
  resolveUiMonoFontId,
  type UiFontDefinition,
  type UiFontId,
  type UiMonoFontDefinition,
  type UiMonoFontId,
} from "@/lib/ui-fonts"

// Suppress false-positive React 19 warnings about inline <script> tags from next-themes
if (typeof window !== "undefined" && process.env.NODE_ENV === "development") {
  const originalError = console.error
  console.error = (...args: unknown[]) => {
    if (typeof args[0] === "string" && args[0].includes("Encountered a script tag")) {
      return
    }
    originalError.apply(console, args)
  }
}

export interface GlobalAppearanceState {
  uiTheme: UiThemeId
  uiFont: UiFontId
  uiMonoFont: UiMonoFontId
  colorMode: ColorModeId
}

export type PartialGlobalAppearance = Partial<GlobalAppearanceState>

export const APPEARANCE_BROADCAST_CHANNEL = "angkorgate:appearance"

const DEFAULT_APPEARANCE: GlobalAppearanceState = {
  uiTheme: DEFAULT_UI_THEME,
  uiFont: DEFAULT_UI_FONT,
  uiMonoFont: DEFAULT_UI_MONO_FONT,
  colorMode: DEFAULT_COLOR_MODE,
}

export interface AppearancePersistHandler {
  (patch: PartialGlobalAppearance): Promise<GlobalAppearanceState | null>
}

function normalizeAppearance(
  input?: PartialGlobalAppearance | null
): GlobalAppearanceState {
  return {
    uiTheme: resolveUiThemeId(input?.uiTheme ?? DEFAULT_APPEARANCE.uiTheme),
    uiFont: resolveUiFontId(input?.uiFont ?? DEFAULT_APPEARANCE.uiFont),
    uiMonoFont: resolveUiMonoFontId(
      input?.uiMonoFont ?? DEFAULT_APPEARANCE.uiMonoFont
    ),
    colorMode: resolveColorModeId(
      input?.colorMode ?? DEFAULT_APPEARANCE.colorMode
    ),
  }
}

function isSameAppearance(
  a: GlobalAppearanceState,
  b: GlobalAppearanceState
): boolean {
  return (
    a.uiTheme === b.uiTheme &&
    a.uiFont === b.uiFont &&
    a.uiMonoFont === b.uiMonoFont &&
    a.colorMode === b.colorMode
  )
}

function applyAppearanceToDom(next: PartialGlobalAppearance) {
  if (typeof document === "undefined") return
  const root = document.documentElement
  if (next.uiTheme !== undefined) {
    const resolved = resolveUiThemeId(next.uiTheme)
    root.dataset.uiTheme = resolved
    try {
      window.localStorage.setItem(UI_THEME_STORAGE_KEY, resolved)
    } catch {
      // Ignore storage restrictions
    }
  }
  if (next.uiFont !== undefined) {
    const resolved = resolveUiFontId(next.uiFont)
    root.dataset.uiFont = resolved
    try {
      window.localStorage.setItem(UI_FONT_STORAGE_KEY, resolved)
    } catch {
      // Ignore storage restrictions
    }
  }
  if (next.uiMonoFont !== undefined) {
    const resolved = resolveUiMonoFontId(next.uiMonoFont)
    root.dataset.uiMonoFont = resolved
    try {
      window.localStorage.setItem(UI_MONO_FONT_STORAGE_KEY, resolved)
    } catch {
      // Ignore storage restrictions
    }
  }
  if (next.colorMode !== undefined) {
    const resolved = resolveColorModeId(next.colorMode)
    const isDark =
      resolved === "system"
        ? typeof window !== "undefined" &&
          window.matchMedia("(prefers-color-scheme: dark)").matches
        : resolved === "dark"
    root.classList.toggle("dark", isDark)
    root.classList.toggle("light", !isDark)
    root.style.colorScheme = isDark ? "dark" : "light"
    try {
      window.localStorage.setItem(COLOR_MODE_STORAGE_KEY, resolved)
    } catch {
      // Ignore storage restrictions
    }
  }
}

function broadcastAppearance(next: GlobalAppearanceState) {
  if (typeof window === "undefined") return
  if (typeof BroadcastChannel !== "undefined") {
    try {
      const channel = new BroadcastChannel(APPEARANCE_BROADCAST_CHANNEL)
      channel.postMessage(next)
      channel.close()
    } catch {
      // Ignore BroadcastChannel errors
    }
  }
}

interface GlobalAppearanceContextValue {
  appearance: GlobalAppearanceState
  applyRemoteAppearance: (
    next: PartialGlobalAppearance,
    options?: { force?: boolean }
  ) => void
  commitAppearanceChange: (
    patch: PartialGlobalAppearance,
    options?: { persist?: boolean; broadcast?: boolean }
  ) => void
  registerPersistHandler: (handler: AppearancePersistHandler | null) => void
  setCanPersistGlobal: (enabled: boolean) => void
  canPersistGlobal: boolean
  isSavingAppearance: boolean
  hasPendingPersist: () => boolean
}

const GlobalAppearanceContext =
  React.createContext<GlobalAppearanceContextValue>({
    appearance: DEFAULT_APPEARANCE,
    applyRemoteAppearance: () => {},
    commitAppearanceChange: () => {},
    registerPersistHandler: () => {},
    setCanPersistGlobal: () => {},
    canPersistGlobal: false,
    isSavingAppearance: false,
    hasPendingPersist: () => false,
  })

function GlobalAppearanceController({
  initialAppearance,
  children,
}: {
  initialAppearance?: PartialGlobalAppearance
  children: React.ReactNode
}) {
  const { setTheme } = useTheme()
  const setThemeRef = React.useRef(setTheme)
  React.useEffect(() => {
    setThemeRef.current = setTheme
  }, [setTheme])

  const initTheme = initialAppearance?.uiTheme
  const initFont = initialAppearance?.uiFont
  const initMono = initialAppearance?.uiMonoFont
  const initMode = initialAppearance?.colorMode
  const normalizedInitial = React.useMemo(
    () =>
      normalizeAppearance({
        uiTheme: initTheme,
        uiFont: initFont,
        uiMonoFont: initMono,
        colorMode: initMode,
      }),
    [initTheme, initFont, initMono, initMode]
  )

  const [appearance, setAppearance] =
    React.useState<GlobalAppearanceState>(normalizedInitial)
  const [prevInitial, setPrevInitial] =
    React.useState<GlobalAppearanceState>(normalizedInitial)
  const [canPersistGlobal, setCanPersistState] = React.useState(false)
  const [isSavingAppearance, setIsSavingAppearance] = React.useState(false)

  if (!isSameAppearance(prevInitial, normalizedInitial)) {
    setPrevInitial(normalizedInitial)
    setAppearance(normalizedInitial)
  }

  const appearanceRef = React.useRef<GlobalAppearanceState>(normalizedInitial)
  const lastServerRef = React.useRef<GlobalAppearanceState>(normalizedInitial)
  const persistHandlerRef = React.useRef<AppearancePersistHandler | null>(null)
  const canPersistCountRef = React.useRef(0)
  const pendingPersistCountRef = React.useRef(0)
  const revisionRef = React.useRef(0)

  // Synchronize authoritative server appearance into DOM, localStorage, and next-themes
  // ONLY when the server-provided appearance values actually change.
  // Do NOT depend on `setTheme`: next-themes recreates `setTheme` on every theme change,
  // which would immediately revert user clicks back to `normalizedInitial`.
  React.useEffect(() => {
    appearanceRef.current = normalizedInitial
    lastServerRef.current = normalizedInitial
    applyAppearanceToDom(normalizedInitial)
    setThemeRef.current(normalizedInitial.colorMode)
  }, [normalizedInitial])

  // Listen to same-browser cross-tab updates via BroadcastChannel.
  React.useEffect(() => {
    if (typeof window === "undefined" || typeof BroadcastChannel === "undefined") {
      return
    }
    let channel: BroadcastChannel | null = null
    try {
      channel = new BroadcastChannel(APPEARANCE_BROADCAST_CHANNEL)
      channel.onmessage = (event: MessageEvent<PartialGlobalAppearance>) => {
        if (!event.data || typeof event.data !== "object") return
        const next = normalizeAppearance({
          ...appearanceRef.current,
          ...event.data,
        })
        if (isSameAppearance(next, appearanceRef.current)) return
        appearanceRef.current = next
        lastServerRef.current = next
        setAppearance(next)
        applyAppearanceToDom(next)
        setThemeRef.current(next.colorMode)
      }
    } catch {
      return
    }
    return () => {
      channel?.close()
    }
  }, [])

  const registerPersistHandler = React.useCallback(
    (handler: AppearancePersistHandler | null) => {
      persistHandlerRef.current = handler
    },
    []
  )

  const setCanPersistGlobal = React.useCallback((enabled: boolean) => {
    if (enabled) {
      canPersistCountRef.current += 1
    } else {
      canPersistCountRef.current = Math.max(0, canPersistCountRef.current - 1)
    }
    setCanPersistState(canPersistCountRef.current > 0)
  }, [])

  const applyRemoteAppearance = React.useCallback(
    (remoteInput: PartialGlobalAppearance, options?: { force?: boolean }) => {
      if (pendingPersistCountRef.current > 0) {
        return
      }
      const remote = normalizeAppearance({
        ...lastServerRef.current,
        ...remoteInput,
      })
      const serverChanged = !isSameAppearance(remote, lastServerRef.current)
      if (!options?.force && !serverChanged) {
        return
      }
      lastServerRef.current = remote
      if (isSameAppearance(remote, appearanceRef.current)) {
        return
      }
      appearanceRef.current = remote
      setAppearance(remote)
      applyAppearanceToDom(remote)
      setThemeRef.current(remote.colorMode)
    },
    []
  )

  const commitAppearanceChange = React.useCallback(
    (
      patch: PartialGlobalAppearance,
      options?: { persist?: boolean; broadcast?: boolean }
    ) => {
      const sanitizedPatch: PartialGlobalAppearance = {}
      if (patch.uiTheme !== undefined) {
        sanitizedPatch.uiTheme = resolveUiThemeId(patch.uiTheme)
      }
      if (patch.uiFont !== undefined) {
        sanitizedPatch.uiFont = resolveUiFontId(patch.uiFont)
      }
      if (patch.uiMonoFont !== undefined) {
        sanitizedPatch.uiMonoFont = resolveUiMonoFontId(patch.uiMonoFont)
      }
      if (patch.colorMode !== undefined) {
        sanitizedPatch.colorMode = resolveColorModeId(patch.colorMode)
      }
      if (Object.keys(sanitizedPatch).length === 0) return

      const next = normalizeAppearance({
        ...appearanceRef.current,
        ...sanitizedPatch,
      })
      appearanceRef.current = next
      setAppearance(next)
      applyAppearanceToDom(sanitizedPatch)
      if (sanitizedPatch.colorMode !== undefined) {
        setThemeRef.current(sanitizedPatch.colorMode)
      }

      const shouldBroadcast = options?.broadcast ?? true
      if (shouldBroadcast) {
        broadcastAppearance(next)
      }

      const shouldPersist =
        (options?.persist ?? true) &&
        canPersistCountRef.current > 0 &&
        persistHandlerRef.current !== null

      if (!shouldPersist) {
        return
      }

      const handler = persistHandlerRef.current
      if (!handler) return

      const rev = ++revisionRef.current
      pendingPersistCountRef.current += 1
      setIsSavingAppearance(true)

      void handler(sanitizedPatch)
        .then((saved) => {
          if (saved && rev === revisionRef.current) {
            lastServerRef.current = normalizeAppearance(saved)
          }
        })
        .catch(() => {
          // Keep optimistic local state if network hiccups; next sync reconciles.
        })
        .finally(() => {
          pendingPersistCountRef.current = Math.max(
            0,
            pendingPersistCountRef.current - 1
          )
          if (pendingPersistCountRef.current === 0) {
            setIsSavingAppearance(false)
          }
        })
    },
    []
  )

  const hasPendingPersist = React.useCallback(
    () => pendingPersistCountRef.current > 0,
    []
  )

  const value = React.useMemo<GlobalAppearanceContextValue>(
    () => ({
      appearance,
      applyRemoteAppearance,
      commitAppearanceChange,
      registerPersistHandler,
      setCanPersistGlobal,
      canPersistGlobal,
      isSavingAppearance,
      hasPendingPersist,
    }),
    [
      appearance,
      applyRemoteAppearance,
      commitAppearanceChange,
      registerPersistHandler,
      setCanPersistGlobal,
      canPersistGlobal,
      isSavingAppearance,
      hasPendingPersist,
    ]
  )

  return (
    <GlobalAppearanceContext.Provider value={value}>
      {children}
    </GlobalAppearanceContext.Provider>
  )
}

export function useGlobalAppearance(): GlobalAppearanceContextValue {
  return React.useContext(GlobalAppearanceContext)
}

export function useAppColorMode() {
  const { resolvedTheme } = useTheme()
  const { appearance, commitAppearanceChange } = useGlobalAppearance()

  const setColorMode = React.useCallback(
    (next: ColorModeId) => {
      commitAppearanceChange({ colorMode: next })
    },
    [commitAppearanceChange]
  )

  const effectiveResolvedTheme =
    appearance.colorMode === "system"
      ? (resolvedTheme ?? "dark")
      : appearance.colorMode

  return {
    colorMode: appearance.colorMode,
    resolvedTheme: effectiveResolvedTheme,
    setTheme: setColorMode,
    setColorMode,
  }
}

interface InterfaceThemeContextValue {
  uiTheme: UiThemeId
  setUiTheme: (next: UiThemeId) => void
  themes: readonly UiThemeDefinition[]
}

const InterfaceThemeContext = React.createContext<InterfaceThemeContextValue>({
  uiTheme: DEFAULT_UI_THEME,
  setUiTheme: () => {},
  themes: UI_THEMES,
})

function InterfaceThemeProvider({ children }: { children: React.ReactNode }) {
  const { appearance, commitAppearanceChange } = useGlobalAppearance()

  const setUiTheme = React.useCallback(
    (next: UiThemeId) => {
      commitAppearanceChange({ uiTheme: next })
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("angkorgate:ui-theme-change"))
      }
    },
    [commitAppearanceChange]
  )

  const value = React.useMemo<InterfaceThemeContextValue>(
    () => ({ uiTheme: appearance.uiTheme, setUiTheme, themes: UI_THEMES }),
    [appearance.uiTheme, setUiTheme]
  )

  return (
    <InterfaceThemeContext.Provider value={value}>
      {children}
    </InterfaceThemeContext.Provider>
  )
}

export function useInterfaceTheme(): InterfaceThemeContextValue {
  return React.useContext(InterfaceThemeContext)
}

interface InterfaceFontContextValue {
  uiFont: UiFontId
  setUiFont: (next: UiFontId) => void
  fonts: readonly UiFontDefinition[]
  uiMonoFont: UiMonoFontId
  setUiMonoFont: (next: UiMonoFontId) => void
  monoFonts: readonly UiMonoFontDefinition[]
  resetFonts: () => void
}

const InterfaceFontContext = React.createContext<InterfaceFontContextValue>({
  uiFont: DEFAULT_UI_FONT,
  setUiFont: () => {},
  fonts: UI_FONTS,
  uiMonoFont: DEFAULT_UI_MONO_FONT,
  setUiMonoFont: () => {},
  monoFonts: UI_MONO_FONTS,
  resetFonts: () => {},
})

function InterfaceFontProvider({ children }: { children: React.ReactNode }) {
  const { appearance, commitAppearanceChange } = useGlobalAppearance()

  const setUiFont = React.useCallback(
    (next: UiFontId) => {
      commitAppearanceChange({ uiFont: next })
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("angkorgate:ui-font-change"))
      }
    },
    [commitAppearanceChange]
  )

  const setUiMonoFont = React.useCallback(
    (next: UiMonoFontId) => {
      commitAppearanceChange({ uiMonoFont: next })
      if (typeof window !== "undefined") {
        window.dispatchEvent(new Event("angkorgate:ui-mono-font-change"))
      }
    },
    [commitAppearanceChange]
  )

  const resetFonts = React.useCallback(() => {
    commitAppearanceChange({
      uiFont: DEFAULT_UI_FONT,
      uiMonoFont: DEFAULT_UI_MONO_FONT,
    })
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("angkorgate:ui-font-change"))
      window.dispatchEvent(new Event("angkorgate:ui-mono-font-change"))
    }
  }, [commitAppearanceChange])

  const value = React.useMemo<InterfaceFontContextValue>(
    () => ({
      uiFont: appearance.uiFont,
      setUiFont,
      fonts: UI_FONTS,
      uiMonoFont: appearance.uiMonoFont,
      setUiMonoFont,
      monoFonts: UI_MONO_FONTS,
      resetFonts,
    }),
    [appearance.uiFont, setUiFont, appearance.uiMonoFont, setUiMonoFont, resetFonts]
  )

  return (
    <InterfaceFontContext.Provider value={value}>
      {children}
    </InterfaceFontContext.Provider>
  )
}

export function useInterfaceFont(): InterfaceFontContextValue {
  return React.useContext(InterfaceFontContext)
}

interface ThemeProviderProps
  extends React.ComponentProps<typeof NextThemesProvider> {
  initialAppearance?: PartialGlobalAppearance
}

function ThemeProvider({
  children,
  initialAppearance,
  ...props
}: ThemeProviderProps) {
  const defaultColorMode = resolveColorModeId(initialAppearance?.colorMode)
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme={defaultColorMode}
      enableSystem
      disableTransitionOnChange
      {...props}
    >
      <GlobalAppearanceController initialAppearance={initialAppearance}>
        <InterfaceThemeProvider>
          <InterfaceFontProvider>
            <ThemeHotkey />
            {children}
          </InterfaceFontProvider>
        </InterfaceThemeProvider>
      </GlobalAppearanceController>
    </NextThemesProvider>
  )
}

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false
  }

  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT" ||
    target.closest("input, textarea, select, [contenteditable='true']") !== null
  )
}

function ThemeHotkey() {
  const { resolvedTheme, setColorMode } = useAppColorMode()

  React.useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (!event.key || event.defaultPrevented || event.repeat) {
        return
      }

      if (event.metaKey || event.ctrlKey || event.altKey) {
        return
      }

      if (event.key.toLowerCase() !== "d") {
        return
      }

      if (isTypingTarget(event.target)) {
        return
      }

      setColorMode(resolvedTheme === "dark" ? "light" : "dark")
    }

    window.addEventListener("keydown", onKeyDown)

    return () => {
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [resolvedTheme, setColorMode])

  return null
}

export { ThemeProvider }
