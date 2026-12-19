"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { RiCheckLine, RiLoader4Line, RiSearchLine } from "@remixicon/react"
import type { Scope } from "@/features/scopes"

interface ScopesPanelProps {
  availableScopes: Scope[]
  assignedScopeIds: string[]
  scopeSearch: string
  savingScopes: boolean
  scopesSuccess: boolean
  onScopeSearchChange: (q: string) => void
  onToggleScope: (scopeId: string) => void
  onSaveScopes: () => void
}

export function ScopesPanel({
  availableScopes,
  assignedScopeIds,
  scopeSearch,
  savingScopes,
  scopesSuccess,
  onScopeSearchChange,
  onToggleScope,
  onSaveScopes,
}: ScopesPanelProps) {
  const filteredScopes = availableScopes.filter((s) => {
    if (!scopeSearch.trim()) return true
    const q = scopeSearch.trim().toLowerCase()
    return (
      s.name.toLowerCase().includes(q) ||
      (s.displayName && s.displayName.toLowerCase().includes(q)) ||
      (s.description && s.description.toLowerCase().includes(q)) ||
      s.claims?.some((c) => c.toLowerCase().includes(q))
    )
  })

  return (
    <Card className="rounded-none border-border/60 bg-card shadow-none">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <div>
          <CardTitle className="font-heading text-base font-semibold">
            Assigned OIDC Scopes
          </CardTitle>
          <CardDescription className="font-sans text-xs">
            Controls which user profile claims, roles, and permissions appear inside Access &amp; ID tokens for this app.
          </CardDescription>
        </div>
        <Button
          type="button"
          size="sm"
          className="gap-1.5 font-mono text-xs"
          onClick={onSaveScopes}
          disabled={savingScopes}
        >
          {savingScopes && <RiLoader4Line className="size-3.5 animate-spin" />}
          Save Scopes ({assignedScopeIds.length})
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="relative">
          <RiSearchLine className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground/60" />
          <Input
            value={scopeSearch}
            onChange={(e) => onScopeSearchChange(e.target.value)}
            placeholder="Filter scopes by name, description, or claims..."
            className="pl-9 font-mono text-xs"
          />
        </div>

        {filteredScopes.length === 0 ? (
          <div className="rounded-none border border-dashed border-border/60 p-8 text-center font-sans text-xs text-muted-foreground">
            No scopes match your search filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {filteredScopes.map((scope) => {
              const isAssigned = assignedScopeIds.includes(scope.id)
              return (
                <button
                  key={scope.id}
                  type="button"
                  onClick={() => onToggleScope(scope.id)}
                  aria-pressed={isAssigned}
                  className={`flex cursor-pointer items-start justify-between rounded-none border p-3.5 text-left transition-all ${
                    isAssigned
                      ? "border-primary/50 bg-primary/5"
                      : "border-border/50 hover:bg-muted/30"
                  }`}
                >
                  <div className="flex-1 space-y-1.5 pr-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-foreground">
                        {scope.name}
                      </span>
                      {scope.displayName && scope.displayName !== scope.name && (
                        <span className="font-sans text-[11px] text-muted-foreground">
                          ({scope.displayName})
                        </span>
                      )}
                      {scope.isDefault && (
                        <Badge
                          variant="outline"
                          className="border-border/60 py-0 font-mono text-[10px]"
                        >
                          System Default
                        </Badge>
                      )}
                    </div>
                    {scope.description && (
                      <p className="font-sans text-[11px] leading-relaxed text-muted-foreground">
                        {scope.description}
                      </p>
                    )}
                    {scope.claims && scope.claims.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        {scope.claims.map((claim) => (
                          <span
                            key={claim}
                            className="rounded-none border border-border/40 bg-muted/80 px-2 py-0.5 font-mono text-[10px] text-muted-foreground"
                          >
                            {claim}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div
                    className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-none border transition-colors ${
                      isAssigned
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-muted-foreground/40 bg-background"
                    }`}
                  >
                    {isAssigned && <RiCheckLine className="size-3" />}
                  </div>
                </button>
              )
            })}
          </div>
        )}

        {scopesSuccess && (
          <div className="flex items-center gap-1.5 font-sans text-xs text-emerald-600 dark:text-emerald-400">
            <RiCheckLine className="size-4 shrink-0" /> Scopes updated successfully!
          </div>
        )}
      </CardContent>
    </Card>
  )
}
