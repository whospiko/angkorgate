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
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  RiAppsLine,
  RiArrowLeftRightLine,
  RiBuilding2Line,
  RiCheckLine,
  RiDeleteBinLine,
  RiFileAddLine,
  RiFileCopyLine,
  RiKey2Line,
  RiRestartLine,
  RiSearchLine,
} from "@remixicon/react"
import type { AppSetting } from "@/features/apps/types/apps.types"
import { TransferWorkspaceDialog, useTenantContext } from "@/features/tenants"
import { filterRbacPermissions } from "../lib/rbac-view.helpers"
import type { Permission, Role } from "../types/rbac.types"
import {
  deletePermissionAction,
  transferPermissionWorkspaceAction,
} from "../server/rbac-actions"
import { CreatePermissionDialog } from "./create-permission-dialog"
import { PermissionDetailsDialog } from "./permission-details-dialog"
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog"

interface PermissionsTableProps {
  permissions: Permission[]
  roles: Role[]
  apps?: AppSetting[]
  initialAppFilter?: string
  selectedApp?: string
  lockedAppScope?: boolean
  onSelectedAppChange?: (app: string) => void
}

export function PermissionsTable({
  permissions,
  roles,
  apps = [],
  initialAppFilter = "all",
  selectedApp: controlledSelectedApp,
  lockedAppScope = false,
  onSelectedAppChange,
}: PermissionsTableProps) {
  const router = useRouter()
  const { tenants, activeTenantId } = useTenantContext()
  const [search, setSearch] = useState("")
  const [selectedResource, setSelectedResource] = useState<string>("all")
  const [selectedAction, setSelectedAction] = useState<string>("all")
  const [workspaceFilter, setWorkspaceFilter] = useState<string>("all")
  const [internalSelectedApp, setInternalSelectedApp] = useState<string>(initialAppFilter || "all")
  const [deletingCode, setDeletingCode] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Permission | null>(null)
  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  const [duplicatingPermission, setDuplicatingPermission] = useState<Permission | null>(null)
  const [transferPermission, setTransferPermission] = useState<Permission | null>(null)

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
    setSelectedResource("all")
    setSelectedAction("all")
  }

  const appFilters = useMemo(() => {
    const appCodes = Array.from(
      new Set(
        permissions
          .map((p) => p.appCode)
          .filter((c): c is string => typeof c === "string" && c.trim().length > 0)
      )
    ).sort()
    return ["all", "_global", ...appCodes]
  }, [permissions])

  const resources = useMemo(() => {
    const base = permissions.filter((p) => {
      if (selectedApp === "all") return true
      if (selectedApp === "_global") return !p.appCode
      return p.appCode === selectedApp
    })
    return Array.from(new Set(base.map((p) => p.resource))).sort()
  }, [permissions, selectedApp])

  const actions = useMemo(() => {
    const base = permissions.filter((p) => {
      if (selectedApp === "all") return true
      if (selectedApp === "_global") return !p.appCode
      return p.appCode === selectedApp
    })
    return Array.from(new Set(base.map((p) => p.action.toLowerCase()))).sort()
  }, [permissions, selectedApp])

  const permissionRolesMap = useMemo(() => {
    const map = new Map<string, Role[]>()
    for (const r of roles) {
      if (!r.permissions) continue
      for (const code of r.permissions) {
        if (!map.has(code)) map.set(code, [])
        map.get(code)!.push(r)
      }
    }
    return map
  }, [roles])

  const filtered = useMemo(
    () =>
      filterRbacPermissions(
        permissions,
        selectedApp,
        selectedResource,
        search,
        selectedAction,
        showWorkspaceFilter ? workspaceFilter : "all"
      ),
    [permissions, selectedApp, selectedResource, search, selectedAction, showWorkspaceFilter, workspaceFilter]
  )

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return { success: false, message: "No permission selected." }
    const code = deleteTarget.code
    setDeletingCode(code)
    const res = await deletePermissionAction(code)
    setDeletingCode(null)
    if (res.success) {
      router.refresh()
      return { success: true }
    }
    return { success: false, message: res.message || "Failed to delete permission." }
  }

  const handleCopyCode = (code: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(code).catch(() => {})
    }
    setCopiedCode(code)
    setTimeout(() => {
      setCopiedCode((prev) => (prev === code ? null : prev))
    }, 1500)
  }

  const getActionBadgeClass = (action: string) => {
    switch (action.toLowerCase()) {
      case "read":
        return "bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/20"
      case "write":
        return "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20"
      case "delete":
        return "bg-destructive/10 text-destructive border-destructive/20"
      case "manage":
      case "admin":
        return "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-500/20"
      default:
        return "bg-muted text-muted-foreground"
    }
  }

  const totalPermissionsForDisplay = useMemo(() => {
    if (lockedAppScope && selectedApp && selectedApp !== "all" && selectedApp !== "_global") {
      return permissions.filter((p) => p.appCode === selectedApp).length
    }
    return permissions.length
  }, [lockedAppScope, selectedApp, permissions])

  const hasFilters =
    Boolean(search) ||
    selectedResource !== "all" ||
    selectedAction !== "all" ||
    (showWorkspaceFilter && workspaceFilter !== "all")

  const filterHeader = (
    <div className="border-b border-border/50 bg-muted/20 px-4 py-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-1 flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <RiSearchLine className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
          <Input
            placeholder="Search permissions by code or resource..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-9 font-mono text-xs bg-background"
          />
        </div>

        <select
          aria-label="Filter by resource"
          value={selectedResource}
          onChange={(e) => setSelectedResource(e.target.value)}
          className="h-9 rounded-none border border-input bg-background px-2.5 font-mono text-xs text-foreground outline-none"
        >
          <option value="all">All Resources ({resources.length})</option>
          {resources.map((res) => (
            <option key={res} value={res}>
              {res}
            </option>
          ))}
        </select>

        {showWorkspaceFilter && (
          <select
            aria-label="Filter permissions by workspace"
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

        {actions.length > 0 && (
          <div className="flex flex-wrap items-center border border-border/60 bg-background p-0.5">
            <button
              type="button"
              onClick={() => setSelectedAction("all")}
              className={`px-2.5 h-8 rounded-none font-mono text-[11px] uppercase transition-colors cursor-pointer ${
                selectedAction === "all"
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              All
            </button>
            {actions.map((act) => (
              <button
                key={act}
                type="button"
                onClick={() => setSelectedAction(act)}
                className={`px-2.5 h-8 rounded-none font-mono text-[11px] uppercase transition-colors cursor-pointer ${
                  selectedAction === act
                    ? "bg-primary text-primary-foreground font-semibold"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {act}
              </button>
            ))}
          </div>
        )}

        {hasFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-9 px-2.5 font-mono text-xs text-muted-foreground hover:text-foreground"
            onClick={() => {
              setSearch("")
              setSelectedResource("all")
              setSelectedAction("all")
              setWorkspaceFilter("all")
            }}
          >
            <RiRestartLine className="mr-1 size-3.5" />
            Reset
          </Button>
        )}
      </div>

      <div className="font-mono text-xs text-muted-foreground shrink-0">
        Showing <strong className="text-foreground">{filtered.length}</strong> of{" "}
        <strong className="text-foreground">{totalPermissionsForDisplay}</strong> permissions
      </div>
    </div>
  )

  return (
    <div className="space-y-4">
      {/* Standalone App Scope Dropdown (hidden when controlled by RbacTabsView) */}
      {!isControlledApp && appFilters.length > 2 && (
        <div className="flex flex-wrap items-center gap-2">
          <RiAppsLine className="size-4 text-muted-foreground shrink-0" />
          <label
            htmlFor="permissions-app-scope-select"
            className="font-mono text-[11px] text-muted-foreground"
          >
            App Scope:
          </label>
          <select
            id="permissions-app-scope-select"
            aria-label="Filter permissions by application scope"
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

      {/* Unified Permissions Card */}
      <Card className="overflow-hidden rounded-none border-border/50 bg-card shadow-none">
        {filterHeader}

        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 text-center">
            <RiKey2Line className="size-10 text-muted-foreground/60 mb-3" />
            <h3 className="font-heading text-base font-semibold">
              {lockedAppScope && totalPermissionsForDisplay === 0 && !hasFilters
                ? `No Permissions for ${selectedApp}`
                : "No Permissions Found"}
            </h3>
            <p className="font-mono text-xs text-muted-foreground max-w-sm mt-1">
              {lockedAppScope && totalPermissionsForDisplay === 0 && !hasFilters
                ? `App "${selectedApp}" does not have custom permissions yet. Click "+ Create Permission" above to define permissions for this app.`
                : "No permissions matched your current search, resource, action, or app scope filter."}
            </p>
            {(hasFilters || (!lockedAppScope && selectedApp !== "all")) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch("")
                  setSelectedResource("all")
                  setSelectedAction("all")
                  setWorkspaceFilter("all")
                  if (!lockedAppScope) {
                    handleAppChange("all")
                  }
                }}
                className="mt-4 font-mono text-xs"
              >
                Reset Filters
              </Button>
            )}
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30">
                <TableHead className="font-mono text-xs">Permission &amp; Purpose</TableHead>
                <TableHead className="font-mono text-xs">Scope</TableHead>
                <TableHead className="font-mono text-xs">Resource · Action</TableHead>
                <TableHead className="font-mono text-xs">Granted To Roles</TableHead>
                <TableHead className="font-mono text-xs text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((p) => {
                const grantingRoles = permissionRolesMap.get(p.code) || []
                return (
                  <TableRow key={p.id || p.code} className="font-mono text-xs hover:bg-muted/20">
                    <TableCell className="whitespace-normal max-w-sm">
                      <Badge variant="outline" className="font-mono text-xs font-semibold">
                        {p.code}
                      </Badge>
                      <p className="mt-1 font-sans text-xs text-muted-foreground leading-relaxed">
                        {p.description || `Allows ${p.action} access on ${p.resource}`}
                      </p>
                    </TableCell>

                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {p.appCode ? (
                          lockedAppScope ? (
                            <Badge
                              variant="outline"
                              className="font-mono text-[10px] border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                            >
                              {p.appCode}
                            </Badge>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleAppChange(p.appCode!)}
                              className="inline-flex cursor-pointer"
                            >
                              <Badge
                                variant="outline"
                                className="font-mono text-[10px] border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20"
                              >
                                {p.appCode}
                              </Badge>
                            </button>
                          )
                        ) : (
                          <span className="text-[11px] text-muted-foreground">Global</span>
                        )}
                        {(() => {
                          const permTenant = p.tenantId ? tenantMap.get(p.tenantId) : undefined
                          if (!permTenant) return null
                          return (
                            <button
                              type="button"
                              onClick={() => {
                                if (showWorkspaceFilter) setWorkspaceFilter(permTenant.id)
                              }}
                              title={`Workspace: ${permTenant.name} (${permTenant.slug})`}
                              className={showWorkspaceFilter ? "inline-flex cursor-pointer" : "inline-flex"}
                            >
                              <Badge
                                variant="outline"
                                className="font-mono text-[10px] gap-1 border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              >
                                <RiBuilding2Line className="size-3" />
                                {permTenant.slug}
                              </Badge>
                            </button>
                          )
                        })()}
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-medium text-foreground">
                          {p.resource}
                        </span>
                        <Badge
                          variant="outline"
                          className={`font-mono text-[10px] uppercase font-semibold ${getActionBadgeClass(
                            p.action
                          )}`}
                        >
                          {p.action}
                        </Badge>
                      </div>
                    </TableCell>

                    <TableCell className="whitespace-normal">
                      <div className="flex flex-wrap items-center gap-1 max-w-xs">
                        {grantingRoles.length === 0 ? (
                          <span className="text-[11px] text-muted-foreground/60 italic">
                            Unassigned
                          </span>
                        ) : (
                          grantingRoles.slice(0, 3).map((r) => (
                            <Badge
                              key={r.id}
                              variant="secondary"
                              className="font-mono text-[10px] px-1.5 py-0"
                            >
                              {r.code}
                            </Badge>
                          ))
                        )}
                        {grantingRoles.length > 3 && (
                          <span className="text-[10px] text-muted-foreground font-mono">
                            +{grantingRoles.length - 3} more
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
                          className="size-7 rounded-none text-muted-foreground hover:text-foreground"
                          title={copiedCode === p.code ? "Copied!" : `Copy ${p.code}`}
                          aria-label={`Copy permission code ${p.code}`}
                          onClick={() => handleCopyCode(p.code)}
                        >
                          {copiedCode === p.code ? (
                            <RiCheckLine className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <RiFileCopyLine className="size-3.5" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-7 rounded-none text-muted-foreground hover:text-primary"
                          title={`Duplicate ${p.code} to another app or customize`}
                          aria-label={`Duplicate permission ${p.code}`}
                          onClick={() => setDuplicatingPermission(p)}
                        >
                          <RiFileAddLine className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="size-7 rounded-none text-muted-foreground hover:text-primary disabled:opacity-30"
                          disabled={
                            p.code.startsWith("tenant:") || p.code.startsWith("system:")
                          }
                          title={
                            p.code.startsWith("tenant:") || p.code.startsWith("system:")
                              ? "Platform system permission cannot be transferred"
                              : `Transfer ${p.code} to another workspace`
                          }
                          aria-label={`Transfer permission ${p.code} workspace`}
                          onClick={() => setTransferPermission(p)}
                        >
                          <RiArrowLeftRightLine className="size-3.5" />
                        </Button>
                        <PermissionDetailsDialog permission={p} roles={roles} />
                        {p.appCode && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="size-7 rounded-none text-muted-foreground hover:text-destructive"
                            aria-label={`Delete permission ${p.code}`}
                            disabled={deletingCode === p.code}
                            onClick={() => setDeleteTarget(p)}
                          >
                            <RiDeleteBinLine className="size-3.5" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </Card>

      <CreatePermissionDialog
        key={duplicatingPermission?.code ?? "closed"}
        trigger={null}
        open={Boolean(duplicatingPermission)}
        onOpenChange={(next) => {
          if (!next) setDuplicatingPermission(null)
        }}
        initialDuplicatePermission={duplicatingPermission}
        apps={apps}
        existingPermissions={permissions}
        roles={roles}
        defaultAppCode={
          selectedApp !== "all" && selectedApp !== "_global" ? selectedApp : ""
        }
      />

      <TransferWorkspaceDialog
        open={Boolean(transferPermission)}
        onOpenChange={(next) => {
          if (!next) setTransferPermission(null)
        }}
        resourceKind="permission"
        resourceLabel={transferPermission?.code || ""}
        resourceIdentifier={transferPermission?.code || ""}
        currentTenantId={transferPermission?.tenantId}
        currentAppCode={transferPermission?.appCode}
        onConfirm={({ targetTenantId, appCode }) =>
          transferPermissionWorkspaceAction(
            transferPermission!.code,
            targetTenantId,
            appCode
          )
        }
      />

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(next) => {
          if (!next) setDeleteTarget(null)
        }}
        title="Delete Permission"
        description={
          <>
            Permanently delete permission{" "}
            <code className="font-mono text-foreground">{deleteTarget?.code}</code>? Roles and
            user overrides referencing this permission will lose it immediately.
          </>
        }
        confirmText={deleteTarget?.code || "DELETE"}
        confirmLabel="permission code"
        confirmButtonLabel="Delete Permission"
        onConfirm={handleConfirmDelete}
      />
    </div>
  )
}
