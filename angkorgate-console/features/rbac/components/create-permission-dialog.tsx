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
import {
  RiAddLine,
  RiLoader4Line,
  RiShieldCheckLine,
  RiSparklingLine,
  RiStackLine,
} from "@remixicon/react"
import type { AppSetting } from "@/features/apps/types/apps.types"
import type { CreatePermissionInput } from "../types/rbac.types"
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
const SEGMENT_REGEX = /^[a-z][a-z0-9_]*$/

function suggestPrefix(code: string): string {
  if (!code) return ""
  if (code.includes("clinic") || code.includes("angkorsmile")) return "clinic"
  if (code.includes("short")) return "sc"
  return code.split("-")[0]?.replace(/[^a-z0-9_]/g, "") || ""
}

interface CreatePermissionDialogProps {
  apps?: AppSetting[]
  defaultAppCode?: string
}

export function CreatePermissionDialog({
  apps = [],
  defaultAppCode = "",
}: CreatePermissionDialogProps) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<"single" | "batch" | "preset">("single")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [presetMessage, setPresetMessage] = useState<string | null>(null)

  const [selectedAppCode, setSelectedAppCode] = useState(defaultAppCode)
  const [prefix, setPrefix] = useState(suggestPrefix(defaultAppCode))
  const [resource, setResource] = useState("")
  const [action, setAction] = useState("")
  const [description, setDescription] = useState("")
  const [batchResourcesText, setBatchResourcesText] = useState("patients, appointments, invoices")
  const [selectedBatchActions, setSelectedBatchActions] = useState<string[]>(["read", "write"])
  const [customBatchActionsText, setCustomBatchActionsText] = useState("")
  const [presetKey, setPresetKey] = useState<"clinic" | "shortcourse">(
    defaultAppCode.includes("short") ? "shortcourse" : "clinic"
  )

  const handleAppChange = (nextAppCode: string) => {
    setSelectedAppCode(nextAppCode)
    setPrefix(suggestPrefix(nextAppCode))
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

  const batchItems = useMemo<CreatePermissionInput[]>(() => {
    const resList = Array.from(
      new Set(
        batchResourcesText
          .split(/[\n,;]+/)
          .map((s) => s.trim().toLowerCase().replace(/[^a-z0-9_]/g, ""))
          .filter((s) => SEGMENT_REGEX.test(s))
      )
    )

    const customActions = customBatchActionsText
      .split(/[\n,;]+/)
      .map((s) => s.trim().toLowerCase().replace(/[^a-z0-9_]/g, ""))
      .filter((s) => SEGMENT_REGEX.test(s))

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

    if (mode === "batch") {
      if (batchItems.length === 0) {
        setLoading(false)
        setError("Specify at least one valid resource and one action.")
        return
      }
      const res = await createPermissionsBulkAction(batchItems)
      setLoading(false)
      if (res.success) {
        setPresetMessage(`Created ${res.created ?? 0} new permission(s), skipped ${res.skipped ?? 0} existing.`)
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
      setPresetMessage(`Seeded ${res.created ?? 0} new permission(s), skipped ${res.skipped ?? 0} existing.`)
    } else {
      setError(res.message || "Failed to seed app preset")
    }
  }

  const previewItems = presetKey === "clinic" ? CLINIC_PRESET_ITEMS : SHORTCOURSE_PRESET_ITEMS
  const previewPrefix = cleanPrefix || (presetKey === "clinic" ? "clinic" : "sc")

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (next) {
          setSelectedAppCode(defaultAppCode)
          setPrefix(suggestPrefix(defaultAppCode))
          if (defaultAppCode.includes("short")) {
            setPresetKey("shortcourse")
          } else if (defaultAppCode.includes("clinic") || defaultAppCode.includes("angkorsmile")) {
            setPresetKey("clinic")
          }
        } else {
          setError(null)
          setPresetMessage(null)
        }
      }}
    >
      <DialogTrigger
        render={
          <Button size="sm" className="font-mono text-xs">
            <RiAddLine className="mr-1.5 size-4" /> Create Permission
          </Button>
        }
      />
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="font-heading text-lg flex items-center gap-2">
              <RiShieldCheckLine className="size-5 text-primary" />
              Define RBAC Permission
            </DialogTitle>
            <DialogDescription className="font-mono text-xs">
              Create global (<code className="text-foreground">resource:action</code>) or app-scoped (<code className="text-foreground">app:resource:action</code>) permissions for centralized RBAC.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-3 grid grid-cols-3 gap-1 border border-border/60 bg-muted/30 p-1 font-mono text-xs">
            <button
              type="button"
              onClick={() => {
                setMode("single")
                setError(null)
                setPresetMessage(null)
              }}
              className={`px-2.5 py-1.5 transition-colors ${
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
                setMode("batch")
                setError(null)
                setPresetMessage(null)
              }}
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 transition-colors ${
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
              className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 transition-colors ${
                mode === "preset"
                  ? "bg-card text-foreground font-semibold border border-border/80"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <RiSparklingLine className="size-3.5 text-primary" />
              App Preset
            </button>
          </div>

          {error && (
            <div className="font-mono text-xs text-destructive bg-destructive/10 p-2.5 rounded-none my-2 border border-destructive/20">
              {error}
            </div>
          )}

          {presetMessage && (
            <div className="font-mono text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 p-2.5 rounded-none my-2 border border-emerald-500/30">
              {presetMessage}
            </div>
          )}

          <div className="grid gap-4 py-4 font-mono text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label htmlFor="perm-app">Application Scope</Label>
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
                <Label htmlFor="perm-prefix">Namespace Prefix (optional)</Label>
                <Input
                  id="perm-prefix"
                  placeholder={mode === "preset" ? "clinic or sc" : "clinic (optional)"}
                  value={prefix}
                  onChange={(e) => setPrefix(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""))}
                />
              </div>
            </div>

            {mode === "single" ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="grid gap-2">
                    <Label htmlFor="perm-resource">Resource Module</Label>
                    <Input
                      id="perm-resource"
                      placeholder="patients"
                      value={resource}
                      onChange={(e) => setResource(e.target.value.toLowerCase())}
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
                      required
                    />
                    <span className="text-[10px] text-muted-foreground">
                      e.g. read, write, manage, delete
                    </span>
                  </div>
                </div>

                <div className="grid gap-2">
                  <Label>Permission Code Preview</Label>
                  <div className="p-2.5 rounded-none border border-border/60 bg-muted/30 flex items-center justify-between">
                    <span className="text-muted-foreground">Generated Code:</span>
                    <Badge
                      variant={computedCode ? "default" : "outline"}
                      className="font-mono text-xs"
                    >
                      {computedCode || (cleanPrefix ? `${cleanPrefix}:resource:action` : "resource:action")}
                    </Badge>
                  </div>
                </div>

                <div className="grid gap-2">
                  <Label htmlFor="perm-desc">Human Description</Label>
                  <Input
                    id="perm-desc"
                    placeholder="Allows reading patient records"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>
              </>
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
                          className={`px-2.5 py-1 rounded-none border text-[11px] font-mono uppercase transition-colors ${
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
                    className="h-8 text-xs mt-1"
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
                        <div key={item.code} className="flex items-center justify-between gap-2 text-[11px]">
                          <code className="text-foreground font-semibold">{item.code}</code>
                          <span className="font-sans text-muted-foreground truncate">{item.description}</span>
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
                    className={`rounded-none border p-2.5 text-left transition-colors ${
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
                    className={`rounded-none border p-2.5 text-left transition-colors ${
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
                    <div key={`${item.resource}:${item.action}`} className="flex items-center justify-between gap-2 text-[11px]">
                      <code className="text-foreground font-semibold">
                        {previewPrefix}:{item.resource}:{item.action}
                      </code>
                      <span className="font-sans text-muted-foreground truncate">{item.description}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOpen(false)}
              disabled={loading}
              className="font-mono text-xs"
            >
              {presetMessage ? "Close" : "Cancel"}
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={
                loading ||
                (mode === "single" && !computedCode) ||
                (mode === "batch" && batchItems.length === 0)
              }
              className="font-mono text-xs"
            >
              {loading ? (
                <>
                  <RiLoader4Line className="mr-1.5 size-4 animate-spin" />
                  {mode === "single" ? "Creating..." : mode === "batch" ? "Creating Batch..." : "Seeding..."}
                </>
              ) : mode === "preset" ? (
                `Seed ${previewItems.length} Permissions`
              ) : mode === "batch" ? (
                `Create ${batchItems.length} Permissions`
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
