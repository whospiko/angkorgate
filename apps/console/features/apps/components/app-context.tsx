"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { sanitizeActiveAppCode } from "../lib/app-scope"
import { setActiveAppCookieAction } from "../server/apps-actions"
import { APP_COOKIE_NAME, type AppSetting } from "../types/apps.types"

interface AppContextValue {
  apps: AppSetting[]
  activeAppCode: string
  activeApp: AppSetting | null
  isSwitching: boolean
  switchApp: (appCode: string | null) => Promise<void>
}

const AppContext = React.createContext<AppContextValue | null>(null)

export function AppContextProvider({
  initialApps,
  initialActiveAppCode,
  children,
}: {
  initialApps: AppSetting[]
  initialActiveAppCode: string
  children: React.ReactNode
}) {
  const router = useRouter()
  const [isPending, startTransition] = React.useTransition()

  const effectiveCode = React.useMemo(
    () => sanitizeActiveAppCode(initialActiveAppCode, initialApps),
    [initialActiveAppCode, initialApps]
  )

  const [activeAppCode, setActiveAppCode] = React.useState<string>(effectiveCode)
  const [prevEffectiveCode, setPrevEffectiveCode] = React.useState<string>(effectiveCode)

  if (effectiveCode !== prevEffectiveCode) {
    setPrevEffectiveCode(effectiveCode)
    setActiveAppCode(effectiveCode)
  }

  const activeApp = React.useMemo(
    () => initialApps.find((a) => a.appCode === activeAppCode) ?? null,
    [initialApps, activeAppCode]
  )

  const switchApp = React.useCallback(
    async (nextCode: string | null) => {
      const normalized = nextCode?.trim() || "all"
      setActiveAppCode(normalized)

      if (typeof document !== "undefined") {
        const cookieDomain = process.env.NEXT_PUBLIC_COOKIE_DOMAIN?.trim()
        const domainAttr = cookieDomain ? `; domain=${cookieDomain}` : ""
        if (normalized === "all") {
          document.cookie = `${APP_COOKIE_NAME}=; path=/${domainAttr}; max-age=0; samesite=lax`
        } else {
          document.cookie = `${APP_COOKIE_NAME}=${encodeURIComponent(normalized)}; path=/${domainAttr}; max-age=2592000; samesite=lax`
        }
      }

      if (typeof window !== "undefined") {
        const url = new URL(window.location.href)
        if (url.searchParams.has("app")) {
          if (normalized === "all") {
            url.searchParams.delete("app")
          } else {
            url.searchParams.set("app", normalized)
          }
          window.history.replaceState(null, "", url.toString())
        }
      }

      await setActiveAppCookieAction(normalized)
      startTransition(() => {
        router.refresh()
      })
    },
    [router]
  )

  const value = React.useMemo<AppContextValue>(
    () => ({
      apps: initialApps,
      activeAppCode,
      activeApp,
      isSwitching: isPending,
      switchApp,
    }),
    [initialApps, activeAppCode, activeApp, isPending, switchApp]
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useAppContext(): AppContextValue {
  const ctx = React.useContext(AppContext)
  if (!ctx) {
    return {
      apps: [],
      activeAppCode: "all",
      activeApp: null,
      isSwitching: false,
      switchApp: async () => {},
    }
  }
  return ctx
}
