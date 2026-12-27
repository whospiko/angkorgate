"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  RiHeartPulseLine,
  RiLayoutLeftLine,
  RiMoonLine,
  RiSunLine,
} from "@remixicon/react"
import { AppLauncherMenu, portalIcon, usePortal } from "@/components/portal-context"
import { InterfaceThemeSwitcher } from "@/components/interface-theme-switcher"
import { useAppColorMode } from "@/components/theme-provider"
import { SearchForm } from "@/components/search-form"
import { CommandPaletteHelpButton } from "@/features/command-palette"
import { NotificationBell } from "@/features/notifications"
import { TenantSwitcher, useTenantContext } from "@/features/tenants"
import { AppContextSwitcher } from "@/features/apps"
import { useBranding } from "@/features/system"
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Button, buttonVariants } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { useSidebar } from "@/components/ui/sidebar"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { cn } from "@/lib/utils"

const routeTitles: Record<string, string> = {
  "/dashboard": "Workspace overview",
  "/tenants": "Workspaces & tenants",
  "/apps": "App registrations",
  "/users": "All users",
  "/developer-requests": "Developer requests",
  "/rbac": "Roles & admins",
  "/oauth-providers": "External providers",
  "/oidc": "OIDC discovery",
  "/oidc/discovery": "OpenID discovery",
  "/employees": "Staff directory",
  "/attendance": "Attendance",
  "/audit": "Audit logs",
  "/settings/content": "Company branding & login",
  "/settings/content/customizer": "Login page customizer",
  "/settings/environment": "Authentication & env",
  "/settings/dev-inbox": "Dev outbox",
  "/api-keys": "API keys",
  "/api-keys/new": "Generate API key",
  "/webhooks": "Webhooks",
  "/api-explorer": "API explorer",
  "/system/health": "Core health",
  "/system/cache": "Cache metrics",
}

function resolvePageTitle(pathname: string): string {
  if (routeTitles[pathname]) {
    return routeTitles[pathname]
  }
  if (pathname.startsWith("/api-keys/")) {
    return "API key policy"
  }
  if (pathname.startsWith("/apps/")) {
    return "App details"
  }
  if (pathname.startsWith("/users/")) {
    return "User details"
  }
  return "Console"
}

const emptySubscribe = () => () => {}

export function SiteHeader() {
  const { toggleSidebar } = useSidebar()
  const { branding } = useBranding()
  const { isPlatformAdmin } = useTenantContext()
  const { colorMode, resolvedTheme, setTheme } = useAppColorMode()
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  )

  const isDark = mounted ? resolvedTheme === "dark" : colorMode !== "light"
  const appName = branding?.appName || "AngkorGate"

  return (
    <header className="sticky top-0 z-50 flex h-12 w-full items-center border-b border-border bg-card shadow-none">
      <div className="flex h-12 w-full items-center justify-between gap-2 px-3 sm:px-4">
        <div className="flex shrink-0 items-center gap-1.5">
          <AppLauncherMenu />
          <Button
            type="button"
            className="h-8 w-8 rounded-none"
            variant="ghost"
            size="icon"
            onClick={toggleSidebar}
            aria-label="Toggle sidebar"
            title="Toggle navigation pane"
          >
            <RiLayoutLeftLine className="size-4" />
          </Button>
          <Link
            href="/dashboard"
            className="hidden items-center gap-2 rounded-none px-1.5 py-1 text-sm font-semibold tracking-tight text-foreground transition-colors hover:text-primary sm:inline-flex"
          >
            <span className="font-heading">{appName}</span>
          </Link>
          <Separator
            orientation="vertical"
            className="mx-1 hidden data-vertical:h-4 data-vertical:self-auto sm:block"
          />
          <TenantSwitcher />
          <span className="hidden select-none font-mono text-xs text-muted-foreground/60 sm:inline">
            /
          </span>
          <AppContextSwitcher />
        </div>

        <div className="flex min-w-0 flex-1 items-center justify-center px-1 sm:px-4">
          <SearchForm />
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <NotificationBell />
          <InterfaceThemeSwitcher />

          <Tooltip>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setTheme(isDark ? "light" : "dark")}
                  aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
                  className="h-8 w-8 shrink-0 rounded-none text-muted-foreground hover:text-foreground"
                />
              }
            >
              {isDark ? (
                <RiSunLine className="size-4" />
              ) : (
                <RiMoonLine className="size-4" />
              )}
            </TooltipTrigger>
            <TooltipContent side="bottom" className="font-mono text-xs">
              {isDark ? "Light mode (D)" : "Dark mode (D)"}
            </TooltipContent>
          </Tooltip>

          {isPlatformAdmin && (
            <Tooltip>
              <TooltipTrigger
                render={
                  <Link
                    href="/system/health"
                    aria-label="Core API Health"
                    className={cn(
                      buttonVariants({ variant: "ghost", size: "icon" }),
                      "h-8 w-8 shrink-0 rounded-none text-muted-foreground hover:text-foreground"
                    )}
                  />
                }
              >
                <RiHeartPulseLine className="size-4" />
              </TooltipTrigger>
              <TooltipContent side="bottom" className="font-mono text-xs">
                Core API Health
              </TooltipContent>
            </Tooltip>
          )}

          <CommandPaletteHelpButton />
        </div>
      </div>
    </header>
  )
}

export function SiteBreadcrumbBar() {
  const { activePortal, portalMeta } = usePortal()
  const pathname = usePathname()
  const pageTitle = resolvePageTitle(pathname)

  return (
    <div className="rounded-none border-b border-border bg-card/50 px-6 py-2 shadow-none">
      <Breadcrumb>
        <BreadcrumbList className="text-xs">
          <BreadcrumbItem>
            <BreadcrumbLink render={<Link href="/dashboard" />}>
              Home
            </BreadcrumbLink>
          </BreadcrumbItem>
          {activePortal !== "all" && (
            <>
              <BreadcrumbSeparator />
              <BreadcrumbItem>
                <BreadcrumbLink
                  render={<Link href={portalMeta.homeHref} />}
                  className="inline-flex items-center gap-1 font-medium text-foreground"
                >
                  {portalIcon(activePortal, "size-3.5")}
                  {portalMeta.shortName}
                </BreadcrumbLink>
              </BreadcrumbItem>
            </>
          )}
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage className="font-medium text-foreground">
              {pageTitle}
            </BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
    </div>
  )
}
