"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { NavMain } from "@/components/nav-main"
import { NavSecondary } from "@/components/nav-secondary"
import { NavUser } from "@/components/nav-user"
import { resolveUserAvatarUrl } from "@/lib/avatar"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import {
  RiDashboardLine,
  RiShieldKeyholeLine,
  RiFileList3Line,
  RiCodeSSlashLine,
  RiServerLine,
  RiRadarLine,
  RiBriefcase4Line,
  RiContactsBook2Line,
  RiUserLine,
  RiArrowLeftLine,
  RiArrowRightUpLine,
  RiExternalLinkLine,
  RiAddLine,
} from "@remixicon/react"
import { portalIcon, usePortal } from "@/components/portal-context"
import { BrandLogo, useBranding } from "@/features/system"
import type { SignedInAccountSummary } from "@/features/auth"
import { cn } from "@/lib/utils"
import {
  filterNavGroups,
  filterSecondaryNavItems,
  type NavGroupConfig,
  type SecondaryNavItemConfig,
} from "@/lib/sidebar-visibility"

const ACTIVE_OVERVIEW_CLASS =
  "border-l-2 border-primary bg-primary/10 font-semibold text-foreground data-active:border-l-2 data-active:border-primary data-active:bg-primary/10 data-active:font-semibold data-active:text-foreground hover:bg-primary/15 hover:text-foreground"

const NAV_MAIN_GROUPS: NavGroupConfig<React.ReactNode>[] = [
  {
    key: "overview",
    title: "Overview",
    url: "/dashboard",
    icon: <RiDashboardLine className="size-4" />,
    isActive: true,
    items: [
      {
        title: "Workspace overview",
        url: "/dashboard",
      },
      {
        title: "Workspaces & tenants",
        url: "/tenants",
      },
    ],
  },
  {
    key: "identity",
    title: "Identity",
    url: "/apps",
    icon: <RiShieldKeyholeLine className="size-4" />,
    isActive: true,
    items: [
      {
        title: "App registrations",
        url: "/apps",
        requiredPermissions: ["app:read"],
      },
      {
        title: "All users",
        url: "/users",
        requiredPermissions: ["user:read"],
      },
      {
        title: "Developer requests",
        url: "/developer-requests",
        requiredRoles: ["SUPER_ADMIN", "ADMIN"],
      },
      {
        title: "Roles & admins",
        url: "/rbac",
        requiredPermissions: ["role:read", "permission:read"],
      },
      {
        title: "External providers",
        url: "/oauth-providers",
        requiredPermissions: ["oauth:read"],
        requiredRoles: ["SUPER_ADMIN", "ADMIN"],
      },
      {
        title: "OIDC discovery",
        url: "/oidc",
        requiredPermissions: ["oauth:read", "app:read"],
      },
    ],
  },
  {
    key: "directory",
    title: "Directory",
    url: "/employees",
    icon: <RiContactsBook2Line className="size-4" />,
    isActive: false,
    isErpHr: true,
    items: [
      {
        title: "Staff directory",
        url: "/employees",
        requiredPermissions: ["employee:read"],
      },
    ],
  },
  {
    key: "operations",
    title: "Operations",
    url: "/audit",
    icon: <RiFileList3Line className="size-4" />,
    isActive: false,
    items: [
      {
        title: "Audit logs",
        url: "/audit",
        requiredPermissions: ["audit:read"],
      },
      {
        title: "Company branding & login",
        url: "/settings/content",
        requiredPermissions: ["app:write"],
        requiredRoles: ["SUPER_ADMIN", "ADMIN"],
      },
      {
        title: "Authentication & env",
        url: "/settings/environment",
        requiredPermissions: ["app:write"],
        requiredRoles: ["SUPER_ADMIN", "ADMIN"],
      },
      {
        title: "Dev outbox",
        url: "/settings/dev-inbox",
        requiredPermissions: ["app:read"],
        requiredRoles: ["SUPER_ADMIN", "ADMIN"],
      },
    ],
  },
  {
    key: "hr",
    title: "HR",
    url: "/attendance",
    icon: <RiBriefcase4Line className="size-4" />,
    isActive: false,
    isErpHr: true,
    items: [
      {
        title: "Attendance & payroll",
        url: "/attendance",
        requiredPermissions: ["employee:read"],
      },
      {
        title: "Leave requests",
        url: "/employees?tab=leaves",
        requiredPermissions: ["employee:read"],
      },
      {
        title: "Org & departments",
        url: "/employees?tab=departments",
        requiredPermissions: ["employee:read"],
      },
    ],
  },
  {
    key: "api",
    title: "Developer",
    url: "/api-keys",
    icon: <RiCodeSSlashLine className="size-4" />,
    isActive: false,
    items: [
      {
        title: "API keys",
        url: "/api-keys",
        requiredPermissions: ["apikey:read"],
      },
      {
        title: "Webhooks",
        url: "/webhooks",
        requiredPermissions: ["app:read"],
      },
      {
        title: "API explorer",
        url: "/api-explorer",
        requiredPermissions: ["app:read", "apikey:read"],
      },
      {
        title: "OpenID discovery",
        url: "/oidc/discovery",
        requiredPermissions: ["oauth:read", "app:read"],
      },
    ],
  },
]

const NAV_SECONDARY_ITEMS: SecondaryNavItemConfig<React.ReactNode>[] = [
  {
    title: "Account portal",
    url: "/account",
    icon: <RiUserLine className="size-4" />,
  },
  {
    title: "Core health",
    url: "/system/health",
    icon: <RiServerLine className="size-4" />,
    requiredPermissions: ["app:read"],
    requiredRoles: ["SUPER_ADMIN", "ADMIN"],
  },
  {
    title: "Cache metrics",
    url: "/system/cache",
    icon: <RiRadarLine className="size-4" />,
    requiredPermissions: ["app:read"],
    requiredRoles: ["SUPER_ADMIN", "ADMIN"],
  },
]

export interface AppSidebarProps extends React.ComponentProps<typeof Sidebar> {
  currentUser?: {
    id?: string
    email: string | null
    fullName?: string | null
    avatarUrl?: string | null
    roles: string[]
  } | null
  userPermissions?: string[]
  pendingLeaveCount?: number
  pendingDeveloperRequestsCount?: number
  signedInAccounts?: SignedInAccountSummary[]
  signinPortalHref?: string
}

export function AppSidebar({
  currentUser,
  userPermissions = [],
  pendingLeaveCount = 0,
  pendingDeveloperRequestsCount = 0,
  signedInAccounts = [],
  signinPortalHref = "/login",
  ...props
}: AppSidebarProps) {
  const pathname = usePathname()
  const { branding } = useBranding()
  const {
    activePortal,
    portalMeta,
    visiblePortals,
    connectedApps,
    canManageApps,
    profilePortalHref,
    switchPortal,
  } = usePortal()
  const appName = branding?.appName || "AngkorGate"
  const logoUrl = branding?.logoUrl
  const sidebarLogoSize = branding?.sidebarLogoSize ?? null
  const userRoles = React.useMemo(
    () => currentUser?.roles ?? [],
    [currentUser?.roles]
  )

  const navMain = React.useMemo(() => {
    const filtered = filterNavGroups(NAV_MAIN_GROUPS, {
      userRoles,
      userPermissions,
      enableErpHrModules: branding?.enableErpHrModules,
      sidebarGroupRoles: branding?.sidebarGroupRoles,
    })

    return filtered
      .filter((group) =>
        activePortal === "all" ? true : portalMeta.groupKeys.includes(group.key)
      )
      .map((group) => {
        const scoped = activePortal !== "all" ? { ...group, isActive: true } : group
        if (scoped.key === "identity" && pendingDeveloperRequestsCount > 0) {
          return {
            ...scoped,
            items: scoped.items.map((item) =>
              item.url === "/developer-requests"
                ? { ...item, badge: pendingDeveloperRequestsCount }
                : item
            ),
          }
        }
        if (scoped.key !== "hr") return scoped
        return {
          ...scoped,
          items: scoped.items.map((item) =>
            item.url === "/employees?tab=leaves" && pendingLeaveCount > 0
              ? { ...item, badge: pendingLeaveCount }
              : item
          ),
        }
      })
  }, [
    activePortal,
    branding?.enableErpHrModules,
    branding?.sidebarGroupRoles,
    pendingLeaveCount,
    pendingDeveloperRequestsCount,
    portalMeta.groupKeys,
    userPermissions,
    userRoles,
  ])

  const navSecondary = React.useMemo(() => {
    const items = filterSecondaryNavItems(NAV_SECONDARY_ITEMS, userPermissions, userRoles).map(
      (item) => (item.url === "/account" ? { ...item, url: profilePortalHref } : item)
    )
    if (portalMeta.includeSecondaryHealth) return items
    return items.filter((item) => item.url === profilePortalHref)
  }, [portalMeta.includeSecondaryHealth, profilePortalHref, userPermissions, userRoles])

  const displayUser = {
    id: currentUser?.id,
    name: currentUser?.fullName || currentUser?.email?.split("@")[0] || "Administrator",
    email: currentUser?.email || "admin@angkorgate.local",
    avatar: resolveUserAvatarUrl(
      currentUser?.avatarUrl,
      currentUser?.id || currentUser?.email
    ),
    role: currentUser?.roles?.join(", ") || "ADMIN",
    roles: currentUser?.roles || [],
  }

  const isOverviewActive = pathname === "/dashboard"

  return (
    <Sidebar
      className="top-(--header-height) h-[calc(100svh-var(--header-height))]!"
      {...props}
    >
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              size="lg"
              className="h-auto min-h-14 py-2 group-data-[collapsible=icon]:h-8! group-data-[collapsible=icon]:min-h-0! group-data-[collapsible=icon]:p-1!"
              render={<Link href="/dashboard" />}
            >
              <div className="flex shrink-0 items-center justify-center rounded-none bg-transparent shadow-none group-data-[collapsible=icon]:size-6 group-data-[collapsible=icon]:overflow-hidden">
                <BrandLogo
                  logoUrl={logoUrl}
                  sidebarLogoSize={sidebarLogoSize}
                  surface="sidebar"
                  maxWidth={140}
                  alt={appName}
                  className="group-data-[collapsible=icon]:!h-6 group-data-[collapsible=icon]:!w-auto group-data-[collapsible=icon]:!max-w-6"
                />
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold tracking-wide font-heading">{appName}</span>
                <span className="truncate text-xs text-muted-foreground">
                  {activePortal === "all" ? "Admin Center" : portalMeta.shortName}
                </span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        {activePortal !== "all" && (
          <div className="mt-1 space-y-1.5 rounded-none border border-border bg-muted/40 p-2 shadow-none">
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "flex size-6 shrink-0 items-center justify-center rounded-none border",
                  portalMeta.accentClass
                )}
              >
                {portalIcon(activePortal, "size-3.5")}
              </span>
              <span className="truncate text-xs font-semibold">{portalMeta.name}</span>
            </div>
            <button
              type="button"
              onClick={() => switchPortal("all", true)}
              className="flex w-full cursor-pointer items-center gap-1.5 rounded-none px-2 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
            >
              <RiArrowLeftLine className="size-3.5" />
              All Admin Centers
            </button>
          </div>
        )}
      </SidebarHeader>
      <SidebarContent>
        {activePortal === "all" ? (
          <>
            <SidebarGroup>
              <SidebarGroupLabel>Admin Center</SidebarGroupLabel>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton
                    isActive={isOverviewActive}
                    className={cn(isOverviewActive && ACTIVE_OVERVIEW_CLASS)}
                    render={<Link href="/dashboard" />}
                    tooltip="Overview"
                  >
                    <RiDashboardLine className="size-4" />
                    <span>Overview</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroup>

            <SidebarGroup>
              <SidebarGroupLabel>Portals</SidebarGroupLabel>
              <SidebarMenu>
                {visiblePortals
                  .filter((p) => p.id !== "all")
                  .map((portal) => (
                    <SidebarMenuItem key={portal.id}>
                      <SidebarMenuButton
                        onClick={() => switchPortal(portal.id, true)}
                        tooltip={portal.name}
                      >
                        {portalIcon(portal.id, "size-4")}
                        <span>{portal.shortName}</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
              </SidebarMenu>
            </SidebarGroup>

            {(connectedApps.length > 0 || canManageApps) && (
              <SidebarGroup>
                <SidebarGroupLabel>Connected Apps</SidebarGroupLabel>
                <SidebarMenu>
                  {connectedApps.map((app) => (
                    <SidebarMenuItem key={app.id}>
                      <SidebarMenuButton
                        onClick={() =>
                          window.open(app.launchUrl, "_blank", "noopener,noreferrer")
                        }
                        tooltip={app.name}
                      >
                        <RiExternalLinkLine className="size-4 text-teal-600" />
                        <span className="truncate">{app.name}</span>
                        <RiArrowRightUpLine className="ml-auto size-3.5 text-muted-foreground" />
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  ))}
                  {canManageApps && (
                    <SidebarMenuItem>
                      <SidebarMenuButton
                        isActive={pathname === "/apps" || pathname.startsWith("/apps/")}
                        className={cn((pathname === "/apps" || pathname.startsWith("/apps/")) && ACTIVE_OVERVIEW_CLASS)}
                        render={<Link href="/apps" />}
                        tooltip="Add or edit connected apps"
                      >
                        <RiAddLine className="size-4 text-muted-foreground" />
                        <span className="text-muted-foreground">Manage Apps</span>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  )}
                </SidebarMenu>
              </SidebarGroup>
            )}
          </>
        ) : (
          <NavMain items={navMain} label={portalMeta.shortName} />
        )}
        <NavSecondary items={navSecondary} className="mt-auto" />
      </SidebarContent>
      <SidebarFooter>
        <NavUser
          user={displayUser}
          signedInAccounts={signedInAccounts}
          signinPortalHref={signinPortalHref}
        />
      </SidebarFooter>
    </Sidebar>
  )
}
