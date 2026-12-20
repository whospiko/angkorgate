"use client"

import { useMemo, useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import {
  RiArrowDownSLine,
  RiArrowRightSLine,
  RiCheckLine,
  RiFileCopyLine,
  RiSearchLine,
} from "@remixicon/react"
import {
  deriveAllowedMethodsFromEndpoints,
  filterResourceEndpoints,
  groupResourceEndpoints,
  toEndpointSignature,
  toggleEndpointGroup,
  toggleSingleEndpoint,
} from "../lib/api-key-policy"
import type {
  ResourceEndpointMeta,
  ResourceHttpMethod,
} from "../types/api-keys.types"

interface EndpointScopeSelectorProps {
  resourceTitle: string
  endpoints: ResourceEndpointMeta[]
  supportedMethods: ResourceHttpMethod[]
  selectedEndpoints: string[]
  onChange: (nextEndpoints: string[]) => void
}

const METHOD_BADGE_STYLES: Record<ResourceHttpMethod, string> = {
  GET: "border-emerald-500/40 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  POST: "border-primary/40 bg-primary/15 text-primary",
  PATCH: "border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-400",
  PUT: "border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-400",
  DELETE: "border-rose-500/40 bg-rose-500/15 text-rose-600 dark:text-rose-400",
}

export function EndpointScopeSelector({
  resourceTitle,
  endpoints,
  supportedMethods,
  selectedEndpoints,
  onChange,
}: EndpointScopeSelectorProps) {
  const [searchQuery, setSearchQuery] = useState("")
  const [methodFilter, setMethodFilter] = useState<ResourceHttpMethod | "ALL">("ALL")
  const [copiedKey, setCopiedKey] = useState<string | null>(null)

  const initialGroups = useMemo(() => groupResourceEndpoints(endpoints), [endpoints])
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {}
    if (initialGroups.length > 0) {
      initial[initialGroups[0][0]] = true
    }
    return initial
  })

  const filteredEndpoints = useMemo(
    () => filterResourceEndpoints(endpoints, methodFilter, searchQuery),
    [endpoints, methodFilter, searchQuery]
  )

  const groupedEndpoints = useMemo(
    () => groupResourceEndpoints(filteredEndpoints),
    [filteredEndpoints]
  )

  const selectedSet = useMemo(() => new Set(selectedEndpoints), [selectedEndpoints])
  const derivedMethods = useMemo(
    () =>
      selectedEndpoints.length > 0
        ? deriveAllowedMethodsFromEndpoints(selectedEndpoints, [])
        : [],
    [selectedEndpoints]
  )

  const isFiltering = searchQuery.trim().length > 0 || methodFilter !== "ALL"

  const toggleGroupExpand = (groupName: string) => {
    setExpandedGroups((prev) => ({ ...prev, [groupName]: !prev[groupName] }))
  }

  const handleSelectAllGet = () => {
    const getEndpoints = endpoints
      .filter((ep) => ep.method === "GET")
      .map(toEndpointSignature)
    onChange(getEndpoints)
  }

  const handleSelectAll = () => {
    onChange(endpoints.map(toEndpointSignature))
  }

  const handleClearAll = () => {
    onChange([])
  }

  const handleCopyPath = async (ep: ResourceEndpointMeta) => {
    const sig = toEndpointSignature(ep)
    try {
      await navigator.clipboard.writeText(ep.path)
      setCopiedKey(sig)
      setTimeout(() => {
        setCopiedKey((prev) => (prev === sig ? null : prev))
      }, 1500)
    } catch {
      // Clipboard unavailable
    }
  }

  return (
    <div className="mt-3 space-y-3 border-t border-border/60 pt-3">
      {/* Search, Method Filter & Quick Presets */}
      <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 lg:max-w-sm">
          <RiSearchLine className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Filter ${resourceTitle} APIs (e.g. /employees, /attendance)...`}
            className="h-8 rounded-none border-border bg-background pl-8 font-mono text-xs shadow-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            size="xs"
            variant={methodFilter === "ALL" ? "default" : "outline"}
            onClick={() => setMethodFilter("ALL")}
            className="h-7 rounded-none font-mono text-[11px] shadow-none"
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
              className="h-7 rounded-none font-mono text-[11px] shadow-none"
            >
              {method}
            </Button>
          ))}
        </div>
      </div>

      {/* Quick Presets & Selection Summary */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-none border border-border/60 bg-muted/30 px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] text-muted-foreground">
            Quick Presets:
          </span>
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={handleSelectAllGet}
            className="h-6 rounded-none font-mono text-[11px] shadow-none"
          >
            All GET (Read-Only)
          </Button>
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={handleSelectAll}
            className="h-6 rounded-none font-mono text-[11px] shadow-none"
          >
            Select All
          </Button>
          <Button
            type="button"
            size="xs"
            variant="outline"
            onClick={handleClearAll}
            className="h-6 rounded-none font-mono text-[11px] text-muted-foreground shadow-none"
          >
            Clear
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          <span className="text-foreground font-semibold">
            {selectedEndpoints.length} / {endpoints.length} endpoints selected
          </span>
          {derivedMethods.length > 0 && (
            <span className="text-muted-foreground">
              · Methods: {derivedMethods.join(", ")}
            </span>
          )}
        </div>
      </div>

      {/* Grouped Endpoint Selection Tree */}
      <div className="space-y-2">
        {groupedEndpoints.length === 0 ? (
          <div className="rounded-none border border-border/60 bg-background px-4 py-6 text-center font-mono text-xs text-muted-foreground">
            No endpoints match your filter.
          </div>
        ) : (
          groupedEndpoints.map(([groupName, groupItems]) => {
            const groupSelectedCount = groupItems.filter((ep) =>
              selectedSet.has(toEndpointSignature(ep))
            ).length
            const allGroupSelected =
              groupItems.length > 0 && groupSelectedCount === groupItems.length
            const someGroupSelected =
              groupSelectedCount > 0 && groupSelectedCount < groupItems.length
            const isOpen = isFiltering || Boolean(expandedGroups[groupName])

            return (
              <div
                key={groupName}
                className="rounded-none border border-border/70 bg-background"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 bg-muted/40 px-3 py-2">
                  <div className="flex items-center gap-2.5">
                    <Checkbox
                      checked={allGroupSelected}
                      indeterminate={someGroupSelected}
                      onCheckedChange={() =>
                        onChange(
                          toggleEndpointGroup(
                            selectedEndpoints,
                            groupItems,
                            !allGroupSelected
                          )
                        )
                      }
                    />
                    <button
                      type="button"
                      onClick={() => toggleGroupExpand(groupName)}
                      className="flex items-center gap-1.5 text-left font-heading text-xs font-semibold text-foreground cursor-pointer"
                    >
                      {isOpen ? (
                        <RiArrowDownSLine className="size-4 text-muted-foreground" />
                      ) : (
                        <RiArrowRightSLine className="size-4 text-muted-foreground" />
                      )}
                      <span>{groupName}</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <Badge
                      variant={groupSelectedCount > 0 ? "default" : "outline"}
                      className="rounded-none font-mono text-[10px] shadow-none"
                    >
                      {groupSelectedCount} / {groupItems.length}
                    </Badge>
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      onClick={() => toggleGroupExpand(groupName)}
                      className="h-6 rounded-none font-mono text-[10px] text-muted-foreground"
                    >
                      {isOpen ? "Hide" : "Show"}
                    </Button>
                  </div>
                </div>

                {isOpen && (
                  <div className="divide-y divide-border/40 border-t border-border/50">
                    {groupItems.map((ep) => {
                      const sig = toEndpointSignature(ep)
                      const isChecked = selectedSet.has(sig)
                      const isCopied = copiedKey === sig

                      return (
                        <div
                          key={sig}
                          className={`flex items-center justify-between gap-2 px-3 py-2 text-xs transition-colors hover:bg-muted/30 ${
                            isChecked ? "bg-primary/5" : ""
                          }`}
                        >
                          <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5">
                            <Checkbox
                              checked={isChecked}
                              onCheckedChange={() =>
                                onChange(toggleSingleEndpoint(selectedEndpoints, sig))
                              }
                              className="mt-0.5"
                            />
                            <span
                              className={`inline-flex w-12 shrink-0 items-center justify-center rounded-none border px-1 py-0.5 font-mono text-[10px] font-semibold ${METHOD_BADGE_STYLES[ep.method]}`}
                            >
                              {ep.method}
                            </span>
                            <div className="min-w-0 flex-1">
                              <code className="block truncate font-mono text-xs font-medium text-foreground">
                                {ep.path}
                              </code>
                              <p className="text-[11px] text-muted-foreground">
                                {ep.summary}
                              </p>
                            </div>
                          </label>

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
                )}
              </div>
            )
          })
        )}
      </div>
    </div>
  )
}
