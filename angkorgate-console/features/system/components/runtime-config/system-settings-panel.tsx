"use client"

import * as React from "react"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { RiAlertLine, RiServerLine } from "@remixicon/react"
import type { RuntimeSettingView } from "../../types/runtime-config.schemas"
import { RuntimeField, RuntimeFieldHeader } from "./runtime-field"

const KNOWN_SYSTEM_KEYS = new Set(["MAINTENANCE_MODE"])

export interface SystemSettingsPanelProps {
  items: RuntimeSettingView[]
  drafts: Record<string, string>
  onDraftChange: (key: string, value: string) => void
  onResetKey: (key: string) => void
  saving: boolean
}

export function SystemSettingsPanel({
  items,
  drafts,
  onDraftChange,
  onResetKey,
  saving,
}: SystemSettingsPanelProps) {
  const byKey = new Map(items.map((item) => [item.key, item]))
  const maintenanceItem = byKey.get("MAINTENANCE_MODE")
  const extraItems = items.filter((item) => !KNOWN_SYSTEM_KEYS.has(item.key))

  const maintenanceVal =
    drafts.MAINTENANCE_MODE ?? maintenanceItem?.value ?? "false"
  const isMaintenance = maintenanceVal === "true"

  return (
    <div className="space-y-4">
      {maintenanceItem && (
        <Card
          className={cn(
            "rounded-none border shadow-none transition-colors",
            isMaintenance
              ? "border-amber-500/50 bg-amber-500/8"
              : "border-border/80 bg-card"
          )}
        >
          <CardContent className="flex items-center justify-between gap-4 py-5">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-none border",
                  isMaintenance
                    ? "border-amber-500/40 bg-amber-500/15 text-amber-500"
                    : "border-border/60 bg-muted/40 text-muted-foreground"
                )}
              >
                {isMaintenance ? (
                  <RiAlertLine className="size-4" />
                ) : (
                  <RiServerLine className="size-4" />
                )}
              </div>
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <RuntimeFieldHeader
                    item={maintenanceItem}
                    value={maintenanceVal}
                    onResetKey={onResetKey}
                    saving={saving}
                  />
                  <Badge
                    variant={isMaintenance ? "outline" : "secondary"}
                    className={cn(
                      "font-mono text-[10px]",
                      isMaintenance &&
                        "border-amber-500/50 text-amber-600 dark:text-amber-400"
                    )}
                  >
                    {isMaintenance ? "Paused (503)" : "Normal"}
                  </Badge>
                </div>
                <p className="font-mono text-[11px] text-muted-foreground">
                  {isMaintenance
                    ? "Public sign-up and OAuth/OIDC flows return HTTP 503. Admin console stays open."
                    : "All public authentication and OAuth/OIDC flows are operating normally."}
                </p>
              </div>
            </div>

            <Switch
              id={maintenanceItem.key}
              checked={isMaintenance}
              onCheckedChange={(checked) =>
                onDraftChange(
                  maintenanceItem.key,
                  checked ? "true" : "false"
                )
              }
            />
          </CardContent>
        </Card>
      )}

      {extraItems.length > 0 && (
        <Card className="rounded-none border border-border/80 bg-card shadow-none">
          <CardContent className="grid grid-cols-1 gap-4 pt-6 sm:grid-cols-2">
            {extraItems.map((item) => (
              <RuntimeField
                key={item.key}
                item={item}
                value={drafts[item.key] ?? ""}
                onChange={(v) => onDraftChange(item.key, v)}
                onResetKey={onResetKey}
                saving={saving}
              />
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
