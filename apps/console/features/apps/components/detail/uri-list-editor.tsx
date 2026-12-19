"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import {
  RiAddLine,
  RiCheckLine,
  RiCloseLine,
  RiFileCopyLine,
} from "@remixicon/react"
import { mergeUniqueUris, parseUriTokens } from "../../lib/client-detail.helpers"

export interface UriListEditorProps {
  id: string
  label: string
  description: string
  items: string[]
  onChange: (next: string[]) => void
  placeholder: string
  allowWildcard?: boolean
  allowPlusInherit?: boolean
  quickActions?: React.ReactNode
}

export function UriListEditor({
  id,
  label,
  description,
  items,
  onChange,
  placeholder,
  allowWildcard = false,
  allowPlusInherit = false,
  quickActions,
}: UriListEditorProps) {
  const [draft, setDraft] = React.useState("")
  const [rawMode, setRawMode] = React.useState(false)
  const [copiedUri, setCopiedUri] = React.useState<string | null>(null)

  const handleAddDraft = () => {
    const parsed = parseUriTokens(draft)
    if (parsed.length === 0) return
    onChange(mergeUniqueUris(items, parsed))
    setDraft("")
  }

  const handleRemove = (target: string) => {
    onChange(items.filter((u) => u !== target))
  }

  const getBadgeMeta = (uri: string): { text: string; tone: string } => {
    if (allowPlusInherit && uri === "+") {
      return { text: "Inherit", tone: "border-primary/40 bg-primary/10 text-primary" }
    }
    if (allowWildcard && uri.includes("*")) {
      return {
        text: "Wildcard",
        tone: "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400",
      }
    }
    if (uri.startsWith("https://")) {
      return {
        text: "HTTPS",
        tone: "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
      }
    }
    if (uri.startsWith("http://localhost") || uri.startsWith("http://127.0.0.1")) {
      return {
        text: "Local",
        tone: "border-blue-500/40 bg-blue-500/10 text-blue-600 dark:text-blue-400",
      }
    }
    if (uri.startsWith("http://")) {
      return {
        text: "HTTP",
        tone: "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400",
      }
    }
    return { text: "Check URL", tone: "border-destructive/40 bg-destructive/10 text-destructive" }
  }

  return (
    <div className="space-y-2.5 rounded-none border border-border/60 bg-muted/15 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Label htmlFor={id} className="text-xs font-medium text-foreground">
            {label}
          </Label>
          <Badge variant="outline" className="h-4 px-1.5 font-mono text-[10px] text-muted-foreground">
            {items.length}
          </Badge>
        </div>

        <div className="flex items-center gap-2">
          {quickActions}
          <button
            type="button"
            onClick={() => setRawMode((v) => !v)}
            className="text-[11px] font-sans text-muted-foreground hover:text-primary underline-offset-2 hover:underline cursor-pointer"
          >
            {rawMode ? "List View" : "Bulk Edit"}
          </button>
        </div>
      </div>

      {rawMode ? (
        <Textarea
          id={id}
          rows={Math.min(6, Math.max(3, items.length + 1))}
          value={items.join("\n")}
          onChange={(e) =>
            onChange(
              e.target.value
                .split(/[\n,]/)
                .map((s) => s.trim())
                .filter(Boolean)
            )
          }
          placeholder={placeholder}
          className="font-mono text-xs bg-background"
        />
      ) : (
        <>
          {items.length > 0 ? (
            <div className="max-h-48 space-y-1.5 overflow-y-auto pr-0.5">
              {items.map((uri) => {
                const badge = getBadgeMeta(uri)
                return (
                  <div
                    key={uri}
                    className="group flex items-center justify-between gap-2 rounded-none border border-border/60 bg-card px-2.5 py-1.5 text-xs font-mono"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span
                        className={`shrink-0 rounded-none border px-1.5 py-0.5 text-[9px] font-semibold uppercase ${badge.tone}`}
                      >
                        {badge.text}
                      </span>
                      <span className="truncate text-foreground" title={uri}>
                        {uri}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        title="Copy URI"
                        onClick={() => {
                          navigator.clipboard.writeText(uri)
                          setCopiedUri(uri)
                          setTimeout(() => setCopiedUri(null), 1200)
                        }}
                        className="rounded-none p-1 text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                      >
                        {copiedUri === uri ? (
                          <RiCheckLine className="size-3.5 text-emerald-500" />
                        ) : (
                          <RiFileCopyLine className="size-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        title="Remove URI"
                        onClick={() => handleRemove(uri)}
                        className="rounded-none p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                      >
                        <RiCloseLine className="size-3.5" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="rounded-none border border-dashed border-border/60 bg-background/50 px-3 py-2 text-[11px] font-sans text-muted-foreground">
              No entries configured yet. Add one below.
            </div>
          )}

          <div className="flex items-center gap-1.5">
            <Input
              id={id}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault()
                  handleAddDraft()
                }
              }}
              placeholder={placeholder}
              className="h-9 flex-1 bg-background font-mono text-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!draft.trim()}
              onClick={handleAddDraft}
              className="h-9 shrink-0 gap-1 px-3 font-mono text-xs"
            >
              <RiAddLine className="size-3.5" /> Add
            </Button>
          </div>
        </>
      )}

      <p className="font-sans text-[11px] leading-relaxed text-muted-foreground/85">
        {description}
      </p>
    </div>
  )
}
