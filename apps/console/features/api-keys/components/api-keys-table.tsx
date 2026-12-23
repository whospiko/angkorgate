"use client"

import { useState } from "react"
import Link from "next/link"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  RiMore2Line,
  RiSearchLine,
  RiKey2Line,
  RiFileCopyLine,
  RiCheckLine,
  RiSettingsLine,
  RiCloseCircleLine,
  RiDeleteBinLine,
} from "@remixicon/react"
import { revokeApiKeyAction, deleteApiKeyAction } from "../server/api-keys-actions"
import type { ApiKey } from "../types/api-keys.types"
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog"

interface ApiKeysTableProps {
  apiKeys: ApiKey[]
  onRefresh?: () => void
}

export function ApiKeysTable({
  apiKeys,
  onRefresh,
}: ApiKeysTableProps) {
  const [search, setSearch] = useState("")
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [confirmTarget, setConfirmTarget] = useState<
    | { mode: "revoke"; key: ApiKey }
    | { mode: "delete"; key: ApiKey }
    | null
  >(null)

  const filteredKeys = apiKeys.filter((k) => {
    const q = search.toLowerCase()
    return (
      k.name.toLowerCase().includes(q) ||
      k.keyPrefix.toLowerCase().includes(q) ||
      k.lastFour.includes(q) ||
      (k.userEmail && k.userEmail.toLowerCase().includes(q))
    )
  })

  const handleCopyPrefix = (key: ApiKey) => {
    navigator.clipboard.writeText(`${key.keyPrefix}••••••••${key.lastFour}`)
    setCopiedId(key.id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  const handleConfirmAction = async () => {
    if (!confirmTarget) return { success: false, message: "No API key selected." }
    const { mode, key } = confirmTarget
    const res =
      mode === "revoke"
        ? await revokeApiKeyAction(key.id)
        : await deleteApiKeyAction(key.id)
    if (!res.success) {
      return {
        success: false,
        message: res.message || `Failed to ${mode} API key.`,
      }
    }
    if (onRefresh) onRefresh()
    return { success: true }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-sm">
          <RiSearchLine className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
          <Input
            placeholder="Search API keys by name or prefix..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 font-mono text-xs"
          />
        </div>
      </div>

      <div className="rounded-none border border-border/50 bg-card overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="font-mono text-xs">Name & Identifier</TableHead>
              <TableHead className="font-mono text-xs">Status</TableHead>
              <TableHead className="font-mono text-xs">Method Policies</TableHead>
              <TableHead className="font-mono text-xs">Field Projections</TableHead>
              <TableHead className="font-mono text-xs">Usage / Handshakes</TableHead>
              <TableHead className="font-mono text-xs">Last Used</TableHead>
              <TableHead className="w-[60px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredKeys.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-8 text-muted-foreground text-xs font-mono">
                  No API keys found. Generate an API key to enable third-party developer integrations.
                </TableCell>
              </TableRow>
            ) : (
              filteredKeys.map((key) => {
                const isCopied = copiedId === key.id

                return (
                  <TableRow key={key.id}>
                    <TableCell>
                      <div className="space-y-1">
                        <div className="font-heading font-semibold text-sm text-foreground flex items-center gap-1.5">
                          <RiKey2Line className="size-3.5 text-primary" />
                          {key.name}
                        </div>
                        <div className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground">
                          <span>{key.keyPrefix}••••{key.lastFour}</span>
                          <button
                            type="button"
                            onClick={() => handleCopyPrefix(key)}
                            title="Copy masked identifier"
                            className="hover:text-foreground cursor-pointer"
                          >
                            {isCopied ? (
                              <RiCheckLine className="size-3 text-emerald-400" />
                            ) : (
                              <RiFileCopyLine className="size-3" />
                            )}
                          </button>
                        </div>
                      </div>
                    </TableCell>

                    <TableCell>
                      {key.status === "ACTIVE" && (
                        <Badge variant="outline" className="font-mono text-xs gap-1 border-emerald-500/40 text-emerald-400 bg-emerald-500/10">
                          <span className="size-1.5 rounded-full bg-emerald-500 inline-block animate-pulse" />
                          Active
                        </Badge>
                      )}
                      {key.status === "REVOKED" && (
                        <Badge variant="outline" className="font-mono text-xs gap-1 border-destructive/40 text-destructive bg-destructive/10">
                          <span className="size-1.5 rounded-full bg-destructive inline-block" />
                          Revoked
                        </Badge>
                      )}
                      {key.status === "EXPIRED" && (
                        <Badge variant="outline" className="font-mono text-xs gap-1 text-muted-foreground">
                          Expired
                        </Badge>
                      )}
                    </TableCell>

                    <TableCell>
                      <div className="flex flex-wrap gap-1 max-w-[260px]">
                        {Object.entries(key.allowedMethods || {}).map(([res, methods]) => {
                          const epCount = key.allowedEndpoints?.[res]?.length ?? 0
                          return (
                            <div key={res} className="flex items-center gap-1 text-[11px] font-mono bg-muted/60 px-1.5 py-0.5 rounded-none border border-border/40">
                              <span className="text-muted-foreground font-semibold">{res.slice(0, 3)}:</span>
                              {methods.map((m) => (
                                <span
                                  key={m}
                                  className={`font-semibold ${
                                    m === "GET"
                                      ? "text-emerald-400"
                                      : m === "POST"
                                      ? "text-primary"
                                      : m === "PATCH" || m === "PUT"
                                      ? "text-amber-400"
                                      : "text-rose-400"
                                  }`}
                                >
                                  {m}
                                </span>
                              ))}
                              {epCount > 0 && (
                                <span className="ml-1 border-l border-border/60 pl-1 text-[10px] text-primary">
                                  {epCount} APIs
                                </span>
                              )}
                            </div>
                          )
                        })}
                      </div>
                    </TableCell>

                    <TableCell>
                      <div className="space-y-0.5 font-mono text-xs">
                        {Object.entries(key.fieldProjections || {}).length === 0 ? (
                          <span className="text-muted-foreground text-[11px]">Full Schema (All)</span>
                        ) : (
                          Object.entries(key.fieldProjections || {}).map(([res, fields]) => (
                            <div key={res} className="text-[11px] text-muted-foreground">
                              <span className="text-foreground font-semibold">{res}:</span>{" "}
                              {fields.length === 0 ? "All" : `${fields.length} fields`}
                            </div>
                          ))
                        )}
                      </div>
                    </TableCell>

                    <TableCell className="font-mono text-xs">
                      <span className="text-foreground font-semibold">
                        {Number(key.totalRequests || 0).toLocaleString()}
                      </span>
                      <span className="text-muted-foreground text-[11px] ml-1">calls</span>
                    </TableCell>

                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {key.lastUsedAt
                        ? new Date(key.lastUsedAt).toLocaleString(undefined, {
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "Never"}
                    </TableCell>

                    <TableCell>
                      <DropdownMenu>
                        <DropdownMenuTrigger
                          render={
                            <Button variant="ghost" size="icon" className="size-8">
                              <RiMore2Line className="size-4" />
                            </Button>
                          }
                        />
                        <DropdownMenuContent align="end" className="font-mono text-xs">
                          <DropdownMenuItem
                            render={<Link href={`/api-keys/${key.id}/edit`} />}
                            className="gap-2 cursor-pointer"
                          >
                            <RiSettingsLine className="size-4" />
                            Edit Policy
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => handleCopyPrefix(key)}
                            className="gap-2 cursor-pointer"
                          >
                            <RiFileCopyLine className="size-4" />
                            Copy Identifier
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                          {key.status === "ACTIVE" && (
                            <DropdownMenuItem
                              onClick={() => setConfirmTarget({ mode: "revoke", key })}
                              className="gap-2 text-amber-500 cursor-pointer focus:text-amber-500"
                            >
                              <RiCloseCircleLine className="size-4" />
                              Revoke Key
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem
                            onClick={() => setConfirmTarget({ mode: "delete", key })}
                            className="gap-2 text-destructive cursor-pointer focus:text-destructive"
                          >
                            <RiDeleteBinLine className="size-4" />
                            Delete Key
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      <ConfirmDeleteDialog
        open={Boolean(confirmTarget)}
        onOpenChange={(next) => {
          if (!next) setConfirmTarget(null)
        }}
        title={
          confirmTarget?.mode === "revoke" ? "Revoke API Key" : "Delete API Key"
        }
        description={
          confirmTarget?.mode === "revoke" ? (
            <>
              Immediately revoke API key{" "}
              <strong className="text-foreground">{confirmTarget.key.name}</strong>? Integration
              requests using this key will be refused.
            </>
          ) : (
            <>
              Permanently delete API key{" "}
              <strong className="text-foreground">{confirmTarget?.key.name}</strong>? This action
              cannot be undone.
            </>
          )
        }
        confirmText={
          confirmTarget?.mode === "revoke"
            ? "REVOKE"
            : confirmTarget?.key.name?.trim() || confirmTarget?.key.keyPrefix || "DELETE"
        }
        confirmLabel={
          confirmTarget?.mode === "delete" && confirmTarget.key.name?.trim()
            ? "key name"
            : undefined
        }
        confirmButtonLabel={
          confirmTarget?.mode === "revoke" ? "Revoke Key" : "Delete Key"
        }
        onConfirm={handleConfirmAction}
      />
    </div>
  )
}
