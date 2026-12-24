"use client"

import * as React from "react"
import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes"
import {
  DEFAULT_UI_THEME,
  UI_THEMES,
  UI_THEME_STORAGE_KEY,
  resolveUiThemeId,
  type UiThemeDefinition,
  type UiThemeId,
} from "@/lib/ui-themes"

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

function subscribeUiThemeStore(callback: () => void) {
  window.addEventListener("storage", callback)
  window.addEventListener("angkorgate:ui-theme-change", callback)
  return () => {
    window.removeEventListener("storage", callback)
    window.removeEventListener("angkorgate:ui-theme-change", callback)
  }
}

function getUiThemeSnapshot(): UiThemeId {
  return resolveUiThemeId(window.localStorage.getItem(UI_THEME_STORAGE_KEY))
}

function getUiThemeServerSnapshot(): UiThemeId {
  return DEFAULT_UI_THEME
}

function InterfaceThemeProvider({ children }: { children: React.ReactNode }) {
  const uiTheme = React.useSyncExternalStore(
    subscribeUiThemeStore,
    getUiThemeSnapshot,
    getUiThemeServerSnapshot
  )

  React.useEffect(() => {
    document.documentElement.dataset.uiTheme = uiTheme
  }, [uiTheme])

  const setUiTheme = React.useCallback((next: UiThemeId) => {
    const resolved = resolveUiThemeId(next)
    if (typeof document !== "undefined") {
      document.documentElement.dataset.uiTheme = resolved
    }
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(UI_THEME_STORAGE_KEY, resolved)
      } catch {
        // Ignore storage errors in restricted environments
      }
      window.dispatchEvent(new Event("angkorgate:ui-theme-change"))
    }
  }, [])

  const value = React.useMemo<InterfaceThemeContextValue>(
    () => ({ uiTheme, setUiTheme, themes: UI_THEMES }),
    [uiTheme, setUiTheme]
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

function ThemeProvider({
  children,
  ...props
}: React.ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem
      disableTransitionOnChange
      {...props}
    >
      <InterfaceThemeProvider>
        <ThemeHotkey />
        {children}
      </InterfaceThemeProvider>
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
  const { resolvedTheme, setTheme } = useTheme()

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

      setTheme(resolvedTheme === "dark" ? "light" : "dark")
    }

    window.addEventListener("keydown", onKeyDown)

    return () => {
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [resolvedTheme, setTheme])

  return null
}

export { ThemeProvider }
