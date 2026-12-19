"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import {
  RiGlobalLine,
  RiLoader4Line,
  RiRefreshLine,
  RiTimeLine,
} from "@remixicon/react"
import { SecretDisplayField } from "@/components/secret-field"
import { revealAppSecretAction } from "../../server/apps-actions"

interface CredentialsPanelProps {
  appCode: string
  isPublicClient: boolean
  currentSecret: string
  secondarySecret: string
  secondaryExpires: string | null
  graceHours: number
  regenerating: boolean
  onGraceHoursChange: (hours: number) => void
  onCurrentSecretChange: (val: string) => void
  onSecondarySecretChange: (val: string) => void
  onSecondaryExpiresChange: (val: string | null) => void
  onRevealedSnippetSecretChange: (val: string | null) => void
  onRegenerate: () => void
  onSwitchToFlows?: () => void
}

export function CredentialsPanel({
  appCode,
  isPublicClient,
  currentSecret,
  secondarySecret,
  secondaryExpires,
  graceHours,
  regenerating,
  onGraceHoursChange,
  onCurrentSecretChange,
  onSecondarySecretChange,
  onSecondaryExpiresChange,
  onRevealedSnippetSecretChange,
  onRegenerate,
  onSwitchToFlows,
}: CredentialsPanelProps) {
  return (
    <div className="space-y-5">
      <Card className="rounded-none border-border/60 bg-card shadow-none">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
          <div>
            <CardTitle className="font-heading text-base font-semibold">
              Active Client Secret
            </CardTitle>
            <CardDescription className="font-sans text-xs">
              Used by backend servers (Confidential Web / M2M) when exchanging codes or requesting tokens.
            </CardDescription>
          </div>
          <Badge variant="outline" className="font-mono text-[10px]">
            {isPublicClient ? "PKCE Only (No Secret)" : "HS256 / Basic Auth"}
          </Badge>
        </CardHeader>
        <CardContent>
          {isPublicClient ? (
            <div className="space-y-3 rounded-none border border-border/50 bg-muted/40 p-4 font-sans text-xs text-muted-foreground">
              <div className="flex items-center gap-2 font-medium text-foreground">
                <RiGlobalLine className="size-4 text-emerald-500" />
                Public SPA Security Model (No Client Secret Needed)
              </div>
              <p className="leading-relaxed">
                This app is configured as a <strong>Public Client</strong> (browser SPA, React, or mobile app). Browser apps cannot keep secrets hidden, so authentication relies on <strong>PKCE (RFC 7636)</strong> and exact Redirect URIs instead.
              </p>
              {onSwitchToFlows && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onSwitchToFlows}
                  className="rounded-none font-mono text-xs"
                >
                  Change Client Type in Settings → Flows
                </Button>
              )}
            </div>
          ) : (
            <SecretDisplayField
              key={`${appCode}:${currentSecret === "••••••••" ? "masked" : currentSecret}`}
              value={currentSecret === "••••••••" ? undefined : currentSecret}
              requireStepUp={true}
              onReveal={
                currentSecret && currentSecret !== "••••••••"
                  ? undefined
                  : async () => {
                      const res = await revealAppSecretAction(appCode)
                      if (res.success) {
                        if (res.clientSecret) onCurrentSecretChange(res.clientSecret)
                        if (res.secondaryClientSecret !== undefined) {
                          onSecondarySecretChange(res.secondaryClientSecret || "")
                        }
                        if (res.secondarySecretExpiresAt !== undefined) {
                          onSecondaryExpiresChange(res.secondarySecretExpiresAt || null)
                        }
                      }
                      return {
                        success: res.success,
                        value: res.clientSecret,
                        stepUpRequired: res.stepUpRequired,
                        message: res.message,
                      }
                    }
              }
              onRevealedChange={onRevealedSnippetSecretChange}
            />
          )}
        </CardContent>
      </Card>

      {secondarySecret && (
        <Card className="rounded-none border-amber-500/30 bg-amber-500/5 shadow-none">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
              <RiTimeLine className="size-4" /> Expiring Secondary Secret (Grace Period)
            </div>
            <Badge
              variant="outline"
              className="border-amber-500/40 font-mono text-[10px] text-amber-600 dark:text-amber-400"
            >
              Active until {secondaryExpires ? new Date(secondaryExpires).toLocaleTimeString() : "24h"}
            </Badge>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="font-sans text-xs leading-relaxed text-muted-foreground">
              Existing microservices using the previous key continue authenticating smoothly until this grace window ends.
            </p>
            <SecretDisplayField
              key={`${appCode}:secondary:${secondarySecret === "••••••••" ? "masked" : secondarySecret}`}
              value={secondarySecret === "••••••••" ? undefined : secondarySecret}
              requireStepUp={true}
              onReveal={
                secondarySecret !== "••••••••"
                  ? undefined
                  : async () => {
                      const res = await revealAppSecretAction(appCode)
                      if (res.success && res.secondaryClientSecret) {
                        onSecondarySecretChange(res.secondaryClientSecret)
                      }
                      return {
                        success: res.success,
                        value: res.secondaryClientSecret,
                        stepUpRequired: res.stepUpRequired,
                        message: res.message,
                      }
                    }
              }
            />
          </CardContent>
        </Card>
      )}

      {!isPublicClient && (
        <Card className="rounded-none border-border/60 bg-muted/20 shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="font-heading text-base font-semibold">
              Zero-Downtime Secret Rotation
            </CardTitle>
            <CardDescription className="font-sans text-xs">
              Generate a new Primary Secret while keeping the current secret active during the selected grace window.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Label htmlFor="grace-select" className="shrink-0 text-xs text-muted-foreground">
                Grace Window:
              </Label>
              <select
                id="grace-select"
                value={graceHours}
                onChange={(e) => onGraceHoursChange(Number(e.target.value))}
                className="rounded-none border border-border/60 bg-card px-3 py-1.5 font-mono text-xs text-foreground outline-none focus:border-primary"
              >
                <option value={1}>1 hour</option>
                <option value={12}>12 hours</option>
                <option value={24}>24 hours (Recommended)</option>
                <option value={48}>48 hours</option>
              </select>
            </div>

            <Button
              variant="destructive"
              size="sm"
              className="gap-1.5 font-mono text-xs"
              onClick={onRegenerate}
              disabled={regenerating}
            >
              {regenerating ? (
                <RiLoader4Line className="size-3.5 animate-spin" />
              ) : (
                <RiRefreshLine className="size-3.5" />
              )}
              Rotate Secret
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
