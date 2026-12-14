"use client"

import * as React from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import type { RuntimeSettingView } from "../../types/runtime-config.schemas"
import { RuntimeField, RuntimeFieldHeader } from "./runtime-field"

const TOGGLE_KEYS = [
  "PASSWORDLESS_MAGIC_LINK_ENABLED",
  "PASSWORDLESS_EMAIL_OTP_ENABLED",
  "PASSWORDLESS_SMS_OTP_ENABLED",
  "PASSWORDLESS_AUTO_REGISTER",
] as const

const LIMIT_KEYS = [
  "PASSWORDLESS_MAGIC_LINK_TTL_MINUTES",
  "PASSWORDLESS_OTP_TTL_MINUTES",
  "PASSWORDLESS_COOLDOWN_SECONDS",
  "PASSWORDLESS_MAX_OTP_ATTEMPTS",
] as const

const KNOWN_PASSWORDLESS_KEYS = new Set<string>([
  ...TOGGLE_KEYS,
  "APP_WEB_URL",
  ...LIMIT_KEYS,
])

export interface PasswordlessSettingsPanelProps {
  items: RuntimeSettingView[]
  drafts: Record<string, string>
  onDraftChange: (key: string, value: string) => void
  onResetKey: (key: string) => void
  saving: boolean
}

export function PasswordlessSettingsPanel({
  items,
  drafts,
  onDraftChange,
  onResetKey,
  saving,
}: PasswordlessSettingsPanelProps) {
  const byKey = new Map(items.map((item) => [item.key, item]))
  const toggleItems = TOGGLE_KEYS.map((k) => byKey.get(k)).filter(
    (x): x is RuntimeSettingView => Boolean(x)
  )
  const webUrlItem = byKey.get("APP_WEB_URL")
  const limitItems = LIMIT_KEYS.map((k) => byKey.get(k)).filter(
    (x): x is RuntimeSettingView => Boolean(x)
  )
  const extraItems = items.filter(
    (item) => !KNOWN_PASSWORDLESS_KEYS.has(item.key)
  )

  return (
    <div className="space-y-4">
      {/* Card 1: Clean divide-y Toggle List */}
      <Card className="rounded-none border border-border/80 bg-card shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="font-heading text-base font-semibold">
            Sign-In Methods
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="divide-y divide-border/50 border-t border-border/50">
            {toggleItems.map((item) => {
              const val = drafts[item.key] ?? ""
              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-4 px-6 py-3"
                >
                  <RuntimeFieldHeader
                    item={item}
                    value={val}
                    onResetKey={onResetKey}
                    saving={saving}
                  />
                  <Switch
                    id={item.key}
                    checked={val === "true"}
                    onCheckedChange={(checked) =>
                      onDraftChange(item.key, checked ? "true" : "false")
                    }
                  />
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* Card 2: Base URL + 4-Col Numeric Limits */}
      <Card className="rounded-none border border-border/80 bg-card shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="font-heading text-base font-semibold">
            Links &amp; Rate Limits
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {webUrlItem && (
            <RuntimeField
              item={webUrlItem}
              value={drafts[webUrlItem.key] ?? ""}
              onChange={(v) => onDraftChange(webUrlItem.key, v)}
              onResetKey={onResetKey}
              saving={saving}
            />
          )}

          {limitItems.length > 0 && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {limitItems.map((item) => (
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
