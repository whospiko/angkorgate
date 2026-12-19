"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { EntraPageHeader } from "@/components/entra-page-header"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  RiAppsLine,
  RiExternalLinkLine,
  RiGlobalLine,
  RiGroupLine,
  RiInformationLine,
  RiLockLine,
  RiShieldUserLine,
} from "@remixicon/react"
import type { AppSetting } from "@/features/apps/types/apps.types"
import type { Role } from "@/features/rbac/types/rbac.types"
import { useTenantContext } from "@/features/tenants"
import type { User } from "../types/users.types"
import { UsersTable } from "./users-table"
import { CreateUserDialog } from "./create-user-dialog"
import { InviteUserDialog } from "./invite-user-dialog"

interface UsersDirectoryViewProps {
  users: User[]
  totalUsers: number
  apps?: AppSetting[]
  roles?: Role[]
  initialAppFilter?: string
}

export function UsersDirectoryView({
  users,
  totalUsers,
  apps = [],
  roles = [],
  initialAppFilter = "all",
}: UsersDirectoryViewProps) {
  const { isPlatformAdmin } = useTenantContext()
  const [selectedApp, setSelectedApp] = useState<string>(initialAppFilter || "all")

  const syncUrlParams = (nextApp: string) => {
    if (typeof window === "undefined") return
    const params = new URLSearchParams()
    if (nextApp && nextApp !== "all") {
      params.set("app", nextApp)
    }
    const query = params.toString()
    const nextUrl = query ? `/users?${query}` : "/users"
    window.history.replaceState(null, "", nextUrl)
  }

  const handleAppChange = (nextApp: string) => {
    setSelectedApp(nextApp)
    syncUrlParams(nextApp)
  }

  const scopeItems = useMemo(() => {
    const appMap = new Map<string, AppSetting>()
    for (const app of apps) {
      appMap.set(app.appCode, app)
    }

    const extraCodes = new Set<string>()
    for (const u of users) {
      for (const code of u.appCodes || []) {
        if (code && !appMap.has(code)) {
          extraCodes.add(code)
        }
      }
    }

    return [
      ...apps.map((a) => ({ code: a.appCode, label: a.name, setting: a })),
      ...Array.from(extraCodes)
        .sort()
        .map((code) => ({ code, label: code, setting: undefined })),
    ]
  }, [apps, users])

  const activeAppSetting = useMemo(
    () => apps.find((a) => a.appCode === selectedApp),
    [apps, selectedApp]
  )

  const globalUsersCount = useMemo(
    () => users.filter((u) => !u.appCodes || u.appCodes.length === 0).length,
    [users]
  )

  const activeCount = useMemo(
    () => users.filter((u) => u.isActive).length,
    [users]
  )

  const scopedAppCodes =
    selectedApp !== "all" && selectedApp !== "_global" ? [selectedApp] : []

  const rbacHref =
    selectedApp !== "all"
      ? `/rbac?tab=roles&app=${encodeURIComponent(selectedApp)}`
      : "/rbac"

  return (
    <div className="flex flex-1 flex-col gap-6">
      <EntraPageHeader
        title="All users"
        subtitle="Manage directory identities, per-application access assignments, credentials, and roles."
        icon={<RiGroupLine />}
        meta={[
          {
            label: "Total Users",
            value: String(totalUsers),
            mono: true,
          },
          {
            label: "Active (loaded)",
            value: String(activeCount),
            mono: true,
          },
        ]}
        actions={
          <>
            <InviteUserDialog apps={apps} availableRoles={roles} defaultAppCodes={scopedAppCodes} />
            <CreateUserDialog apps={apps} availableRoles={roles} defaultAppCodes={scopedAppCodes} />
          </>
        }
        commandBar={
          <>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 rounded-none text-xs"
              render={<Link href={rbacHref} />}
            >
              <RiShieldUserLine className="mr-1.5 size-3.5" />
              Roles &amp; admins
            </Button>
            {isPlatformAdmin && (
              <Button
                variant="ghost"
                size="sm"
                className="h-7 rounded-none text-xs"
                render={<Link href="/oauth-providers" />}
              >
                <RiGlobalLine className="mr-1.5 size-3.5" />
                OAuth providers
              </Button>
            )}
          </>
        }
      />

      {/* Application Scope Filter Bar */}
      <div className="rounded-none border border-border/60 bg-card p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mr-1">
            <RiAppsLine className="size-3.5 text-primary" />
            Target Application:
          </span>

          <button
            type="button"
            onClick={() => handleAppChange("all")}
            className={`px-2.5 py-1 rounded-none text-[11px] font-mono whitespace-nowrap transition-colors border ${
              selectedApp === "all"
                ? "bg-primary text-primary-foreground border-primary font-semibold"
                : "bg-muted/50 text-muted-foreground border-border/50 hover:bg-muted hover:text-foreground"
            }`}
          >
            All Users ({users.length})
          </button>

          <button
            type="button"
            onClick={() => handleAppChange("_global")}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-none text-[11px] font-mono whitespace-nowrap transition-colors border ${
              selectedApp === "_global"
                ? "bg-primary text-primary-foreground border-primary font-semibold"
                : "bg-muted/50 text-muted-foreground border-border/50 hover:bg-muted hover:text-foreground"
            }`}
          >
            <RiGlobalLine className="size-3" />
            Global / Unassigned ({globalUsersCount})
          </button>

          {scopeItems.map((item) => {
            const count = users.filter((u) => u.appCodes?.includes(item.code)).length
            const isActive = selectedApp === item.code
            const restricted = Boolean(item.setting?.requireAppAssignment)
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => handleAppChange(item.code)}
                title={`${item.label} (${item.code}) — ${
                  restricted ? "Assigned Only" : "All Active Users"
                }`}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-none text-[11px] font-mono whitespace-nowrap transition-colors border ${
                  isActive
                    ? "bg-primary text-primary-foreground border-primary font-semibold"
                    : "bg-muted/50 text-muted-foreground border-border/50 hover:bg-muted hover:text-foreground"
                }`}
              >
                {restricted && <RiLockLine className="size-3 opacity-80" />}
                <span>{item.code}</span>
                <span className="opacity-75">({count})</span>
              </button>
            )
          })}
        </div>

        {/* Contextual Scope Explanation */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-border/40 text-xs">
          <div className="flex items-start gap-2 text-muted-foreground font-mono text-[11px] leading-relaxed">
            <RiInformationLine className="size-3.5 text-primary shrink-0 mt-0.5" />
            {selectedApp === "all" ? (
              <span>
                Showing both <strong className="text-foreground">Global / Unassigned</strong>{" "}
                directory accounts and <strong className="text-foreground">app-assigned</strong>{" "}
                users. Select <strong className="text-foreground">Global / Unassigned</strong> or an
                application above to narrow access scope.
              </span>
            ) : selectedApp === "_global" ? (
              <span>
                <strong className="text-foreground">Global / Unassigned</strong>: Directory
                accounts with no explicit app assignment (including default AngkorGate Console
                accounts). They can sign into open apps (<em>All Active Users</em>), but cannot
                access <em>Assigned Only</em> apps unless explicitly assigned.
              </span>
            ) : (
              <span className="flex flex-wrap items-center gap-1.5">
                <span>
                  Scoped to{" "}
                  <strong className="text-foreground">
                    {activeAppSetting?.name || selectedApp}
                  </strong>{" "}
                  (<code className="text-foreground">{selectedApp}</code>)
                </span>
                {activeAppSetting && (
                  <>
                    <span>— Access Policy:</span>
                    <Badge
                      variant="outline"
                      className={`font-mono text-[10px] ${
                        activeAppSetting.requireAppAssignment
                          ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                          : "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      }`}
                    >
                      {activeAppSetting.requireAppAssignment
                        ? "Assigned Only"
                        : "All Active Users (Open)"}
                    </Badge>
                    {!activeAppSetting.requireAppAssignment && (
                      <span>
                        (only explicitly assigned users are listed here; any active directory user
                        can still sign in).
                      </span>
                    )}
                  </>
                )}
              </span>
            )}
          </div>

          {selectedApp !== "all" && selectedApp !== "_global" && (
            <div className="flex items-center gap-3 shrink-0 font-mono text-[11px]">
              <Link
                href={`/apps/${encodeURIComponent(selectedApp)}?tab=users`}
                className="inline-flex items-center gap-1 text-primary hover:underline"
              >
                Manage App Users
                <RiExternalLinkLine className="size-3" />
              </Link>
              <Link
                href={`/rbac?tab=roles&app=${encodeURIComponent(selectedApp)}`}
                className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground hover:underline"
              >
                App Roles
              </Link>
            </div>
          )}
        </div>
      </div>

      <UsersTable
        users={users}
        apps={apps}
        selectedApp={selectedApp}
        onSelectedAppChange={handleAppChange}
      />
    </div>
  )
}
