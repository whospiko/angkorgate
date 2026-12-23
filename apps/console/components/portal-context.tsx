"use client"

import * as React from "react"
import { usePathname, useRouter } from "next/navigation"
import {
  RiApps2Line,
  RiArrowRightUpLine,
  RiBookOpenLine,
  RiBriefcase4Line,
  RiDashboardLine,
  RiExternalLinkLine,
  RiSettings3Line,
  RiShieldKeyholeLine,
} from "@remixicon/react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Button } from "@/components/ui/button"
import { useBranding } from "@/features/system"
import {
  getPortalById,
  getVisiblePortals,
  inferPortalFromPath,
  PORTALS,
  type ConnectedAppItem,
  type PortalDefinition,
  type PortalId,
} from "@/lib/portals"
import { hasAnyPermission } from "@/lib/sidebar-visibility"
import { cn } from "@/lib/utils"

const PORTAL_STORAGE_KEY = "angkorgate_active_portal"
const PORTAL_CHANGE_EVENT = "angkorgate:portal-change"

function subscribePortalStore(callback: () => void) {
  window.addEventListener("storage", callback)
  window.addEventListener(PORTAL_CHANGE_EVENT, callback)
  return () => {
    window.removeEventListener("storage", callback)
    window.removeEventListener(PORTAL_CHANGE_EVENT, callback)
  }
}

function getPortalStoreSnapshot(): PortalId | null {
  const saved = window.localStorage.getItem(PORTAL_STORAGE_KEY) as PortalId | null
  return saved && PORTALS.some((p) => p.id === saved) ? saved : null
}

function getPortalServerSnapshot(): PortalId | null {
  return null
}

interface PortalContextValue {
  activePortal: PortalId
  portalMeta: PortalDefinition
  visiblePortals: PortalDefinition[]
  connectedApps: ConnectedAppItem[]
  canManageApps: boolean
  profilePortalHref: string
  consolePortalHref: string
  switchPortal: (id: PortalId, navigate?: boolean) => void
}

const PortalContext = React.createContext<PortalContextValue | null>(null)

export function PortalProvider({
  children,
  connectedApps = [],
  userRoles = [],
  userPermissions = [],
  profilePortalHref = "/account",
  consolePortalHref = "/dashboard",
}: {
  children: React.ReactNode
  connectedApps?: ConnectedAppItem[]
  userRoles?: string[]
  userPermissions?: string[]
  profilePortalHref?: string
  consolePortalHref?: string
}) {
  const pathname = usePathname()
  const router = useRouter()
  const { branding } = useBranding()
  const storedPortal = React.useSyncExternalStore(
    subscribePortalStore,
    getPortalStoreSnapshot,
    getPortalServerSnapshot
  )

  const visiblePortals = React.useMemo(
    () =>
      getVisiblePortals({
        userRoles,
        userPermissions,
        enableErpHrModules: branding?.enableErpHrModules,
        sidebarGroupRoles: branding?.sidebarGroupRoles,
      }),
    [branding?.enableErpHrModules, branding?.sidebarGroupRoles, userPermissions, userRoles]
  )

  const canManageApps = React.useMemo(
    () =>
      hasAnyPermission(userPermissions, ["app:write"]) ||
      userRoles.some((r) => r.trim().toUpperCase() === "SUPER_ADMIN"),
    [userPermissions, userRoles]
  )

  const activePortal = React.useMemo<PortalId>(() => {
    if (pathname === "/dashboard") {
      return "all"
    }
    const inferred = inferPortalFromPath(pathname)
    if (inferred) {
      return storedPortal === "all" ? "all" : inferred
    }
    if (storedPortal) {
      return storedPortal
    }
    return "all"
  }, [pathname, storedPortal])

  const switchPortal = React.useCallback(
    (id: PortalId, navigate = true) => {
      if (typeof window !== "undefined") {
        window.localStorage.setItem(PORTAL_STORAGE_KEY, id)
        window.dispatchEvent(new CustomEvent(PORTAL_CHANGE_EVENT))
      }
      if (navigate) {
        const target = getPortalById(id).homeHref
        router.push(target)
      }
    },
    [router]
  )

  const portalMeta = React.useMemo(() => getPortalById(activePortal), [activePortal])

  return (
    <PortalContext.Provider
      value={{
        activePortal,
        portalMeta,
        visiblePortals,
        connectedApps,
        canManageApps,
        profilePortalHref,
        consolePortalHref,
        switchPortal,
      }}
    >
      {children}
    </PortalContext.Provider>
  )
}

export function usePortal(): PortalContextValue {
  const ctx = React.useContext(PortalContext)
  if (!ctx) {
    throw new Error("usePortal must be used inside PortalProvider")
  }
  return ctx
}

export function portalIcon(id: PortalId, className = "size-4") {
  switch (id) {
    case "hr":
      return <RiBriefcase4Line className={className} />
    case "identity":
      return <RiShieldKeyholeLine className={className} />
    case "operations":
      return <RiSettings3Line className={className} />
    case "developer":
      return <RiBookOpenLine className={className} />
    default:
      return <RiDashboardLine className={className} />
  }
}

export function AppLauncherMenu() {
  const { activePortal, visiblePortals, connectedApps, canManageApps, switchPortal } = usePortal()
  const router = useRouter()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0 rounded-none"
            title="Switch Portal (App Launcher)"
          />
        }
      >
        <RiApps2Line className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-80 rounded-none border border-border p-2 shadow-none">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            AngkorGate Admin Portals
          </DropdownMenuLabel>
          <div className="grid grid-cols-1 gap-1 pt-1">
            {visiblePortals.map((portal) => {
              const isActive = activePortal === portal.id
              return (
                <DropdownMenuItem
                  key={portal.id}
                  onClick={() => switchPortal(portal.id, true)}
                  className={cn(
                    "flex items-start gap-2.5 rounded-none p-2 cursor-pointer",
                    isActive && "bg-accent"
                  )}
                >
                  <div
                    className={cn(
                      "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-none border",
                      portal.accentClass
                    )}
                  >
                    {portalIcon(portal.id, "size-4")}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                      <span>{portal.name}</span>
                      {isActive && (
                        <span className="rounded-none bg-primary/15 px-1.5 py-0.5 text-[10px] text-primary">
                          Active
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 line-clamp-1 text-[11px] text-muted-foreground">
                      {portal.description}
                    </p>
                  </div>
                </DropdownMenuItem>
              )
            })}
          </div>
        </DropdownMenuGroup>

        <DropdownMenuSeparator className="my-2" />

        <DropdownMenuGroup>
          <div className="flex items-center justify-between px-2 py-1">
            <DropdownMenuLabel className="p-0 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Connected Applications
            </DropdownMenuLabel>
            {canManageApps && (
              <button
                type="button"
                onClick={() => router.push("/apps")}
                className="cursor-pointer text-[11px] font-medium text-primary hover:underline"
              >
                Manage Apps
              </button>
            )}
          </div>
          {connectedApps.length === 0 ? (
            <DropdownMenuItem
              onClick={() => canManageApps && router.push("/apps")}
              className="mt-1 cursor-pointer rounded-none p-2 text-xs text-muted-foreground"
            >
              {canManageApps
                ? "No app Home URLs configured. Click to add in Client Applications →"
                : "No connected applications available."}
            </DropdownMenuItem>
          ) : (
            connectedApps.map((app) => (
              <DropdownMenuItem
                key={app.id}
                onClick={() => window.open(app.launchUrl, "_blank", "noopener,noreferrer")}
                className="mt-1 flex items-center justify-between gap-2.5 rounded-none p-2 cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="flex size-7 shrink-0 items-center justify-center rounded-none border border-teal-500/25 bg-teal-500/10 text-teal-600">
                    <RiExternalLinkLine className="size-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold">{app.name}</div>
                    <div className="truncate text-[11px] text-muted-foreground">
                      {app.description || app.launchUrl}
                    </div>
                  </div>
                </div>
                <RiArrowRightUpLine className="size-4 shrink-0 text-muted-foreground" />
              </DropdownMenuItem>
            ))
          )}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
