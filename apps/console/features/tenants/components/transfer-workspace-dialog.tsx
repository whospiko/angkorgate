"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import {
  RiArrowLeftRightLine,
  RiBuilding2Line,
  RiInformationLine,
  RiLoader4Line,
} from "@remixicon/react"
import { useTenantContext } from "./tenant-context"

export type TransferResourceKind = "app" | "user" | "role" | "permission"

export interface TransferWorkspaceDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  resourceKind: TransferResourceKind
  resourceLabel: string
  resourceIdentifier: string
  currentTenantId?: string | null
  currentAppCode?: string | null
  onConfirm: (payload: {
    targetTenantId: string
    appCode?: string | null
  }) => Promise<{ success: boolean; message?: string }>
}

const KIND_COPY: Record<
  TransferResourceKind,
  { title: string; scopeNote: string }
> = {
  app: {
    title: "Transfer App Workspace",
    scopeNote:
      "Transfers ONLY this application registration. Users, roles, and permissions stay in their current workspace unless transferred separately.",
  },
  user: {
    title: "Transfer User Workspace",
    scopeNote:
      "Moves this user's primary workspace and workspace membership to the destination workspace. Apps, roles, and permissions remain untouched.",
  },
  role: {
    title: "Transfer Role Workspace",
    scopeNote:
      "Transfers ONLY this custom role to the destination workspace without moving users, apps, or permissions.",
  },
  permission: {
    title: "Transfer Permission Workspace",
    scopeNote:
      "Transfers ONLY this permission to the destination workspace without moving users, apps, or roles.",
  },
}

export function TransferWorkspaceDialog(props: TransferWorkspaceDialogProps) {
  if (!props.open) {
    return null
  }
  return <TransferWorkspaceDialogInner {...props} />
}

function TransferWorkspaceDialogInner({
  open,
  onOpenChange,
  resourceKind,
  resourceLabel,
  resourceIdentifier,
  currentTenantId,
  currentAppCode,
  onConfirm,
}: TransferWorkspaceDialogProps) {
  const router = useRouter()
  const { tenants, activeTenantId } = useTenantContext()
  const effectiveCurrentId = currentTenantId ?? activeTenantId ?? null

  const availableTargets = React.useMemo(
    () =>
      tenants.filter(
        (t) => t.isActive && (!effectiveCurrentId || t.id !== effectiveCurrentId)
      ),
    [tenants, effectiveCurrentId]
  )

  const currentWorkspace = React.useMemo(
    () => tenants.find((t) => t.id === effectiveCurrentId) ?? null,
    [tenants, effectiveCurrentId]
  )

  const [targetTenantId, setTargetTenantId] = React.useState(
    () => availableTargets[0]?.id ?? ""
  )
  const [appScopeMode, setAppScopeMode] = React.useState<"keep" | "detach">("keep")
  const [saving, setSaving] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)

  const effectiveTargetId = availableTargets.some((t) => t.id === targetTenantId)
    ? targetTenantId
    : (availableTargets[0]?.id ?? "")

  const copy = KIND_COPY[resourceKind]
  const showRbacAppScopeOption =
    (resourceKind === "role" || resourceKind === "permission") && Boolean(currentAppCode)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!effectiveTargetId) {
      setError("Please select a target workspace.")
      return
    }
    setSaving(true)
    setError(null)
    try {
      const res = await onConfirm({
        targetTenantId: effectiveTargetId,
        ...(showRbacAppScopeOption
          ? { appCode: appScopeMode === "detach" ? null : undefined }
          : {}),
      })
      if (!res.success) {
        setError(res.message || "Failed to transfer workspace.")
        return
      }
      onOpenChange(false)
      router.refresh()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to transfer workspace.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md rounded-none">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="font-heading text-lg flex items-center gap-2">
              <RiArrowLeftRightLine className="size-5 text-primary" />
              {copy.title}
            </DialogTitle>
            <DialogDescription className="font-mono text-xs">
              Move <span className="font-semibold text-foreground">{resourceLabel}</span>{" "}
              <code className="bg-muted px-1 py-0.5 text-[11px]">{resourceIdentifier}</code> to
              another workspace.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4 font-mono text-xs">
            <div className="flex items-start gap-2 rounded-none border border-sky-500/30 bg-sky-500/10 p-3 text-sky-700 dark:text-sky-300">
              <RiInformationLine className="mt-0.5 size-4 shrink-0" />
              <p className="font-sans text-xs leading-relaxed">{copy.scopeNote}</p>
            </div>

            {currentWorkspace && (
              <div className="flex items-center justify-between rounded-none border border-border/60 bg-muted/20 px-3 py-2">
                <span className="text-muted-foreground">Current Workspace</span>
                <Badge variant="outline" className="font-mono text-[11px] gap-1">
                  <RiBuilding2Line className="size-3" />
                  {currentWorkspace.name} ({currentWorkspace.slug})
                </Badge>
              </div>
            )}

            {error && (
              <div className="rounded-none border border-destructive/30 bg-destructive/10 p-2.5 text-destructive">
                {error}
              </div>
            )}

            {availableTargets.length === 0 ? (
              <div className="rounded-none border border-dashed border-border/60 p-3 text-muted-foreground">
                No other active workspaces available. Create or activate another workspace in{" "}
                <span className="font-semibold text-foreground">Workspaces</span> first.
              </div>
            ) : (
              <div className="grid gap-2">
                <Label htmlFor="transfer-target-workspace">Destination Workspace</Label>
                <select
                  id="transfer-target-workspace"
                  value={effectiveTargetId}
                  onChange={(e) => setTargetTenantId(e.target.value)}
                  required
                  className="flex h-9 w-full rounded-none border border-input bg-background px-3 py-1 font-mono text-xs text-foreground shadow-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  {availableTargets.map((ws) => (
                    <option key={ws.id} value={ws.id}>
                      {ws.name} ({ws.slug}){ws.isDefault ? " [Default]" : ""}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {showRbacAppScopeOption && availableTargets.length > 0 && (
              <div className="grid gap-2">
                <Label htmlFor="transfer-app-scope">Application Scope</Label>
                <select
                  id="transfer-app-scope"
                  value={appScopeMode}
                  onChange={(e) =>
                    setAppScopeMode(e.target.value === "detach" ? "detach" : "keep")
                  }
                  className="flex h-9 w-full rounded-none border border-input bg-background px-3 py-1 font-mono text-xs text-foreground shadow-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="keep">
                    Keep existing appCode ({currentAppCode})
                  </option>
                  <option value="detach">
                    Detach to Workspace Global (_global)
                  </option>
                </select>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="rounded-none font-mono text-xs"
              onClick={() => onOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="rounded-none font-mono text-xs"
              disabled={saving || availableTargets.length === 0 || !effectiveTargetId}
            >
              {saving ? (
                <>
                  <RiLoader4Line className="mr-1.5 size-3.5 animate-spin" />
                  Transferring...
                </>
              ) : (
                "Confirm Transfer"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
