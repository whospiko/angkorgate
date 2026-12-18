"use client"

import { useEffect, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Label } from "@/components/ui/label"
import { RiApps2Line, RiLoader4Line } from "@remixicon/react"
import type { AppSetting } from "@/features/apps/types/apps.types"
import { getApps } from "@/features/apps/server/apps-actions"

interface AppAccessMultiSelectProps {
  apps?: AppSetting[]
  selectedAppCodes: string[]
  onChange: (next: string[]) => void
  disabled?: boolean
}

export function AppAccessMultiSelect({
  apps: initialApps,
  selectedAppCodes,
  onChange,
  disabled = false,
}: AppAccessMultiSelectProps) {
  const [fetchedApps, setFetchedApps] = useState<AppSetting[]>([])
  const [fetchedLoaded, setFetchedLoaded] = useState(false)

  useEffect(() => {
    if (initialApps) return
    let cancelled = false
    getApps()
      .then((list) => {
        if (!cancelled) setFetchedApps(Array.isArray(list) ? list : [])
      })
      .finally(() => {
        if (!cancelled) setFetchedLoaded(true)
      })
    return () => {
      cancelled = true
    }
  }, [initialApps])

  const apps = initialApps ?? fetchedApps
  const loading = !initialApps && !fetchedLoaded

  const toggleApp = (appCode: string) => {
    if (disabled) return
    onChange(
      selectedAppCodes.includes(appCode)
        ? selectedAppCodes.filter((c) => c !== appCode)
        : [...selectedAppCodes, appCode]
    )
  }

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <Label className="flex items-center gap-1.5">
          <RiApps2Line className="size-3.5 text-primary" />
          <span>Application Access (Optional)</span>
        </Label>
        <div className="flex items-center gap-2">
          {selectedAppCodes.length > 0 && !disabled && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="text-[11px] font-mono text-muted-foreground hover:text-foreground underline underline-offset-2"
            >
              Clear
            </button>
          )}
          <Badge variant="outline" className="font-mono text-[10px] py-0">
            {selectedAppCodes.length} selected
          </Badge>
        </div>
      </div>

      <div className="rounded-none border border-border/60 bg-muted/15 max-h-40 overflow-y-auto divide-y divide-border/40">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-4 text-[11px] font-mono text-muted-foreground">
            <RiLoader4Line className="size-3.5 animate-spin" />
            Loading applications...
          </div>
        ) : apps.length === 0 ? (
          <div className="py-4 px-3 text-center text-[11px] font-sans text-muted-foreground">
            No applications registered yet.
          </div>
        ) : (
          apps.map((app) => {
            const checked = selectedAppCodes.includes(app.appCode)
            return (
              <div
                key={app.appCode}
                onClick={() => toggleApp(app.appCode)}
                className={`flex items-center justify-between gap-2 px-3 py-2 cursor-pointer select-none transition-colors ${
                  checked ? "bg-primary/5" : "hover:bg-muted/30"
                } ${disabled ? "opacity-50 pointer-events-none" : ""}`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Checkbox
                    checked={checked}
                    onCheckedChange={() => toggleApp(app.appCode)}
                    onClick={(e) => e.stopPropagation()}
                    disabled={disabled}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="font-mono text-xs font-semibold text-foreground">
                        {app.appCode}
                      </span>
                      <span className="font-sans text-[11px] text-muted-foreground truncate">
                        {app.name}
                      </span>
                    </div>
                  </div>
                </div>
                {app.requireAppAssignment ? (
                  <Badge
                    variant="outline"
                    className="shrink-0 font-mono text-[9px] py-0 border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                  >
                    Assignment Required
                  </Badge>
                ) : (
                  <Badge
                    variant="secondary"
                    className="shrink-0 font-mono text-[9px] py-0 text-muted-foreground"
                  >
                    Open
                  </Badge>
                )}
              </div>
            )
          })
        )}
      </div>
      <p className="text-[11px] font-sans text-muted-foreground">
        Pre-assign applications that require explicit user assignment.
      </p>
    </div>
  )
}
