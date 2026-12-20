"use client"

import { useMemo, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  RiCheckLine,
  RiFileCopyLine,
  RiLockLine,
  RiSearchLine,
} from "@remixicon/react"
import { filterResourceEndpoints } from "../lib/api-key-policy"
import type {
  ResourceEndpointMeta,
  ResourceHttpMethod,
} from "../types/api-keys.types"

interface ResourceEndpointsPanelProps {
  resourceTitle: string
  endpoints: ResourceEndpointMeta[]
  supportedMethods: ResourceHttpMethod[]
  activeMethods: string[]
  isResourceEnabled: boolean
}

const METHOD_BADGE_STYLES: Record<ResourceHttpMethod, string> = {
  GET: "border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  POST: "border-primary/40 bg-primary/15 text-primary",
  PATCH: "border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-400",
  PUT: "border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-400",
  DELETE: "border-rose-500/40 bg-rose-500/15 text-rose-600 dark:text-rose-400",
}

export function ResourceEndpointsPanel({
  resourceTitle,
  endpoints,
  supportedMethods,
  activeMethods,
  isResourceEnabled,
}: ResourceEndpointsPanelProps) {
  const [methodFilter, setMethodFilter] = useState<ResourceHttpMethod | "ALL">("ALL")
  const [searchQuery, setSearchQuery] = useState("")
  const [copiedPath, setCopiedPath] = useState<string | null>(null)

  const filteredEndpoints = useMemo(
    () => filterResourceEndpoints(endpoints, methodFilter, searchQuery),
    [endpoints, methodFilter, searchQuery]
  )

  const groupedEndpoints = useMemo(() => {
    const groups = new Map<string, ResourceEndpointMeta[]>()
    for (const ep of filteredEndpoints) {
      const existing = groups.get(ep.group)
      if (existing) {
        existing.push(ep)
      } else {
        groups.set(ep.group, [ep])
      }
    }
    return Array.from(groups.entries())
  }, [filteredEndpoints])

  const activeMethodSet = useMemo(
    () => new Set(activeMethods.map((m) => m.toUpperCase())),
    [activeMethods]
  )

  const handleCopyPath = async (ep: ResourceEndpointMeta) => {
    const key = `${ep.method}:${ep.path}`
    try {
      await navigator.clipboard.writeText(ep.path)
      setCopiedPath(key)
      setTimeout(() => {
        setCopiedPath((prev) => (prev === key ? null : prev))
      }, 1500)
    } catch {
      // Clipboard unavailable in non-secure contexts
    }
  }

  return (
    <div className="mt-3 space-y-2.5 border-t border-border/50 pt-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <RiSearchLine className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Filter ${resourceTitle} endpoints...`}
            className="h-7 rounded-none border-border/60 bg-background pl-8 font-mono text-[11px] shadow-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <Button
            type="button"
            size="xs"
            variant={methodFilter === "ALL" ? "default" : "outline"}
            onClick={() => setMethodFilter("ALL")}
            className="h-6 rounded-none font-mono text-[10px] shadow-none"
          >
            ALL ({endpoints.length})
          </Button>
          {supportedMethods.map((method) => (
            <Button
              key={method}
              type="button"
              size="xs"
              variant={methodFilter === method ? "default" : "outline"}
              onClick={() => setMethodFilter(method)}
              className="h-6 rounded-none font-mono text-[10px] shadow-none"
            >
              {method}
            </Button>
          ))}
        </div>
      </div>

      <div className="max-h-[240px] overflow-y-auto rounded-none border border-border/60 bg-background">
        {groupedEndpoints.length === 0 ? (
          <div className="px-3 py-6 text-center font-mono text-xs text-muted-foreground">
            No endpoints match your filter.
          </div>
        ) : (
          groupedEndpoints.map(([groupName, groupItems]) => (
            <div key={groupName} className="border-b border-border/40 last:border-b-0">
              <div className="sticky top-0 z-10 flex items-center justify-between border-b border-border/40 bg-muted/60 px-3 py-1.5 backdrop-blur-xs">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {groupName}
                </span>
                <Badge
                  variant="outline"
                  className="rounded-none px-1.5 py-0 font-mono text-[10px] shadow-none"
                >
                  {groupItems.length}
                </Badge>
              </div>

              <div className="divide-y divide-border/30">
                {groupItems.map((ep) => {
                  const rowKey = `${ep.method}:${ep.path}`
                  const isMethodPermitted =
                    isResourceEnabled && activeMethodSet.has(ep.method)
                  const isCopied = copiedPath === rowKey

                  return (
                    <div
                      key={rowKey}
                      className={`flex items-center justify-between gap-2 px-3 py-1.5 text-xs transition-colors hover:bg-muted/30 ${
                        isResourceEnabled && !isMethodPermitted ? "opacity-55" : ""
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-2">
                        <span
                          className={`mt-0.5 inline-flex w-12 shrink-0 items-center justify-center rounded-none border px-1 py-0.5 font-mono text-[10px] font-semibold ${METHOD_BADGE_STYLES[ep.method]}`}
                        >
                          {ep.method}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <code className="truncate font-mono text-[11px] font-medium text-foreground">
                              {ep.path}
                            </code>
                            {isResourceEnabled && !isMethodPermitted && (
                              <span
                                title={`${ep.method} is not currently enabled in Allowed Methods`}
                                className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[10px] text-muted-foreground"
                              >
                                <RiLockLine className="size-3" />
                              </span>
                            )}
                          </div>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {ep.summary}
                          </p>
                        </div>
                      </div>

                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => handleCopyPath(ep)}
                        title={`Copy ${ep.path}`}
                        className="h-6 w-6 shrink-0 rounded-none p-0 text-muted-foreground hover:text-foreground"
                      >
                        {isCopied ? (
                          <RiCheckLine className="size-3.5 text-emerald-500" />
                        ) : (
                          <RiFileCopyLine className="size-3.5" />
                        )}
                      </Button>
                    </div>
                  )
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
