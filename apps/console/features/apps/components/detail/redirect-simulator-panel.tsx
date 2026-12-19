"use client"

import * as React from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RiCheckboxCircleFill, RiSparklingLine } from "@remixicon/react"
import { matchesRedirectUriPattern } from "../../lib/client-detail.helpers"

interface RedirectSimulatorPanelProps {
  redirectUris: string[]
}

export function RedirectSimulatorPanel({ redirectUris }: RedirectSimulatorPanelProps) {
  const [simUrl, setSimUrl] = React.useState("")
  const [simResult, setSimResult] = React.useState<{ match: boolean; pattern?: string } | null>(null)

  const handleSimulate = (override?: string) => {
    const target = (override ?? simUrl).trim()
    if (!target) return
    if (override) setSimUrl(override)
    setSimResult(matchesRedirectUriPattern(redirectUris, target))
  }

  return (
    <Card className="rounded-none border-border/60 bg-card shadow-none">
      <CardHeader className="pb-3">
        <CardTitle className="font-heading text-base font-semibold">
          Redirect URI Simulator
        </CardTitle>
        <CardDescription className="font-sans text-xs">
          Verify callback URLs before testing login flows in your app so OIDC never rejects with <code className="font-mono">invalid_redirect_uri</code>.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="sim-input" className="text-xs text-muted-foreground">
            Test Callback URL
          </Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="sim-input"
              placeholder={redirectUris[0] || "http://localhost:3001/callback"}
              value={simUrl}
              onChange={(e) => setSimUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleSimulate()
              }}
              className="font-mono text-xs"
            />
            <Button
              type="button"
              className="shrink-0 gap-1.5 font-mono text-xs"
              onClick={() => handleSimulate()}
            >
              <RiSparklingLine className="size-3.5" /> Test URI
            </Button>
          </div>

          {redirectUris.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-1">
              <span className="font-mono text-[10px] text-muted-foreground">Quick test:</span>
              {redirectUris.slice(0, 3).map((uri) => {
                const sample = uri.endsWith("/*") ? `${uri.slice(0, -1)}callback` : uri
                return (
                  <button
                    key={uri}
                    type="button"
                    onClick={() => handleSimulate(sample)}
                    className="rounded-none border border-border/60 bg-muted/40 px-2 py-0.5 font-mono text-[10px] text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    {sample}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {simResult !== null && (
          <div
            className={`flex items-start gap-3 rounded-none border p-4 font-mono text-xs ${
              simResult.match
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-destructive/30 bg-destructive/10 text-destructive"
            }`}
          >
            {simResult.match ? (
              <>
                <RiCheckboxCircleFill className="mt-0.5 size-4 shrink-0 text-emerald-500 dark:text-emerald-400" />
                <div className="space-y-1">
                  <strong>MATCH VALIDATED:</strong> Matches an authorized redirect URI pattern:
                  <div className="mt-1 rounded-none border border-emerald-500/20 bg-emerald-500/10 px-2 py-1 font-mono text-[11px]">
                    {simResult.pattern}
                  </div>
                </div>
              </>
            ) : (
              <div>
                <strong>REJECTED:</strong> Does not match any configured redirect URI pattern. Add it under <strong>Settings → URLs &amp; CORS</strong>.
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
