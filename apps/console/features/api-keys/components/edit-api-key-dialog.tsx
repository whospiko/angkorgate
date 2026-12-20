"use client"

import { useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import {
  RiArrowDownSLine,
  RiArrowUpSLine,
  RiCodeSSlashLine,
  RiLoader4Line,
  RiSaveLine,
  RiSettingsLine,
  RiAlertLine,
} from "@remixicon/react"
import { updateApiKeyAction } from "../server/api-keys-actions"
import type { ApiKey, ResourceSchemaMeta } from "../types/api-keys.types"
import {
  buildApiKeyPermissions,
  FALLBACK_RESOURCE_SCHEMAS,
  resolveResourceEndpoints,
} from "../lib/api-key-policy"
import { ResourceEndpointsPanel } from "./resource-endpoints-panel"

interface EditApiKeyDialogProps {
  apiKey: ApiKey | null
  schemaResources?: ResourceSchemaMeta[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}

export function EditApiKeyDialog({
  apiKey,
  schemaResources = [],
  open,
  onOpenChange,
  onSuccess,
}: EditApiKeyDialogProps) {
  if (!apiKey) return null

  const [name, setName] = useState(apiKey.name)
  const [rateLimit, setRateLimit] = useState(apiKey.rateLimit || 120)
  const [allowedResources, setAllowedResources] = useState<string[]>(
    apiKey.allowedResources || ["employees"]
  )
  const [allowedMethods, setAllowedMethods] = useState<Record<string, string[]>>(
    apiKey.allowedMethods || { employees: ["GET"] }
  )
  const [fieldProjections, setFieldProjections] = useState<
    Record<string, string[]>
  >(apiKey.fieldProjections || {})
  const effectiveResources =
    schemaResources.length > 0 ? schemaResources : FALLBACK_RESOURCE_SCHEMAS
  const resourceKeys = effectiveResources.map((r) => r.resource)
  const [activeTab, setActiveTab] = useState<string>(
    allowedResources[0] || resourceKeys[0] || "employees"
  )
  const [expandedApiResource, setExpandedApiResource] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleToggleResource = (res: string) => {
    setAllowedResources((prev) => {
      const next = prev.includes(res)
        ? prev.filter((r) => r !== res)
        : [...prev, res]
      if (!prev.includes(res)) {
        setAllowedMethods((m) => (m[res]?.length ? m : { ...m, [res]: ["GET"] }))
        setActiveTab(res)
      } else if (activeTab === res && next.length > 0) {
        setActiveTab(next[0])
      }
      return next
    })
  }

  const handleToggleMethod = (res: string, method: string) => {
    setAllowedMethods((prev) => {
      const current = prev[res] || []
      const next = current.includes(method)
        ? current.filter((m) => m !== method)
        : [...current, method]
      return { ...prev, [res]: next }
    })
  }

  const handleToggleField = (res: string, fieldName: string) => {
    setFieldProjections((prev) => {
      const current = prev[res] || []
      const next = current.includes(fieldName)
        ? current.filter((f) => f !== fieldName)
        : [...current, fieldName]
      return { ...prev, [res]: next }
    })
  }

  const handleSave = async () => {
    if (allowedResources.length === 0) {
      setError("Select at least one API resource.")
      return
    }

    setLoading(true)
    setError(null)

    const permissions = buildApiKeyPermissions(allowedResources, allowedMethods)

    const res = await updateApiKeyAction(apiKey.id, {
      name: name.trim(),
      rateLimit,
      allowedResources,
      allowedMethods,
      permissions,
      fieldProjections,
    })

    setLoading(false)

    if (res.success) {
      onOpenChange(false)
      if (onSuccess) onSuccess()
    } else {
      setError(res.message || "Failed to update API key policy")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="size-8 rounded-none bg-primary/10 text-primary flex items-center justify-center">
              <RiSettingsLine className="size-4" />
            </div>
            <div>
              <DialogTitle className="font-heading text-lg">
                Edit API Key Policy: {apiKey.name}
              </DialogTitle>
              <DialogDescription className="text-xs font-mono">
                Key Prefix: {apiKey.keyPrefix}••••{apiKey.lastFour}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {error && (
          <div className="p-3 rounded-none border border-destructive/40 bg-destructive/10 text-destructive text-xs font-mono flex items-center gap-2">
            <RiAlertLine className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-4 py-2">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Key Name</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="font-mono text-xs"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-medium">Rate Limit (req/min)</Label>
              <Input
                type="number"
                value={rateLimit}
                onChange={(e) => setRateLimit(Number(e.target.value))}
                className="font-mono text-xs"
              />
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-border/40">
            <Label className="text-xs font-medium">Allowed Resources & Methods</Label>
            {effectiveResources.map((resMeta) => {
              const res = resMeta.resource
              const isResourceEnabled = allowedResources.includes(res)
              const methods = allowedMethods[res] || []
              const endpoints = resolveResourceEndpoints(resMeta)
              const isEndpointsOpen = expandedApiResource === res
              const supported = resMeta.supportedMethods?.length
                ? resMeta.supportedMethods
                : (["GET", "POST", "PATCH", "DELETE"] as const)
              return (
                <div
                  key={res}
                  className={`p-3 rounded-none border border-border/40 ${
                    isResourceEnabled
                      ? "bg-muted/20"
                      : isEndpointsOpen
                        ? "bg-card"
                        : "bg-muted/10 opacity-75"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <Checkbox
                        checked={isResourceEnabled}
                        onCheckedChange={() => handleToggleResource(res)}
                      />
                      <span className="font-mono text-xs font-semibold capitalize">
                        {res} API
                      </span>
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {supported.map((m) => {
                        const isAllowed = methods.includes(m)
                        return (
                          <button
                            key={m}
                            type="button"
                            disabled={!isResourceEnabled}
                            onClick={() => handleToggleMethod(res, m)}
                            className={`px-2 py-0.5 rounded-none text-[11px] font-mono border transition-all cursor-pointer disabled:cursor-not-allowed ${
                              isAllowed
                                ? "bg-primary/20 text-primary border-primary/50 font-semibold"
                                : "bg-muted text-muted-foreground border-transparent"
                            }`}
                          >
                            {m} {isAllowed ? "✓" : "+"}
                          </button>
                        )
                      })}
                      {endpoints.length > 0 && (
                        <Button
                          type="button"
                          size="xs"
                          variant={isEndpointsOpen ? "default" : "outline"}
                          onClick={() =>
                            setExpandedApiResource((prev) =>
                              prev === res ? null : res
                            )
                          }
                          className="h-6 rounded-none font-mono text-[10px] gap-1 shadow-none"
                        >
                          <RiCodeSSlashLine className="size-3" />
                          <span>View APIs ({endpoints.length})</span>
                          {isEndpointsOpen ? (
                            <RiArrowUpSLine className="size-3" />
                          ) : (
                            <RiArrowDownSLine className="size-3" />
                          )}
                        </Button>
                      )}
                    </div>
                  </div>
                  {isEndpointsOpen && (
                    <ResourceEndpointsPanel
                      resourceTitle={resMeta.title}
                      endpoints={endpoints}
                      supportedMethods={[...supported]}
                      activeMethods={methods}
                      isResourceEnabled={isResourceEnabled}
                    />
                  )}
                </div>
              )
            })}
          </div>

          <div className="space-y-2 pt-2 border-t border-border/40">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-medium">Field Projections</Label>
              <div className="flex gap-1.5">
                {resourceKeys.map((r) => (
                  <Button
                    key={r}
                    type="button"
                    size="xs"
                    variant={activeTab === r ? "default" : "outline"}
                    className="text-[11px] font-mono uppercase h-6"
                    onClick={() => setActiveTab(r)}
                  >
                    {r}
                  </Button>
                ))}
              </div>
            </div>

            <div className="border border-border/50 rounded-none p-3 max-h-[160px] overflow-y-auto grid grid-cols-2 gap-2 bg-card">
              {effectiveResources
                .find((r) => r.resource === activeTab)
                ?.fields.map((f) => {
                  const isChecked = (fieldProjections[activeTab] || []).includes(
                    f.name
                  )
                  return (
                    <label
                      key={f.name}
                      className="flex items-center gap-2 p-1 rounded-none hover:bg-muted/40 cursor-pointer text-xs"
                    >
                      <Checkbox
                        checked={isChecked}
                        onCheckedChange={() => handleToggleField(activeTab, f.name)}
                      />
                      <span className="font-mono text-[11px]">{f.name}</span>
                    </label>
                  )
                })}
            </div>
          </div>
        </div>

        <DialogFooter className="pt-2 border-t border-border/40">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="font-mono text-xs"
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={loading}
            onClick={handleSave}
            className="font-mono text-xs gap-1.5"
          >
            {loading ? (
              <RiLoader4Line className="size-4 animate-spin" />
            ) : (
              <RiSaveLine className="size-4" />
            )}
            Save Policy
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
