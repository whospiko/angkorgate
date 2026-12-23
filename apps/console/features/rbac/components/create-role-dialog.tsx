"use client"

import { useMemo, useState } from "react"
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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import {
  RiAddLine,
  RiBuilding2Line,
  RiFileCopyLine,
  RiLoader4Line,
  RiSearchLine,
  RiShieldKeyholeLine,
} from "@remixicon/react"
import type { AppSetting } from "@/features/apps/types/apps.types"
import { useTenantContext } from "@/features/tenants"
import type { Permission, Role } from "../types/rbac.types"
import {
  buildDuplicateRoleCode,
  buildDuplicateRoleName,
  resolveClonedPermissionsForTargetApp,
} from "../lib/rbac-clone.helpers"
import { createRoleAction } from "../server/rbac-actions"

interface CreateRoleDialogProps {
  permissions?: Permission[]
  apps?: AppSetting[]
  roles?: Role[]
  defaultAppCode?: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
  initialDuplicateRole?: Role | null
  trigger?: React.ReactElement | null
}

export function CreateRoleDialog({
  permissions = [],
  apps = [],
  roles = [],
  defaultAppCode = "",
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  initialDuplicateRole = null,
  trigger,
}: CreateRoleDialogProps) {
  const [internalOpen, setInternalOpen] = useState(false)
  const isControlled = controlledOpen !== undefined
  const open = isControlled ? controlledOpen : internalOpen

  const { activeTenant } = useTenantContext()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const existingRoleCodes = useMemo(() => roles.map((r) => r.code), [roles])

  const initialTargetApp = initialDuplicateRole
    ? defaultAppCode || initialDuplicateRole.appCode || ""
    : defaultAppCode
  const initialResolved = useMemo(() => {
    if (!initialDuplicateRole) return { matchedCodes: [] as string[], mappedCount: 0 }
    return resolveClonedPermissionsForTargetApp(
      initialDuplicateRole.permissions ?? [],
      permissions,
      initialTargetApp
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [remapNotice, setRemapNotice] = useState<string | null>(
    initialResolved.mappedCount > 0
      ? `Mapped ${initialResolved.mappedCount} matching permission(s) to ${initialTargetApp}.`
      : null
  )

  const [templateRoleId, setTemplateRoleId] = useState(initialDuplicateRole?.id ?? "")
  const [code, setCode] = useState(
    initialDuplicateRole
      ? buildDuplicateRoleCode(
          initialDuplicateRole.code,
          roles.map((r) => r.code)
        )
      : ""
  )
  const [appCode, setAppCode] = useState(initialTargetApp)
  const suggestedRolePrefix = useMemo(() => {
    const raw =
      (appCode ? appCode.replace(/-(app|web|api|portal|service)$/i, "") : "") ||
      (activeTenant && !activeTenant.isDefault ? activeTenant.slug : "")
    const clean = raw
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
    return clean ? `${clean}_` : ""
  }, [appCode, activeTenant])
  const [name, setName] = useState(
    initialDuplicateRole ? buildDuplicateRoleName(initialDuplicateRole.name) : ""
  )
  const [description, setDescription] = useState(initialDuplicateRole?.description ?? "")
  const [selectedCodes, setSelectedCodes] = useState<Set<string>>(
    () => new Set(initialResolved.matchedCodes)
  )
  const [search, setSearch] = useState("")

  const applyRoleTemplate = (sourceRole: Role, targetApp: string) => {
    setTemplateRoleId(sourceRole.id)
    setAppCode(targetApp)
    setCode(buildDuplicateRoleCode(sourceRole.code, existingRoleCodes))
    setName(buildDuplicateRoleName(sourceRole.name))
    setDescription(sourceRole.description || "")
    const resolved = resolveClonedPermissionsForTargetApp(
      sourceRole.permissions ?? [],
      permissions,
      targetApp
    )
    setSelectedCodes(new Set(resolved.matchedCodes))
    setRemapNotice(
      resolved.mappedCount > 0
        ? `Mapped ${resolved.mappedCount} matching permission(s) to ${targetApp}.`
        : null
    )
  }

  const resetBlankState = () => {
    setError(null)
    setSearch("")
    setRemapNotice(null)
    setTemplateRoleId("")
    setCode("")
    setName("")
    setDescription("")
    setAppCode(defaultAppCode)
    setSelectedCodes(new Set())
  }

  const setOpen = (next: boolean) => {
    if (next) {
      if (initialDuplicateRole) {
        applyRoleTemplate(
          initialDuplicateRole,
          defaultAppCode || initialDuplicateRole.appCode || ""
        )
      } else {
        resetBlankState()
      }
    } else {
      setError(null)
      setRemapNotice(null)
    }
    if (!isControlled) {
      setInternalOpen(next)
    }
    controlledOnOpenChange?.(next)
  }

  const handleAppChange = (nextApp: string) => {
    setAppCode(nextApp)
    if (selectedCodes.size > 0 && nextApp) {
      const resolved = resolveClonedPermissionsForTargetApp(
        Array.from(selectedCodes),
        permissions,
        nextApp
      )
      setSelectedCodes(new Set(resolved.matchedCodes))
      setRemapNotice(
        resolved.mappedCount > 0
          ? `Remapped ${resolved.mappedCount} permission(s) to ${nextApp}.`
          : null
      )
    } else {
      setRemapNotice(null)
    }
  }

  const filteredPermissions = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = permissions.filter((p) => {
      if (q) {
        return (
          p.code.toLowerCase().includes(q) ||
          p.resource.toLowerCase().includes(q) ||
          p.action.toLowerCase().includes(q) ||
          (p.appCode && p.appCode.toLowerCase().includes(q))
        )
      }
      return true
    })

    if (!appCode) return list
    return [...list].sort((a, b) => {
      const aMatch = a.appCode === appCode ? 0 : 1
      const bMatch = b.appCode === appCode ? 0 : 1
      if (aMatch !== bMatch) return aMatch - bMatch
      return a.code.localeCompare(b.code)
    })
  }, [permissions, search, appCode])

  const handleToggle = (permCode: string) => {
    setSelectedCodes((prev) => {
      const next = new Set(prev)
      if (next.has(permCode)) next.delete(permCode)
      else next.add(permCode)
      return next
    })
  }

  const handleSelectFiltered = () => {
    const scoped = appCode
      ? filteredPermissions.filter((p) => p.appCode === appCode)
      : filteredPermissions
    const targets = scoped.length > 0 ? scoped : filteredPermissions
    setSelectedCodes((prev) => {
      const next = new Set(prev)
      for (const p of targets) next.add(p.code)
      return next
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const res = await createRoleAction({
      code: code.toUpperCase().trim(),
      appCode: appCode.trim() ? appCode.trim() : null,
      name: name.trim(),
      description: description.trim() || undefined,
      permissionCodes: Array.from(selectedCodes),
    })

    setLoading(false)
    if (res.success) {
      setOpen(false)
      setTemplateRoleId("")
      setCode("")
      setName("")
      setDescription("")
      setSelectedCodes(new Set())
      setSearch("")
      setAppCode(defaultAppCode)
    } else {
      setError(res.message || "Failed to create role")
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger !== null && (
        <DialogTrigger
          render={
            trigger ?? (
              <Button size="sm" className="rounded-none font-mono text-xs shadow-none">
                <RiAddLine className="mr-1.5 size-4" /> Create Role
              </Button>
            )
          }
        />
      )}
      <DialogContent className="sm:max-w-lg max-h-[90vh] flex flex-col p-0 overflow-hidden rounded-none border-border shadow-none">
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <DialogHeader className="p-6 pb-4 border-b border-border/50">
            <DialogTitle className="font-heading text-lg flex items-center gap-2">
              <RiShieldKeyholeLine className="size-5 text-primary" />
              {initialDuplicateRole ? "Duplicate RBAC Role" : "Define RBAC Role"}
            </DialogTitle>
            <DialogDescription className="font-mono text-xs">
              Create a new security role or copy configuration &amp; permissions from an existing role.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto p-6 space-y-4 font-mono text-xs">
            <div className="flex items-center justify-between rounded-none border border-border/60 bg-muted/20 px-3 py-2">
              <span className="text-muted-foreground">Target Workspace</span>
              <Badge variant="outline" className="font-mono text-[11px] gap-1">
                <RiBuilding2Line className="size-3 text-primary" />
                {activeTenant
                  ? `${activeTenant.name} (${activeTenant.slug})`
                  : "Default Workspace (default)"}
              </Badge>
            </div>

            {error && (
              <div className="font-mono text-xs text-destructive bg-destructive/10 p-2.5 rounded-none border border-destructive/20">
                {error}
              </div>
            )}

            {remapNotice && (
              <div className="font-mono text-xs text-primary bg-primary/10 p-2.5 rounded-none border border-primary/25">
                {remapNotice}
              </div>
            )}

            {roles.length > 0 && (
              <div className="grid gap-1.5 rounded-none border border-border/60 bg-muted/20 p-3">
                <Label htmlFor="copy-role-template" className="flex items-center gap-1.5">
                  <RiFileCopyLine className="size-3.5 text-primary" />
                  Copy From Existing Role (optional)
                </Label>
                <div className="flex items-center gap-2">
                  <select
                    id="copy-role-template"
                    value={templateRoleId}
                    onChange={(e) => {
                      const chosen = roles.find((r) => r.id === e.target.value)
                      if (chosen) {
                        applyRoleTemplate(chosen, appCode || chosen.appCode || "")
                      } else {
                        setTemplateRoleId("")
                      }
                    }}
                    className="flex h-9 flex-1 rounded-none border border-input bg-background px-3 py-1 font-mono text-xs text-foreground shadow-none"
                  >
                    <option value="">Start blank (custom role)</option>
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.code} — {r.name} ({r.permissions?.length ?? 0} perms
                        {r.appCode ? ` · ${r.appCode}` : " · Global"})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="grid gap-2">
              <Label htmlFor="create-role-app">Application Scope</Label>
              <select
                id="create-role-app"
                value={appCode}
                onChange={(e) => handleAppChange(e.target.value)}
                className="flex h-9 w-full rounded-none border border-input bg-background px-3 py-1 font-mono text-xs text-foreground shadow-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">Platform Global (Console / Shared)</option>
                {apps.map((app) => (
                  <option key={app.appCode} value={app.appCode}>
                    {app.appCode} ({app.name})
                  </option>
                ))}
              </select>
              <span className="text-[10px] text-muted-foreground">
                Scope this role to a specific client app (e.g. clinic-app) so administrators know which app uses it.
              </span>
            </div>

            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="create-role-code">Role Code (UPPER_SNAKE_CASE)</Label>
                {suggestedRolePrefix && !code.startsWith(suggestedRolePrefix) && (
                  <button
                    type="button"
                    onClick={() =>
                      setCode((prev) =>
                        prev.trim()
                          ? `${suggestedRolePrefix}${prev.trim().replace(/^_+/, "")}`
                          : suggestedRolePrefix
                      )
                    }
                    className="font-mono text-[10px] text-primary hover:underline cursor-pointer"
                  >
                    + Prefix {suggestedRolePrefix}
                  </button>
                )}
              </div>
              <Input
                id="create-role-code"
                placeholder={suggestedRolePrefix ? `${suggestedRolePrefix}MANAGER` : "CLINIC_DOCTOR"}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                className="rounded-none shadow-none"
                required
              />
              <span className="text-[10px] text-muted-foreground">
                {suggestedRolePrefix
                  ? `Recommended: prefix with ${suggestedRolePrefix} to avoid code conflicts across workspaces.`
                  : "Example: CLINIC_ADMIN, DOCTOR, SHORT_COURSE_STAFF"}
              </span>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="create-role-name">Role Name</Label>
              <Input
                id="create-role-name"
                placeholder="Clinic Doctor"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="rounded-none shadow-none"
                required
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="create-role-desc">Description</Label>
              <Input
                id="create-role-desc"
                placeholder="Clinical access to patients and encounters"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="rounded-none shadow-none"
              />
            </div>

            {permissions.length > 0 && (
              <div className="pt-2 border-t border-border/40 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Label>Attach Permissions ({selectedCodes.size} selected)</Label>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={handleSelectFiltered}
                      className="h-6 rounded-none font-mono text-[10px] shadow-none"
                    >
                      {appCode ? `Select ${appCode}` : "Select Visible"}
                    </Button>
                    {selectedCodes.size > 0 && (
                      <Button
                        type="button"
                        size="xs"
                        variant="ghost"
                        onClick={() => setSelectedCodes(new Set())}
                        className="h-6 rounded-none font-mono text-[10px] shadow-none"
                      >
                        Clear
                      </Button>
                    )}
                  </div>
                </div>

                <div className="relative">
                  <RiSearchLine className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Search permissions..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="pl-8 h-8 text-xs font-mono rounded-none shadow-none"
                  />
                </div>

                <div className="max-h-48 overflow-y-auto rounded-none border border-border/50 divide-y divide-border/30 bg-muted/20">
                  {filteredPermissions.map((p) => {
                    const checked = selectedCodes.has(p.code)
                    return (
                      <div
                        key={p.code}
                        onClick={() => handleToggle(p.code)}
                        className={`flex items-center gap-2.5 p-2 transition-colors cursor-pointer select-none ${
                          checked ? "bg-primary/5" : "hover:bg-muted/40"
                        }`}
                      >
                        <Checkbox
                          id={`new-perm-${p.code}`}
                          checked={checked}
                          onCheckedChange={() => handleToggle(p.code)}
                          onClick={(e) => e.stopPropagation()}
                        />
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge
                              variant={checked ? "default" : "outline"}
                              className="rounded-none font-mono text-[11px] py-0"
                            >
                              {p.code}
                            </Badge>
                            {p.appCode && (
                              <Badge
                                variant="secondary"
                                className="rounded-none font-mono text-[10px] py-0 text-sky-700 dark:text-sky-300"
                              >
                                {p.appCode}
                              </Badge>
                            )}
                            <span className="text-[10px] text-muted-foreground uppercase">
                              {p.action}
                            </span>
                          </div>
                          {p.description && (
                            <p className="text-[10px] text-muted-foreground truncate font-sans">
                              {p.description}
                            </p>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="p-4 px-6 border-t border-border/50 bg-muted/20">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOpen(false)}
              disabled={loading}
              className="rounded-none font-mono text-xs shadow-none"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={loading}
              className="rounded-none font-mono text-xs shadow-none"
            >
              {loading ? (
                <>
                  <RiLoader4Line className="mr-1.5 size-4 animate-spin" /> Saving...
                </>
              ) : initialDuplicateRole ? (
                "Create Duplicate Role"
              ) : (
                "Save Role"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
