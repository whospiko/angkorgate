"use client"

import { useMemo, useRef, useState } from "react"
import { useRouter } from "next/navigation"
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
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import {
  RiBracesLine,
  RiCheckLine,
  RiCodeSSlashLine,
  RiDownloadLine,
  RiFileCopyLine,
  RiLoader4Line,
  RiUploadLine,
} from "@remixicon/react"
import type { AppSetting } from "@/features/apps/types/apps.types"
import type { Permission, Role } from "../types/rbac.types"
import {
  importRbacBundleAction,
  type ImportRbacBundleResult,
} from "../server/rbac-actions"
import {
  buildRbacExportBundle,
  buildSampleRbacJson,
  parseRbacImportJson,
} from "../utils/rbac-json"

interface RbacJsonDialogProps {
  roles: Role[]
  permissions: Permission[]
  apps?: AppSetting[]
  selectedApp?: string
}

export function RbacJsonDialog({
  roles,
  permissions,
  apps = [],
  selectedApp = "all",
}: RbacJsonDialogProps) {
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<"export" | "import">("export")

  // Export options
  const [exportScope, setExportScope] = useState<string>(selectedApp || "all")
  const [includeRoles, setIncludeRoles] = useState(true)
  const [includeSystemRoles, setIncludeSystemRoles] = useState(false)
  const [copied, setCopied] = useState(false)

  // Import options
  const [importText, setImportText] = useState("")
  const [scopeMode, setScopeMode] = useState<"preserve" | "fill_missing" | "force_override">(
    selectedApp && selectedApp !== "all" && selectedApp !== "_global"
      ? "fill_missing"
      : "preserve"
  )
  const [importTargetApp, setImportTargetApp] = useState<string>(
    selectedApp && selectedApp !== "all" && selectedApp !== "_global" ? selectedApp : ""
  )
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [importResult, setImportResult] = useState<ImportRbacBundleResult | null>(null)

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (next) {
      const normalizedScope =
        selectedApp && selectedApp !== "all" && selectedApp !== "_global" ? selectedApp : ""
      setExportScope(selectedApp || "all")
      setImportTargetApp(normalizedScope)
      setScopeMode(normalizedScope ? "fill_missing" : "preserve")
      setCopied(false)
      setError(null)
      setImportResult(null)
    }
  }

  const exportBundle = useMemo(
    () =>
      buildRbacExportBundle({
        roles,
        permissions,
        selectedApp: exportScope,
        includeRoles,
        includeSystemRoles,
      }),
    [roles, permissions, exportScope, includeRoles, includeSystemRoles]
  )

  const exportJson = useMemo(
    () => JSON.stringify(exportBundle, null, 2),
    [exportBundle]
  )

  const existingPermSet = useMemo(
    () => new Set(permissions.map((p) => p.code)),
    [permissions]
  )
  const existingRoleMap = useMemo(
    () => new Map(roles.map((r) => [r.code, r])),
    [roles]
  )

  const parsedPreview = useMemo(() => {
    if (!importText.trim()) return null
    return parseRbacImportJson(importText, {
      targetAppCode: importTargetApp || undefined,
      scopeMode,
    })
  }, [importText, importTargetApp, scopeMode])

  const previewStats = useMemo(() => {
    if (!parsedPreview || !parsedPreview.ok) return null
    const { permissions: pList, roles: rList } = parsedPreview.payload
    const newPerms = pList.filter((p) => !existingPermSet.has(p.code)).length
    const existingPerms = pList.length - newPerms

    let newRoles = 0
    let updateRoles = 0
    let systemRoles = 0
    for (const r of rList) {
      const existing = existingRoleMap.get(r.code)
      if (!existing) newRoles += 1
      else if (existing.isSystem) systemRoles += 1
      else updateRoles += 1
    }
    return {
      totalPerms: pList.length,
      newPerms,
      existingPerms,
      totalRoles: rList.length,
      newRoles,
      updateRoles,
      systemRoles,
    }
  }, [parsedPreview, existingPermSet, existingRoleMap])

  const handleCopyExport = async () => {
    try {
      await navigator.clipboard.writeText(exportJson)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch {
      setError("Failed to copy JSON to clipboard.")
    }
  }

  const handleDownloadExport = () => {
    const filenameScope =
      exportScope === "all"
        ? "all"
        : exportScope === "_global"
          ? "platform-global"
          : exportScope
    const blob = new Blob([exportJson], { type: "application/json;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `${filenameScope}-rbac.json`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      setImportText(text)
      setError(null)
      setImportResult(null)
    } catch {
      setError("Failed to read uploaded JSON file.")
    } finally {
      e.target.value = ""
    }
  }

  const handleImportSubmit = async () => {
    if (!parsedPreview || !parsedPreview.ok) return
    setLoading(true)
    setError(null)
    setImportResult(null)

    const res = await importRbacBundleAction(parsedPreview.payload)
    setLoading(false)

    if (res.success && res.data) {
      setImportResult(res.data)
      router.refresh()
    } else {
      setError(res.message || "Failed to import RBAC JSON bundle")
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button variant="outline" size="sm" className="font-mono text-xs gap-1.5">
            <RiBracesLine className="size-4 text-primary" />
            JSON Import / Export
          </Button>
        }
      />
      <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="p-6 pb-4 border-b border-border/50">
          <DialogTitle className="font-heading text-lg flex items-center gap-2">
            <RiCodeSSlashLine className="size-5 text-primary" />
            RBAC JSON Import &amp; Export
          </DialogTitle>
          <DialogDescription className="font-mono text-xs">
            Export roles &amp; permissions as portable JSON, or bulk import across dev/staging/prod environments.
          </DialogDescription>
        </DialogHeader>

        {/* Mode Switcher */}
        <div className="px-6 pt-4">
          <div className="grid grid-cols-2 gap-1.5 border border-border/60 bg-muted/30 p-1 font-mono text-xs">
            <button
              type="button"
              onClick={() => {
                setTab("export")
                setError(null)
              }}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 transition-colors ${
                tab === "export"
                  ? "bg-card text-foreground font-semibold border border-border/80"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <RiDownloadLine className="size-3.5 text-primary" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={() => {
                setTab("import")
                setError(null)
              }}
              className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 transition-colors ${
                tab === "import"
                  ? "bg-card text-foreground font-semibold border border-border/80"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <RiUploadLine className="size-3.5 text-primary" />
              Import JSON
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4 font-mono text-xs">
          {error && (
            <div className="p-2.5 rounded-none border border-destructive/30 bg-destructive/10 text-destructive">
              {error}
            </div>
          )}

          {tab === "export" ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="export-scope">Export Scope</Label>
                  <select
                    id="export-scope"
                    value={exportScope}
                    onChange={(e) => setExportScope(e.target.value)}
                    className="flex h-9 w-full rounded-none border border-input bg-background px-3 py-1 font-mono text-xs text-foreground shadow-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <option value="all">All Scopes (Global + All Apps)</option>
                    <option value="_global">Platform Global Only</option>
                    {apps.map((app) => (
                      <option key={app.appCode} value={app.appCode}>
                        {app.appCode} ({app.name})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col justify-end gap-2 pb-1">
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <Checkbox
                      checked={includeRoles}
                      onCheckedChange={(checked) => setIncludeRoles(Boolean(checked))}
                    />
                    <span>Include roles &amp; bindings</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                    <Checkbox
                      checked={includeSystemRoles}
                      disabled={!includeRoles}
                      onCheckedChange={(checked) => setIncludeSystemRoles(Boolean(checked))}
                    />
                    <span className={!includeRoles ? "opacity-50" : ""}>
                      Include built-in System roles
                    </span>
                  </label>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>
                  Bundle contains{" "}
                  <strong className="text-foreground">{exportBundle.permissions.length}</strong>{" "}
                  permissions and{" "}
                  <strong className="text-foreground">{exportBundle.roles.length}</strong> roles
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleCopyExport}
                    className="h-7 px-2.5 text-[11px] font-mono gap-1"
                  >
                    {copied ? (
                      <>
                        <RiCheckLine className="size-3.5 text-emerald-500" />
                        Copied
                      </>
                    ) : (
                      <>
                        <RiFileCopyLine className="size-3.5" />
                        Copy
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleDownloadExport}
                    className="h-7 px-2.5 text-[11px] font-mono gap-1"
                  >
                    <RiDownloadLine className="size-3.5" />
                    Download .json
                  </Button>
                </div>
              </div>

              <pre className="max-h-72 overflow-auto rounded-none border border-border/60 bg-muted/25 p-3 text-[11px] leading-relaxed text-foreground">
                {exportJson}
              </pre>
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="import-scope-mode">Application Scope Handling</Label>
                  <select
                    id="import-scope-mode"
                    value={scopeMode}
                    onChange={(e) =>
                      setScopeMode(
                        e.target.value as "preserve" | "fill_missing" | "force_override"
                      )
                    }
                    className="flex h-9 w-full rounded-none border border-input bg-background px-3 py-1 font-mono text-xs text-foreground shadow-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <option value="preserve">Keep appCode from JSON</option>
                    <option value="fill_missing">Fill missing appCode with target app</option>
                    <option value="force_override">Force assign all items to target app</option>
                  </select>
                </div>

                <div className="grid gap-1.5">
                  <Label htmlFor="import-target-app">Target Application</Label>
                  <select
                    id="import-target-app"
                    value={importTargetApp}
                    disabled={scopeMode === "preserve"}
                    onChange={(e) => setImportTargetApp(e.target.value)}
                    className="flex h-9 w-full rounded-none border border-input bg-background px-3 py-1 font-mono text-xs text-foreground shadow-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <option value="">Platform Global (No App)</option>
                    {apps.map((app) => (
                      <option key={app.appCode} value={app.appCode}>
                        {app.appCode} ({app.name})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="import-json-textarea">
                  JSON Payload (Bundle object, permissions array, or string codes)
                </Label>
                <div className="flex items-center gap-1.5">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => fileInputRef.current?.click()}
                    className="h-7 px-2.5 text-[11px] font-mono gap-1"
                  >
                    <RiUploadLine className="size-3.5" />
                    Upload .json
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setImportText(buildSampleRbacJson(importTargetApp || undefined))
                      setError(null)
                      setImportResult(null)
                    }}
                    className="h-7 px-2.5 text-[11px] font-mono"
                  >
                    Load Sample
                  </Button>
                </div>
              </div>

              <textarea
                id="import-json-textarea"
                rows={8}
                value={importText}
                onChange={(e) => {
                  setImportText(e.target.value)
                  setImportResult(null)
                  setError(null)
                }}
                placeholder='{"appCode":"clinic-app","permissions":["clinic:patients:read"],"roles":[{"code":"CLINIC_MANAGER","name":"Clinic Manager","permissions":["clinic:patients:read"]}]}'
                className="w-full rounded-none border border-input bg-background p-3 font-mono text-[11px] text-foreground shadow-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />

              {/* Validation & Dry-Run Preview */}
              {parsedPreview && !parsedPreview.ok && (
                <div className="p-3 rounded-none border border-destructive/30 bg-destructive/10 text-destructive space-y-1">
                  <div className="font-semibold">Validation Errors:</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                    {parsedPreview.errors.slice(0, 6).map((errMsg, idx) => (
                      <li key={idx}>{errMsg}</li>
                    ))}
                    {parsedPreview.errors.length > 6 && (
                      <li>...and {parsedPreview.errors.length - 6} more error(s)</li>
                    )}
                  </ul>
                </div>
              )}

              {parsedPreview?.ok && previewStats && (
                <div className="p-3 rounded-none border border-border/60 bg-muted/25 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="font-mono text-[10px]">
                      Permissions: {previewStats.totalPerms} ({previewStats.newPerms} new,{" "}
                      {previewStats.existingPerms} existing)
                    </Badge>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      Roles: {previewStats.totalRoles} ({previewStats.newRoles} new,{" "}
                      {previewStats.updateRoles} update
                      {previewStats.systemRoles > 0
                        ? `, ${previewStats.systemRoles} system skipped`
                        : ""}
                      )
                    </Badge>
                  </div>
                  {parsedPreview.warnings.length > 0 && (
                    <div className="text-[11px] text-amber-600 dark:text-amber-400">
                      {parsedPreview.warnings.join(" • ")}
                    </div>
                  )}
                </div>
              )}

              {importResult && (
                <div className="p-3 rounded-none border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-[11px] space-y-1">
                  <div className="font-semibold">Import Complete:</div>
                  <div>
                    Permissions: <strong>{importResult.permissionsCreated}</strong> created,{" "}
                    <strong>{importResult.permissionsSkipped}</strong> skipped.
                  </div>
                  <div>
                    Roles: <strong>{importResult.rolesCreated}</strong> created,{" "}
                    <strong>{importResult.rolesUpdated}</strong> updated,{" "}
                    <strong>{importResult.rolesSynced}</strong> permission bindings synced.
                  </div>
                  {importResult.skippedSystemRoles.length > 0 && (
                    <div>
                      Skipped protected System roles:{" "}
                      <code>{importResult.skippedSystemRoles.join(", ")}</code>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        <DialogFooter className="p-4 px-6 border-t border-border/50 bg-muted/20">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setOpen(false)}
            disabled={loading}
            className="font-mono text-xs"
          >
            Close
          </Button>
          {tab === "import" && (
            <Button
              type="button"
              size="sm"
              disabled={loading || !parsedPreview || !parsedPreview.ok}
              onClick={handleImportSubmit}
              className="font-mono text-xs"
            >
              {loading ? (
                <>
                  <RiLoader4Line className="mr-1.5 size-4 animate-spin" />
                  Importing...
                </>
              ) : (
                "Import JSON Bundle"
              )}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
