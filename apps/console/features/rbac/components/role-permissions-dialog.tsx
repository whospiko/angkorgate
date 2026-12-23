"use client"

import { useState, useMemo } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import {
  RiAppsLine,
  RiCheckDoubleLine,
  RiCheckLine,
  RiCloseCircleLine,
  RiFileCopyLine,
  RiGlobalLine,
  RiKey2Line,
  RiLoader4Line,
  RiSearchLine,
  RiShieldCheckLine,
} from "@remixicon/react"
import type { Role, Permission } from "../types/rbac.types"
import { resolveClonedPermissionsForTargetApp } from "../lib/rbac-clone.helpers"
import { updateRolePermissionsAction } from "../server/rbac-actions"

interface RolePermissionsDialogProps {
  role: Role
  allPermissions: Permission[]
  roles?: Role[]
  trigger?: React.ReactElement
}

export function RolePermissionsDialog({
  role,
  allPermissions,
  roles = [],
  trigger,
}: RolePermissionsDialogProps) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [selectedResource, setSelectedResource] = useState<string>("all")
  const [selectedAppFilter, setSelectedAppFilter] = useState<string>("all")
  const [copySourceRoleId, setCopySourceRoleId] = useState<string>("")
  const [copiedCodes, setCopiedCodes] = useState(false)

  // Local state initialized with current role's assigned permissions
  const [selectedCodes, setSelectedCodes] = useState<Set<string>>(
    () => new Set(role.permissions || [])
  )

  const defaultScopeForRole = useMemo(() => {
    if (role.appCode && allPermissions.some((p) => p.appCode === role.appCode)) {
      return role.appCode
    }
    return "all"
  }, [role.appCode, allPermissions])

  // Reset selection when dialog opens or role updates
  const handleOpenChange = (isOpen: boolean) => {
    setOpen(isOpen)
    if (isOpen) {
      setSelectedCodes(new Set(role.permissions || []))
      setSearch("")
      setError(null)
      setSelectedResource("all")
      setSelectedAppFilter(defaultScopeForRole)
      setCopySourceRoleId("")
      setCopiedCodes(false)
    }
  }

  const copyableRoles = useMemo(
    () =>
      roles
        .filter((r) => r.id !== role.id && (r.permissions?.length ?? 0) > 0)
        .sort((a, b) => a.code.localeCompare(b.code)),
    [roles, role.id]
  )

  const handleCopyFromRole = (mode: "merge" | "replace") => {
    const sourceRole = copyableRoles.find((r) => r.id === copySourceRoleId)
    if (!sourceRole) return
    const { matchedCodes } = resolveClonedPermissionsForTargetApp(
      sourceRole.permissions ?? [],
      allPermissions,
      role.appCode ?? undefined
    )
    setSelectedCodes((prev) => {
      const next = mode === "replace" ? new Set<string>() : new Set(prev)
      for (const code of matchedCodes) next.add(code)
      return next
    })
  }

  const handleCopySelectedCodes = () => {
    const payload = Array.from(selectedCodes).sort().join(", ")
    if (!payload) return
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(payload).catch(() => {})
    }
    setCopiedCodes(true)
    setTimeout(() => setCopiedCodes(false), 1500)
  }

  const appFilters = useMemo(() => {
    const appCodes = Array.from(
      new Set(
        allPermissions
          .map((p) => p.appCode)
          .filter((c): c is string => typeof c === "string" && c.trim().length > 0)
      )
    ).sort()
    return ["all", "_global", ...appCodes]
  }, [allPermissions])

  // Extract distinct resource categories within the active app filter
  const resources = useMemo(() => {
    const base = allPermissions.filter((p) => {
      if (selectedAppFilter === "all") return true
      if (selectedAppFilter === "_global") return !p.appCode
      return p.appCode === selectedAppFilter
    })
    const list = Array.from(new Set(base.map((p) => p.resource))).sort()
    return ["all", ...list]
  }, [allPermissions, selectedAppFilter])

  // Filter permissions by app scope, search query, and resource
  const filteredPermissions = useMemo(() => {
    const q = search.trim().toLowerCase()
    return allPermissions.filter((p) => {
      const matchApp =
        selectedAppFilter === "all"
          ? true
          : selectedAppFilter === "_global"
            ? !p.appCode
            : p.appCode === selectedAppFilter
      if (!matchApp) return false
      const matchResource = selectedResource === "all" || p.resource === selectedResource
      if (!matchResource) return false
      if (!q) return true
      return (
        p.code.toLowerCase().includes(q) ||
        p.resource.toLowerCase().includes(q) ||
        p.action.toLowerCase().includes(q) ||
        (p.appCode && p.appCode.toLowerCase().includes(q)) ||
        (p.description && p.description.toLowerCase().includes(q))
      )
    })
  }, [allPermissions, search, selectedResource, selectedAppFilter])

  // Group filtered permissions by resource
  const groupedPermissions = useMemo(() => {
    const groups: Record<string, Permission[]> = {}
    for (const p of filteredPermissions) {
      if (!groups[p.resource]) groups[p.resource] = []
      groups[p.resource].push(p)
    }
    return groups
  }, [filteredPermissions])

  // Toggle single permission
  const handleToggle = (code: string) => {
    setSelectedCodes((prev) => {
      const next = new Set(prev)
      if (next.has(code)) {
        next.delete(code)
      } else {
        next.add(code)
      }
      return next
    })
  }

  // Select all currently filtered permissions
  const handleSelectAllFiltered = () => {
    setSelectedCodes((prev) => {
      const next = new Set(prev)
      for (const p of filteredPermissions) {
        next.add(p.code)
      }
      return next
    })
  }

  // Deselect all currently filtered permissions
  const handleDeselectAllFiltered = () => {
    setSelectedCodes((prev) => {
      const next = new Set(prev)
      for (const p of filteredPermissions) {
        next.delete(p.code)
      }
      return next
    })
  }

  // Toggle all permissions within a specific resource group
  const handleToggleGroup = (resource: string, perms: Permission[]) => {
    const allChecked = perms.every((p) => selectedCodes.has(p.code))
    setSelectedCodes((prev) => {
      const next = new Set(prev)
      for (const p of perms) {
        if (allChecked) {
          next.delete(p.code)
        } else {
          next.add(p.code)
        }
      }
      return next
    })
  }

  // Save permissions
  const handleSave = async () => {
    setLoading(true)
    setError(null)

    const codesArray = Array.from(selectedCodes)
    const res = await updateRolePermissionsAction(role.id, codesArray)

    setLoading(false)
    if (res.success) {
      setOpen(false)
    } else {
      setError(res.message || "Failed to update role permissions")
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          trigger ? (
            trigger
          ) : (
            <Button
              variant="outline"
              size="sm"
              className="font-mono text-xs gap-1.5 h-8 border-border/60 hover:border-primary/40"
            >
              <RiKey2Line className="size-3.5 text-primary" />
              Permissions ({role.permissions?.length ?? 0})
            </Button>
          )
        }
      />
      <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="p-6 pb-4 border-b border-border/50">
          <div className="flex items-center justify-between gap-4">
            <div>
              <DialogTitle className="font-heading text-lg flex flex-wrap items-center gap-2">
                <RiShieldCheckLine className="size-5 text-primary" />
                Manage Permissions: {role.name}
                {role.appCode ? (
                  <Badge
                    variant="outline"
                    className="font-mono text-[10px] border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                  >
                    <RiAppsLine className="mr-1 size-3" />
                    {role.appCode}
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="font-mono text-[10px] text-muted-foreground">
                    <RiGlobalLine className="mr-1 size-3" />
                    Platform Global
                  </Badge>
                )}
              </DialogTitle>
              <DialogDescription className="font-mono text-xs text-muted-foreground mt-1">
                Configure assigned security permission codes for role{" "}
                <span className="font-semibold text-foreground">{role.code}</span>.
              </DialogDescription>
            </div>
            <Badge variant="outline" className="font-mono text-xs shrink-0">
              {selectedCodes.size} / {allPermissions.length} selected
            </Badge>
          </div>
        </DialogHeader>

        {error && (
          <div className="mx-6 mt-3 font-mono text-xs text-destructive bg-destructive/10 p-2.5 rounded-none border border-destructive/20">
            {error}
          </div>
        )}

        {/* Filter and Category Controls */}
        <div className="px-6 py-3 border-b border-border/40 space-y-3 bg-muted/20">
          <div className="flex flex-col sm:flex-row items-center gap-2.5">
            <div className="relative flex-1 w-full">
              <RiSearchLine className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
              <Input
                placeholder="Search permissions by code, resource, action, description..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9 h-9 font-mono text-xs"
              />
            </div>
            <div className="flex items-center gap-1.5 w-full sm:w-auto shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleSelectAllFiltered}
                className="font-mono text-xs h-9 flex-1 sm:flex-initial rounded-none shadow-none"
              >
                <RiCheckDoubleLine className="mr-1 size-3.5 text-emerald-500" />
                Select All
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDeselectAllFiltered}
                className="font-mono text-xs h-9 flex-1 sm:flex-initial rounded-none shadow-none"
              >
                <RiCloseCircleLine className="mr-1 size-3.5 text-muted-foreground" />
                Clear
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={selectedCodes.size === 0}
                onClick={handleCopySelectedCodes}
                title="Copy checked permission codes to clipboard"
                className="font-mono text-xs h-9 flex-1 sm:flex-initial rounded-none shadow-none"
              >
                {copiedCodes ? (
                  <RiCheckLine className="mr-1 size-3.5 text-emerald-500" />
                ) : (
                  <RiFileCopyLine className="mr-1 size-3.5 text-primary" />
                )}
                {copiedCodes ? "Copied" : "Copy"}
              </Button>
            </div>
          </div>

          {copyableRoles.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 border border-border/50 bg-background/80 p-2">
              <span className="font-mono text-[11px] text-muted-foreground shrink-0">
                Copy from Role:
              </span>
              <select
                aria-label="Copy permissions from another role"
                value={copySourceRoleId}
                onChange={(e) => setCopySourceRoleId(e.target.value)}
                className="h-7 flex-1 min-w-[160px] rounded-none border border-input bg-background px-2 font-mono text-[11px] text-foreground shadow-none"
              >
                <option value="">Select role to copy permissions from...</option>
                {copyableRoles.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} ({r.permissions?.length ?? 0} perms
                    {r.appCode ? ` · ${r.appCode}` : " · Global"})
                  </option>
                ))}
              </select>
              <Button
                type="button"
                size="xs"
                variant="outline"
                disabled={!copySourceRoleId}
                onClick={() => handleCopyFromRole("merge")}
                className="h-7 rounded-none font-mono text-[11px] shadow-none"
              >
                Merge
              </Button>
              <Button
                type="button"
                size="xs"
                variant="outline"
                disabled={!copySourceRoleId}
                onClick={() => handleCopyFromRole("replace")}
                className="h-7 rounded-none font-mono text-[11px] shadow-none"
              >
                Replace
              </Button>
            </div>
          )}

          {/* Scope & Resource Filter Dropdowns */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {appFilters.length > 2 && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="role-perms-scope-select"
                  className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground shrink-0"
                >
                  Scope:
                </label>
                <select
                  id="role-perms-scope-select"
                  value={selectedAppFilter}
                  onChange={(e) => {
                    setSelectedAppFilter(e.target.value)
                    setSelectedResource("all")
                  }}
                  className="h-9 flex-1 rounded-none border border-input bg-background px-2.5 font-mono text-xs text-foreground outline-none"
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

            <div className="flex items-center gap-2">
              <label
                htmlFor="role-perms-resource-select"
                className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground shrink-0"
              >
                Resource:
              </label>
              <select
                id="role-perms-resource-select"
                value={selectedResource}
                onChange={(e) => setSelectedResource(e.target.value)}
                className="h-9 flex-1 rounded-none border border-input bg-background px-2.5 font-mono text-xs text-foreground outline-none"
              >
                {resources.map((res) => (
                  <option key={res} value={res}>
                    {res === "all" ? "All Resources" : res}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Permissions List with Checkboxes */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {filteredPermissions.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground font-mono text-xs">
              No permissions found matching &quot;{search}&quot;.
            </div>
          ) : (
            Object.entries(groupedPermissions).map(([resource, perms]) => {
              const allGroupChecked = perms.every((p) => selectedCodes.has(p.code))
              const someGroupChecked =
                !allGroupChecked && perms.some((p) => selectedCodes.has(p.code))

              return (
                <div
                  key={resource}
                  className="rounded-none border border-border/50 bg-card overflow-hidden"
                >
                  {/* Group Header */}
                  <div className="flex items-center justify-between px-3.5 py-2.5 bg-muted/40 border-b border-border/40">
                    <div className="flex items-center gap-2">
                      <Checkbox
                        id={`group-${resource}`}
                        checked={allGroupChecked}
                        indeterminate={someGroupChecked}
                        onCheckedChange={() => handleToggleGroup(resource, perms)}
                      />
                      <label
                        htmlFor={`group-${resource}`}
                        className="font-mono text-xs font-semibold uppercase tracking-wider text-foreground cursor-pointer select-none"
                      >
                        {resource} ({perms.filter((p) => selectedCodes.has(p.code)).length} / {perms.length})
                      </label>
                    </div>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      Module: {resource}
                    </span>
                  </div>

                  {/* Group Items */}
                  <div className="divide-y divide-border/30">
                    {perms.map((p) => {
                      const isChecked = selectedCodes.has(p.code)
                      return (
                        <div
                          key={p.code}
                          onClick={() => handleToggle(p.code)}
                          className={`flex items-start gap-3 p-3 transition-colors cursor-pointer select-none ${
                            isChecked
                              ? "bg-primary/5 hover:bg-primary/10"
                              : "hover:bg-muted/30"
                          }`}
                        >
                          <Checkbox
                            id={`perm-${p.code}`}
                            checked={isChecked}
                            onCheckedChange={() => handleToggle(p.code)}
                            onClick={(e) => e.stopPropagation()}
                            className="mt-0.5"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge
                                variant={isChecked ? "default" : "outline"}
                                className={`font-mono text-xs ${
                                  isChecked
                                    ? "bg-primary text-primary-foreground font-semibold"
                                    : "text-foreground"
                                }`}
                              >
                                {p.code}
                              </Badge>
                              <Badge
                                variant="secondary"
                                className="font-mono text-[10px] uppercase text-muted-foreground"
                              >
                                {p.action}
                              </Badge>
                              {p.appCode && (
                                <Badge
                                  variant="outline"
                                  className="font-mono text-[10px] border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                                >
                                  {p.appCode}
                                </Badge>
                              )}
                            </div>
                            {p.description && (
                              <p className="font-sans text-xs text-muted-foreground mt-1">
                                {p.description}
                              </p>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Dialog Footer */}
        <DialogFooter className="p-4 px-6 border-t border-border/50 bg-muted/20 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="font-mono text-xs text-muted-foreground flex items-center gap-2">
            <span className="size-2 rounded-full bg-primary inline-block" />
            <span>
              <strong>{selectedCodes.size}</strong> permission
              {selectedCodes.size === 1 ? "" : "s"} selected
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOpen(false)}
              disabled={loading}
              className="font-mono text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSave}
              disabled={loading}
              className="font-mono text-xs"
            >
              {loading ? (
                <>
                  <RiLoader4Line className="mr-1.5 size-4 animate-spin" /> Saving...
                </>
              ) : (
                "Save Permissions"
              )}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
