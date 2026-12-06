"use client"

import * as React from "react"
import { usePathname, useRouter } from "next/navigation"
import {
  RiApps2Line,
  RiArrowRightUpLine,
  RiBookOpenLine,
  RiBriefcase4Line,
  RiDashboardLine,
  RiSettings3Line,
  RiShieldKeyholeLine,
  RiStethoscopeLine,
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
import {
  getPortalById,
  inferPortalFromPath,
  PORTALS,
  type PortalDefinition,
  type PortalId,
} from "@/lib/portals"
import { cn } from "@/lib/utils"

const PORTAL_STORAGE_KEY = "angkorgate_active_portal"

interface PortalContextValue {
  activePortal: PortalId
  portalMeta: PortalDefinition
  switchPortal: (id: PortalId, navigate?: boolean) => void
}

const PortalContext = React.createContext<PortalContextValue | null>(null)

export function PortalProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [activePortal, setActivePortal] = React.useState<PortalId>("all")

  React.useEffect(() => {
    const saved =
      typeof window !== "undefined"
        ? (window.localStorage.getItem(PORTAL_STORAGE_KEY) as PortalId | null)
        : null

    if (pathname === "/dashboard") {
      setActivePortal("all")
      return
    }

    const inferred = inferPortalFromPath(pathname)
    if (inferred) {
      if (saved === "all") {
        setActivePortal("all")
      } else {
        setActivePortal(inferred)
      }
    } else if (saved && PORTALS.some((p) => p.id === saved)) {
      setActivePortal(saved)
    }
  }, [pathname])

  const switchPortal = React.useCallback(
    (id: PortalId, navigate = true) => {
      setActivePortal(id)
      if (typeof window !== "undefined") {
        window.localStorage.setItem(PORTAL_STORAGE_KEY, id)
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
    <PortalContext.Provider value={{ activePortal, portalMeta, switchPortal }}>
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
  const { activePortal, switchPortal } = usePortal()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 shrink-0"
            title="Switch Portal (App Launcher)"
          />
        }
      >
        <RiApps2Line className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-80 p-2">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            AngkorGate Admin Portals
          </DropdownMenuLabel>
          <div className="grid grid-cols-1 gap-1 pt-1">
            {PORTALS.map((portal) => {
              const isActive = activePortal === portal.id
              return (
                <DropdownMenuItem
                  key={portal.id}
                  onClick={() => switchPortal(portal.id, true)}
                  className={cn(
                    "flex items-start gap-2.5 rounded-md p-2 cursor-pointer",
                    isActive && "bg-accent"
                  )}
                >
                  <div
                    className={cn(
                      "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border",
                      portal.accentClass
                    )}
                  >
                    {portalIcon(portal.id, "size-4")}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                      <span>{portal.name}</span>
                      {isActive && (
                        <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] text-primary">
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
          <DropdownMenuLabel className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Connected Applications
          </DropdownMenuLabel>
          <DropdownMenuItem
            onClick={() => window.open("http://localhost:3001", "_blank", "noopener,noreferrer")}
            className="mt-1 flex items-center justify-between gap-2.5 rounded-md p-2 cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex size-7 shrink-0 items-center justify-center rounded-md border border-teal-500/25 bg-teal-500/10 text-teal-600">
                <RiStethoscopeLine className="size-4" />
              </div>
              <div>
                <div className="text-xs font-semibold">AngkorSmile Dental Clinic</div>
                <div className="text-[11px] text-muted-foreground">Patients, EMR &amp; Billing</div>
              </div>
            </div>
            <RiArrowRightUpLine className="size-4 text-muted-foreground" />
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
