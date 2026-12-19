"use client"

import * as React from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { RiCheckLine, RiDownloadLine, RiFileCopyLine } from "@remixicon/react"
import type { KeycloakClientExport } from "../../types/apps.types"

interface KeycloakExportPanelProps {
  appCode: string
  exportJson: KeycloakClientExport
}

export function KeycloakExportPanel({ appCode, exportJson }: KeycloakExportPanelProps) {
  const [exportCopied, setExportCopied] = React.useState(false)
  const serialized = React.useMemo(() => JSON.stringify(exportJson, null, 2), [exportJson])

  return (
    <Card className="rounded-none border-border/60 bg-card shadow-none">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <div>
          <CardTitle className="font-heading text-base font-semibold">
            Keycloak Client JSON
          </CardTitle>
          <CardDescription className="font-sans text-xs">
            Export standard Keycloak-compatible JSON configuration to import into another AngkorGate or Keycloak cluster.
          </CardDescription>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 font-mono text-xs"
            onClick={() => {
              navigator.clipboard.writeText(serialized)
              setExportCopied(true)
              setTimeout(() => setExportCopied(false), 2000)
            }}
          >
            {exportCopied ? (
              <RiCheckLine className="size-3.5 text-emerald-500" />
            ) : (
              <RiFileCopyLine className="size-3.5" />
            )}
            {exportCopied ? "Copied" : "Copy JSON"}
          </Button>
          <Button
            size="sm"
            className="gap-1.5 font-mono text-xs"
            onClick={() => {
              const blob = new Blob([serialized], { type: "application/json" })
              const url = URL.createObjectURL(blob)
              const a = document.createElement("a")
              a.href = url
              a.download = `${appCode}-keycloak.json`
              a.click()
              URL.revokeObjectURL(url)
            }}
          >
            <RiDownloadLine className="size-3.5" /> Download
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        <div className="max-h-[480px] overflow-auto rounded-none border border-border/50 bg-zinc-950 p-4 text-zinc-100">
          <pre className="font-mono text-xs">{serialized}</pre>
        </div>
      </CardContent>
    </Card>
  )
}
