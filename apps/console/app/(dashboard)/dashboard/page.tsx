import Link from "next/link"
import { EntraPageHeader } from "@/components/entra-page-header"
import { PortalHubCards } from "@/components/portal-hub-cards"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  RiApps2Line,
  RiArrowRightLine,
  RiBriefcase4Line,
  RiCalendarCheckLine,
  RiCodeBoxLine,
  RiFileList3Line,
  RiGlobalLine,
  RiKey2Line,
  RiPaletteLine,
  RiServerLine,
  RiShieldCheckLine,
  RiShieldKeyholeLine,
  RiShieldUserLine,
  RiUserLine,
} from "@remixicon/react"
import { getCurrentUser, getCurrentUserPermissions } from "@/features/auth"
import { getEmployees, getLeaveRequests } from "@/features/employees"
import {
  DashboardDeveloperRequestsCard,
  listDeveloperRequestsAction,
} from "@/features/developer-requests"
import { getApps } from "@/features/apps"
import { getUsers } from "@/features/users"
import { getAuditLogs } from "@/features/audit"
import { getBranding } from "@/features/system"

export const metadata = {
  title: "Tenant Overview | AngkorGate",
}

interface QuickTaskItem {
  title: string
  description: string
  href: string
  icon: React.ReactNode
  visible: boolean
}

export default async function DashboardPage() {
  const [currentUser, userPermissions] = await Promise.all([
    getCurrentUser(),
    getCurrentUserPermissions(),
  ])
  const isPlatformAdmin = (currentUser?.roles ?? []).some((r) =>
    ["SUPER_ADMIN", "ADMIN"].includes(r.toUpperCase())
  )
  const canApps = userPermissions.includes("app:read")
  const canManageApps = userPermissions.includes("app:write")
  const canUsers = userPermissions.includes("user:read")
  const canRbac =
    userPermissions.includes("role:read") ||
    userPermissions.includes("permission:read")
  const canOauth = userPermissions.includes("oauth:read")
  const canAudit = userPermissions.includes("audit:read")
  const canHr = userPermissions.includes("employee:read")
  const canApiKeys = userPermissions.includes("apikey:read")

  const [
    branding,
    apps,
    usersData,
    auditData,
    employeesData,
    pendingLeaves,
    pendingDevRequests,
  ] = await Promise.all([
      getBranding(),
      canApps ? getApps().catch(() => []) : Promise.resolve([]),
      canUsers
        ? getUsers({ limit: 5 }).catch(() => ({ items: [], total: 0 }))
        : Promise.resolve({ items: [], total: 0 }),
      canAudit
        ? getAuditLogs({ limit: 5 }).catch(() => ({ items: [], total: 0 }))
        : Promise.resolve({ items: [], total: 0 }),
      canHr
        ? getEmployees({ limit: 1 }).catch(() => ({ items: [], total: 0 }))
        : Promise.resolve({ items: [], total: 0 }),
      canHr
        ? getLeaveRequests({ status: "PENDING" }).catch(() => [])
        : Promise.resolve([]),
      isPlatformAdmin
        ? listDeveloperRequestsAction("PENDING").catch(() => [])
        : Promise.resolve([]),
    ])

  const tenantName = branding.organizationName || branding.appName || "AngkorGate"
  const appName = branding.appName || "AngkorGate"

  const commonIdentityTasks: QuickTaskItem[] = [
    {
      title: "All users",
      description: "Directory accounts, credentials & roles",
      href: "/users",
      icon: <RiUserLine className="size-4" />,
      visible: canUsers,
    },
    {
      title: "App registrations",
      description: "OIDC clients, secrets & redirect URIs",
      href: "/apps",
      icon: <RiApps2Line className="size-4" />,
      visible: canApps,
    },
    {
      title: "Roles & admins",
      description: "RBAC hierarchy & permission policies",
      href: "/rbac",
      icon: <RiShieldUserLine className="size-4" />,
      visible: canRbac,
    },
    {
      title: "OAuth providers",
      description: "Google, GitHub, Discord & Entra ID",
      href: "/oauth-providers",
      icon: <RiGlobalLine className="size-4" />,
      visible: canOauth,
    },
    {
      title: "Company branding",
      description: "Sign-in templates, logo & tenant copy",
      href: "/settings/content",
      icon: <RiPaletteLine className="size-4" />,
      visible: canManageApps,
    },
    {
      title: "Audit logs",
      description: "Security events & admin activity trail",
      href: "/audit",
      icon: <RiFileList3Line className="size-4" />,
      visible: canAudit,
    },
  ].filter((item) => item.visible)

  const workspaceShortcuts: QuickTaskItem[] = [
    {
      title: "Staff directory",
      description: "Manage employees & leave approvals",
      href: "/employees",
      icon: <RiBriefcase4Line className="size-4" />,
      visible: canHr,
    },
    {
      title: "API keys",
      description: "Machine-to-machine integration tokens",
      href: "/api-keys",
      icon: <RiKey2Line className="size-4" />,
      visible: canApiKeys,
    },
    {
      title: "System health",
      description: "Core API & cache diagnostics",
      href: "/system/health",
      icon: <RiServerLine className="size-4" />,
      visible: canApps,
    },
  ].filter((item) => item.visible)

  const headerMeta: Array<{ label: string; value: string; mono?: boolean }> = [
    { label: "Tenant", value: tenantName },
    { label: "App", value: appName },
    { label: "OIDC Engine", value: "RFC 7662 / 7009", mono: true },
  ]
  if (canHr) {
    headerMeta.push({
      label: "Staff",
      value: String(employeesData.total ?? employeesData.items.length),
      mono: true,
    })
  }

  return (
    <div className="flex flex-1 flex-col gap-6">
      <EntraPageHeader
        title="Tenant Overview"
        subtitle={
          branding.appDescription ||
          "Unified Identity, Access, Directory, and Developer Admin Center"
        }
        icon={<RiShieldKeyholeLine />}
        badge={
          <Badge variant="outline" className="rounded-none gap-1.5 font-sans text-xs">
            <span className="inline-block size-2 rounded-none bg-emerald-500" />
            Core API: Connected
          </Badge>
        }
        meta={headerMeta}
        actions={
          <>
            {canUsers && (
              <Button
                variant="outline"
                size="sm"
                className="rounded-none"
                render={<Link href="/users" />}
              >
                Manage users
              </Button>
            )}
            {(canManageApps || canApps) && (
              <Button
                size="sm"
                className="rounded-none"
                render={<Link href="/apps" />}
              >
                App registrations
                <RiArrowRightLine className="ml-1 size-4" />
              </Button>
            )}
          </>
        }
      />

      {pendingDevRequests.length > 0 && (
        <Link
          href="/developer-requests"
          className="flex items-center justify-between rounded-none border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs shadow-none transition-colors hover:bg-amber-500/15"
        >
          <div className="flex items-center gap-2.5">
            <RiCodeBoxLine className="size-4 text-amber-600 dark:text-amber-400" />
            <span>
              <strong className="font-semibold">
                {pendingDevRequests.length} pending developer account request(s)
              </strong>{" "}
              awaiting admin approval
            </span>
          </div>
          <span className="font-medium text-amber-700 dark:text-amber-400">
            Review &amp; approve →
          </span>
        </Link>
      )}

      {isPlatformAdmin && pendingDevRequests.length > 0 && (
        <DashboardDeveloperRequestsCard initialItems={pendingDevRequests} />
      )}

      {pendingLeaves.length > 0 && (
        <Link
          href="/employees?tab=leaves"
          className="flex items-center justify-between rounded-none border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs shadow-none transition-colors hover:bg-amber-500/15"
        >
          <div className="flex items-center gap-2.5">
            <RiCalendarCheckLine className="size-4 text-amber-600 dark:text-amber-400" />
            <span>
              <strong className="font-semibold">
                {pendingLeaves.length} pending leave request(s)
              </strong>{" "}
              awaiting HR review
            </span>
          </div>
          <span className="font-medium text-amber-700 dark:text-amber-400">
            Review queue →
          </span>
        </Link>
      )}

      {/* Metrics KPI Row */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="rounded-none border border-border bg-card shadow-none">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              App registrations
            </CardTitle>
            <RiApps2Line className="size-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="font-heading text-2xl font-bold">{apps.length}</div>
            <p className="mt-1 text-xs text-muted-foreground">
              Registered OIDC clients
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-none border border-border bg-card shadow-none">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Total users
            </CardTitle>
            <RiUserLine className="size-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="font-heading text-2xl font-bold">
              {usersData.total || usersData.items.length}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Accounts in directory
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-none border border-border bg-card shadow-none">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Audit events
            </CardTitle>
            <RiFileList3Line className="size-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="font-heading text-2xl font-bold">
              {auditData.total || auditData.items.length}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Recorded security events
            </p>
          </CardContent>
        </Card>

        <Card className="rounded-none border border-border bg-card shadow-none">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              OIDC engine
            </CardTitle>
            <RiShieldCheckLine className="size-4 text-emerald-600 dark:text-emerald-400" />
          </CardHeader>
          <CardContent>
            <div className="font-heading text-2xl font-bold">Active</div>
            <p className="mt-1 text-xs text-muted-foreground">
              RFC 7662 / RFC 7009 compliant
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Tenant Essentials Panel */}
      <section className="rounded-none border border-border bg-card shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3">
          <div>
            <h2 className="font-heading text-sm font-semibold text-foreground">
              Tenant essentials
            </h2>
            <p className="text-xs text-muted-foreground">
              Directory properties, authentication mode, and core identity endpoints
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs">
            {(canApps || canOauth) && (
              <Link
                href="/oidc/discovery"
                className="font-medium text-primary hover:underline"
              >
                OIDC Discovery →
              </Link>
            )}
            {canManageApps && (
              <Link
                href="/settings/content"
                className="font-medium text-primary hover:underline"
              >
                Branding →
              </Link>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 divide-y divide-border md:grid-cols-2 md:divide-x md:divide-y-0">
          <dl className="divide-y divide-border text-xs">
            <div className="grid grid-cols-3 gap-2 px-5 py-3">
              <dt className="text-muted-foreground">Tenant / Organization</dt>
              <dd className="col-span-2 font-medium text-foreground">
                {tenantName}
              </dd>
            </div>
            <div className="grid grid-cols-3 gap-2 px-5 py-3">
              <dt className="text-muted-foreground">Platform Status</dt>
              <dd className="col-span-2 flex items-center gap-1.5 font-medium text-emerald-600 dark:text-emerald-400">
                <span className="inline-block size-2 rounded-none bg-emerald-500" />
                Connected &amp; Operational
              </dd>
            </div>
            <div className="grid grid-cols-3 gap-2 px-5 py-3">
              <dt className="text-muted-foreground">Console Brand</dt>
              <dd className="col-span-2 font-medium text-foreground">
                {appName}
              </dd>
            </div>
          </dl>

          <dl className="divide-y divide-border text-xs">
            <div className="grid grid-cols-3 gap-2 px-5 py-3">
              <dt className="text-muted-foreground">Auth Mode</dt>
              <dd className="col-span-2 font-medium text-foreground">
                OIDC + RBAC + OAuth 2.0{" "}
                <span className="font-mono text-[11px] text-muted-foreground">
                  ({branding.loginTemplate || "minimal"})
                </span>
              </dd>
            </div>
            <div className="grid grid-cols-3 gap-2 px-5 py-3">
              <dt className="text-muted-foreground">OIDC Engine Status</dt>
              <dd className="col-span-2 font-mono font-medium text-foreground">
                Active · RFC 7662 / 7009
              </dd>
            </div>
            <div className="grid grid-cols-3 gap-2 px-5 py-3">
              <dt className="text-muted-foreground">Quick Links</dt>
              <dd className="col-span-2 flex flex-wrap items-center gap-3">
                {(canApps || canOauth) && (
                  <Link
                    href="/oidc/discovery"
                    className="font-medium text-primary hover:underline"
                  >
                    OIDC Discovery
                  </Link>
                )}
                {canManageApps && (
                  <Link
                    href="/settings/content"
                    className="font-medium text-primary hover:underline"
                  >
                    Company Branding
                  </Link>
                )}
                {!canApps && !canOauth && !canManageApps && (
                  <span className="text-muted-foreground">—</span>
                )}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Common Identity Tasks + Recent Audit Activity */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="rounded-none border border-border bg-card shadow-none lg:col-span-7">
          <CardHeader className="border-b border-border pb-3">
            <CardTitle className="font-heading text-base font-semibold">
              Common identity tasks
            </CardTitle>
            <CardDescription className="text-xs">
              Direct shortcuts to directory, application, access control, and security blades
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-4">
            {commonIdentityTasks.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                No identity administration tasks assigned to your current role.
              </p>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {commonIdentityTasks.map((task) => (
                  <Link
                    key={task.href}
                    href={task.href}
                    className="group flex items-start gap-3 rounded-none border border-border bg-background p-3 text-xs transition-colors hover:border-primary/60 hover:bg-accent/50"
                  >
                    <div className="flex size-8 shrink-0 items-center justify-center rounded-none border border-primary/20 bg-primary/10 text-primary">
                      {task.icon}
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-foreground group-hover:text-primary">
                        {task.title}
                      </div>
                      <div className="mt-0.5 line-clamp-2 text-[11px] text-muted-foreground">
                        {task.description}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}

            {workspaceShortcuts.length > 0 && (
              <div className="border-t border-border pt-3">
                <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Workforce &amp; Platform
                </div>
                <div className="grid gap-2.5 sm:grid-cols-3">
                  {workspaceShortcuts.map((shortcut) => (
                    <Link
                      key={shortcut.href}
                      href={shortcut.href}
                      className="flex items-center gap-2.5 rounded-none border border-border px-3 py-2 text-xs transition-colors hover:border-primary/60 hover:bg-accent/50"
                    >
                      <span className="text-primary">{shortcut.icon}</span>
                      <div className="min-w-0">
                        <div className="truncate font-medium text-foreground">
                          {shortcut.title}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="rounded-none border border-border bg-card shadow-none lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between border-b border-border pb-3">
            <div>
              <CardTitle className="font-heading text-base font-semibold">
                Recent audit activity
              </CardTitle>
              <CardDescription className="text-xs">
                Latest security &amp; administration events
              </CardDescription>
            </div>
            {canAudit && (
              <Link
                href="/audit"
                className="text-xs font-medium text-primary hover:underline"
              >
                View all →
              </Link>
            )}
          </CardHeader>
          <CardContent className="pt-4">
            {auditData.items.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                No recent audit events recorded yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {auditData.items.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start justify-between gap-2 border-b border-border pb-2.5 text-xs last:border-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Badge
                          variant="secondary"
                          className="rounded-none px-1.5 py-0 font-mono text-[10px]"
                        >
                          {log.action}
                        </Badge>
                        <span className="truncate font-medium text-foreground">
                          {log.actorEmail || "System"}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
                        {log.entity || "platform"}
                      </div>
                    </div>
                    <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                      {new Date(log.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Portal Hub & Connected Apps */}
      <section className="rounded-none border border-border bg-card p-5 shadow-none">
        <PortalHubCards />
      </section>
    </div>
  )
}
