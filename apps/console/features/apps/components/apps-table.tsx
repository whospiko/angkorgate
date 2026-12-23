"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  RiMoreLine,
  RiKey2Line,
  RiDeleteBinLine,
  RiCheckboxCircleLine,
  RiCloseCircleLine,
  RiRefreshLine,
  RiShieldKeyholeLine,
  RiGlobalLine,
  RiEyeLine,
  RiGroupLine,
  RiArrowLeftRightLine,
} from "@remixicon/react"
import type { AppSetting } from "../types/apps.types"
import {
  deleteAppAction,
  regenerateSecretAction,
  toggleAppFeatureAction,
  transferAppWorkspaceAction,
} from "../server/apps-actions"
import { getAppDetailHref } from "../lib/client-detail.helpers"
import { SecretDisplayField } from "@/components/secret-field"
import { TransferWorkspaceDialog } from "@/features/tenants"

interface AppsTableProps {
  apps: AppSetting[]
}

export function AppsTable({ apps }: AppsTableProps) {
  const router = useRouter()
  const [loadingCode, setLoadingCode] = useState<string | null>(null)
  const [revealedSecret, setRevealedSecret] = useState<{ [code: string]: string }>({})
  const [transferApp, setTransferApp] = useState<AppSetting | null>(null)

  const handleOpenDetails = (appCode: string) => {
    router.push(getAppDetailHref(appCode))
  }

  const handleDelete = async (code: string) => {
    if (!confirm(`Are you sure you want to delete client app "${code}"?`)) return
    setLoadingCode(code)
    try {
      await deleteAppAction(code)
    } finally {
      setLoadingCode(null)
    }
  }

  const handleRegenerate = async (code: string) => {
    if (!confirm(`Regenerate client secret for "${code}"? This will activate a 24-hour grace window.`)) return
    setLoadingCode(code)
    try {
      const res = await regenerateSecretAction(code, 24)
      if (res.success && res.clientSecret) {
        setRevealedSecret((prev) => ({ ...prev, [code]: res.clientSecret! }))
      }
    } finally {
      setLoadingCode(null)
    }
  }

  const handleToggle = async (
    code: string,
    field: "passwordLogin" | "oauth" | "registration",
    currentVal: boolean
  ) => {
    setLoadingCode(code)
    try {
      await toggleAppFeatureAction(code, field, !currentVal)
    } finally {
      setLoadingCode(null)
    }
  }

  if (apps.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-none border border-dashed border-border/60 p-12 text-center bg-card">
        <RiKey2Line className="size-10 text-muted-foreground/60 mb-3" />
        <h3 className="font-heading text-base font-semibold">No Registered Applications</h3>
        <p className="font-mono text-xs text-muted-foreground max-w-sm mt-1">
          No client applications registered in AngkorGate Core yet. Create your first OIDC app to get started.
        </p>
      </div>
    )
  }

  return (
    <div className="rounded-none border border-border/50 bg-card overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/30">
            <TableHead className="font-mono text-xs">Client ID</TableHead>
            <TableHead className="font-mono text-xs">Name</TableHead>
            <TableHead className="font-mono text-xs">Client Type</TableHead>
            <TableHead className="font-mono text-xs">Flows & Capabilities</TableHead>
            <TableHead className="font-mono text-xs">Scopes</TableHead>
            <TableHead className="font-mono text-xs">Redirect URIs</TableHead>
            <TableHead className="font-mono text-xs text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {apps.map((app) => {
            const redirectCount = (app.validRedirectUris || app.allowedRedirectUrls || []).length
            const scopesCount = app.allowedScopes ? app.allowedScopes.length : 0
            const detailHref = getAppDetailHref(app.appCode)
            const usersHref = getAppDetailHref(app.appCode, "users")

            return (
              <TableRow
                key={app.appCode}
                className="font-mono text-xs hover:bg-muted/40 cursor-pointer"
                onClick={() => handleOpenDetails(app.appCode)}
              >
                <TableCell className="font-semibold text-foreground">
                  <div className="flex items-center gap-2">
                    <Link
                      href={detailHref}
                      onClick={(e) => e.stopPropagation()}
                      className="font-mono px-2 py-0.5 rounded-none bg-muted text-xs border border-border/40 hover:border-primary/50 hover:text-primary transition-colors"
                    >
                      {app.appCode}
                    </Link>
                  </div>
                </TableCell>

                <TableCell className="font-sans font-medium text-sm">
                  <Link
                    href={detailHref}
                    onClick={(e) => e.stopPropagation()}
                    className="text-foreground hover:text-primary hover:underline transition-colors"
                  >
                    {app.name}
                  </Link>
                  {revealedSecret[app.appCode] && (
                    <div className="mt-1.5 max-w-[260px]" onClick={(e) => e.stopPropagation()}>
                      <SecretDisplayField
                        value={revealedSecret[app.appCode]}
                        maskedDots={20}
                        requireStepUp={true}
                        copyable={true}
                      />
                    </div>
                  )}
                </TableCell>

                <TableCell>
                  {app.isPublicClient ? (
                    <Badge variant="secondary" className="font-mono text-[10px] gap-1">
                      <RiGlobalLine className="size-3 text-emerald-500" /> Public SPA
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="font-mono text-[10px] gap-1">
                      <RiShieldKeyholeLine className="size-3 text-primary" /> Confidential
                    </Badge>
                  )}
                </TableCell>

                <TableCell>
                  <div className="flex items-center gap-1 flex-wrap">
                    {app.standardFlowEnabled && (
                      <Badge variant="secondary" className="text-[10px] py-0">
                        Auth Code
                      </Badge>
                    )}
                    {app.requirePkce && (
                      <Badge variant="secondary" className="text-[10px] py-0">
                        PKCE
                      </Badge>
                    )}
                    {app.serviceAccountsEnabled && (
                      <Badge variant="outline" className="text-[10px] py-0 text-primary border-primary/40">
                        M2M
                      </Badge>
                    )}
                    {app.directAccessGrantsEnabled && (
                      <Badge variant="outline" className="text-[10px] py-0">
                        Password
                      </Badge>
                    )}
                    {app.requireAppAssignment && (
                      <Badge
                        variant="outline"
                        className="text-[10px] py-0 border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                      >
                        Assigned Only
                      </Badge>
                    )}
                    {app.rbacMode === "CENTRALIZED" && (
                      <Badge
                        variant="outline"
                        className="text-[10px] py-0 border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400"
                      >
                        Centralized RBAC
                      </Badge>
                    )}
                  </div>
                </TableCell>

                <TableCell>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {scopesCount > 0 ? `${scopesCount} scopes` : "Default"}
                  </Badge>
                </TableCell>

                <TableCell className="max-w-[180px] truncate text-muted-foreground text-[11px]">
                  {(app.validRedirectUris || app.allowedRedirectUrls || [])[0] || "None"}
                  {redirectCount > 1 && ` (+${redirectCount - 1} more)`}
                </TableCell>

                <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <Button
                          variant="ghost"
                          size="icon"
                          className="size-8"
                          disabled={loadingCode === app.appCode}
                        >
                          <RiMoreLine className="size-4" />
                        </Button>
                      }
                    />
                    <DropdownMenuContent align="end" className="font-mono text-xs">
                      <DropdownMenuGroup>
                        <DropdownMenuLabel>Client Options</DropdownMenuLabel>
                        <DropdownMenuItem render={<Link href={detailHref} />}>
                          <RiEyeLine className="mr-2 size-4" /> Inspect & Edit
                        </DropdownMenuItem>
                        <DropdownMenuItem render={<Link href={usersHref} />}>
                          <RiGroupLine className="mr-2 size-4" /> Manage Users
                        </DropdownMenuItem>
                        {app.appCode !== "angkorgate-console" && (
                          <DropdownMenuItem onClick={() => setTransferApp(app)}>
                            <RiArrowLeftRightLine className="mr-2 size-4" /> Transfer Workspace
                          </DropdownMenuItem>
                        )}
                        {!app.isPublicClient && (
                          <DropdownMenuItem onClick={() => handleRegenerate(app.appCode)}>
                            <RiRefreshLine className="mr-2 size-4" /> Rotate Secret
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem
                          onClick={() => handleToggle(app.appCode, "oauth", app.oauthEnabled)}
                        >
                          {app.oauthEnabled ? (
                            <>
                              <RiCloseCircleLine className="mr-2 size-4 text-destructive" /> Disable OAuth
                            </>
                          ) : (
                            <>
                              <RiCheckboxCircleLine className="mr-2 size-4 text-emerald-600" /> Enable OAuth
                            </>
                          )}
                        </DropdownMenuItem>
                      </DropdownMenuGroup>
                      <DropdownMenuSeparator />
                      <DropdownMenuGroup>
                        <DropdownMenuItem
                          onClick={() => handleDelete(app.appCode)}
                          className="text-destructive focus:text-destructive"
                        >
                          <RiDeleteBinLine className="mr-2 size-4" /> Delete Client
                        </DropdownMenuItem>
                      </DropdownMenuGroup>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>

      <TransferWorkspaceDialog
        open={Boolean(transferApp)}
        onOpenChange={(next) => {
          if (!next) setTransferApp(null)
        }}
        resourceKind="app"
        resourceLabel={transferApp?.name || ""}
        resourceIdentifier={transferApp?.appCode || ""}
        currentTenantId={transferApp?.tenantId}
        onConfirm={({ targetTenantId }) =>
          transferAppWorkspaceAction(transferApp!.appCode, targetTenantId)
        }
      />
    </div>
  )
}
