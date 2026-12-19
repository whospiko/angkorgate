"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { EntraPageHeader } from "@/components/entra-page-header"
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
import { buildUsersUrl, buildUserScopeItems } from "../lib/users-directory.helpers"
import type { User } from "../types/users.types"
import { CreateUserDialog } from "./create-user-dialog"
import { InviteUserDialog } from "./invite-user-dialog"
import { UsersTable } from "./users-table"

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

  useEffect(() => {
    setSelectedApp(initialAppFilter || "all")
  }, [initialAppFilter])

  const handleAppChange = (nextApp: string) => {
    setSelectedApp(nextApp)
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", buildUsersUrl(nextApp))
    }
  }

  const scopeItems = useMemo(() => buildUserScopeItems(apps, users), [apps, users])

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

  const unverifiedCount = useMemo(
    () => users.filter((u) => !u.isEmailVerified).length,
    [users]
  )

  const scopedAppCodes =
    selectedApp !== "all" && selectedApp !== "_global" ? [selectedApp] : []

  const rbacHref =
    selectedApp !== "all"
      ? `/rbac?tab=roles&app=${encodeURIComponent(selectedApp)}`
      : "/rbac"

  const meta = [
    { label: "Total Users", value: String(totalUsers), mono: true },
    { label: "Active", value: String(activeCount), mono: true },
    { label: "Global", value: String(globalUsersCount), mono: true },
    ...(unverifiedCount > 0
      ? [{ label: "Unverified", value: String(unverifiedCount), mono: true }]
      : []),
  ]

  return (
    <div className="flex flex-1 flex-col gap-5">
      <EntraPageHeader
        title="All users"
        subtitle="Manage directory accounts, app access policies, credentials, and assigned roles."
        icon={<RiGroupLine />}
        meta={meta}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <InviteUserDialog
              apps={apps}
              availableRoles={roles}
              defaultAppCodes={scopedAppCodes}
            />
            <CreateUserDialog
              apps={apps}
              availableRoles={roles}
              defaultAppCodes={scopedAppCodes}
            />
          </div>
        }
      />

      {/* Compact Target Application Scope Bar */}
      <div className="rounded-none border border-border/60 bg-card px-3.5 py-2.5 space-y-2">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mr-1">
              <RiAppsLine className="size-3.5 text-primary" />
              Target Application:
            </span>

            <button
              type="button"
              onClick={() => handleAppChange("all")}
              className={`px-2.5 py-1 rounded-none text-[11px] font-mono whitespace-nowrap transition-colors border cursor-pointer ${
                selectedApp === "all"
                  ? "bg-primary text-primary-foreground border-primary font-semibold"
                  : "bg-muted/40 text-muted-foreground border-border/50 hover:bg-muted hover:text-foreground"
              }`}
            >
              All Users ({users.length})
            </button>

            <button
              type="button"
              onClick={() => handleAppChange("_global")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-none text-[11px] font-mono whitespace-nowrap transition-colors border cursor-pointer ${
                selectedApp === "_global"
                  ? "bg-primary text-primary-foreground border-primary font-semibold"
                  : "bg-muted/40 text-muted-foreground border-border/50 hover:bg-muted hover:text-foreground"
              }`}
            >
              <RiGlobalLine className="size-3" />
              Global / Unassigned ({globalUsersCount})
            </button>

            {scopeItems.map((item) => {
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
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-none text-[11px] font-mono whitespace-nowrap transition-colors border cursor-pointer ${
                    isActive
                      ? "bg-primary text-primary-foreground border-primary font-semibold"
                      : "bg-muted/40 text-muted-foreground border-border/50 hover:bg-muted hover:text-foreground"
                  }`}
                >
                  {restricted && <RiLockLine className="size-3 opacity-80" />}
                  <span>{item.code}</span>
                  <span className="opacity-75">({item.userCount})</span>
                </button>
              )
            })}
          </div>

          {/* Direct Related Links */}
          <div className="flex flex-wrap items-center gap-3 shrink-0 font-mono text-[11px]">
            <Link
              href={rbacHref}
              className="inline-flex items-center gap-1 text-primary hover:underline"
            >
              <RiShieldUserLine className="size-3" />
              Roles &amp; admins
              <RiExternalLinkLine className="size-3" />
            </Link>
            {selectedApp !== "all" && selectedApp !== "_global" ? (
              <Link
                href={`/apps/${encodeURIComponent(selectedApp)}?tab=users`}
                className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground hover:underline"
              >
                App Settings &amp; Users
                <RiExternalLinkLine className="size-3" />
              </Link>
            ) : (
              isPlatformAdmin && (
                <Link
                  href="/oauth-providers"
                  className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground hover:underline"
                >
                  OAuth providers
                  <RiExternalLinkLine className="size-3" />
                </Link>
              )
            )}
          </div>
        </div>

        {/* Single-Line Access Policy Hint */}
        <div className="flex flex-wrap items-center gap-2 border-t border-border/40 pt-2 font-mono text-[11px] text-muted-foreground">
          <RiInformationLine className="size-3.5 text-primary shrink-0" />
          {selectedApp === "all" ? (
            <span>
              Directory accounts can sign into <strong className="text-foreground">Open</strong> apps
              automatically; <strong className="text-foreground">Assigned Only</strong> apps require
              explicit enrollment.
            </span>
          ) : selectedApp === "_global" ? (
            <span>
              <strong className="text-foreground">Global / Unassigned</strong> accounts can access
              Open apps, but cannot sign into <strong className="text-foreground">Assigned Only</strong>{" "}
              apps unless explicitly assigned.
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
                  <span>·</span>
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
                </>
              )}
            </span>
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
