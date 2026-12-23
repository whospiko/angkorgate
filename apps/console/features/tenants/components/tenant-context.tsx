"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import type { TenantWorkspace } from "../types/tenants.types"
import { setActiveTenantCookieAction } from "../server/tenants-actions"

interface TenantContextValue {
  tenants: TenantWorkspace[]
  activeTenantId: string | null
  activeTenant: TenantWorkspace | null
  isPlatformAdmin: boolean
  isSwitching: boolean
  switchTenant: (tenantId: string | null) => Promise<void>
}

const TenantContext = React.createContext<TenantContextValue | null>(null)

export function TenantProvider({
  initialTenants,
  initialActiveTenantId,
  isPlatformAdmin,
  children,
}: {
  initialTenants: TenantWorkspace[]
  initialActiveTenantId: string | null
  isPlatformAdmin: boolean
  children: React.ReactNode
}) {
  const router = useRouter()
  const [isPending, startTransition] = React.useTransition()

  // Resolve effective tenant for non-platform-admins (defaults to first non-default workspace, else first)
  const effectiveActiveId = React.useMemo(() => {
    if (initialActiveTenantId && initialTenants.some((t) => t.id === initialActiveTenantId)) {
      return initialActiveTenantId
    }
    if (isPlatformAdmin) {
      return null
    }
    const preferred = initialTenants.find((t) => !t.isDefault) ?? initialTenants[0]
    return preferred?.id ?? null
  }, [initialActiveTenantId, initialTenants, isPlatformAdmin])

  const [activeTenantId, setActiveTenantId] = React.useState<string | null>(effectiveActiveId)

  React.useEffect(() => {
    setActiveTenantId(effectiveActiveId)
  }, [effectiveActiveId])

  const activeTenant = React.useMemo(
    () => initialTenants.find((t) => t.id === activeTenantId) ?? null,
    [activeTenantId, initialTenants]
  )

  const switchTenant = React.useCallback(
    async (nextId: string | null) => {
      const normalized = nextId?.trim() || null
      setActiveTenantId(normalized)
      if (typeof document !== "undefined") {
        const cookieDomain = process.env.NEXT_PUBLIC_COOKIE_DOMAIN?.trim()
        const domainAttr = cookieDomain ? `; domain=${cookieDomain}` : ""
        if (!normalized) {
          document.cookie = `angkorgate_tenant=; path=/${domainAttr}; max-age=0; samesite=lax`
        } else {
          document.cookie = `angkorgate_tenant=${encodeURIComponent(normalized)}; path=/${domainAttr}; max-age=2592000; samesite=lax`
        }
        // Reset global application filter when switching workspaces so stale apps from another tenant don't linger
        document.cookie = `angkorgate_app=; path=/${domainAttr}; max-age=0; samesite=lax`
      }
      if (typeof window !== "undefined") {
        const url = new URL(window.location.href)
        if (url.searchParams.has("app")) {
          url.searchParams.delete("app")
          window.history.replaceState(null, "", url.toString())
        }
      }
      await setActiveTenantCookieAction(normalized)
      startTransition(() => {
        router.refresh()
      })
    },
    [router]
  )

  const value = React.useMemo<TenantContextValue>(
    () => ({
      tenants: initialTenants,
      activeTenantId,
      activeTenant,
      isPlatformAdmin,
      isSwitching: isPending,
      switchTenant,
    }),
    [initialTenants, activeTenantId, activeTenant, isPlatformAdmin, isPending, switchTenant]
  )

  return <TenantContext.Provider value={value}>{children}</TenantContext.Provider>
}

export function useTenantContext(): TenantContextValue {
  const ctx = React.useContext(TenantContext)
  if (!ctx) {
    return {
      tenants: [],
      activeTenantId: null,
      activeTenant: null,
      isPlatformAdmin: false,
      isSwitching: false,
      switchTenant: async () => {},
    }
  }
  return ctx
}
