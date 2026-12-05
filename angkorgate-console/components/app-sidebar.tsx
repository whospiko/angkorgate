"use client"

import * as React from "react"
import Link from "next/link"
import { NavMain } from "@/components/nav-main"
import { NavSecondary } from "@/components/nav-secondary"
import { NavUser } from "@/components/nav-user"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import {
  RiDashboardLine,
  RiShieldKeyholeLine,
  RiFileList3Line,
  RiBookOpenLine,
  RiServerLine,
  RiRadarLine,
  RiBriefcase4Line,
  RiContactsBook2Line,
  RiUserLine,
} from "@remixicon/react"
import { BrandLogo, useBranding } from "@/features/system"
import { getPublicCoreUrl } from "@/lib/env"

const publicCoreUrl = getPublicCoreUrl()

const defaultNavData = {
  navMain: [
    {
      title: "Overview",
      url: "/dashboard",
      icon: <RiDashboardLine className="size-4" />,
      isActive: true,
      items: [
        {
          title: "System & Metrics",
          url: "/dashboard",
        },
      ],
    },
    {
      title: "Identity & Access",
      url: "/apps",
      icon: <RiShieldKeyholeLine className="size-4" />,
      isActive: true,
      items: [
        {
          title: "Client Applications",
          url: "/apps",
        },
        {
          title: "User Accounts",
          url: "/users",
        },
        {
          title: "Roles & Permissions",
          url: "/rbac",
        },
        {
          title: "OAuth Providers",
          url: "/oauth-providers",
        },
        {
          title: "OIDC Discovery & JWKS",
          url: "/oidc",
        },
      ],
    },
    {
      title: "Directory",
      url: "/employees",
      icon: <RiContactsBook2Line className="size-4" />,
      isActive: true,
      items: [
        {
          title: "Staff Directory",
          url: "/employees",
        },
        {
          title: "Customers CRM",
          url: "/customers",
        },
      ],
    },
    {
      title: "Operations & Branding",
      url: "/audit",
      icon: <RiFileList3Line className="size-4" />,
      isActive: true,
      items: [
        {
          title: "Audit Logs",
          url: "/audit",
        },
        {
          title: "Content Management",
          url: "/settings/content",
        },
        {
          title: "Environment & Providers",
          url: "/settings/environment",
        },
        {
          title: "Dev Outbox (Links & OTP)",
          url: "/settings/dev-inbox",
        },
      ],
    },
    {
      title: "HR & Workforce",
      url: "/attendance",
      icon: <RiBriefcase4Line className="size-4" />,
      isActive: false,
      items: [
        {
          title: "Attendance & Policies",
          url: "/attendance",
        },
        {
          title: "Leave Queue",
          url: "/employees?tab=leaves",
        },
        {
          title: "Org & Departments",
          url: "/employees?tab=departments",
        },
      ],
    },
    {
      title: "API & Docs",
      url: "/docs",
      icon: <RiBookOpenLine className="size-4" />,
      items: [
        {
          title: "API Keys & Integrations",
          url: "/api-keys",
        },
        {
          title: "HR & ERP Webhooks",
          url: "/webhooks",
        },
        {
          title: "Documentation",
          url: "/docs",
        },
        {
          title: "Swagger API Explorer",
          url: "/api-explorer",
        },
        {
          title: "OpenID Discovery",
          url: "/oidc/discovery",
        },
      ],
    },
  ],
  navSecondary: [
    {
      title: "Account Portal",
      url: "/account",
      icon: <RiUserLine className="size-4" />,
    },
    {
      title: "Core API Health",
      url: "/system/health",
      icon: <RiServerLine className="size-4" />,
    },
    {
      title: "Cache Metrics",
      url: "/system/cache",
      icon: <RiRadarLine className="size-4" />,
    },
  ],
}

export interface AppSidebarProps extends React.ComponentProps<typeof Sidebar> {
  currentUser?: {
    email: string | null
    roles: string[]
  } | null
  pendingLeaveCount?: number
}

export function AppSidebar({
  currentUser,
  pendingLeaveCount = 0,
  ...props
}: AppSidebarProps) {
  const { branding } = useBranding()
  const appName = branding?.appName || "AngkorGate"
  const logoUrl = branding?.logoUrl
  const erpHrEnabled = branding?.enableErpHrModules !== false

  const navMain = React.useMemo(
    () =>
      defaultNavData.navMain
        .filter((group) => {
          if (!erpHrEnabled && (group.title === "Directory" || group.title === "HR & Workforce")) {
            return false
          }
          return true
        })
        .map((group) => {
          if (group.title !== "HR & Workforce") return group
          return {
            ...group,
            items: group.items?.map((item) =>
              item.title === "Leave Queue" && pendingLeaveCount > 0
                ? { ...item, badge: pendingLeaveCount }
                : item
            ),
          }
        }),
    [erpHrEnabled, pendingLeaveCount]
  )

  const displayUser = {
    name: currentUser?.email?.split("@")[0] || "Administrator",
    email: currentUser?.email || "admin@angkorgate.local",
    role: currentUser?.roles?.join(", ") || "ADMIN",
  }

  return (
    <Sidebar
      className="top-(--header-height) h-[calc(100svh-var(--header-height))]!"
      {...props}
    >
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" render={<Link href="/dashboard" />}>
              <div className="flex aspect-square size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-xs overflow-hidden">
                <BrandLogo
                  logoUrl={logoUrl}
                  alt={appName}
                  customClassName="size-5 object-contain"
                />
              </div>
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-semibold tracking-wide font-heading">{appName}</span>
                <span className="truncate text-xs text-muted-foreground">Admin Console</span>
              </div>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <NavMain items={navMain} />
        <NavSecondary items={defaultNavData.navSecondary} className="mt-auto" />
      </SidebarContent>
      <SidebarFooter>
        <NavUser user={displayUser} />
      </SidebarFooter>
    </Sidebar>
  )
}
