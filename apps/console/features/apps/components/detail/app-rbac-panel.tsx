"use client"

import { useMemo, useState } from "react"
import { Badge } from "@/components/ui/badge"
import {
  RiAppsLine,
  RiInformationLine,
  RiKey2Line,
  RiShieldUserLine,
} from "@remixicon/react"
import type { AppSetting } from "../../types/apps.types"
import type { Permission, Role } from "@/features/rbac/types/rbac.types"
import type { User } from "@/features/users/types/users.types"
import { RolesTable } from "@/features/rbac/components/roles-table"
import { PermissionsTable } from "@/features/rbac/components/permissions-table"
import { CreateRoleDialog } from "@/features/rbac/components/create-role-dialog"
import { CreatePermissionDialog } from "@/features/rbac/components/create-permission-dialog"
import { UserOverridesDialog } from "@/features/rbac/components/user-overrides-dialog"
import { RbacJsonDialog } from "@/features/rbac/components/rbac-json-dialog"

interface AppRbacPanelProps {
  app: AppSetting
  roles: Role[]
  permissions: Permission[]
  assignedUsers?: Array<{
    id: string
    email: string | null
    phone?: string | null
    fullName?: string | null
    isActive: boolean
    roles?: string[]
  }>
}

export function AppRbacPanel({
  app,
  roles,
  permissions,
  assignedUsers = [],
}: AppRbacPanelProps) {
  const [subTab, setSubTab] = useState<"roles" | "permissions">("roles")

  const appRolesCount = useMemo(
    () => roles.filter((r) => r.appCode === app.appCode).length,
    [roles, app.appCode]
  )

  const appPermsCount = useMemo(
    () => permissions.filter((p) => p.appCode === app.appCode).length,
    [permissions, app.appCode]
  )

  const overrideUsers = useMemo<User[]>(
    () =>
      assignedUsers.map((u) => ({
        id: u.id,
        email: u.email,
        phone: u.phone ?? null,
        fullName: u.fullName ?? null,
        isActive: u.isActive,
        isEmailVerified: true,
        isPhoneVerified: false,
        mustChangePassword: false,
        roles: u.roles ?? [],
        createdAt: "",
        updatedAt: "",
      })),
    [assignedUsers]
  )

  const appPermissions = useMemo(
    () => permissions.filter((p) => p.appCode === app.appCode),
    [permissions, app.appCode]
  )

  const isCentralized = app.rbacMode === "CENTRALIZED"

  return (
    <div className="space-y-4">
      {/* Compact Scoped RBAC Toolbar */}
      <div className="rounded-none border border-border/60 bg-card px-4 py-3 space-y-2.5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Sub-tab switch: Roles | Permissions */}
          <div
            role="tablist"
            aria-label={`${app.appCode} RBAC sections`}
            className="inline-flex w-fit items-center border border-border/60 bg-muted/30 p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subTab === "roles"}
              onClick={() => setSubTab("roles")}
              className={`inline-flex min-h-8 items-center gap-2 rounded-none px-3.5 py-1 font-mono text-xs transition-colors cursor-pointer ${
                subTab === "roles"
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <RiShieldUserLine className="size-3.5" />
              <span>Roles</span>
              <span className="opacity-80">({appRolesCount})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === "permissions"}
              onClick={() => setSubTab("permissions")}
              className={`inline-flex min-h-8 items-center gap-2 rounded-none px-3.5 py-1 font-mono text-xs transition-colors cursor-pointer ${
                subTab === "permissions"
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <RiKey2Line className="size-3.5" />
              <span>Permissions</span>
              <span className="opacity-80">({appPermsCount})</span>
            </button>
          </div>

          {/* App-Scoped Quick Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <UserOverridesDialog
              allPermissions={appPermissions.length > 0 ? appPermissions : permissions}
              users={overrideUsers}
            />
            <RbacJsonDialog
              roles={roles}
              permissions={permissions}
              apps={[app]}
              selectedApp={app.appCode}
            />
            {subTab === "roles" ? (
              <CreateRoleDialog
                permissions={permissions}
                apps={[app]}
                roles={roles}
                defaultAppCode={app.appCode}
              />
            ) : (
              <CreatePermissionDialog
                apps={[app]}
                defaultAppCode={app.appCode}
                existingPermissions={permissions}
                roles={roles}
              />
            )}
          </div>
        </div>

        {/* Policy Context Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/40 pt-2.5 font-mono text-[11px] text-muted-foreground">
          <div className="flex flex-wrap items-center gap-2">
            <RiInformationLine className="size-3.5 shrink-0 text-primary" />
            <span>
              Managing roles &amp; permissions strictly for{" "}
              <strong className="text-foreground">{app.name || app.appCode}</strong> (
              <code className="text-foreground">{app.appCode}</code>).
            </span>
            <Badge
              variant="outline"
              className={`rounded-none font-mono text-[10px] ${
                isCentralized
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
              }`}
            >
              {isCentralized ? "Centralized RBAC" : "App-Local Mapping"}
            </Badge>
          </div>

          <Badge
            variant="outline"
            className="inline-flex items-center gap-1.5 rounded-none border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[11px] text-primary"
          >
            <RiAppsLine className="size-3" />
            {app.appCode} ({appRolesCount}R · {appPermsCount}P)
          </Badge>
        </div>
      </div>

      {/* App-Scoped Catalog Table (no navigation away from app) */}
      {subTab === "roles" ? (
        <RolesTable
          roles={roles}
          permissions={permissions}
          apps={[app]}
          selectedApp={app.appCode}
          lockedAppScope
          onSelectedAppChange={() => {}}
        />
      ) : (
        <PermissionsTable
          permissions={permissions}
          roles={roles}
          apps={[app]}
          selectedApp={app.appCode}
          lockedAppScope
          onSelectedAppChange={() => {}}
        />
      )}
    </div>
  )
}
