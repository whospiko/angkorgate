"use client"

import Link from "next/link"
import { useEffect, useMemo, useState } from "react"
import { EntraPageHeader } from "@/components/entra-page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  RiAppsLine,
  RiExternalLinkLine,
  RiGlobalLine,
  RiGroupLine,
  RiInformationLine,
  RiKey2Line,
  RiShieldUserLine,
} from "@remixicon/react"
import type { Role, Permission } from "../types/rbac.types"
import type { User } from "@/features/users/types/users.types"
import type { AppSetting } from "@/features/apps/types/apps.types"
import {
  buildRbacScopeItems,
  buildRbacUrl,
  resolveRbacTab,
  type RbacTab,
} from "../lib/rbac-view.helpers"
import { RolesTable } from "./roles-table"
import { PermissionsTable } from "./permissions-table"
import { CreateRoleDialog } from "./create-role-dialog"
import { CreatePermissionDialog } from "./create-permission-dialog"
import { UserOverridesDialog } from "./user-overrides-dialog"
import { RbacJsonDialog } from "./rbac-json-dialog"

interface RbacTabsViewProps {
  roles: Role[]
  permissions: Permission[]
  users?: User[]
  totalUsers?: number
  apps?: AppSetting[]
  defaultTab?: "roles" | "permissions"
  initialAppFilter?: string
}

export function RbacTabsView({
  roles,
  permissions,
  users = [],
  totalUsers,
  apps = [],
  defaultTab = "roles",
  initialAppFilter = "all",
}: RbacTabsViewProps) {
  const [activeTab, setActiveTab] = useState<RbacTab>(() => resolveRbacTab(defaultTab))
  const [selectedApp, setSelectedApp] = useState<string>(initialAppFilter || "all")

  useEffect(() => {
    setActiveTab(resolveRbacTab(defaultTab))
  }, [defaultTab])

  useEffect(() => {
    setSelectedApp(initialAppFilter || "all")
  }, [initialAppFilter])

  const syncUrlParams = (nextTab: RbacTab, nextApp: string) => {
    if (typeof window === "undefined") return
    window.history.replaceState(null, "", buildRbacUrl(nextTab, nextApp))
  }

  const handleTabChange = (nextTab: RbacTab) => {
    setActiveTab(nextTab)
    syncUrlParams(nextTab, selectedApp)
  }

  const handleAppChange = (nextApp: string) => {
    setSelectedApp(nextApp)
    syncUrlParams(activeTab, nextApp)
  }

  const scopeItems = useMemo(
    () => buildRbacScopeItems(apps, roles, permissions),
    [apps, roles, permissions]
  )

  const activeAppSetting = useMemo(
    () => apps.find((a) => a.appCode === selectedApp),
    [apps, selectedApp]
  )

  const globalRolesCount = useMemo(
    () => roles.filter((r) => !r.appCode).length,
    [roles]
  )

  const globalPermsCount = useMemo(
    () => permissions.filter((p) => !p.appCode).length,
    [permissions]
  )

  const scopedRolesCount = useMemo(() => {
    if (selectedApp === "all") return roles.length
    if (selectedApp === "_global") return globalRolesCount
    return roles.filter((r) => r.appCode === selectedApp).length
  }, [roles, selectedApp, globalRolesCount])

  const scopedPermsCount = useMemo(() => {
    if (selectedApp === "all") return permissions.length
    if (selectedApp === "_global") return globalPermsCount
    return permissions.filter((p) => p.appCode === selectedApp).length
  }, [permissions, selectedApp, globalPermsCount])

  const scopedAppCode =
    selectedApp !== "all" && selectedApp !== "_global" ? selectedApp : ""

  const usersHref =
    selectedApp !== "all"
      ? `/users?app=${encodeURIComponent(selectedApp)}`
      : "/users"

  const resolvedUserCount = totalUsers ?? users.length

  return (
    <div className="flex flex-1 flex-col gap-5">
      {/* Single Unified Header */}
      <EntraPageHeader
        title="Roles & Permissions"
        subtitle="Configure role definitions, granular permission catalogs, and per-user overrides by scope."
        icon={<RiShieldUserLine />}
        meta={[
          { label: "Roles", value: String(roles.length), mono: true },
          { label: "Permissions", value: String(permissions.length), mono: true },
          { label: "Users", value: String(resolvedUserCount), mono: true },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <UserOverridesDialog allPermissions={permissions} users={users} />
            <RbacJsonDialog
              roles={roles}
              permissions={permissions}
              apps={apps}
              selectedApp={selectedApp}
            />
            {activeTab === "roles" ? (
              <CreateRoleDialog
                permissions={permissions}
                apps={apps}
                defaultAppCode={scopedAppCode}
              />
            ) : (
              <CreatePermissionDialog
                apps={apps}
                defaultAppCode={scopedAppCode}
              />
            )}
          </div>
        }
      />

      {/* Mobile / Tablet Compact Controls (<lg) */}
      <div className="flex flex-col gap-2.5 lg:hidden">
        <div
          role="tablist"
          aria-label="RBAC views"
          className="flex flex-wrap items-center gap-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "roles"}
            onClick={() => handleTabChange("roles")}
            className={`inline-flex items-center gap-1.5 rounded-none border px-3 py-1.5 font-mono text-xs transition-colors cursor-pointer ${
              activeTab === "roles"
                ? "border-primary/50 bg-primary/10 font-semibold text-foreground"
                : "border-border/50 bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            <RiShieldUserLine className="size-3.5" />
            Roles ({scopedRolesCount})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "permissions"}
            onClick={() => handleTabChange("permissions")}
            className={`inline-flex items-center gap-1.5 rounded-none border px-3 py-1.5 font-mono text-xs transition-colors cursor-pointer ${
              activeTab === "permissions"
                ? "border-primary/50 bg-primary/10 font-semibold text-foreground"
                : "border-border/50 bg-card text-muted-foreground hover:text-foreground"
            }`}
          >
            <RiKey2Line className="size-3.5" />
            Permissions ({scopedPermsCount})
          </button>
        </div>

        <select
          aria-label="Filter RBAC scope"
          value={selectedApp}
          onChange={(e) => handleAppChange(e.target.value)}
          className="h-9 w-full rounded-none border border-input bg-card px-2.5 font-mono text-xs text-foreground outline-none"
        >
          <option value="all">All Scopes ({roles.length}R · {permissions.length}P)</option>
          <option value="_global">
            Platform Global ({globalRolesCount}R · {globalPermsCount}P)
          </option>
          {scopeItems.map((item) => (
            <option key={item.code} value={item.code}>
              {item.code} ({item.roleCount}R · {item.permissionCount}P)
            </option>
          ))}
        </select>
      </div>

      {/* Desktop Entra Left Navigation Rail + Right Workspace */}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <aside
          aria-label="RBAC navigation and scopes"
          className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col gap-5"
        >
          {/* Views */}
          <div className="space-y-1.5">
            <div className="px-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
              Catalog Views
            </div>
            <button
              type="button"
              onClick={() => handleTabChange("roles")}
              className={`group flex w-full items-center justify-between gap-2 rounded-none border px-3 py-2 text-left transition-colors cursor-pointer ${
                activeTab === "roles"
                  ? "border-primary/50 bg-primary/10 text-foreground"
                  : "border-transparent text-muted-foreground hover:border-border/50 hover:bg-muted/40 hover:text-foreground"
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <RiShieldUserLine
                  className={`size-4 shrink-0 ${
                    activeTab === "roles" ? "text-primary" : "text-muted-foreground"
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-medium leading-tight">Roles</div>
                  <div className="truncate font-mono text-[10px] text-muted-foreground">
                    Bundled access sets
                  </div>
                </div>
              </div>
              <Badge variant="secondary" className="font-mono text-[10px] px-1.5 py-0 h-5">
                {scopedRolesCount}
              </Badge>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange("permissions")}
              className={`group flex w-full items-center justify-between gap-2 rounded-none border px-3 py-2 text-left transition-colors cursor-pointer ${
                activeTab === "permissions"
                  ? "border-primary/50 bg-primary/10 text-foreground"
                  : "border-transparent text-muted-foreground hover:border-border/50 hover:bg-muted/40 hover:text-foreground"
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <RiKey2Line
                  className={`size-4 shrink-0 ${
                    activeTab === "permissions" ? "text-primary" : "text-muted-foreground"
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-medium leading-tight">Permissions</div>
                  <div className="truncate font-mono text-[10px] text-muted-foreground">
                    Resource:action keys
                  </div>
                </div>
              </div>
              <Badge variant="secondary" className="font-mono text-[10px] px-1.5 py-0 h-5">
                {scopedPermsCount}
              </Badge>
            </button>
          </div>

          {/* Scope Filter List */}
          <div className="space-y-1.5">
            <div className="px-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
              Target Scope
            </div>

            <button
              type="button"
              onClick={() => handleAppChange("all")}
              className={`flex w-full items-center justify-between gap-2 rounded-none border px-3 py-1.5 text-left font-mono text-xs transition-colors cursor-pointer ${
                selectedApp === "all"
                  ? "border-primary/50 bg-primary/10 font-medium text-foreground"
                  : "border-transparent text-muted-foreground hover:border-border/50 hover:bg-muted/40 hover:text-foreground"
              }`}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <RiAppsLine className="size-3.5 shrink-0 text-primary" />
                <span className="truncate">All Scopes</span>
              </span>
              <span className="text-[10px] text-muted-foreground shrink-0">
                {roles.length}R · {permissions.length}P
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleAppChange("_global")}
              className={`flex w-full items-center justify-between gap-2 rounded-none border px-3 py-1.5 text-left font-mono text-xs transition-colors cursor-pointer ${
                selectedApp === "_global"
                  ? "border-primary/50 bg-primary/10 font-medium text-foreground"
                  : "border-transparent text-muted-foreground hover:border-border/50 hover:bg-muted/40 hover:text-foreground"
              }`}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <RiGlobalLine className="size-3.5 shrink-0" />
                <span className="truncate">Platform Global</span>
              </span>
              <span className="text-[10px] text-muted-foreground shrink-0">
                {globalRolesCount}R · {globalPermsCount}P
              </span>
            </button>

            {scopeItems.map((item) => {
              const isSelected = selectedApp === item.code
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => handleAppChange(item.code)}
                  title={`${item.label} (${item.code})`}
                  className={`flex w-full items-center justify-between gap-2 rounded-none border px-3 py-1.5 text-left font-mono text-xs transition-colors cursor-pointer ${
                    isSelected
                      ? "border-primary/50 bg-primary/10 font-medium text-foreground"
                      : "border-transparent text-muted-foreground hover:border-border/50 hover:bg-muted/40 hover:text-foreground"
                  }`}
                >
                  <span className="truncate">{item.code}</span>
                  <span className="text-[10px] text-muted-foreground shrink-0">
                    {item.roleCount}R · {item.permissionCount}P
                  </span>
                </button>
              )
            })}
          </div>

          {/* Contextual Guide Card */}
          <div className="rounded-none border border-border/50 bg-card p-3 space-y-2.5">
            <div className="flex items-center gap-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              <RiInformationLine className="size-3.5 text-primary shrink-0" />
              <span>Scope Policy</span>
            </div>

            {selectedApp === "all" ? (
              <p className="font-mono text-[11px] leading-relaxed text-muted-foreground">
                Showing <strong className="text-foreground">Platform Global</strong> defaults and{" "}
                <strong className="text-foreground">App-Specific</strong> roles. Pick an app above
                to isolate its policies.
              </p>
            ) : selectedApp === "_global" ? (
              <p className="font-mono text-[11px] leading-relaxed text-muted-foreground">
                Built-in directory roles (<code className="text-foreground">ADMIN</code>,{" "}
                <code className="text-foreground">HR</code>, etc.) governing Console and shared
                identities.
              </p>
            ) : (
              <div className="space-y-2">
                <div className="font-mono text-xs font-medium text-foreground truncate">
                  {activeAppSetting?.name || selectedApp}
                </div>
                {activeAppSetting && (
                  <Badge
                    variant="outline"
                    className={`font-mono text-[10px] ${
                      activeAppSetting.rbacMode === "CENTRALIZED"
                        ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                    }`}
                  >
                    {activeAppSetting.rbacMode === "CENTRALIZED"
                      ? "Centralized RBAC"
                      : "App-Local Mapping"}
                  </Badge>
                )}
                <p className="font-mono text-[11px] leading-relaxed text-muted-foreground">
                  {activeAppSetting?.rbacMode === "CENTRALIZED"
                    ? "Permissions are managed centrally and included directly in OIDC tokens."
                    : "Coarse roles are emitted in tokens; fine-grained checks live inside the client app."}
                </p>
              </div>
            )}

            <div className="flex flex-col gap-1.5 border-t border-border/40 pt-2 font-mono text-[11px]">
              <Button
                variant="outline"
                size="sm"
                className="h-7 w-full justify-start font-mono text-[11px]"
                render={<Link href={usersHref} />}
              >
                <RiGroupLine className="mr-1.5 size-3.5" />
                Manage Users
              </Button>
              {selectedApp !== "all" && selectedApp !== "_global" && activeAppSetting && (
                <Link
                  href={`/apps/${encodeURIComponent(selectedApp)}`}
                  className="inline-flex items-center gap-1 px-1 text-primary hover:underline"
                >
                  Open {selectedApp} settings
                  <RiExternalLinkLine className="size-3" />
                </Link>
              )}
            </div>
          </div>
        </aside>

        {/* Right Main Content Blade */}
        <div className="min-w-0 flex-1 space-y-4">
          {activeTab === "roles" ? (
            <RolesTable
              roles={roles}
              permissions={permissions}
              apps={apps}
              selectedApp={selectedApp}
              onSelectedAppChange={handleAppChange}
            />
          ) : (
            <PermissionsTable
              permissions={permissions}
              roles={roles}
              selectedApp={selectedApp}
              onSelectedAppChange={handleAppChange}
            />
          )}
        </div>
      </div>
    </div>
  )
}
