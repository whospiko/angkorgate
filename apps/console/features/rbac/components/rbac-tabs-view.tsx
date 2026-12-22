"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { EntraPageHeader } from "@/components/entra-page-header"
import { Badge } from "@/components/ui/badge"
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
  const [prevDefaultTab, setPrevDefaultTab] = useState(defaultTab)
  const [prevInitialAppFilter, setPrevInitialAppFilter] = useState(initialAppFilter)

  if (defaultTab !== prevDefaultTab) {
    setPrevDefaultTab(defaultTab)
    setActiveTab(resolveRbacTab(defaultTab))
  }

  if (initialAppFilter !== prevInitialAppFilter) {
    setPrevInitialAppFilter(initialAppFilter)
    setSelectedApp(initialAppFilter || "all")
  }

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
      {/* Unified Header */}
      <EntraPageHeader
        title="Roles & Permissions"
        subtitle="Define roles, manage granular resource permissions, and configure user overrides across global and app scopes."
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
                roles={roles}
                defaultAppCode={scopedAppCode}
              />
            ) : (
              <CreatePermissionDialog
                apps={apps}
                defaultAppCode={scopedAppCode}
                existingPermissions={permissions}
                roles={roles}
              />
            )}
          </div>
        }
      />

      {/* Full-Width View Switcher & Target Scope Bar */}
      <div className="rounded-none border border-border/60 bg-card px-4 py-3 space-y-2.5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          {/* Primary Segmented Switch: Roles | Permissions */}
          <div
            role="tablist"
            aria-label="RBAC catalog sections"
            className="inline-flex w-fit items-center border border-border/60 bg-muted/30 p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "roles"}
              onClick={() => handleTabChange("roles")}
              className={`inline-flex items-center gap-2 rounded-none px-3.5 py-1.5 font-mono text-xs transition-colors cursor-pointer ${
                activeTab === "roles"
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <RiShieldUserLine className="size-3.5" />
              <span>Roles</span>
              <span className="opacity-80">({scopedRolesCount})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "permissions"}
              onClick={() => handleTabChange("permissions")}
              className={`inline-flex items-center gap-2 rounded-none px-3.5 py-1.5 font-mono text-xs transition-colors cursor-pointer ${
                activeTab === "permissions"
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <RiKey2Line className="size-3.5" />
              <span>Permissions</span>
              <span className="opacity-80">({scopedPermsCount})</span>
            </button>
          </div>

          {/* Scope Selector */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mr-1">
              <RiAppsLine className="size-3.5 text-primary" />
              Scope:
            </span>

            <button
              type="button"
              onClick={() => handleAppChange("all")}
              className={`px-2.5 py-1 rounded-none font-mono text-[11px] transition-colors border cursor-pointer ${
                selectedApp === "all"
                  ? "border-primary bg-primary/10 text-primary font-semibold"
                  : "border-border/50 bg-muted/30 text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              All ({roles.length}R · {permissions.length}P)
            </button>

            <button
              type="button"
              onClick={() => handleAppChange("_global")}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-none font-mono text-[11px] transition-colors border cursor-pointer ${
                selectedApp === "_global"
                  ? "border-primary bg-primary/10 text-primary font-semibold"
                  : "border-border/50 bg-muted/30 text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              <RiGlobalLine className="size-3" />
              Platform Global ({globalRolesCount}R · {globalPermsCount}P)
            </button>

            {scopeItems.map((item) => {
              const isSelected = selectedApp === item.code
              return (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => handleAppChange(item.code)}
                  title={`${item.label} (${item.code})`}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-none font-mono text-[11px] transition-colors border cursor-pointer ${
                    isSelected
                      ? "border-primary bg-primary/10 text-primary font-semibold"
                      : "border-border/50 bg-muted/30 text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  <span>{item.code}</span>
                  <span className="opacity-75">
                    ({item.roleCount}R · {item.permissionCount}P)
                  </span>
                </button>
              )
            })}
          </div>
        </div>

        {/* Single-Line Contextual Scope Policy + Quick Links */}
        <div className="flex flex-col gap-2 border-t border-border/40 pt-2.5 sm:flex-row sm:items-center sm:justify-between font-mono text-[11px]">
          <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
            <RiInformationLine className="size-3.5 text-primary shrink-0" />
            {selectedApp === "all" ? (
              <span>
                Roles bundle permissions; users receive permissions from their assigned roles. Select{" "}
                <strong className="text-foreground">Platform Global</strong> or an app to isolate policies.
              </span>
            ) : selectedApp === "_global" ? (
              <span>
                <strong className="text-foreground">Platform Global</strong> roles govern AngkorGate
                Console and shared directory access across workspaces.
              </span>
            ) : (
              <span className="flex flex-wrap items-center gap-1.5">
                <span>
                  Scoped to{" "}
                  <strong className="text-foreground">
                    {activeAppSetting?.name || selectedApp}
                  </strong>
                </span>
                {activeAppSetting && (
                  <>
                    <span>·</span>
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
                    <span>
                      {activeAppSetting.rbacMode === "CENTRALIZED"
                        ? "(permissions enforced in AngkorGate & emitted in tokens)"
                        : "(coarse roles emitted in tokens; fine checks handled in app)"}
                    </span>
                  </>
                )}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              href={usersHref}
              className="inline-flex items-center gap-1 text-primary hover:underline"
            >
              <RiGroupLine className="size-3" />
              Manage Users
              <RiExternalLinkLine className="size-3" />
            </Link>
            {selectedApp !== "all" && selectedApp !== "_global" && activeAppSetting && (
              <Link
                href={`/apps/${encodeURIComponent(selectedApp)}`}
                className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground hover:underline"
              >
                Open {selectedApp} settings
                <RiExternalLinkLine className="size-3" />
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* Main Full-Width Catalog */}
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
          apps={apps}
          selectedApp={selectedApp}
          onSelectedAppChange={handleAppChange}
        />
      )}
    </div>
  )
}
