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
  RiShieldCheckLine,
  RiSparklingLine,
  RiStackLine,
} from "@remixicon/react"
import type { AppSetting } from "@/features/apps/types/apps.types"
import { useTenantContext } from "@/features/tenants"
import type { CreatePermissionInput, Permission, Role } from "../types/rbac.types"
import {
  buildClonedPermissionInputs,
  collectSourcePermissions,
  extractPermissionPrefix,
  PERMISSION_SEGMENT_RE,
  sanitizePermissionSegment,
  suggestPermissionPrefix,
} from "../lib/rbac-clone.helpers"
import { createPermissionAction, createPermissionsBulkAction } from "../server/rbac-actions"

const CLINIC_PRESET_ITEMS = [
  { resource: "patients", action: "read", description: "View patients and profiles" },
  { resource: "patients", action: "write", description: "Create or update patients" },
  { resource: "appointments", action: "read", description: "View appointments & schedules" },
  { resource: "appointments", action: "write", description: "Create, reschedule, or check in appointments" },
  { resource: "encounters", action: "write", description: "Author clinical notes and encounters" },
  { resource: "invoices", action: "read", description: "View invoices and receipts" },
  { resource: "invoices", action: "write", description: "Create invoices and collect payments" },
  { resource: "inventory", action: "manage", description: "Manage medications and clinic stock" },
  { resource: "hr", action: "manage", description: "Manage staff, doctors, and commissions" },
  { resource: "reports", action: "read", description: "View revenue and operational analytics" },
  { resource: "settings", action: "manage", description: "Configure clinic settings and rooms" },
] as const

const SHORTCOURSE_PRESET_ITEMS = [
  { resource: "dashboard", action: "read", description: "View admin dashboard KPIs" },
  { resource: "courses", action: "manage", description: "Create, edit, publish, and delete courses" },
  { resource: "tracks", action: "manage", description: "Manage course tracks and categories" },
  { resource: "offerings", action: "manage", description: "Manage program offerings" },
  { resource: "batches", action: "manage", description: "Manage batch terms and cohorts" },
  { resource: "sessions", action: "manage", description: "Manage class sessions and timetables" },
  { resource: "registrations", action: "manage", description: "Review, approve, and manage registrations" },
  { resource: "uploads", action: "manage", description: "Upload and manage media assets" },
  { resource: "settings", action: "manage", description: "Manage site and homepage settings" },
] as const

const STANDARD_BATCH_ACTIONS = ["read", "write", "delete", "manage", "export"] as const

interface CreatePermissionDialogProps {
  apps?: AppSetting[]
  defaultAppCode?: string
  existingPermissions?: Permission[]
  roles?: Role[]
  open?: boolean
  onOpenChange?: (open: boolean) => void
  initialDuplicatePermission?: Permission | null
  trigger?: React.ReactElement | null
}

export function CreatePermissionDialog({
  apps = [],
  defaultAppCode = "",
  existingPermissions = [],
  roles = [],
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  initialDuplicatePermission = null,
  trigger,
}: CreatePermissionDialogProps) {
  const { activeTenant } = useTenantContext()
  const [internalOpen, setInternalOpen] = useState(false)
  const isControlled = controlledOpen !== undefined
  const open = isControlled ? controlledOpen : internalOpen

  const [mode, setMode] = useState<"single" | "copy" | "batch" | "preset">("single")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [presetMessage, setPresetMessage] = useState<string | null>(null)

  const initialTargetApp = initialDuplicatePermission
    ? defaultAppCode || initialDuplicatePermission.appCode || ""
    : defaultAppCode
  const initialPrefix = initialDuplicatePermission
    ? initialTargetApp
      ? suggestPermissionPrefix(initialTargetApp)
      : extractPermissionPrefix(initialDuplicatePermission.code)
    : suggestPermissionPrefix(defaultAppCode)

  const [selectedAppCode, setSelectedAppCode] = useState(initialTargetApp)
  const [prefix, setPrefix] = useState(initialPrefix)
  const [resource, setResource] = useState(initialDuplicatePermission?.resource ?? "")
  const [action, setAction] = useState(initialDuplicatePermission?.action ?? "")
  const [description, setDescription] = useState(initialDuplicatePermission?.description ?? "")

  // Copy / Clone state
  const [copySourceType, setCopySourceType] = useState<"scope" | "role">("scope")
  const [copySourceScope, setCopySourceScope] = useState<string>("_global")
  const [copySourceRoleId, setCopySourceRoleId] = useState<string>("")
  const [copySearch, setCopySearch] = useState("")
  const [selectedCopyCodes, setSelectedCopyCodes] = useState<Set<string>>(new Set())

  // Batch & Preset state
  const [batchResourcesText, setBatchResourcesText] = useState("patients, appointments, invoices")
  const [selectedBatchActions, setSelectedBatchActions] = useState<string[]>(["read", "write"])
  const [customBatchActionsText, setCustomBatchActionsText] = useState("")
  const [presetKey, setPresetKey] = useState<"clinic" | "shortcourse">(
    defaultAppCode.includes("short") ? "shortcourse" : "clinic"
  )

  const availableSourceScopes = useMemo(() => {
    const scopes = new Set<string>(["_global"])
    for (const app of apps) {
      if (app.appCode) scopes.add(app.appCode)
    }
    for (const perm of existingPermissions) {
      if (perm.appCode) scopes.add(perm.appCode)
    }
    return Array.from(scopes)
  }, [apps, existingPermissions])

  const rolesWithPerms = useMemo(
    () =>
      roles
        .filter((r) => (r.permissions?.length ?? 0) > 0)
        .sort((a, b) => a.code.localeCompare(b.code)),
    [roles]
  )

  const existingCodeSet = useMemo(
    () => new Set(existingPermissions.map((p) => p.code.trim().toLowerCase())),
    [existingPermissions]
  )

  const initializeDialogState = (dupPerm: Permission | null) => {
    setError(null)
    setPresetMessage(null)

    if (dupPerm) {
      const targetApp = defaultAppCode || dupPerm.appCode || ""
      setMode("single")
      setSelectedAppCode(targetApp)
      setPrefix(
        targetApp
          ? suggestPermissionPrefix(targetApp)
          : extractPermissionPrefix(dupPerm.code)
      )
      setResource(dupPerm.resource)
      setAction(dupPerm.action)
      setDescription(dupPerm.description || "")
      return
    }

    setMode("single")
    setSelectedAppCode(defaultAppCode)
    setPrefix(suggestPermissionPrefix(defaultAppCode))
    setResource("")
    setAction("")
    setDescription("")
    if (defaultAppCode.includes("short")) {
      setPresetKey("shortcourse")
    } else if (defaultAppCode.includes("clinic") || defaultAppCode.includes("angkorsmile")) {
      setPresetKey("clinic")
    }

    const fallbackSourceScope =
      availableSourceScopes.find(
        (scope) =>
          scope !== (defaultAppCode || "_global") &&
          existingPermissions.some((p) => (scope === "_global" ? !p.appCode : p.appCode === scope))
      ) ?? "_global"
    setCopySourceScope(fallbackSourceScope)
    setCopySourceRoleId(rolesWithPerms[0]?.id ?? "")
    setCopySearch("")
    setSelectedCopyCodes(new Set())
  }

  const setOpen = (next: boolean) => {
    if (next) {
      initializeDialogState(initialDuplicatePermission)
    } else {
      setError(null)
      setPresetMessage(null)
    }
    if (!isControlled) {
      setInternalOpen(next)
    }
    controlledOnOpenChange?.(next)
  }

  const handleAppChange = (nextAppCode: string) => {
    setSelectedAppCode(nextAppCode)
    setPrefix(suggestPermissionPrefix(nextAppCode))
    if (nextAppCode.includes("short")) {
      setPresetKey("shortcourse")
    } else if (nextAppCode.includes("clinic") || nextAppCode.includes("angkorsmile")) {
      setPresetKey("clinic")
    }
  }

  const cleanPrefix = prefix.trim().toLowerCase()
  const cleanResource = resource.trim().toLowerCase()
  const cleanAction = action.trim().toLowerCase()

  const computedCode =
    cleanResource && cleanAction
      ? cleanPrefix
        ? `${cleanPrefix}:${cleanResource}:${cleanAction}`
        : `${cleanResource}:${cleanAction}`
      : ""

  // Copy / Clone source & target previews
  const sourcePermissions = useMemo(
    () =>
      collectSourcePermissions({
        sourceType: copySourceType,
        sourceScope: copySourceScope,
        sourceRoleId: copySourceRoleId,
        allPermissions: existingPermissions,
        roles,
      }),
    [copySourceType, copySourceScope, copySourceRoleId, existingPermissions, roles]
  )

  const filteredSourcePermissions = useMemo(() => {
    const q = copySearch.trim().toLowerCase()
    if (!q) return sourcePermissions
    return sourcePermissions.filter(
      (p) =>
        p.code.toLowerCase().includes(q) ||
        p.resource.toLowerCase().includes(q) ||
        p.action.toLowerCase().includes(q) ||
        (p.description && p.description.toLowerCase().includes(q))
    )
  }, [sourcePermissions, copySearch])

  const selectedSourceItems = useMemo(
    () => sourcePermissions.filter((p) => selectedCopyCodes.has(p.code)),
    [sourcePermissions, selectedCopyCodes]
  )

  const clonedPreviewItems = useMemo(
    () =>
      buildClonedPermissionInputs(selectedSourceItems, {
        targetAppCode: selectedAppCode || undefined,
        targetPrefix: cleanPrefix,
        existingCodes: existingCodeSet,
      }),
    [selectedSourceItems, selectedAppCode, cleanPrefix, existingCodeSet]
  )

  const handleToggleCopyCode = (code: string) => {
    setSelectedCopyCodes((prev) => {
      const next = new Set(prev)
      if (next.has(code)) next.delete(code)
      else next.add(code)
      return next
    })
  }

  const handleSelectAllCopy = () => {
    setSelectedCopyCodes((prev) => {
      const next = new Set(prev)
      for (const p of filteredSourcePermissions) {
        next.add(p.code)
      }
      return next
    })
  }

  const handleClearCopy = () => {
    setSelectedCopyCodes(new Set())
  }

  // Batch items
  const batchItems = useMemo<CreatePermissionInput[]>(() => {
    const resList = Array.from(
      new Set(
        batchResourcesText
          .split(/[\n,;]+/)
          .map(sanitizePermissionSegment)
          .filter((s) => PERMISSION_SEGMENT_RE.test(s))
      )
    )

    const customActions = customBatchActionsText
      .split(/[\n,;]+/)
      .map(sanitizePermissionSegment)
      .filter((s) => PERMISSION_SEGMENT_RE.test(s))

    const actList = Array.from(new Set([...selectedBatchActions, ...customActions]))

    const items: CreatePermissionInput[] = []
    for (const res of resList) {
      for (const act of actList) {
        const code = cleanPrefix ? `${cleanPrefix}:${res}:${act}` : `${res}:${act}`
        items.push({
          code,
          appCode: selectedAppCode || undefined,
          resource: res,
          action: act,
          description: `Allows ${act} access on ${res}`,
        })
      }
    }
    return items
  }, [batchResourcesText, selectedBatchActions, customBatchActionsText, cleanPrefix, selectedAppCode])

  const handleToggleBatchAction = (act: string) => {
    setSelectedBatchActions((prev) =>
      prev.includes(act) ? prev.filter((item) => item !== act) : [...prev, act]
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setPresetMessage(null)

    if (mode === "single") {
      const res = await createPermissionAction({
        code: computedCode,
        appCode: selectedAppCode || undefined,
        resource: cleanResource,
        action: cleanAction,
        description: description.trim() || undefined,
      })

      setLoading(false)
      if (res.success) {
        setOpen(false)
        setResource("")
        setAction("")
        setDescription("")
      } else {
        setError(res.message || "Failed to create permission")
      }
      return
    }

    if (mode === "copy") {
      if (clonedPreviewItems.length === 0) {
        setLoading(false)
        setError("Select at least one permission from the source list to copy.")
        return
      }
      const payload: CreatePermissionInput[] = clonedPreviewItems.map((item) => ({
        code: item.code,
        ...(item.appCode ? { appCode: item.appCode } : {}),
        resource: item.resource,
        action: item.action,
        description: item.description,
      }))
      const res = await createPermissionsBulkAction(payload)
      setLoading(false)
      if (res.success) {
        setPresetMessage(
          `Copied ${res.created ?? 0} new permission(s), skipped ${res.skipped ?? 0} existing.`
        )
      } else {
        setError(res.message || "Failed to copy selected permissions")
      }
      return
    }

    if (mode === "batch") {
      if (batchItems.length === 0) {
        setLoading(false)
        setError("Specify at least one valid resource and one action.")
        return
      }
      const res = await createPermissionsBulkAction(batchItems)
      setLoading(false)
      if (res.success) {
        setPresetMessage(
          `Created ${res.created ?? 0} new permission(s), skipped ${res.skipped ?? 0} existing.`
        )
      } else {
        setError(res.message || "Failed to create batch permissions")
      }
      return
    }

    const template = presetKey === "clinic" ? CLINIC_PRESET_ITEMS : SHORTCOURSE_PRESET_ITEMS
    const targetPrefix = cleanPrefix || (presetKey === "clinic" ? "clinic" : "sc")
    const payload: CreatePermissionInput[] = template.map((item) => ({
      code: `${targetPrefix}:${item.resource}:${item.action}`,
      appCode: selectedAppCode || undefined,
      resource: item.resource,
      action: item.action,
      description: item.description,
    }))

    const res = await createPermissionsBulkAction(payload)
    setLoading(false)
    if (res.success) {
      setPresetMessage(
        `Seeded ${res.created ?? 0} new permission(s), skipped ${res.skipped ?? 0} existing.`
      )
    } else {
      setError(res.message || "Failed to seed app preset")
    }
  }

  const previewItems = presetKey === "clinic" ? CLINIC_PRESET_ITEMS : SHORTCOURSE_PRESET_ITEMS
  const previewPrefix = cleanPrefix || (presetKey === "clinic" ? "clinic" : "sc")
  const newCopyCount = clonedPreviewItems.filter((item) => !item.alreadyExists).length

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger !== null && (
        <DialogTrigger
          render={
            trigger ?? (
              <Button size="sm" className="rounded-none font-mono text-xs shadow-none">
                <RiAddLine className="mr-1.5 size-4" /> Create Permission
              </Button>
            )
          }
        />
      )}
      <DialogContent className="sm:max-w-xl max-h-[90vh] flex flex-col p-0 overflow-hidden rounded-none border-border shadow-none">
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden">
          <DialogHeader className="p-6 pb-4 border-b border-border/50">
            <DialogTitle className="font-heading text-lg flex items-center gap-2">
              <RiShieldCheckLine className="size-5 text-primary" />
              {initialDuplicatePermission
                ? `Duplicate Permission`
                : "Define RBAC Permission"}
            </DialogTitle>
            <DialogDescription className="font-mono text-xs">
              Create global (<code className="text-foreground">resource:action</code>), app-scoped (
              <code className="text-foreground">app:resource:action</code>), or clone existing permissions.
            </DialogDescription>
          </DialogHeader>

          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4 font-mono text-xs">
            <div className="flex items-center justify-between rounded-none border border-border/60 bg-muted/20 px-3 py-2">
              <span className="text-muted-foreground">Target Workspace</span>
              <Badge variant="outline" className="font-mono text-[11px] gap-1">
                <RiBuilding2Line className="size-3 text-primary" />
                {activeTenant
                  ? `${activeTenant.name} (${activeTenant.slug})`
                  : "Default Workspace (default)"}
              </Badge>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1 border border-border/60 bg-muted/30 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode("single")
                  setError(null)
                  setPresetMessage(null)
                }}
                className={`px-2 py-1.5 transition-colors cursor-pointer ${
                  mode === "single"
                    ? "bg-card text-foreground font-semibold border border-border/80"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Single
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("copy")
                  setError(null)
                  setPresetMessage(null)
                }}
                className={`inline-flex items-center justify-center gap-1.5 px-2 py-1.5 transition-colors cursor-pointer ${
                  mode === "copy"
                    ? "bg-card text-foreground font-semibold border border-border/80"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <RiFileCopyLine className="size-3.5 text-primary" />
                Copy / Clone
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("batch")
                  setError(null)
                  setPresetMessage(null)
                }}
                className={`inline-flex items-center justify-center gap-1.5 px-2 py-1.5 transition-colors cursor-pointer ${
                  mode === "batch"
                    ? "bg-card text-foreground font-semibold border border-border/80"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <RiStackLine className="size-3.5 text-primary" />
                Batch Matrix
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("preset")
                  setError(null)
                  setPresetMessage(null)
                }}
                className={`inline-flex items-center justify-center gap-1.5 px-2 py-1.5 transition-colors cursor-pointer ${
                  mode === "preset"
                    ? "bg-card text-foreground font-semibold border border-border/80"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <RiSparklingLine className="size-3.5 text-primary" />
                App Preset
              </button>
            </div>

            {initialDuplicatePermission && mode === "single" && (
              <div className="rounded-none border border-primary/30 bg-primary/5 p-2.5 text-xs text-foreground">
                Duplicating from{" "}
                <code className="font-semibold text-primary">
                  {initialDuplicatePermission.code}
                </code>
                . Pick a target application or adjust prefix/resource/action below.
              </div>
            )}

            {error && (
              <div className="font-mono text-xs text-destructive bg-destructive/10 p-2.5 rounded-none border border-destructive/20">
                {error}
              </div>
            )}

            {presetMessage && (
              <div className="font-mono text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 p-2.5 rounded-none border border-emerald-500/30">
                {presetMessage}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="perm-app">Target Application Scope</Label>
                <select
                  id="perm-app"
                  value={selectedAppCode}
                  onChange={(e) => handleAppChange(e.target.value)}
                  className="flex h-9 w-full rounded-none border border-input bg-background px-3 py-1 font-mono text-xs text-foreground shadow-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="">Platform Global (No App)</option>
                  {apps.map((app) => (
                    <option key={app.appCode} value={app.appCode}>
                      {app.appCode} ({app.name})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="perm-prefix">Target Namespace Prefix (optional)</Label>
                <Input
                  id="perm-prefix"
                  placeholder={mode === "preset" ? "clinic or sc" : "clinic (optional)"}
                  value={prefix}
                  onChange={(e) =>
                    setPrefix(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""))
                  }
                  className="rounded-none shadow-none"
                />
              </div>
            </div>

            {mode === "single" ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="grid gap-2">
                    <Label htmlFor="perm-resource">Resource Module</Label>
                    <Input
                      id="perm-resource"
                      placeholder="patients"
                      value={resource}
                      onChange={(e) => setResource(e.target.value.toLowerCase())}
                      className="rounded-none shadow-none"
                      required
                    />
                    <span className="text-[10px] text-muted-foreground">
                      e.g. patients, invoices, courses
                    </span>
                  </div>

                  <div className="grid gap-2">
                    <Label htmlFor="perm-action">Action Allowed</Label>
                    <Input
                      id="perm-action"
                      placeholder="read"
                      value={action}
                      onChange={(e) => setAction(e.target.value.toLowerCase())}
                      className="rounded-none shadow-none"
                      required
                    />
                    <span className="text-[10px] text-muted-foreground">
                      e.g. read, write, manage, delete
                    </span>
                  </div>
                </div>

                <div className="grid gap-2">
                  <Label>Permission Code Preview</Label>
                  <div className="p-2.5 rounded-none border border-border/60 bg-muted/30 flex items-center justify-between gap-2">
                    <span className="text-muted-foreground">Generated Code:</span>
                    <div className="flex items-center gap-2">
                      {computedCode && existingCodeSet.has(computedCode) && (
                        <Badge
                          variant="outline"
                          className="rounded-none font-mono text-[10px] border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                        >
                          Already Exists
                        </Badge>
                      )}
                      <Badge
                        variant={computedCode ? "default" : "outline"}
                        className="rounded-none font-mono text-xs"
                      >
                        {computedCode ||
                          (cleanPrefix ? `${cleanPrefix}:resource:action` : "resource:action")}
                      </Badge>
                    </div>
                  </div>
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="perm-desc">Human Description</Label>
                  <Input
                    id="perm-desc"
                    placeholder="Allows reading patient records"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="rounded-none shadow-none"
                  />
                </div>
              </div>
            ) : mode === "copy" ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border border-border/50 bg-muted/20 p-3">
                  <div className="grid gap-1.5">
                    <Label>Copy From Source</Label>
                    <div className="grid grid-cols-2 gap-1 border border-border/60 bg-background p-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setCopySourceType("scope")
                          setSelectedCopyCodes(new Set())
                        }}
                        className={`px-2 py-1 text-[11px] transition-colors cursor-pointer ${
                          copySourceType === "scope"
                            ? "bg-primary text-primary-foreground font-semibold"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        App / Global
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCopySourceType("role")
                          setSelectedCopyCodes(new Set())
                        }}
                        className={`px-2 py-1 text-[11px] transition-colors cursor-pointer ${
                          copySourceType === "role"
                            ? "bg-primary text-primary-foreground font-semibold"
                            : "text-muted-foreground hover:text-foreground"
                        }`}
                      >
                        Existing Role
                      </button>
                    </div>
                  </div>

                  <div className="grid gap-1.5">
                    <Label htmlFor="copy-source-select">
                      {copySourceType === "scope" ? "Source App / Scope" : "Source Role"}
                    </Label>
                    {copySourceType === "scope" ? (
                      <select
                        id="copy-source-select"
                        value={copySourceScope}
                        onChange={(e) => {
                          setCopySourceScope(e.target.value)
                          setSelectedCopyCodes(new Set())
                        }}
                        className="flex h-9 w-full rounded-none border border-input bg-background px-3 py-1 font-mono text-xs text-foreground shadow-none"
                      >
                        {availableSourceScopes.map((scope) => (
                          <option key={scope} value={scope}>
                            {scope === "_global" ? "Platform Global" : scope}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        id="copy-source-select"
                        value={copySourceRoleId}
                        onChange={(e) => {
                          setCopySourceRoleId(e.target.value)
                          setSelectedCopyCodes(new Set())
                        }}
                        className="flex h-9 w-full rounded-none border border-input bg-background px-3 py-1 font-mono text-xs text-foreground shadow-none"
                      >
                        {rolesWithPerms.length === 0 ? (
                          <option value="">No roles with permissions</option>
                        ) : (
                          rolesWithPerms.map((role) => (
                            <option key={role.id} value={role.id}>
                              {role.code} ({role.permissions?.length ?? 0} perms)
                              {role.appCode ? ` · ${role.appCode}` : " · Global"}
                            </option>
                          ))
                        )}
                      </select>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="relative flex-1 min-w-[180px]">
                    <RiSearchLine className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
                    <Input
                      placeholder="Filter source permissions..."
                      value={copySearch}
                      onChange={(e) => setCopySearch(e.target.value)}
                      className="h-8 pl-8 rounded-none font-mono text-xs shadow-none"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="xs"
                      variant="outline"
                      onClick={handleSelectAllCopy}
                      disabled={filteredSourcePermissions.length === 0}
                      className="h-8 rounded-none font-mono text-[11px] shadow-none"
                    >
                      Select All ({filteredSourcePermissions.length})
                    </Button>
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      onClick={handleClearCopy}
                      disabled={selectedCopyCodes.size === 0}
                      className="h-8 rounded-none font-mono text-[11px] shadow-none"
                    >
                      Clear
                    </Button>
                  </div>
                </div>

                <div className="max-h-52 overflow-y-auto rounded-none border border-border/60 divide-y divide-border/40 bg-muted/20">
                  {filteredSourcePermissions.length === 0 ? (
                    <div className="p-4 text-center text-xs text-muted-foreground">
                      No permissions found in the selected source.
                    </div>
                  ) : (
                    filteredSourcePermissions.map((src) => {
                      const checked = selectedCopyCodes.has(src.code)
                      const previewItem = buildClonedPermissionInputs([src], {
                        targetAppCode: selectedAppCode || undefined,
                        targetPrefix: cleanPrefix,
                        existingCodes: existingCodeSet,
                      })[0]

                      return (
                        <div
                          key={src.code}
                          onClick={() => handleToggleCopyCode(src.code)}
                          className={`flex items-start gap-2.5 p-2.5 transition-colors cursor-pointer select-none ${
                            checked ? "bg-primary/5" : "hover:bg-muted/40"
                          }`}
                        >
                          <Checkbox
                            id={`copy-perm-${src.code}`}
                            checked={checked}
                            onCheckedChange={() => handleToggleCopyCode(src.code)}
                            onClick={(e) => e.stopPropagation()}
                            className="mt-0.5"
                          />
                          <div className="flex-1 min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <code className="text-[11px] text-muted-foreground">{src.code}</code>
                              <span className="text-[10px] text-muted-foreground">→</span>
                              <code className="text-[11px] font-semibold text-foreground">
                                {previewItem?.code || src.code}
                              </code>
                              {previewItem?.alreadyExists && (
                                <Badge
                                  variant="outline"
                                  className="rounded-none font-mono text-[9px] px-1 py-0 border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                                >
                                  Exists (skip)
                                </Badge>
                              )}
                            </div>
                            <p className="font-sans text-[11px] text-muted-foreground truncate">
                              {src.description || `Allows ${src.action} access on ${src.resource}`}
                            </p>
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>

                <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>
                    Selected: <strong className="text-foreground">{selectedCopyCodes.size}</strong>
                  </span>
                  <span>
                    New to create: <strong className="text-primary">{newCopyCount}</strong>
                  </span>
                </div>
              </div>
            ) : mode === "batch" ? (
              <div className="space-y-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="batch-resources">
                    Resources (comma or newline separated)
                  </Label>
                  <textarea
                    id="batch-resources"
                    rows={2}
                    value={batchResourcesText}
                    onChange={(e) => setBatchResourcesText(e.target.value)}
                    placeholder="patients, appointments, invoices, reports"
                    className="w-full rounded-none border border-input bg-background px-3 py-2 font-mono text-xs text-foreground shadow-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  />
                </div>

                <div className="grid gap-1.5">
                  <Label>Actions Matrix</Label>
                  <div className="flex flex-wrap gap-1.5">
                    {STANDARD_BATCH_ACTIONS.map((act) => {
                      const active = selectedBatchActions.includes(act)
                      return (
                        <button
                          key={act}
                          type="button"
                          onClick={() => handleToggleBatchAction(act)}
                          className={`px-2.5 py-1 rounded-none border text-[11px] font-mono uppercase transition-colors cursor-pointer ${
                            active
                              ? "border-primary bg-primary text-primary-foreground font-semibold"
                              : "border-border bg-background text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {act}
                        </button>
                      )
                    })}
                  </div>
                  <Input
                    value={customBatchActionsText}
                    onChange={(e) => setCustomBatchActionsText(e.target.value)}
                    placeholder="Optional extra actions (e.g. approve, print)"
                    className="h-8 rounded-none text-xs mt-1 shadow-none"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span>Batch Preview</span>
                    <span>
                      <strong className="text-foreground">{batchItems.length}</strong> permission
                      {batchItems.length === 1 ? "" : "s"}
                    </span>
                  </div>
                  <div className="max-h-36 overflow-y-auto rounded-none border border-border/60 bg-muted/20 p-2.5 space-y-1">
                    {batchItems.length === 0 ? (
                      <div className="text-[11px] text-muted-foreground">
                        Enter lowercase resource names and pick at least one action.
                      </div>
                    ) : (
                      batchItems.map((item) => (
                        <div
                          key={item.code}
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <code className="text-foreground font-semibold">{item.code}</code>
                          <span className="font-sans text-muted-foreground truncate">
                            {item.description}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPresetKey("clinic")
                      if (!prefix || prefix === "sc") setPrefix("clinic")
                    }}
                    className={`rounded-none border p-2.5 text-left transition-colors cursor-pointer ${
                      presetKey === "clinic"
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-border bg-background text-muted-foreground hover:bg-muted/40"
                    }`}
                  >
                    <div className="font-semibold">AngkorSmile Clinic</div>
                    <div className="text-[10px] text-muted-foreground mt-0.5">
                      11 clinic permissions (patients, appointments, invoices, hr...)
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPresetKey("shortcourse")
                      if (!prefix || prefix === "clinic") setPrefix("sc")
                    }}
                    className={`rounded-none border p-2.5 text-left transition-colors cursor-pointer ${
                      presetKey === "shortcourse"
                        ? "border-primary bg-primary/10 text-foreground"
                        : "border-border bg-background text-muted-foreground hover:bg-muted/40"
                    }`}
                  >
                    <div className="font-semibold">CS Short Course</div>
                    <div className="text-[10px] text-muted-foreground mt-0.5">
                      9 short-course permissions (courses, batches, registrations...)
                    </div>
                  </button>
                </div>

                <div className="max-h-48 overflow-y-auto rounded-none border border-border/60 bg-muted/20 p-2.5 space-y-1">
                  {previewItems.map((item) => (
                    <div
                      key={`${item.resource}:${item.action}`}
                      className="flex items-center justify-between gap-2 text-[11px]"
                    >
                      <code className="text-foreground font-semibold">
                        {previewPrefix}:{item.resource}:{item.action}
                      </code>
                      <span className="font-sans text-muted-foreground truncate">
                        {item.description}
                      </span>
                    </div>
                  ))}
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
              {presetMessage ? "Close" : "Cancel"}
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={
                loading ||
                (mode === "single" && !computedCode) ||
                (mode === "copy" && clonedPreviewItems.length === 0) ||
                (mode === "batch" && batchItems.length === 0)
              }
              className="rounded-none font-mono text-xs shadow-none"
            >
              {loading ? (
                <>
                  <RiLoader4Line className="mr-1.5 size-4 animate-spin" />
                  {mode === "single"
                    ? "Creating..."
                    : mode === "copy"
                      ? "Copying..."
                      : mode === "batch"
                        ? "Creating Batch..."
                        : "Seeding..."}
                </>
              ) : mode === "preset" ? (
                `Seed ${previewItems.length} Permissions`
              ) : mode === "copy" ? (
                `Copy ${clonedPreviewItems.length} Permission${
                  clonedPreviewItems.length === 1 ? "" : "s"
                }`
              ) : mode === "batch" ? (
                `Create ${batchItems.length} Permissions`
              ) : initialDuplicatePermission ? (
                "Duplicate Permission"
              ) : (
                "Register Permission"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
