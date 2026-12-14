import Link from "next/link"
import { PortalHubCards } from "@/components/portal-hub-cards"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  RiServerLine,
  RiKey2Line,
  RiUserLine,
  RiFileList3Line,
  RiArrowRightLine,
  RiShieldCheckLine,
  RiBriefcase4Line,
  RiCalendarCheckLine,
  RiUserAddLine,
} from "@remixicon/react"
import { getCurrentUserPermissions } from "@/features/auth"
import { getEmployees, getLeaveRequests } from "@/features/employees"
import { getApps } from "@/features/apps"
import { getUsers } from "@/features/users"
import { getAuditLogs } from "@/features/audit"

export const metadata = {
  title: "Console Overview | AngkorGate",
}

export default async function DashboardPage() {
  const userPermissions = await getCurrentUserPermissions()
  const canApps = userPermissions.includes("app:read")
  const canManageApps = userPermissions.includes("app:write")
  const canUsers = userPermissions.includes("user:read")
  const canAudit = userPermissions.includes("audit:read")
  const canHr = userPermissions.includes("employee:read")
  const canApiKeys = userPermissions.includes("apikey:read")

  const [apps, usersData, auditData, employeesData, pendingLeaves] = await Promise.all([
    canApps ? getApps().catch(() => []) : Promise.resolve([]),
    canUsers ? getUsers({ limit: 5 }).catch(() => ({ items: [], total: 0 })) : Promise.resolve({ items: [], total: 0 }),
    canAudit ? getAuditLogs({ limit: 5 }).catch(() => ({ items: [], total: 0 })) : Promise.resolve({ items: [], total: 0 }),
    canHr ? getEmployees({ limit: 1 }).catch(() => ({ items: [], total: 0 })) : Promise.resolve({ items: [], total: 0 }),
    canHr ? getLeaveRequests({ status: "PENDING" }).catch(() => []) : Promise.resolve([]),
  ])

  return (
    <div className="flex flex-1 flex-col gap-6">
      {/* Page Header */}
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
            AngkorGate Admin Center
          </h1>
          <p className="text-xs text-muted-foreground">
            Unified gateway for HR &amp; Workforce, Identity &amp; Access, Developer APIs, and Operations
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-xs gap-1.5 font-sans">
            <span className="size-2 rounded-full bg-emerald-500 inline-block" />
            API Core: Connected
          </Badge>
          {canManageApps && (
            <Button size="sm" render={<Link href="/apps" />}>
              Manage Apps <RiArrowRightLine className="ml-1 size-4" />
            </Button>
          )}
        </div>
      </div>

      {/* Microsoft Admin Center Portal Hub */}
      <PortalHubCards />

      {/* Metrics Grid */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="border border-border/50">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Client Apps
            </CardTitle>
            <RiKey2Line className="size-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="font-heading text-2xl font-bold">{apps.length}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Registered OIDC clients
            </p>
          </CardContent>
        </Card>

        <Card className="border border-border/50">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Total Users
            </CardTitle>
            <RiUserLine className="size-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="font-heading text-2xl font-bold">{usersData.total || usersData.items.length}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Accounts in database
            </p>
          </CardContent>
        </Card>

        <Card className="border border-border/50">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Audit Logs
            </CardTitle>
            <RiFileList3Line className="size-4 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="font-heading text-2xl font-bold">{auditData.total || auditData.items.length}</div>
            <p className="text-xs text-muted-foreground mt-1">
              Recorded audit events
            </p>
          </CardContent>
        </Card>

        <Card className="border border-border/50">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              OIDC Engine
            </CardTitle>
            <RiShieldCheckLine className="size-4 text-emerald-600 dark:text-emerald-400" />
          </CardHeader>
          <CardContent>
            <div className="font-heading text-2xl font-bold">Active</div>
            <p className="text-xs text-muted-foreground mt-1">
              RFC 7662 / RFC 7009 compliant
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Quick Actions & Recent Activity (Microsoft Admin Center style) */}
      <div className="grid gap-6 md:grid-cols-7">
        <Card className="md:col-span-4 border border-border/50">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="font-heading text-base font-semibold">
                Quick Actions &amp; Workforce Tasks
              </CardTitle>
              <CardDescription className="text-xs">
                Common daily actions for HR, Identity, and API administration
              </CardDescription>
            </div>
            <Badge variant="outline" className="text-xs font-mono">
              {employeesData.total ?? employeesData.items.length} Staff
            </Badge>
          </CardHeader>
          <CardContent className="space-y-4">
            {pendingLeaves.length > 0 && (
              <Link
                href="/employees?tab=leaves"
                className="flex items-center justify-between rounded-none border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs transition-colors hover:bg-amber-500/15"
              >
                <div className="flex items-center gap-2.5">
                  <RiCalendarCheckLine className="size-4 text-amber-600" />
                  <span>
                    <strong className="font-semibold">{pendingLeaves.length} pending leave request(s)</strong>{" "}
                    awaiting HR review
                  </span>
                </div>
                <span className="font-medium text-amber-700 dark:text-amber-400">
                  Review →
                </span>
              </Link>
            )}

            <div className="grid gap-2.5 sm:grid-cols-2">
              {canHr && (
                <Link
                  href="/employees"
                  className="flex items-center gap-3 rounded-none border p-3 text-xs transition-colors hover:bg-accent"
                >
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-none bg-emerald-500/10 text-emerald-600">
                    <RiBriefcase4Line className="size-4" />
                  </div>
                  <div>
                    <div className="font-semibold">Manage Staff &amp; Doctors</div>
                    <div className="text-[11px] text-muted-foreground">Add employees &amp; assign job titles</div>
                  </div>
                </Link>
              )}

              {canUsers && (
                <Link
                  href="/users"
                  className="flex items-center gap-3 rounded-none border p-3 text-xs transition-colors hover:bg-accent"
                >
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-none bg-blue-500/10 text-blue-600">
                    <RiUserAddLine className="size-4" />
                  </div>
                  <div>
                    <div className="font-semibold">Manage User Accounts</div>
                    <div className="text-[11px] text-muted-foreground">Create logins &amp; assign RBAC roles</div>
                  </div>
                </Link>
              )}

              {canApiKeys && (
                <Link
                  href="/api-keys"
                  className="flex items-center gap-3 rounded-none border p-3 text-xs transition-colors hover:bg-accent"
                >
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-none bg-violet-500/10 text-violet-600">
                    <RiKey2Line className="size-4" />
                  </div>
                  <div>
                    <div className="font-semibold">API Keys &amp; Integrations</div>
                    <div className="text-[11px] text-muted-foreground">Generate keys for Dental Clinic</div>
                  </div>
                </Link>
              )}

              {canApps && (
                <Link
                  href="/system/health"
                  className="flex items-center gap-3 rounded-none border p-3 text-xs transition-colors hover:bg-accent"
                >
                  <div className="flex size-8 shrink-0 items-center justify-center rounded-none bg-muted text-muted-foreground">
                    <RiServerLine className="size-4" />
                  </div>
                  <div>
                    <div className="font-semibold">System Health &amp; Cache</div>
                    <div className="text-[11px] text-muted-foreground">Core API &amp; Redis/Memory status</div>
                  </div>
                </Link>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="md:col-span-3 border border-border/50">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="font-heading text-base font-semibold">
                Recent Activity
              </CardTitle>
              <CardDescription className="text-xs">
                Latest security &amp; administration events
              </CardDescription>
            </div>
            <Link href="/audit" className="text-xs font-medium text-primary hover:underline">
              View all →
            </Link>
          </CardHeader>
          <CardContent>
            {auditData.items.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                No recent audit events recorded yet.
              </p>
            ) : (
              <div className="space-y-2.5">
                {auditData.items.map((log) => (
                  <div
                    key={log.id}
                    className="flex items-start justify-between gap-2 border-b border-border/40 pb-2 text-xs last:border-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <Badge variant="secondary" className="px-1.5 py-0 font-mono text-[10px]">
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
    </div>
  )
}
