"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import {
  RiShieldUserLine,
  RiKey2Line,
  RiAppsLine,
  RiGlobalLine,
  RiExternalLinkLine,
  RiInformationLine,
} from "@remixicon/react"
import type { Role, Permission } from "../types/rbac.types"
import type { User } from "@/features/users/types/users.types"
import type { AppSetting } from "@/features/apps/types/apps.types"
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
  apps?: AppSetting[]
  defaultTab?: "roles" | "permissions"
  initialAppFilter?: string
}

export function RbacTabsView({
  roles,
  permissions,
  users = [],
  apps = [],
  defaultTab = "roles",
  initialAppFilter = "all",
}: RbacTabsViewProps) {
  const [activeTab, setActiveTab] = useState<string>(defaultTab)
  const [selectedApp, setSelectedApp] = useState<string>(initialAppFilter || "all")

  const syncUrlParams = (nextTab: string, nextApp: string) => {
    if (typeof window === "undefined") return
    const params = new URLSearchParams()
    if (nextTab === "permissions") params.set("tab", "permissions")
    if (nextApp && nextApp !== "all") params.set("app", nextApp)
    const query = params.toString()
    const nextUrl = query ? `/rbac?${query}` : "/rbac"
    window.history.replaceState(null, "", nextUrl)
  }

  const handleTabChange = (nextTab: string) => {
    setActiveTab(nextTab)
    syncUrlParams(nextTab, selectedApp)
  }

  const handleAppChange = (nextApp: string) => {
    setSelectedApp(nextApp)
    syncUrlParams(activeTab, nextApp)
  }

  const scopeItems = useMemo(() => {
    const appMap = new Map<string, AppSetting>()
    for (const app of apps) {
      appMap.set(app.appCode, app)
    }
    const extraCodes = new Set<string>()
    for (const r of roles) {
      if (r.appCode && !appMap.has(r.appCode)) extraCodes.add(r.appCode)
    }
    for (const p of permissions) {
      if (p.appCode && !appMap.has(p.appCode)) extraCodes.add(p.appCode)
    }

    const appEntries = [
      ...apps.map((a) => ({ code: a.appCode, label: a.name, setting: a })),
      ...Array.from(extraCodes)
        .sort()
        .map((code) => ({ code, label: code, setting: undefined })),
    ]
    return appEntries
  }, [apps, roles, permissions])

  const activeAppSetting = useMemo(
    () => apps.find((a) => a.appCode === selectedApp),
    [apps, selectedApp]
  )

  const scopedRolesCount = useMemo(() => {
    if (selectedApp === "all") return roles.length
    if (selectedApp === "_global") return roles.filter((r) => !r.appCode).length
    return roles.filter((r) => r.appCode === selectedApp).length
  }, [roles, selectedApp])

  const scopedPermsCount = useMemo(() => {
    if (selectedApp === "all") return permissions.length
    if (selectedApp === "_global") return permissions.filter((p) => !p.appCode).length
    return permissions.filter((p) => p.appCode === selectedApp).length
  }, [permissions, selectedApp])

  const scopedAppCode =
    selectedApp !== "all" && selectedApp !== "_global" ? selectedApp : ""

  return (
    <div className="flex flex-1 flex-col gap-6">
      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
            Roles & Permissions (RBAC)
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5 font-mono">
            Configure access control policies per application or Platform Global directory defaults.
          </p>
        </div>

        {/* Dynamic Action Buttons based on Active Tab */}
        <div className="flex flex-wrap items-center gap-2">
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
            <>
              <UserOverridesDialog allPermissions={permissions} users={users} />
              <CreatePermissionDialog
                apps={apps}
                defaultAppCode={scopedAppCode}
              />
            </>
          )}
        </div>
      </div>

      {/* Application Scope Bar */}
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
            All Scopes ({roles.length}R / {permissions.length}P)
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
            Platform Global (
            {roles.filter((r) => !r.appCode).length}R /{" "}
            {permissions.filter((p) => !p.appCode).length}P)
          </button>

          {scopeItems.map((item) => {
            const rCount = roles.filter((r) => r.appCode === item.code).length
            const pCount = permissions.filter((p) => p.appCode === item.code).length
            const isActive = selectedApp === item.code
            return (
              <button
                key={item.code}
                type="button"
                onClick={() => handleAppChange(item.code)}
                title={`${item.label} (${item.code})`}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-none text-[11px] font-mono whitespace-nowrap transition-colors border ${
                  isActive
                    ? "bg-primary text-primary-foreground border-primary font-semibold"
                    : "bg-muted/50 text-muted-foreground border-border/50 hover:bg-muted hover:text-foreground"
                }`}
              >
                <span>{item.code}</span>
                <span className="opacity-75">
                  ({rCount}R / {pCount}P)
                </span>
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
                Showing both <strong className="text-foreground">Platform Global</strong> defaults
                (AngkorGate Console / built-in directory roles) and{" "}
                <strong className="text-foreground">app-specific</strong> RBAC policies. Select an
                app above to isolate its own roles and permissions.
              </span>
            ) : selectedApp === "_global" ? (
              <span>
                <strong className="text-foreground">Platform Global (Console / Shared)</strong>:
                Built-in system roles (SUPER_ADMIN, ADMIN, HR, etc.) and shared permissions managed
                by AngkorGate itself—not created specifically for any client app.
              </span>
            ) : (
              <span>
                Scoped to{" "}
                <strong className="text-foreground">
                  {activeAppSetting?.name || selectedApp}
                </strong>{" "}
                (<code className="text-foreground">{selectedApp}</code>)
                {activeAppSetting ? (
                  <>
                    {" "}— RBAC Mode:{" "}
                    <strong className="text-foreground">
                      {activeAppSetting.rbacMode === "CENTRALIZED"
                        ? "Centralized RBAC"
                        : "App-Local Mapping"}
                    </strong>
                    {activeAppSetting.rbacMode !== "CENTRALIZED" &&
                      " (maps coarse roles locally inside the app; switch to Centralized RBAC in App Settings if this app enforces AngkorGate permissions)."}
                  </>
                ) : (
                  "."
                )}
              </span>
            )}
          </div>

          {selectedApp !== "all" && selectedApp !== "_global" && activeAppSetting && (
            <Link
              href={`/apps/${encodeURIComponent(selectedApp)}`}
              className="inline-flex items-center gap-1 font-mono text-[11px] text-primary hover:underline shrink-0"
            >
              Open {selectedApp} settings
              <RiExternalLinkLine className="size-3" />
            </Link>
          )}
        </div>
      </div>

      {/* Main Tabs Container */}
      <Tabs
        value={activeTab}
        onValueChange={handleTabChange}
        className="w-full space-y-4"
      >
        <div className="flex items-center justify-between border-b border-border/50 pb-2">
          <TabsList className="bg-muted/40 p-1 font-mono text-xs">
            <TabsTrigger
              value="roles"
              className="gap-2 px-4 data-active:bg-card data-active:text-foreground data-active:border data-active:border-border/80 data-active:shadow-none"
            >
              <RiShieldUserLine className="size-4" />
              <span>Roles</span>
              <Badge
                variant="secondary"
                className="font-mono text-[10px] px-1.5 py-0 h-4 bg-muted"
              >
                {selectedApp === "all"
                  ? roles.length
                  : `${scopedRolesCount}/${roles.length}`}
              </Badge>
            </TabsTrigger>

            <TabsTrigger
              value="permissions"
              className="gap-2 px-4 data-active:bg-card data-active:text-foreground data-active:border data-active:border-border/80 data-active:shadow-none"
            >
              <RiKey2Line className="size-4" />
              <span>Permissions</span>
              <Badge
                variant="secondary"
                className="font-mono text-[10px] px-1.5 py-0 h-4 bg-muted"
              >
                {selectedApp === "all"
                  ? permissions.length
                  : `${scopedPermsCount}/${permissions.length}`}
              </Badge>
            </TabsTrigger>
          </TabsList>

          <span className="hidden md:inline-block font-mono text-[11px] text-muted-foreground">
            {activeTab === "roles"
              ? "Click key count or edit button to configure app scope & granted permissions"
              : "Granular resource:action security catalog"}
          </span>
        </div>

        {/* Roles Tab Content */}
        <TabsContent value="roles" className="mt-0 space-y-4 focus-visible:outline-none">
          <RolesTable
            roles={roles}
            permissions={permissions}
            apps={apps}
            selectedApp={selectedApp}
            onSelectedAppChange={handleAppChange}
          />
        </TabsContent>

        {/* Permissions Tab Content */}
        <TabsContent value="permissions" className="mt-0 space-y-4 focus-visible:outline-none">
          <PermissionsTable
            permissions={permissions}
            roles={roles}
            selectedApp={selectedApp}
            onSelectedAppChange={handleAppChange}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
