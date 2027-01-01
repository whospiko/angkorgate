"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Card } from "@/components/ui/card"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  RiAppsLine,
  RiArrowLeftRightLine,
  RiBuilding2Line,
  RiCheckLine,
  RiDeleteBinLine,
  RiFileAddLine,
  RiFileCopyLine,
  RiGlobalLine,
  RiKey2Line,
  RiLockLine,
  RiRestartLine,
  RiSearchLine,
  RiShieldKeyholeLine,
} from "@remixicon/react"
import type { AppSetting } from "@/features/apps/types/apps.types"
import { TransferWorkspaceDialog, useTenantContext } from "@/features/tenants"
import { filterRbacRoles } from "../lib/rbac-view.helpers"
import type { Role, Permission } from "../types/rbac.types"
import { deleteRoleAction, transferRoleWorkspaceAction } from "../server/rbac-actions"
import { CreateRoleDialog } from "./create-role-dialog"
import { RolePermissionsDialog } from "./role-permissions-dialog"
import { EditRoleDialog } from "./edit-role-dialog"
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog"

interface RolesTableProps {
  roles: Role[]
  permissions: Permission[]
  apps?: AppSetting[]
  initialAppFilter?: string
  selectedApp?: string
  lockedAppScope?: boolean
  onSelectedAppChange?: (app: string) => void
}

export function RolesTable({
  roles,
  permissions,
  apps = [],
  initialAppFilter = "all",
  selectedApp: controlledSelectedApp,
  lockedAppScope = false,
  onSelectedAppChange,
}: RolesTableProps) {
  const router = useRouter()
  const { tenants, activeTenantId } = useTenantContext()
  const [loadingId, setLoadingId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Role | null>(null)
  const [deletedRoleIds, setDeletedRoleIds] = useState<Set<string>>(() => new Set())
  const [search, setSearch] = useState("")
  const [workspaceFilter, setWorkspaceFilter] = useState("all")
  const [internalSelectedApp, setInternalSelectedApp] = useState<string>(initialAppFilter || "all")
  const [copiedRoleCode, setCopiedRoleCode] = useState<string | null>(null)
  const [duplicatingRole, setDuplicatingRole] = useState<Role | null>(null)
  const [transferRole, setTransferRole] = useState<Role | null>(null)

  const tenantMap = useMemo(
    () => new Map(tenants.map((t) => [t.id, t])),
    [tenants]
  )
  const showWorkspaceFilter = !activeTenantId && tenants.length > 1

  const isControlledApp = controlledSelectedApp !== undefined
  const selectedApp = isControlledApp ? controlledSelectedApp : internalSelectedApp

  const handleAppChange = (appCode: string) => {
    if (onSelectedAppChange) {
      onSelectedAppChange(appCode)
    } else {
      setInternalSelectedApp(appCode)
    }
  }

  const appNameMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const app of apps) {
      map.set(app.appCode, app.name)
    }
    return map
  }, [apps])

  const appFilters = useMemo(() => {
    const codes = new Set<string>()
    for (const app of apps) {
      if (app.appCode) codes.add(app.appCode)
    }
    for (const r of roles) {
      if (r.appCode) codes.add(r.appCode)
    }
    return ["all", "_global", ...Array.from(codes).sort()]
  }, [apps, roles])

  const visibleRoles = useMemo(
    () => (deletedRoleIds.size === 0 ? roles : roles.filter((r) => !deletedRoleIds.has(r.id))),
    [roles, deletedRoleIds]
  )

  const filteredRoles = useMemo(
    () =>
      filterRbacRoles(
        visibleRoles,
        selectedApp,
        search,
        showWorkspaceFilter ? workspaceFilter : "all"
      ),
    [visibleRoles, selectedApp, search, showWorkspaceFilter, workspaceFilter]
  )

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return { success: false, message: "No role selected." }
    const targetId = deleteTarget.id
    setLoadingId(targetId)
    try {
      const res = await deleteRoleAction(targetId)
      if (!res.success) {
        return { success: false, message: res.message || "Failed to delete role." }
      }
      setDeletedRoleIds((prev) => new Set(prev).add(targetId))
      router.refresh()
      return { success: true }
    } finally {
      setLoadingId(null)
    }
  }

  const handleCopyRoleCode = (code: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(code).catch(() => {})
    }
    setCopiedRoleCode(code)
    setTimeout(() => {
      setCopiedRoleCode((prev) => (prev === code ? null : prev))
    }, 1500)
  }

  const totalRolesForDisplay = useMemo(() => {
    if (lockedAppScope && selectedApp && selectedApp !== "all" && selectedApp !== "_global") {
      return visibleRoles.filter((r) => r.appCode === selectedApp).length
    }
    return roles.length
  }, [lockedAppScope, selectedApp, visibleRoles, roles.length])

  const selectedAppName =
    selectedApp !== "all" && selectedApp !== "_global"
      ? appNameMap.get(selectedApp) || selectedApp
      : null

  return (
    <div className="space-y-4">
      {/* Standalone App Scope Dropdown (hidden when controlled by RbacTabsView) */}
      {!isControlledApp && appFilters.length > 2 && (
        <div className="flex flex-wrap items-center gap-2">
          <RiAppsLine className="size-4 text-muted-foreground shrink-0" />
          <label
            htmlFor="roles-app-scope-select"
            className="font-mono text-[11px] text-muted-foreground"
          >
            App Scope:
          </label>
          <select
            id="roles-app-scope-select"
            aria-label="Filter roles by application scope"
            value={selectedApp}
            onChange={(e) => handleAppChange(e.target.value)}
            className="h-9 min-w-[200px] rounded-none border border-input bg-background px-2.5 font-mono text-xs text-foreground outline-none"
          >
            {appFilters.map((appCode) => (
              <option key={appCode} value={appCode}>
                {appCode === "all"
                  ? "All Scopes"
                  : appCode === "_global"
                    ? "Platform Global"
                    : appCode}
              </option>
            ))}
          </select>
        </div>
      )}

      {filteredRoles.length === 0 ? (
        <Card className="overflow-hidden rounded-none border-border/50 bg-card shadow-none">
          <div className="border-b border-border/50 bg-muted/20 px-4 py-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 items-center gap-2">
              <div className="relative flex-1 max-w-md">
                <RiSearchLine className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
                <Input
                  placeholder="Search roles by code, name, or description..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-9 font-mono text-xs bg-background"
                />
              </div>
              {showWorkspaceFilter && (
                <select
                  aria-label="Filter roles by workspace"
                  value={workspaceFilter}
                  onChange={(e) => setWorkspaceFilter(e.target.value)}
                  className="h-9 rounded-none border border-input bg-background px-2.5 font-mono text-xs text-foreground outline-none"
                >
                  <option value="all">All Workspaces</option>
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.slug})
                    </option>
                  ))}
                  <option value="_global">Platform Global</option>
                </select>
              )}
              {(search || workspaceFilter !== "all") && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-9 px-2.5 font-mono text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setSearch("")
                    setWorkspaceFilter("all")
                  }}
                >
                  <RiRestartLine className="mr-1 size-3.5" />
                  Reset
                </Button>
              )}
            </div>
            <div className="font-mono text-xs text-muted-foreground shrink-0">
              Showing <strong className="text-foreground">0</strong> of{" "}
              <strong className="text-foreground">{totalRolesForDisplay}</strong> roles
            </div>
          </div>

          <div className="flex flex-col items-center justify-center p-10 text-center">
            <RiShieldKeyholeLine className="size-10 text-muted-foreground/60 mb-3" />
            <h3 className="font-heading text-base font-semibold">
              {selectedAppName
                ? `No Dedicated Roles for ${selectedAppName}`
                : search
                  ? "No Matching Roles"
                  : "No Roles Defined"}
            </h3>
            <p className="font-mono text-xs text-muted-foreground max-w-lg mt-1.5 leading-relaxed">
              {selectedAppName
                ? lockedAppScope
                  ? `App "${selectedApp}" does not have custom roles yet. Click "+ Create Role" above to define roles specifically for ${selectedApp}.`
                  : `App "${selectedApp}" does not have custom roles yet. Built-in directory roles live under Platform Global. Click "+ Create Role" above to define roles specifically for ${selectedApp}.`
                : search
                  ? "No roles match your search query."
                  : "Create roles to bundle granular permissions across users and services."}
            </p>
            {(search || (!lockedAppScope && selectedApp !== "all")) && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {search && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSearch("")}
                    className="font-mono text-xs"
                  >
                    Clear Search
                  </Button>
                )}
                {!lockedAppScope && selectedApp !== "_global" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleAppChange("_global")}
                    className="font-mono text-xs"
                  >
                    View Platform Global Roles
                  </Button>
                )}
                {!lockedAppScope && selectedApp !== "all" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleAppChange("all")}
                    className="font-mono text-xs"
                  >
                    Show All Apps
                  </Button>
                )}
              </div>
            )}
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden rounded-none border-border/50 bg-card shadow-none">
          {/* Integrated Search Header */}
          <div className="border-b border-border/50 bg-muted/20 px-4 py-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 items-center gap-2">
              <div className="relative flex-1 max-w-md">
                <RiSearchLine className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
                <Input
                  placeholder="Search roles by code, name, or description..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9 h-9 font-mono text-xs bg-background"
                />
              </div>
              {showWorkspaceFilter && (
                <select
                  aria-label="Filter roles by workspace"
                  value={workspaceFilter}
                  onChange={(e) => setWorkspaceFilter(e.target.value)}
                  className="h-9 rounded-none border border-input bg-background px-2.5 font-mono text-xs text-foreground outline-none"
                >
                  <option value="all">All Workspaces</option>
                  {tenants.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.slug})
                    </option>
                  ))}
                  <option value="_global">Platform Global</option>
                </select>
              )}
              {(search || workspaceFilter !== "all") && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-9 px-2.5 font-mono text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setSearch("")
                    setWorkspaceFilter("all")
                  }}
                >
                  <RiRestartLine className="mr-1 size-3.5" />
                  Reset
                </Button>
              )}
            </div>
            <div className="font-mono text-xs text-muted-foreground shrink-0">
              Showing <strong className="text-foreground">{filteredRoles.length}</strong> of{" "}
              <strong className="text-foreground">{totalRolesForDisplay}</strong> roles
            </div>
          </div>

          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30">
                <TableHead className="font-mono text-xs">Role &amp; Purpose</TableHead>
                <TableHead className="font-mono text-xs">Scope</TableHead>
                <TableHead className="font-mono text-xs">Granted Permissions</TableHead>
                <TableHead className="font-mono text-xs text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRoles.map((r) => {
                const perms = r.permissions ?? []
                const permCount = perms.length
                const scopedAppName = r.appCode ? appNameMap.get(r.appCode) : null
                const isPrivileged = r.code === "SUPER_ADMIN" || r.code === "ADMIN"

                return (
                  <TableRow key={r.id} className="font-mono text-xs hover:bg-muted/20">
                    <TableCell className="whitespace-normal max-w-md">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          variant="outline"
                          className={`font-mono text-[11px] font-semibold ${
                            isPrivileged
                              ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                              : "text-foreground"
                          }`}
                        >
                          {r.code}
                        </Badge>
                        <span className="font-sans text-sm font-medium text-foreground">
                          {r.name}
                        </span>
                        {r.isSystem && (
                          <span
                            title="System-protected role cannot be deleted"
                            className="inline-flex items-center gap-1 rounded-none bg-muted/60 px-1.5 py-0.5 text-[10px] text-muted-foreground"
                          >
                            <RiLockLine className="size-3" />
                            System
                          </span>
                        )}
                      </div>
                      <p className="mt-1 font-sans text-xs text-muted-foreground leading-relaxed">
                        {r.description || "No description provided"}
                      </p>
                    </TableCell>

                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {r.appCode ? (
                          lockedAppScope ? (
                            <Badge
                              variant="outline"
                              title={scopedAppName ? `${scopedAppName} (${r.appCode})` : r.appCode}
                              className="font-mono text-[10px] border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                            >
                              <RiAppsLine className="mr-1 size-3" />
                              {r.appCode}
                            </Badge>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleAppChange(r.appCode!)}
                              title={scopedAppName ? `${scopedAppName} (${r.appCode})` : r.appCode}
                              className="inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Badge
                                variant="outline"
                                className="font-mono text-[10px] border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20"
                              >
                                <RiAppsLine className="mr-1 size-3" />
                                {r.appCode}
                              </Badge>
                            </button>
                          )
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleAppChange("_global")}
                            title="Platform-wide role for AngkorGate Console / Directory"
                            className="inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Badge
                              variant="secondary"
                              className="font-mono text-[10px] text-muted-foreground hover:text-foreground"
                            >
                              <RiGlobalLine className="mr-1 size-3" />
                              Platform Global
                            </Badge>
                          </button>
                        )}
                        {(() => {
                          const roleTenant = r.tenantId ? tenantMap.get(r.tenantId) : undefined
                          if (!roleTenant) return null
                          return (
                            <button
                              type="button"
                              onClick={() => {
                                if (showWorkspaceFilter) setWorkspaceFilter(roleTenant.id)
                              }}
                              title={`Workspace: ${roleTenant.name} (${roleTenant.slug})`}
                              className={showWorkspaceFilter ? "inline-flex cursor-pointer" : "inline-flex"}
                            >
                              <Badge
                                variant="outline"
                                className="font-mono text-[10px] gap-1 border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              >
                                <RiBuilding2Line className="size-3" />
                                {roleTenant.slug}
                              </Badge>
                            </button>
                          )
                        })()}
                      </div>
                    </TableCell>

                    <TableCell className="whitespace-normal">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <RolePermissionsDialog
                          role={r}
                          allPermissions={permissions}
                          roles={roles}
                          trigger={
                            <button
                              type="button"
                              className="inline-flex items-center gap-1.5 rounded-none border border-border/60 bg-muted/40 px-2.5 py-1 font-mono text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:bg-muted hover:text-foreground cursor-pointer"
                            >
                              <RiKey2Line className="size-3.5 text-primary" />
                              <span>
                                <strong className="text-foreground">{permCount}</strong> permissions
                              </span>
                            </button>
                          }
                        />
                        {permCount > 0 ? (
                          <>
                            {perms.slice(0, 2).map((code) => (
                              <span
                                key={code}
                                className="rounded-none bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
                              >
                                {code}
                              </span>
                            ))}
                            {permCount > 2 && (
                              <span className="font-mono text-[10px] text-muted-foreground">
                                +{permCount - 2} more
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="font-mono text-[10px] text-muted-foreground/70">
                            Self-service account only
                          </span>
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8 rounded-none text-muted-foreground hover:text-foreground"
                          title={copiedRoleCode === r.code ? "Copied!" : `Copy role code ${r.code}`}
                          aria-label={`Copy role code ${r.code}`}
                          onClick={() => handleCopyRoleCode(r.code)}
                        >
                          {copiedRoleCode === r.code ? (
                            <RiCheckLine className="size-4 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <RiFileCopyLine className="size-4" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8 rounded-none text-muted-foreground hover:text-primary"
                          title={`Duplicate role ${r.code} and its permissions`}
                          aria-label={`Duplicate role ${r.code}`}
                          onClick={() => setDuplicatingRole(r)}
                        >
                          <RiFileAddLine className="size-4" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-8 rounded-none text-muted-foreground hover:text-primary disabled:opacity-30"
                          disabled={
                            Boolean(r.isSystem) ||
                            ["SUPER_ADMIN", "ADMIN", "DEVELOPER"].includes(r.code.toUpperCase())
                          }
                          title={
                            r.isSystem
                              ? "System role cannot be transferred"
                              : `Transfer role ${r.code} to another workspace`
                          }
                          aria-label={`Transfer role ${r.code} workspace`}
                          onClick={() => setTransferRole(r)}
                        >
                          <RiArrowLeftRightLine className="size-4" />
                        </Button>
                        <EditRoleDialog role={r} apps={apps} />
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 rounded-none text-destructive hover:text-destructive hover:bg-destructive/10 disabled:opacity-30 disabled:hover:bg-transparent"
                          disabled={r.isSystem || loadingId === r.id}
                          title={r.isSystem ? "System role cannot be deleted" : "Delete Role"}
                          onClick={() => setDeleteTarget(r)}
                        >
                          <RiDeleteBinLine className="size-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </Card>
      )}

      <CreateRoleDialog
        key={duplicatingRole?.id ?? duplicatingRole?.code ?? "closed"}
        trigger={null}
        open={Boolean(duplicatingRole)}
        onOpenChange={(next) => {
          if (!next) setDuplicatingRole(null)
        }}
        initialDuplicateRole={duplicatingRole}
        permissions={permissions}
        apps={apps}
        roles={roles}
        defaultAppCode={
          selectedApp !== "all" && selectedApp !== "_global" ? selectedApp : ""
        }
      />

      <TransferWorkspaceDialog
        open={Boolean(transferRole)}
        onOpenChange={(next) => {
          if (!next) setTransferRole(null)
        }}
        resourceKind="role"
        resourceLabel={transferRole?.name || ""}
        resourceIdentifier={transferRole?.code || ""}
        currentTenantId={transferRole?.tenantId}
        currentAppCode={transferRole?.appCode}
        onConfirm={({ targetTenantId, appCode }) =>
          transferRoleWorkspaceAction(transferRole!.id, targetTenantId, appCode)
        }
      />

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(next) => {
          if (!next) setDeleteTarget(null)
        }}
        title="Delete RBAC Role"
        description={
          <>
            Delete role <strong className="text-foreground">{deleteTarget?.name}</strong> (
            <code className="font-mono text-foreground">{deleteTarget?.code}</code>)? This will
            immediately revoke this role from all assigned users.
          </>
        }
        confirmText={deleteTarget?.code || "DELETE"}
        confirmLabel="role code"
        confirmButtonLabel="Delete Role"
        onConfirm={handleConfirmDelete}
      />
    </div>
  )
}
