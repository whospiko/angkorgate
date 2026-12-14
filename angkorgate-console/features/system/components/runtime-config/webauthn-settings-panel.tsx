"use client"

import * as React from "react"
import { cn } from "cn"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { RiFingerprintLine } from "@remixicon/react"
import type { RuntimeSettingView } from "../../types/runtime-config.schemas"
import { RuntimeField, RuntimeFieldHeader } from "./runtime-field"

const KNOWN_WEBAUTHN_KEYS = new Set([
  "WEBAUTHN_ENABLED",
  "WEBAUTHN_RP_NAME",
  "WEBAUTHN_RP_ID",
  "WEBAUTHN_ORIGINS",
])

export interface WebauthnSettingsPanelProps {
  items: RuntimeSettingView[]
  drafts: Record<string, string>
  onDraftChange: (key: string, value: string) => void
  onResetKey: (key: string) => void
  saving: boolean
}

export function WebauthnSettingsPanel({
  items,
  drafts,
  onDraftChange,
  onResetKey,
  saving,
}: WebauthnSettingsPanelProps) {
  const byKey = new Map(items.map((item) => [item.key, item]))
  const enabledItem = byKey.get("WEBAUTHN_ENABLED")
  const rpNameItem = byKey.get("WEBAUTHN_RP_NAME")
  const rpIdItem = byKey.get("WEBAUTHN_RP_ID")
  const originsItem = byKey.get("WEBAUTHN_ORIGINS")
  const extraItems = items.filter(
    (item) => !KNOWN_WEBAUTHN_KEYS.has(item.key)
  )

  const enabledVal = drafts.WEBAUTHN_ENABLED ?? enabledItem?.value ?? "false"
  const isEnabled = enabledVal === "true"

  return (
    <div className="space-y-4">
      {/* Master Toggle Card */}
      {enabledItem && (
        <Card
          className={cn(
            "rounded-none border shadow-none transition-colors",
            isEnabled
              ? "border-primary/40 bg-primary/5"
              : "border-border/80 bg-card"
          )}
        >
          <CardContent className="flex items-center justify-between gap-4 py-4">
            <div className="flex items-center gap-3 min-w-0">
              <div
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-none border",
                  isEnabled
                    ? "border-primary/40 bg-primary/15 text-primary"
                    : "border-border/60 bg-muted/40 text-muted-foreground"
                )}
              >
                <RiFingerprintLine className="size-4" />
              </div>
              <div className="min-w-0">
                <RuntimeFieldHeader
                  item={enabledItem}
                  value={enabledVal}
                  onResetKey={onResetKey}
                  saving={saving}
                />
                <p className="font-mono text-[11px] text-muted-foreground mt-0.5">
                  {isEnabled
                    ? "Biometric & hardware security keys active."
                    : "Passkey sign-in is disabled."}
                </p>
              </div>
            </div>
            <Switch
              id={enabledItem.key}
              checked={isEnabled}
              onCheckedChange={(checked) =>
                onDraftChange(enabledItem.key, checked ? "true" : "false")
              }
            />
          </CardContent>
        </Card>
      )}

      {/* Relying Party Config */}
      <Card className="rounded-none border border-border/80 bg-card shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="font-heading text-base font-semibold">
            Relying Party
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {rpNameItem && (
              <RuntimeField
                item={rpNameItem}
                value={drafts[rpNameItem.key] ?? ""}
                onChange={(v) => onDraftChange(rpNameItem.key, v)}
                onResetKey={onResetKey}
                saving={saving}
              />
            )}
            {rpIdItem && (
              <RuntimeField
                item={rpIdItem}
                value={drafts[rpIdItem.key] ?? ""}
                onChange={(v) => onDraftChange(rpIdItem.key, v)}
                onResetKey={onResetKey}
                saving={saving}
              />
            )}
          </div>

          {originsItem && (
            <RuntimeField
              item={originsItem}
              value={drafts[originsItem.key] ?? ""}
              onChange={(v) => onDraftChange(originsItem.key, v)}
              onResetKey={onResetKey}
              saving={saving}
            />
          )}

          {extraItems.length > 0 && (
            <div className="grid grid-cols-1 gap-4 border-t border-border/40 pt-4 sm:grid-cols-2">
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
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
