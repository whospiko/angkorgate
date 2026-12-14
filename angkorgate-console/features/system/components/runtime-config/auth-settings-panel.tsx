"use client"

import * as React from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import type { RuntimeSettingView } from "../../types/runtime-config.schemas"
import { RuntimeField } from "./runtime-field"

const APP_JWT_KEYS = ["JWT_ACCESS_TTL", "JWT_REFRESH_TTL"] as const
const OIDC_TOKEN_KEYS = [
  "OIDC_ACCESS_TOKEN_TTL",
  "OIDC_REFRESH_TOKEN_TTL",
  "OIDC_ID_TOKEN_TTL",
] as const

const KNOWN_AUTH_KEYS = new Set<string>([
  ...APP_JWT_KEYS,
  ...OIDC_TOKEN_KEYS,
])

export interface AuthSettingsPanelProps {
  items: RuntimeSettingView[]
  drafts: Record<string, string>
  onDraftChange: (key: string, value: string) => void
  onResetKey: (key: string) => void
  saving: boolean
}

export function AuthSettingsPanel({
  items,
  drafts,
  onDraftChange,
  onResetKey,
  saving,
}: AuthSettingsPanelProps) {
  const byKey = new Map(items.map((item) => [item.key, item]))
  const jwtItems = APP_JWT_KEYS.map((k) => byKey.get(k)).filter(
    (x): x is RuntimeSettingView => Boolean(x)
  )
  const oidcItems = OIDC_TOKEN_KEYS.map((k) => byKey.get(k)).filter(
    (x): x is RuntimeSettingView => Boolean(x)
  )
  const extraItems = items.filter((item) => !KNOWN_AUTH_KEYS.has(item.key))

  return (
    <div className="space-y-4">
      <Card className="rounded-none border border-border/80 bg-card shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="font-heading text-base font-semibold">
            App JWT
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {jwtItems.map((item) => (
              <RuntimeField
                key={item.key}
                item={item}
                value={drafts[item.key] ?? ""}
                onChange={(v) => onDraftChange(item.key, v)}
                onResetKey={onResetKey}
                saving={saving}
                showDurationSuffix
              />
            ))}
          </div>
        </CardContent>
      </Card>

      <Card className="rounded-none border border-border/80 bg-card shadow-none">
        <CardHeader className="pb-3">
          <CardTitle className="font-heading text-base font-semibold">
            OIDC Tokens
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {oidcItems.map((item) => (
              <RuntimeField
                key={item.key}
                item={item}
                value={drafts[item.key] ?? ""}
                onChange={(v) => onDraftChange(item.key, v)}
                onResetKey={onResetKey}
                saving={saving}
                showDurationSuffix
              />
            ))}
          </div>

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
                  showDurationSuffix
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
