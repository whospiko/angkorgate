"use client"

import { useMemo, useState } from "react"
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
  RiShieldKeyholeLine,
  RiDeleteBinLine,
  RiKey2Line,
  RiLockLine,
  RiSearchLine,
  RiAppsLine,
  RiGlobalLine,
} from "@remixicon/react"
import type { AppSetting } from "@/features/apps/types/apps.types"
import type { Role, Permission } from "../types/rbac.types"
import { deleteRoleAction } from "../server/rbac-actions"
import { RolePermissionsDialog } from "./role-permissions-dialog"
import { EditRoleDialog } from "./edit-role-dialog"

interface RolesTableProps {
  roles: Role[]
  permissions: Permission[]
  apps?: AppSetting[]
  initialAppFilter?: string
  selectedApp?: string
  onSelectedAppChange?: (app: string) => void
}

export function RolesTable({
  roles,
  permissions,
  apps = [],
  initialAppFilter = "all",
  selectedApp: controlledSelectedApp,
  onSelectedAppChange,
}: RolesTableProps) {
  const [loadingId, setLoadingId] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [internalSelectedApp, setInternalSelectedApp] = useState<string>(initialAppFilter || "all")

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

  const filteredRoles = useMemo(() => {
    const q = search.trim().toLowerCase()
    return roles.filter((r) => {
      const matchApp =
        selectedApp === "all"
          ? true
          : selectedApp === "_global"
            ? !r.appCode
            : r.appCode === selectedApp
      if (!matchApp) return false
      if (!q) return true
      return (
        r.code.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        (r.description && r.description.toLowerCase().includes(q)) ||
        (r.appCode && r.appCode.toLowerCase().includes(q))
      )
    })
  }, [roles, selectedApp, search])

  const handleDelete = async (id: string, code: string) => {
    if (!confirm(`Delete role "${code}"? This will revoke this role from all assigned users.`)) {
      return
    }
    setLoadingId(id)
    try {
      await deleteRoleAction(id)
    } finally {
      setLoadingId(null)
    }
  }

  const selectedAppName =
    selectedApp !== "all" && selectedApp !== "_global"
      ? appNameMap.get(selectedApp) || selectedApp
      : null

  return (
    <div className="space-y-4">
      {/* Standalone App Scope Pills (hidden when controlled by RbacTabsView) */}
      {!isControlledApp && appFilters.length > 2 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <RiAppsLine className="size-4 text-muted-foreground shrink-0 mr-1" />
          <span className="font-mono text-[11px] text-muted-foreground mr-1">App Scope:</span>
          {appFilters.map((appCode) => (
            <button
              key={appCode}
              type="button"
              onClick={() => handleAppChange(appCode)}
              className={`px-2.5 py-1 rounded-none text-[11px] font-mono whitespace-nowrap transition-colors ${
                selectedApp === appCode
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {appCode === "all"
                ? "All Scopes"
                : appCode === "_global"
                  ? "Platform Global"
                  : appCode}
            </button>
          ))}
        </div>
      )}

      {/* Search & Count */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <RiSearchLine className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
          <Input
            placeholder="Search roles by code, name, description, or app..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-9 font-mono text-xs"
          />
        </div>
        <div className="font-mono text-xs text-muted-foreground">
          Showing <strong className="text-foreground">{filteredRoles.length}</strong> of{" "}
          <strong className="text-foreground">{roles.length}</strong> roles
        </div>
      </div>

      {filteredRoles.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-none border border-dashed border-border/60 p-10 text-center bg-card">
          <RiShieldKeyholeLine className="size-10 text-muted-foreground/60 mb-3" />
          <h3 className="font-heading text-base font-semibold">
            {selectedAppName
              ? `No Roles Assigned to ${selectedAppName}`
              : search
                ? "No Matching Roles"
                : "No Roles Defined"}
          </h3>
          <p className="font-mono text-xs text-muted-foreground max-w-lg mt-1.5 leading-relaxed">
            {selectedAppName
              ? `App "${selectedApp}" does not have dedicated roles yet. Built-in system roles (SUPER_ADMIN, ADMIN, HR, etc.) are Platform Global roles shared by AngkorGate Console and are hidden under this app filter. Click "+ Create Role" above to define roles for ${selectedApp}, or edit an existing custom role to bind it to this app.`
              : search
                ? "No roles match your search query."
                : "Create roles to assign granular permissions across users and services."}
          </p>
          {(selectedApp !== "all" || search) && (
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
              {selectedApp !== "_global" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleAppChange("_global")}
                  className="font-mono text-xs"
                >
                  View Platform Global Roles
                </Button>
              )}
              {selectedApp !== "all" && (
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
      ) : (
        <div className="rounded-none border border-border/50 bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30">
                <TableHead className="font-mono text-xs">Role Code</TableHead>
                <TableHead className="font-mono text-xs">App Scope</TableHead>
                <TableHead className="font-mono text-xs">Name & Description</TableHead>
                <TableHead className="font-mono text-xs">Permissions Assigned</TableHead>
                <TableHead className="font-mono text-xs text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRoles.map((r) => {
                const permCount = r.permissions?.length ?? 0
                const scopedAppName = r.appCode ? appNameMap.get(r.appCode) : null
                return (
                  <TableRow key={r.id} className="font-mono text-xs hover:bg-muted/20">
                    <TableCell className="font-semibold text-foreground">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="font-mono text-xs">
                          {r.code}
                        </Badge>
                        {r.isSystem && (
                          <span
                            title="System-protected role cannot be deleted"
                            className="flex items-center gap-1 text-[10px] text-muted-foreground bg-muted/50 px-1.5 py-0.5 rounded-none"
                          >
                            <RiLockLine className="size-3 text-muted-foreground" />
                            System
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {r.appCode ? (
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
                    </TableCell>
                    <TableCell>
                      <div className="font-sans font-medium text-sm text-foreground">{r.name}</div>
                      <div className="font-mono text-[11px] text-muted-foreground">
                        {r.description || "No description provided"}
                      </div>
                    </TableCell>
                    <TableCell>
                      <RolePermissionsDialog
                        role={r}
                        allPermissions={permissions}
                        trigger={
                          <button
                            type="button"
                            className="inline-flex items-center gap-1.5 font-mono text-xs px-2.5 py-1 rounded-none bg-muted/60 hover:bg-muted hover:text-foreground text-muted-foreground transition-colors cursor-pointer"
                          >
                            <RiKey2Line className="size-3.5 text-primary" />
                            <span>
                              <strong className="text-foreground">{permCount}</strong> permissions
                            </span>
                          </button>
                        }
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {/* Direct Permissions Checkbox Modal */}
                        <RolePermissionsDialog
                          role={r}
                          allPermissions={permissions}
                          trigger={
                            <Button
                              variant="ghost"
                              size="icon"
                              title="Manage Permissions"
                              className="size-8 text-primary hover:text-primary hover:bg-primary/10"
                            >
                              <RiKey2Line className="size-4" />
                            </Button>
                          }
                        />

                        {/* Edit Role Details */}
                        <EditRoleDialog role={r} apps={apps} />

                        {/* Delete Role (Disabled if isSystem) */}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8 text-destructive hover:text-destructive hover:bg-destructive/10 disabled:opacity-30 disabled:hover:bg-transparent"
                          disabled={r.isSystem || loadingId === r.id}
                          title={r.isSystem ? "System role cannot be deleted" : "Delete Role"}
                          onClick={() => handleDelete(r.id, r.code)}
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
        </div>
      )}
    </div>
  )
}
