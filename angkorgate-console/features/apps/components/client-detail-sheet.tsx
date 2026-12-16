"use client"

import { useState, useEffect, useMemo } from "react"
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import {
  RiAddLine,
  RiCheckLine,
  RiCloseLine,
  RiCodeSSlashLine,
  RiCpuLine,
  RiDownloadLine,
  RiExternalLinkLine,
  RiFileCopyLine,
  RiGlobalLine,
  RiGroupLine,
  RiKey2Line,
  RiLinksLine,
  RiLoader4Line,
  RiLockPasswordLine,
  RiMagicLine,
  RiRefreshLine,
  RiSearchLine,
  RiSettings4Line,
  RiShieldCheckLine,
  RiShieldKeyholeLine,
  RiShieldUserLine,
  RiSparklingLine,
  RiTimeLine,
  RiCheckboxCircleFill,
} from "@remixicon/react"
import type { AppAssignedUser, AppSetting, KeycloakClientExport } from "../types/apps.types"
import type { Scope } from "@/features/scopes"
import {
  getAppUsersAction,
  updateAppAction,
  regenerateSecretAction,
  updateAppScopesAction,
  revealAppSecretAction,
} from "../server/apps-actions"
import { ClientUsersTab } from "./client-users-tab"
import { SecretDisplayField } from "@/components/secret-field"

interface ClientDetailSheetProps {
  app: AppSetting | null
  open: boolean
  onOpenChange: (open: boolean) => void
  availableScopes?: Scope[]
}

function parseUriTokens(raw: string): string[] {
  return raw
    .split(/[\n,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

function mergeUniqueUris(existing: string[], additions: string[]): string[] {
  const seen = new Set(existing)
  const next = [...existing]
  for (const item of additions) {
    const clean = item.trim()
    if (clean && !seen.has(clean)) {
      seen.add(clean)
      next.push(clean)
    }
  }
  return next
}

function tryExtractOrigin(rawUrl: string): string | null {
  const trimmed = rawUrl.trim()
  if (!trimmed) return null
  try {
    return new URL(trimmed).origin
  } catch {
    return null
  }
}

interface UriListEditorProps {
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

function UriListEditor({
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
  const [draft, setDraft] = useState("")
  const [rawMode, setRawMode] = useState(false)
  const [copiedUri, setCopiedUri] = useState<string | null>(null)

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
      return { text: "Wildcard", tone: "border-amber-500/40 bg-amber-500/10 text-amber-500" }
    }
    if (uri.startsWith("https://")) {
      return { text: "HTTPS", tone: "border-emerald-500/40 bg-emerald-500/10 text-emerald-500" }
    }
    if (uri.startsWith("http://localhost") || uri.startsWith("http://127.0.0.1")) {
      return { text: "Local", tone: "border-blue-500/40 bg-blue-500/10 text-blue-500" }
    }
    if (uri.startsWith("http://")) {
      return { text: "HTTP", tone: "border-amber-500/40 bg-amber-500/10 text-amber-500" }
    }
    return { text: "Check URL", tone: "border-destructive/40 bg-destructive/10 text-destructive" }
  }

  return (
    <div className="space-y-2 rounded-none border border-border/60 bg-muted/15 p-3">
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
            className="text-[11px] font-sans text-muted-foreground hover:text-primary underline-offset-2 hover:underline"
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
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-0.5">
              {items.map((uri) => {
                const badge = getBadgeMeta(uri)
                return (
                  <div
                    key={uri}
                    className="group flex items-center justify-between gap-2 rounded-none border border-border/60 bg-card px-2.5 py-1.5 text-xs font-mono"
                  >
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span
                        className={`shrink-0 rounded-none border px-1.5 py-0.5 text-[9px] font-semibold uppercase ${badge.tone}`}
                      >
                        {badge.text}
                      </span>
                      <span className="truncate text-foreground" title={uri}>
                        {uri}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        title="Copy URI"
                        onClick={() => {
                          navigator.clipboard.writeText(uri)
                          setCopiedUri(uri)
                          setTimeout(() => setCopiedUri(null), 1200)
                        }}
                        className="rounded-none p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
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
                        className="rounded-none p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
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
              className="h-8 flex-1 bg-background font-mono text-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!draft.trim()}
              onClick={handleAddDraft}
              className="h-8 px-2.5 font-mono text-xs gap-1 shrink-0"
            >
              <RiAddLine className="size-3.5" /> Add
            </Button>
          </div>
        </>
      )}

      <p className="text-[11px] text-muted-foreground/85 font-sans leading-relaxed">
        {description}
      </p>
    </div>
  )
}

export function ClientDetailSheet({
  app,
  open,
  onOpenChange,
  availableScopes = [],
}: ClientDetailSheetProps) {
  return (
    <Sheet open={open && Boolean(app)} onOpenChange={onOpenChange}>
      {app && (
        <ClientDetailSheetBody
          key={app.appCode}
          app={app}
          onClose={() => onOpenChange(false)}
          availableScopes={availableScopes}
        />
      )}
    </Sheet>
  )
}

function ClientDetailSheetBody({
  app,
  onClose,
  availableScopes = [],
}: {
  app: AppSetting
  onClose: () => void
  availableScopes: Scope[]
}) {
  const initialRedirects = app.validRedirectUris || app.allowedRedirectUrls || []
  const initialLogoutUris = app.validPostLogoutRedirectUris || []
  const initialOrigins = app.webOrigins || []

  // Active Tab
  const [activeTab, setActiveTab] = useState<string>("settings")
  const [codeCopied, setHeaderCodeCopied] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  // Tab 1: Settings Form State
  const [name, setName] = useState(app.name)
  const [description, setDescription] = useState(app.description || "")
  const [rootUrl, setRootUrl] = useState(app.rootUrl || "")
  const [homeUrl, setHomeUrl] = useState(app.homeUrl || "")
  const [redirectUris, setRedirectUris] = useState<string[]>(initialRedirects)
  const [postLogoutUris, setPostLogoutUris] = useState<string[]>(initialLogoutUris)
  const [webOrigins, setWebOrigins] = useState<string[]>(initialOrigins)
  const [standardFlowEnabled, setStandardFlowEnabled] = useState(app.standardFlowEnabled)
  const [directAccessGrantsEnabled, setDirectAccessGrantsEnabled] = useState(app.directAccessGrantsEnabled)
  const [serviceAccountsEnabled, setServiceAccountsEnabled] = useState(app.serviceAccountsEnabled)
  const [requirePkce, setRequirePkce] = useState(app.requirePkce)
  const [isPublicClient, setIsPublicClient] = useState(app.isPublicClient)
  const [requireAppAssignment, setRequireAppAssignment] = useState(
    Boolean(app.requireAppAssignment)
  )
  const [savingSettings, setSavingSettings] = useState(false)
  const [settingsSuccess, setSettingsSuccess] = useState(false)

  // Tab: Assigned Users State
  const [assignedUsers, setAssignedUsers] = useState<AppAssignedUser[]>([])
  const [loadingUsers, setLoadingUsers] = useState(true)
  const [usersError, setUsersError] = useState<string | null>(null)

  // Tab 2: Credentials State
  const [currentSecret, setCurrentSecret] = useState(app.clientSecret || "")
  const [secondarySecret, setSecondarySecret] = useState(app.secondaryClientSecret || "")
  const [secondaryExpires, setSecondaryExpires] = useState(app.secondarySecretExpiresAt || null)
  const [revealedSnippetSecret, setRevealedSnippetSecret] = useState<string | null>(null)
  const [graceHours, setGraceHours] = useState(24)
  const [regenerating, setRegenerating] = useState(false)

  // Tab 3: Scopes State
  const [assignedScopeIds, setAssignedScopeIds] = useState<string[]>(
    app.allowedScopes?.map((s) => s.id) || []
  )
  const [savingScopes, setSavingScopes] = useState(false)
  const [scopesSuccess, setScopesSuccess] = useState(false)
  const [scopeSearch, setScopeSearch] = useState("")

  // Tab 4: Quickstart SDK selection
  const [sdkType, setSdkType] = useState<"nextauth" | "nestjs" | "react" | "curl">("nextauth")
  const [snippetCopied, setSnippetCopied] = useState(false)

  // Tab 5: Redirect Simulator
  const [simUrl, setSimUrl] = useState("")
  const [simResult, setSimResult] = useState<{ match: boolean; pattern?: string } | null>(null)

  // Tab 6: Export Keycloak JSON
  const [exportCopied, setExportCopied] = useState(false)

  // Sync state whenever app prop refreshes from server action
  useEffect(() => {
    setName(app.name)
    setDescription(app.description || "")
    setRootUrl(app.rootUrl || "")
    setHomeUrl(app.homeUrl || "")
    setRedirectUris(app.validRedirectUris || app.allowedRedirectUrls || [])
    setPostLogoutUris(app.validPostLogoutRedirectUris || [])
    setWebOrigins(app.webOrigins || [])
    setStandardFlowEnabled(app.standardFlowEnabled)
    setDirectAccessGrantsEnabled(app.directAccessGrantsEnabled)
    setServiceAccountsEnabled(app.serviceAccountsEnabled)
    setRequirePkce(app.requirePkce)
    setIsPublicClient(app.isPublicClient)
    setRequireAppAssignment(Boolean(app.requireAppAssignment))
    setCurrentSecret(app.clientSecret || "")
    setSecondarySecret(app.secondaryClientSecret || "")
    setSecondaryExpires(app.secondarySecretExpiresAt || null)
    setAssignedScopeIds(app.allowedScopes?.map((s) => s.id) || [])
    setRevealedSnippetSecret(null)
    setSimResult(null)
    setActionError(null)
  }, [app])

  const loadAppUsers = async () => {
    setLoadingUsers(true)
    setUsersError(null)
    const res = await getAppUsersAction(app.appCode)
    setLoadingUsers(false)
    if (res.success && res.data) {
      setAssignedUsers(res.data.users)
    } else {
      setUsersError(res.message || "Failed to load assigned users.")
    }
  }

  useEffect(() => {
    let cancelled = false
    getAppUsersAction(app.appCode).then((res) => {
      if (cancelled) return
      setLoadingUsers(false)
      if (res.success && res.data) {
        setAssignedUsers(res.data.users)
      } else {
        setUsersError(res.message || "Failed to load assigned users.")
      }
    })
    return () => {
      cancelled = true
    }
  }, [app.appCode])

  const isSettingsDirty = useMemo(() => {
    const arrEqual = (a: string[], b: string[]) =>
      a.length === b.length && a.every((v, idx) => v === b[idx])
    return (
      name !== app.name ||
      description !== (app.description || "") ||
      rootUrl !== (app.rootUrl || "") ||
      homeUrl !== (app.homeUrl || "") ||
      !arrEqual(redirectUris, app.validRedirectUris || app.allowedRedirectUrls || []) ||
      !arrEqual(postLogoutUris, app.validPostLogoutRedirectUris || []) ||
      !arrEqual(webOrigins, app.webOrigins || []) ||
      standardFlowEnabled !== app.standardFlowEnabled ||
      directAccessGrantsEnabled !== app.directAccessGrantsEnabled ||
      serviceAccountsEnabled !== app.serviceAccountsEnabled ||
      requirePkce !== app.requirePkce ||
      isPublicClient !== app.isPublicClient ||
      requireAppAssignment !== Boolean(app.requireAppAssignment)
    )
  }, [
    app,
    name,
    description,
    rootUrl,
    homeUrl,
    redirectUris,
    postLogoutUris,
    webOrigins,
    standardFlowEnabled,
    directAccessGrantsEnabled,
    serviceAccountsEnabled,
    requirePkce,
    isPublicClient,
    requireAppAssignment,
  ])

  const handleResetSettings = () => {
    setName(app.name)
    setDescription(app.description || "")
    setRootUrl(app.rootUrl || "")
    setHomeUrl(app.homeUrl || "")
    setRedirectUris(app.validRedirectUris || app.allowedRedirectUrls || [])
    setPostLogoutUris(app.validPostLogoutRedirectUris || [])
    setWebOrigins(app.webOrigins || [])
    setStandardFlowEnabled(app.standardFlowEnabled)
    setDirectAccessGrantsEnabled(app.directAccessGrantsEnabled)
    setServiceAccountsEnabled(app.serviceAccountsEnabled)
    setRequirePkce(app.requirePkce)
    setIsPublicClient(app.isPublicClient)
    setRequireAppAssignment(Boolean(app.requireAppAssignment))
    setActionError(null)
  }

  const derivedOrigin = useMemo(
    () => tryExtractOrigin(rootUrl) || tryExtractOrigin(homeUrl),
    [rootUrl, homeUrl]
  )

  const handleAutoDeriveFromUrl = () => {
    if (!derivedOrigin) return
    setRedirectUris((prev) => mergeUniqueUris(prev, [`${derivedOrigin}/callback`]))
    setPostLogoutUris((prev) => mergeUniqueUris(prev, [derivedOrigin]))
    setWebOrigins((prev) => mergeUniqueUris(prev, [derivedOrigin]))
  }

  const handleDeriveCorsFromRedirects = () => {
    const origins = redirectUris
      .map((u) => tryExtractOrigin(u))
      .filter((o): o is string => Boolean(o))
    if (origins.length > 0) {
      setWebOrigins((prev) => mergeUniqueUris(prev, origins))
    }
  }

  const handleSaveSettings = async () => {
    if (!name.trim()) {
      setActionError("Client Name is required.")
      return
    }
    setSavingSettings(true)
    setSettingsSuccess(false)
    setActionError(null)

    const res = await updateAppAction(app.appCode, {
      name: name.trim(),
      description: description.trim() || undefined,
      rootUrl: rootUrl.trim() || undefined,
      homeUrl: homeUrl.trim() || undefined,
      validRedirectUris: redirectUris,
      validPostLogoutRedirectUris: postLogoutUris,
      webOrigins,
      standardFlowEnabled,
      directAccessGrantsEnabled,
      serviceAccountsEnabled,
      requirePkce,
      isPublicClient,
      requireAppAssignment,
    })

    setSavingSettings(false)
    if (res.success) {
      setSettingsSuccess(true)
      setTimeout(() => setSettingsSuccess(false), 2500)
    } else {
      setActionError(res.message || "Failed to save client settings.")
    }
  }

  const handleRegenerate = async () => {
    if (
      !confirm(
        `Regenerate secret with a ${graceHours}-hour grace period? Existing services can use the old secret during the grace period.`
      )
    )
      return

    setActionError(null)
    setRegenerating(true)
    const res = await regenerateSecretAction(app.appCode, graceHours)
    setRegenerating(false)
    if (res.success && res.clientSecret) {
      setCurrentSecret(res.clientSecret)
      setSecondarySecret(res.secondaryClientSecret || "")
      setSecondaryExpires(res.secondarySecretExpiresAt || null)
      setRevealedSnippetSecret(null)
    } else if (!res.success) {
      setActionError(res.message || "Failed to rotate client secret.")
    }
  }

  const toggleScope = (scopeId: string) => {
    setAssignedScopeIds((prev) =>
      prev.includes(scopeId) ? prev.filter((id) => id !== scopeId) : [...prev, scopeId]
    )
  }

  const handleSaveScopes = async () => {
    setActionError(null)
    setSavingScopes(true)
    setScopesSuccess(false)
    const res = await updateAppScopesAction(app.appCode, assignedScopeIds)
    setSavingScopes(false)
    if (res.success) {
      setScopesSuccess(true)
      setTimeout(() => setScopesSuccess(false), 2500)
    } else {
      setActionError(res.message || "Failed to save client scopes.")
    }
  }

  const handleSimulateRedirect = () => {
    if (!simUrl.trim()) return
    const match = redirectUris.find((pattern) => {
      if (pattern === simUrl) return true
      if (pattern.endsWith("/*")) {
        const prefix = pattern.slice(0, -2)
        return simUrl.startsWith(prefix)
      }
      return false
    })

    setSimResult({
      match: Boolean(match),
      pattern: match,
    })
  }

  const applyFlowPreset = (preset: "spa" | "confidential" | "m2m") => {
    if (preset === "spa") {
      setIsPublicClient(true)
      setStandardFlowEnabled(true)
      setRequirePkce(true)
      setDirectAccessGrantsEnabled(false)
      setServiceAccountsEnabled(false)
    } else if (preset === "confidential") {
      setIsPublicClient(false)
      setStandardFlowEnabled(true)
      setRequirePkce(true)
      setDirectAccessGrantsEnabled(false)
      setServiceAccountsEnabled(false)
    } else {
      setIsPublicClient(false)
      setStandardFlowEnabled(false)
      setRequirePkce(false)
      setDirectAccessGrantsEnabled(false)
      setServiceAccountsEnabled(true)
    }
  }

  const keycloakExportJson: KeycloakClientExport = {
    clientId: app.appCode,
    name,
    description: description || undefined,
    rootUrl: rootUrl || undefined,
    baseUrl: homeUrl || undefined,
    redirectUris,
    webOrigins,
    publicClient: isPublicClient,
    standardFlowEnabled,
    directAccessGrantsEnabled,
    serviceAccountsEnabled,
  }

  const getSnippets = () => {
    const issuer = typeof window !== "undefined" ? window.location.origin : "http://localhost:8080"
    const secretStr = revealedSnippetSecret || "YOUR_CLIENT_SECRET"

    switch (sdkType) {
      case "nextauth":
        return `// NextAuth.js / Auth.js v5 Provider Setup
import NextAuth from "next-auth";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    {
      id: "angkorgate",
      name: "AngkorGate",
      type: "oidc",
      issuer: "${issuer}/oidc",
      clientId: "${app.appCode}",
      clientSecret: "${secretStr}",
      authorization: {
        params: {
          scope: "openid profile email roles",
        },
      },
    },
  ],
});`
      case "nestjs":
        return `// NestJS Passport OIDC Strategy
import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, Issuer } from 'openid-client';

@Injectable()
export class OidcStrategy extends PassportStrategy(Strategy, 'oidc') {
  constructor() {
    const issuer = new Issuer({
      issuer: '${issuer}/oidc',
      authorization_endpoint: '${issuer}/oidc/auth',
      token_endpoint: '${issuer}/oidc/token',
      userinfo_endpoint: '${issuer}/oidc/me',
      jwks_uri: '${issuer}/oidc/jwks',
    });

    super({
      client: new issuer.Client({
        client_id: '${app.appCode}',
        client_secret: '${secretStr}',
        redirect_uris: ['${redirectUris[0] || "http://localhost:4000/callback"}'],
        response_types: ['code'],
      }),
      params: {
        scope: 'openid profile email roles',
      },
    });
  }
}`
      case "react":
        return `// React SPA Setup (@angkorgate/nextjs or oidc-client-ts)
import { UserManager } from "oidc-client-ts";

export const userManager = new UserManager({
  authority: "${issuer}/oidc",
  client_id: "${app.appCode}",
  redirect_uri: "${redirectUris[0] || "http://localhost:5173/callback"}",
  response_type: "code",
  scope: "openid profile email roles offline_access",
  post_logout_redirect_uri: "${postLogoutUris[0] || "http://localhost:5173"}",
});`
      case "curl":
        return `# Token Endpoint Exchange (Resource Owner or Client Credentials)
curl -X POST "${issuer}/oidc/token" \\
  -H "Content-Type: application/x-www-form-urlencoded" \\
  -u "${app.appCode}:${secretStr}" \\
  -d "grant_type=client_credentials&scope=openid roles"`
    }
  }

  const filteredScopes = availableScopes.filter((s) => {
    if (!scopeSearch) return true
    const q = scopeSearch.toLowerCase()
    return (
      s.name.toLowerCase().includes(q) ||
      (s.displayName && s.displayName.toLowerCase().includes(q)) ||
      (s.description && s.description.toLowerCase().includes(q)) ||
      s.claims?.some((c) => c.toLowerCase().includes(q))
    )
  })

  const launchPreviewUrl = tryExtractOrigin(homeUrl || rootUrl)
    ? (homeUrl.trim() || rootUrl.trim())
    : null

  return (
    <SheetContent className="w-full sm:max-w-2xl lg:max-w-3xl p-0 flex flex-col font-mono text-xs overflow-hidden h-full">
      {/* Header */}
      <div className="px-5 sm:px-6 pt-5 pb-4 border-b border-border/50 bg-card shrink-0 pr-14">
        <SheetHeader className="p-0 space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              title="Copy Client ID"
              onClick={() => {
                navigator.clipboard.writeText(app.appCode)
                setHeaderCodeCopied(true)
                setTimeout(() => setHeaderCodeCopied(false), 1500)
              }}
              className="inline-flex items-center gap-1.5 font-mono text-xs px-2.5 py-1 rounded-none bg-muted/80 hover:bg-muted border border-border/60 font-bold text-foreground transition-colors"
            >
              <span>{app.appCode}</span>
              {codeCopied ? (
                <RiCheckLine className="size-3 text-emerald-500" />
              ) : (
                <RiFileCopyLine className="size-3 text-muted-foreground" />
              )}
            </button>
            <Badge
              variant={isPublicClient ? "secondary" : "outline"}
              className={`font-mono text-[10px] gap-1 px-2 py-0.5 ${
                isPublicClient
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-500"
                  : "border-primary/40 bg-primary/10 text-primary"
              }`}
            >
              {isPublicClient ? (
                <>
                  <RiGlobalLine className="size-3" /> Public SPA
                </>
              ) : (
                <>
                  <RiShieldKeyholeLine className="size-3" /> Confidential
                </>
              )}
            </Badge>
            {requirePkce && (
              <Badge variant="outline" className="font-mono text-[10px] border-border/60 text-muted-foreground">
                PKCE S256
              </Badge>
            )}
            {standardFlowEnabled && (
              <Badge variant="outline" className="font-mono text-[10px] border-border/60 text-muted-foreground">
                Auth Code
              </Badge>
            )}
            {serviceAccountsEnabled && (
              <Badge variant="outline" className="font-mono text-[10px] border-border/60 text-muted-foreground">
                M2M
              </Badge>
            )}
            {requireAppAssignment && (
              <Badge
                variant="outline"
                className="font-mono text-[10px] border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
              >
                Assigned Only
              </Badge>
            )}
          </div>

          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <SheetTitle className="font-heading text-lg sm:text-xl font-bold text-foreground tracking-tight truncate">
                {name || app.name}
              </SheetTitle>
              <SheetDescription className="font-sans text-xs text-muted-foreground line-clamp-1 mt-0.5">
                {description || "OIDC Client Configuration & Security Policy"}
              </SheetDescription>
            </div>
            {launchPreviewUrl && (
              <a
                href={launchPreviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 shrink-0 rounded-none border border-border bg-background px-2.5 py-1.5 text-[11px] font-mono text-primary hover:bg-muted transition-colors"
              >
                Open App <RiExternalLinkLine className="size-3" />
              </a>
            )}
          </div>
        </SheetHeader>
      </div>

      {/* Tabbed Navigation */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
        <div className="px-4 sm:px-6 py-2 border-b border-border/40 bg-muted/25 overflow-x-auto scrollbar-none shrink-0">
          <TabsList className="bg-transparent h-auto p-0 gap-1 border-none inline-flex">
            <TabsTrigger
              value="settings"
              className="font-mono text-xs px-3 py-1.5 rounded-none data-[state=active]:bg-card data-[state=active]:text-primary data-[state=active]:shadow-none data-[state=active]:border data-[state=active]:border-border/60 text-muted-foreground hover:text-foreground transition-all flex items-center gap-1.5 shrink-0"
            >
              <RiSettings4Line className="size-3.5" />
              <span>Settings</span>
            </TabsTrigger>
            <TabsTrigger
              value="credentials"
              className="font-mono text-xs px-3 py-1.5 rounded-none data-[state=active]:bg-card data-[state=active]:text-primary data-[state=active]:shadow-none data-[state=active]:border data-[state=active]:border-border/60 text-muted-foreground hover:text-foreground transition-all flex items-center gap-1.5 shrink-0"
            >
              <RiKey2Line className="size-3.5" />
              <span>Credentials</span>
            </TabsTrigger>
            <TabsTrigger
              value="scopes"
              className="font-mono text-xs px-3 py-1.5 rounded-none data-[state=active]:bg-card data-[state=active]:text-primary data-[state=active]:shadow-none data-[state=active]:border data-[state=active]:border-border/60 text-muted-foreground hover:text-foreground transition-all flex items-center gap-1.5 shrink-0"
            >
              <RiShieldCheckLine className="size-3.5" />
              <span>Scopes</span>
              <span className="px-1.5 py-0 rounded-none bg-muted border border-border/50 text-[10px]">
                {assignedScopeIds.length}
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="users"
              className="font-mono text-xs px-3 py-1.5 rounded-none data-[state=active]:bg-card data-[state=active]:text-primary data-[state=active]:shadow-none data-[state=active]:border data-[state=active]:border-border/60 text-muted-foreground hover:text-foreground transition-all flex items-center gap-1.5 shrink-0"
            >
              <RiGroupLine className="size-3.5" />
              <span>Users</span>
              <span className="px-1.5 py-0 rounded-none bg-muted border border-border/50 text-[10px]">
                {assignedUsers.length}
              </span>
            </TabsTrigger>
            <TabsTrigger
              value="quickstart"
              className="font-mono text-xs px-3 py-1.5 rounded-none data-[state=active]:bg-card data-[state=active]:text-primary data-[state=active]:shadow-none data-[state=active]:border data-[state=active]:border-border/60 text-muted-foreground hover:text-foreground transition-all flex items-center gap-1.5 shrink-0"
            >
              <RiCodeSSlashLine className="size-3.5" />
              <span>SDK</span>
            </TabsTrigger>
            <TabsTrigger
              value="simulator"
              className="font-mono text-xs px-3 py-1.5 rounded-none data-[state=active]:bg-card data-[state=active]:text-primary data-[state=active]:shadow-none data-[state=active]:border data-[state=active]:border-border/60 text-muted-foreground hover:text-foreground transition-all flex items-center gap-1.5 shrink-0"
            >
              <RiSparklingLine className="size-3.5" />
              <span>Simulator</span>
            </TabsTrigger>
            <TabsTrigger
              value="export"
              className="font-mono text-xs px-3 py-1.5 rounded-none data-[state=active]:bg-card data-[state=active]:text-primary data-[state=active]:shadow-none data-[state=active]:border data-[state=active]:border-border/60 text-muted-foreground hover:text-foreground transition-all flex items-center gap-1.5 shrink-0"
            >
              <RiDownloadLine className="size-3.5" />
              <span>Export</span>
            </TabsTrigger>
          </TabsList>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {actionError && (
            <div className="rounded-none border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs font-sans text-destructive flex items-center justify-between gap-2">
              <span>{actionError}</span>
              <button
                type="button"
                onClick={() => setActionError(null)}
                className="text-destructive/70 hover:text-destructive"
              >
                <RiCloseLine className="size-4" />
              </button>
            </div>
          )}

          {/* TAB 1: SETTINGS */}
          <TabsContent value="settings" className="m-0 space-y-5">
            {/* Section 1: App Identity & Portal Launcher */}
            <div className="rounded-none border border-border/60 bg-card/70 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-heading text-sm font-semibold text-foreground">
                    1. App Identity & Portal Launcher
                  </h4>
                  <p className="text-[11px] text-muted-foreground font-sans">
                    Set Root/Home URL so this app shows up as a launchable Connected App card on your Dashboard.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-name" className="text-xs text-muted-foreground">
                    Client Name <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="edit-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Clinic Dental App"
                    className="bg-background"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="edit-desc" className="text-xs text-muted-foreground">
                    Description
                  </Label>
                  <Input
                    id="edit-desc"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Short description shown on portal card"
                    className="bg-background"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="edit-root" className="text-xs text-muted-foreground">
                    Root URL
                  </Label>
                  <Input
                    id="edit-root"
                    value={rootUrl}
                    onChange={(e) => setRootUrl(e.target.value)}
                    placeholder="http://localhost:3001"
                    className="bg-background"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="edit-home" className="text-xs text-muted-foreground">
                    Home / Launch URL
                  </Label>
                  <Input
                    id="edit-home"
                    value={homeUrl}
                    onChange={(e) => setHomeUrl(e.target.value)}
                    placeholder="http://localhost:3001/dashboard"
                    className="bg-background"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: Redirect URIs & CORS Origins */}
            <div className="rounded-none border border-border/60 bg-card/70 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <RiLinksLine className="size-4 text-primary" />
                  <div>
                    <h4 className="font-heading text-sm font-semibold text-foreground">
                      2. Redirect URIs & Web Origins (CORS)
                    </h4>
                    <p className="text-[11px] text-muted-foreground font-sans">
                      Add one URL per item, or paste comma/newline lists directly.
                    </p>
                  </div>
                </div>
                {derivedOrigin && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleAutoDeriveFromUrl}
                    className="h-7 px-2.5 font-mono text-[11px] gap-1.5 border-primary/40 text-primary hover:bg-primary/10"
                  >
                    <RiMagicLine className="size-3.5" />
                    Auto-fill from {derivedOrigin}
                  </Button>
                )}
              </div>

              <UriListEditor
                id="edit-redirect"
                label="Valid Redirect URIs"
                description="Authorized callback URLs for authorization code exchange (supports wildcards in dev like http://localhost:*)."
                items={redirectUris}
                onChange={setRedirectUris}
                placeholder="http://localhost:3001/callback"
                allowWildcard
              />

              <UriListEditor
                id="edit-logout"
                label="Post-Logout Redirect URIs"
                description="Allowed destinations after RP-Initiated OpenID Logout."
                items={postLogoutUris}
                onChange={setPostLogoutUris}
                placeholder="http://localhost:3001"
                allowWildcard
              />

              <UriListEditor
                id="edit-origins"
                label="Web Origins (CORS)"
                description="Allowed browser origins for cross-origin /oidc/token & /oidc/me requests. Use + to inherit from Redirect URIs."
                items={webOrigins}
                onChange={setWebOrigins}
                placeholder="http://localhost:3001 (or +)"
                allowPlusInherit
                quickActions={
                  <div className="flex items-center gap-1.5">
                    {!webOrigins.includes("+") && (
                      <button
                        type="button"
                        onClick={() => setWebOrigins((prev) => mergeUniqueUris(prev, ["+"]))}
                        className="rounded-none border border-border bg-background px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground hover:text-foreground"
                      >
                        + Inherit (+)
                      </button>
                    )}
                    {redirectUris.length > 0 && (
                      <button
                        type="button"
                        onClick={handleDeriveCorsFromRedirects}
                        className="rounded-none border border-border bg-background px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground hover:text-foreground"
                      >
                        Sync from Redirects
                      </button>
                    )}
                  </div>
                }
              />
            </div>

            {/* Section 3: Capabilities & Flows */}
            <div className="rounded-none border border-border/60 bg-card/70 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-heading text-sm font-semibold text-foreground">
                    3. OAuth 2.0 & Security Flows
                  </h4>
                  <p className="text-[11px] text-muted-foreground font-sans">
                    Choose a quick preset or fine-tune individual grant types.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={isPublicClient && standardFlowEnabled && requirePkce ? "secondary" : "outline"}
                    onClick={() => applyFlowPreset("spa")}
                    className="h-7 px-2 font-mono text-[10px]"
                  >
                    SPA / React
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={!isPublicClient && standardFlowEnabled && !serviceAccountsEnabled ? "secondary" : "outline"}
                    onClick={() => applyFlowPreset("confidential")}
                    className="h-7 px-2 font-mono text-[10px]"
                  >
                    Confidential Web
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={!isPublicClient && !standardFlowEnabled && serviceAccountsEnabled ? "secondary" : "outline"}
                    onClick={() => applyFlowPreset("m2m")}
                    className="h-7 px-2 font-mono text-[10px]"
                  >
                    M2M Service
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="flex items-start justify-between p-3 rounded-none border border-border/60 bg-background/60 gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 font-medium text-foreground text-xs">
                      <RiShieldKeyholeLine className="size-3.5 text-primary" />
                      <span>Confidential Client</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground font-sans">
                      Requires client_secret. Turn off for browser SPAs.
                    </p>
                  </div>
                  <Switch checked={!isPublicClient} onCheckedChange={(c) => setIsPublicClient(!c)} />
                </div>

                <div className="flex items-start justify-between p-3 rounded-none border border-border/60 bg-background/60 gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 font-medium text-foreground text-xs">
                      <RiGlobalLine className="size-3.5 text-primary" />
                      <span>Authorization Code</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground font-sans">
                      Standard OAuth 2.0 browser redirect login flow.
                    </p>
                  </div>
                  <Switch checked={standardFlowEnabled} onCheckedChange={setStandardFlowEnabled} />
                </div>

                <div className="flex items-start justify-between p-3 rounded-none border border-border/60 bg-background/60 gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 font-medium text-foreground text-xs">
                      <RiLockPasswordLine className="size-3.5 text-primary" />
                      <span>Direct Access Grants</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground font-sans">
                      Password grant for trusted first-party apps only.
                    </p>
                  </div>
                  <Switch
                    checked={directAccessGrantsEnabled}
                    onCheckedChange={setDirectAccessGrantsEnabled}
                  />
                </div>

                <div className="flex items-start justify-between p-3 rounded-none border border-border/60 bg-background/60 gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 font-medium text-foreground text-xs">
                      <RiCpuLine className="size-3.5 text-primary" />
                      <span>Service Accounts (M2M)</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground font-sans">
                      Client credentials grant for backend microservices.
                    </p>
                  </div>
                  <Switch checked={serviceAccountsEnabled} onCheckedChange={setServiceAccountsEnabled} />
                </div>

                <div className="flex items-start justify-between p-3 rounded-none border border-border/60 bg-background/60 gap-3 sm:col-span-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 font-medium text-foreground text-xs">
                      <RiShieldCheckLine className="size-3.5 text-emerald-500" />
                      <span>Enforce PKCE (S256)</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground font-sans">
                      Enforces RFC 7636 code_challenge verification on authorization code exchanges. Recommended.
                    </p>
                  </div>
                  <Switch checked={requirePkce} onCheckedChange={setRequirePkce} />
                </div>

                <div className="flex items-start justify-between p-3 rounded-none border border-border/60 bg-background/60 gap-3 sm:col-span-2">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 font-medium text-foreground text-xs">
                      <RiShieldUserLine className="size-3.5 text-primary" />
                      <span>Require User Assignment</span>
                      <button
                        type="button"
                        onClick={() => setActiveTab("users")}
                        className="ml-1 font-mono text-[10px] text-primary hover:underline underline-offset-2"
                      >
                        Manage Users ({assignedUsers.length})
                      </button>
                    </div>
                    <p className="text-[11px] text-muted-foreground font-sans leading-relaxed">
                      Only users explicitly assigned below can sign in to this application. Leave off to allow all active users.
                    </p>
                  </div>
                  <Switch
                    checked={requireAppAssignment}
                    onCheckedChange={setRequireAppAssignment}
                    aria-label="Require User Assignment"
                  />
                </div>
              </div>
            </div>
          </TabsContent>

          {/* TAB 2: CREDENTIALS */}
          <TabsContent value="credentials" className="m-0 space-y-5">
            <div className="p-4 sm:p-5 rounded-none border border-border/60 bg-card/60 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-heading text-sm font-semibold text-foreground">Active Client Secret</h4>
                  <p className="text-[11px] text-muted-foreground font-sans">
                    Cryptographic secret used for HTTP Basic Authentication and token exchange.
                  </p>
                </div>
                <Badge variant="outline" className="font-mono text-[10px]">
                  HS256 / Basic Auth
                </Badge>
              </div>

              {isPublicClient ? (
                <div className="p-4 rounded-none bg-muted/40 border border-border/50 text-muted-foreground font-sans text-xs space-y-2">
                  <div className="flex items-center gap-2 text-foreground font-medium">
                    <RiGlobalLine className="size-4 text-emerald-500" />
                    Public SPA Security Model
                  </div>
                  <p className="leading-relaxed">
                    This application is marked as a <strong>Public Client</strong> (Single Page Application or Mobile Client). Public clients cannot securely store credentials in browser or mobile binaries; thus client secrets are disabled and PKCE (RFC 7636) is enforced instead.
                  </p>
                </div>
              ) : (
                <SecretDisplayField
                  key={`${app.appCode}:${currentSecret === "••••••••" ? "masked" : currentSecret}`}
                  value={currentSecret === "••••••••" ? undefined : currentSecret}
                  requireStepUp={true}
                  onReveal={
                    currentSecret && currentSecret !== "••••••••"
                      ? undefined
                      : async () => {
                          const res = await revealAppSecretAction(app.appCode)
                          if (res.success) {
                            if (res.clientSecret) setCurrentSecret(res.clientSecret)
                            if (res.secondaryClientSecret !== undefined) {
                              setSecondarySecret(res.secondaryClientSecret || "")
                            }
                            if (res.secondarySecretExpiresAt !== undefined) {
                              setSecondaryExpires(res.secondarySecretExpiresAt || null)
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
                  onRevealedChange={(val) => setRevealedSnippetSecret(val)}
                />
              )}
            </div>

            {secondarySecret && (
              <div className="p-4 sm:p-5 rounded-none border border-amber-500/30 bg-amber-500/5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-semibold text-xs">
                    <RiTimeLine className="size-4" /> Expiring Secondary Secret (Grace Period)
                  </div>
                  <Badge variant="outline" className="border-amber-500/40 text-amber-600 dark:text-amber-400 font-mono text-[10px]">
                    Active until {secondaryExpires ? new Date(secondaryExpires).toLocaleTimeString() : "24h"}
                  </Badge>
                </div>
                <p className="text-[11px] text-muted-foreground font-sans leading-relaxed">
                  Existing microservices and active tokens using this key will continue to authenticate uninterrupted until the grace window elapses.
                </p>
                <SecretDisplayField
                  key={`${app.appCode}:secondary:${secondarySecret === "••••••••" ? "masked" : secondarySecret}`}
                  value={secondarySecret === "••••••••" ? undefined : secondarySecret}
                  requireStepUp={true}
                  onReveal={
                    secondarySecret !== "••••••••"
                      ? undefined
                      : async () => {
                          const res = await revealAppSecretAction(app.appCode)
                          if (res.success && res.secondaryClientSecret) {
                            setSecondarySecret(res.secondaryClientSecret)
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
              </div>
            )}

            {!isPublicClient && (
              <div className="p-4 sm:p-5 rounded-none border border-border/50 bg-muted/20 space-y-3.5">
                <div>
                  <h4 className="font-heading text-sm font-semibold text-foreground">Zero-Downtime Secret Rotation</h4>
                  <p className="text-[11px] text-muted-foreground font-sans mt-0.5 leading-relaxed">
                    Rotate your client secret seamlessly without interrupting live traffic. The current key transitions into an expiring secondary secret for your selected grace period.
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex items-center gap-2">
                    <Label htmlFor="grace-select" className="text-xs shrink-0 text-muted-foreground">
                      Grace Window:
                    </Label>
                    <select
                      id="grace-select"
                      value={graceHours}
                      onChange={(e) => setGraceHours(Number(e.target.value))}
                      className="bg-card border border-border/60 rounded-none px-3 py-1.5 text-xs font-mono text-foreground outline-none focus:border-primary"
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
                    className="font-mono text-xs gap-1.5"
                    onClick={handleRegenerate}
                    disabled={regenerating}
                  >
                    {regenerating ? <RiLoader4Line className="size-3.5 animate-spin" /> : <RiRefreshLine className="size-3.5" />}
                    Rotate Secret
                  </Button>
                </div>
              </div>
            )}
          </TabsContent>

          {/* TAB 3: CLIENT SCOPES */}
          <TabsContent value="scopes" className="m-0 space-y-4">
            <div className="p-3.5 rounded-none bg-muted/30 border border-border/40 text-[11px] font-sans text-muted-foreground leading-relaxed">
              Assigned scopes control which user claims and RBAC permissions are minted into Access and ID tokens issued for this client application.
            </div>

            <div className="relative">
              <RiSearchLine className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground/60" />
              <Input
                value={scopeSearch}
                onChange={(e) => setScopeSearch(e.target.value)}
                placeholder="Filter scopes by name, description, or claims..."
                className="pl-9"
              />
            </div>

            <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
              {filteredScopes.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground font-sans text-xs border border-dashed border-border/60 rounded-none">
                  No scopes match your search filter.
                </div>
              ) : (
                filteredScopes.map((scope) => {
                  const isAssigned = assignedScopeIds.includes(scope.id)
                  return (
                    <div
                      key={scope.id}
                      onClick={() => toggleScope(scope.id)}
                      className={`flex items-start justify-between p-3.5 rounded-none border cursor-pointer select-none transition-all ${
                        isAssigned
                          ? "border-primary/50 bg-primary/5"
                          : "border-border/50 hover:bg-muted/30"
                      }`}
                    >
                      <div className="space-y-1.5 flex-1 pr-3">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-foreground font-mono text-xs">{scope.name}</span>
                          {scope.displayName && scope.displayName !== scope.name && (
                            <span className="text-muted-foreground text-[11px] font-sans">
                              ({scope.displayName})
                            </span>
                          )}
                          {scope.isDefault && (
                            <Badge variant="outline" className="text-[10px] font-mono py-0 border-border/60">
                              System Default
                            </Badge>
                          )}
                        </div>
                        {scope.description && (
                          <p className="text-[11px] text-muted-foreground font-sans leading-relaxed">
                            {scope.description}
                          </p>
                        )}
                        {scope.claims && scope.claims.length > 0 && (
                          <div className="flex gap-1.5 flex-wrap pt-0.5">
                            {scope.claims.map((claim) => (
                              <span
                                key={claim}
                                className="text-[10px] bg-muted/80 text-muted-foreground px-2 py-0.5 rounded-none border border-border/40 font-mono"
                              >
                                {claim}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                      <div
                        className={`size-4 rounded-none border flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                          isAssigned
                            ? "bg-primary border-primary text-primary-foreground"
                            : "border-muted-foreground/40 bg-background"
                        }`}
                      >
                        {isAssigned && <RiCheckLine className="size-3" />}
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </TabsContent>

          {/* TAB: ASSIGNED USERS */}
          <TabsContent value="users" className="m-0 space-y-4">
            <ClientUsersTab
              appCode={app.appCode}
              requireAppAssignment={requireAppAssignment}
              onRequireAppAssignmentChange={setRequireAppAssignment}
              assignedUsers={assignedUsers}
              loadingUsers={loadingUsers}
              usersError={usersError}
              onAssignedUsersChange={setAssignedUsers}
              onReloadUsers={loadAppUsers}
            />
          </TabsContent>

          {/* TAB 4: QUICKSTART SDK SNIPPETS */}
          <TabsContent value="quickstart" className="m-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1 bg-muted/40 p-1 rounded-none border border-border/60 font-mono text-xs">
                <button
                  type="button"
                  onClick={() => setSdkType("nextauth")}
                  className={`px-3 py-1 rounded-none border transition-colors ${
                    sdkType === "nextauth" ? "bg-card border-border/80 shadow-none font-semibold text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  NextAuth v5
                </button>
                <button
                  type="button"
                  onClick={() => setSdkType("nestjs")}
                  className={`px-3 py-1 rounded-none border transition-colors ${
                    sdkType === "nestjs" ? "bg-card border-border/80 shadow-none font-semibold text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  NestJS
                </button>
                <button
                  type="button"
                  onClick={() => setSdkType("react")}
                  className={`px-3 py-1 rounded-none border transition-colors ${
                    sdkType === "react" ? "bg-card border-border/80 shadow-none font-semibold text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  React SPA
                </button>
                <button
                  type="button"
                  onClick={() => setSdkType("curl")}
                  className={`px-3 py-1 rounded-none border transition-colors ${
                    sdkType === "curl" ? "bg-card border-border/80 shadow-none font-semibold text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  cURL
                </button>
              </div>

              <Button
                variant="outline"
                size="sm"
                className="font-mono text-xs gap-1.5"
                onClick={() => {
                  navigator.clipboard.writeText(getSnippets())
                  setSnippetCopied(true)
                  setTimeout(() => setSnippetCopied(false), 2000)
                }}
              >
                {snippetCopied ? <RiCheckLine className="size-3.5 text-emerald-500" /> : <RiFileCopyLine className="size-3.5" />}
                {snippetCopied ? "Copied" : "Copy Code"}
              </Button>
            </div>

            <div className="rounded-none border border-border/50 bg-black/40 p-4 overflow-x-auto">
              <pre className="text-[11px] leading-relaxed text-foreground font-mono">
                {getSnippets()}
              </pre>
            </div>
          </TabsContent>

          {/* TAB 5: REDIRECT URI SIMULATOR */}
          <TabsContent value="simulator" className="m-0 space-y-4">
            <div className="p-3.5 rounded-none bg-muted/30 border border-border/40 text-[11px] font-sans text-muted-foreground leading-relaxed">
              Test and debug your application callback URLs against this client&apos;s configured redirect URI patterns and wildcards before testing in a live browser.
            </div>

            <div className="space-y-2">
              <Label htmlFor="sim-input" className="text-xs text-muted-foreground">Test Callback URL</Label>
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  id="sim-input"
                  placeholder={redirectUris[0] || "http://localhost:3001/callback"}
                  value={simUrl}
                  onChange={(e) => setSimUrl(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleSimulateRedirect()
                  }}
                />
                <Button
                  size="sm"
                  className="font-mono text-xs gap-1.5 shrink-0"
                  onClick={handleSimulateRedirect}
                >
                  <RiSparklingLine className="size-3.5" /> Test URI
                </Button>
              </div>
            </div>

            {simResult !== null && (
              <div
                className={`p-4 rounded-none border text-xs font-mono flex items-start gap-3 ${
                  simResult.match
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                    : "border-destructive/30 bg-destructive/10 text-destructive"
                }`}
              >
                {simResult.match ? (
                  <>
                    <RiCheckboxCircleFill className="size-4 shrink-0 mt-0.5 text-emerald-400" />
                    <div className="space-y-1">
                      <strong>MATCH VALIDATED:</strong> The test URI matches an authorized redirect URI pattern:
                      <div className="mt-1 font-mono text-[11px] bg-emerald-500/10 px-2 py-1 rounded-none border border-emerald-500/20 text-emerald-300">
                        {simResult.pattern}
                      </div>
                    </div>
                  </>
                ) : (
                  <div>
                    <strong>REJECTED:</strong> The test URI does not match any configured redirect URI pattern. Authorization code requests specifying this callback URL will be rejected by the OIDC server with <code>invalid_redirect_uri</code>.
                  </div>
                )}
              </div>
            )}
          </TabsContent>

          {/* TAB 6: KEYCLOAK EXPORT */}
          <TabsContent value="export" className="m-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-heading text-sm font-semibold text-foreground">Keycloak Client JSON</h4>
                <p className="text-[11px] text-muted-foreground font-sans">
                  Export standard Keycloak-compatible JSON representation for import into other clusters.
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="font-mono text-xs gap-1.5"
                  onClick={() => {
                    navigator.clipboard.writeText(JSON.stringify(keycloakExportJson, null, 2))
                    setExportCopied(true)
                    setTimeout(() => setExportCopied(false), 2000)
                  }}
                >
                  {exportCopied ? <RiCheckLine className="size-3.5 text-emerald-500" /> : <RiFileCopyLine className="size-3.5" />}
                  {exportCopied ? "Copied" : "Copy JSON"}
                </Button>
                <Button
                  size="sm"
                  className="font-mono text-xs gap-1.5"
                  onClick={() => {
                    const blob = new Blob([JSON.stringify(keycloakExportJson, null, 2)], {
                      type: "application/json",
                    })
                    const url = URL.createObjectURL(blob)
                    const a = document.createElement("a")
                    a.href = url
                    a.download = `${app.appCode}-keycloak.json`
                    a.click()
                    URL.revokeObjectURL(url)
                  }}
                >
                  <RiDownloadLine className="size-3.5" /> Download
                </Button>
              </div>
            </div>

            <div className="rounded-none border border-border/50 bg-black/40 p-4 max-h-[360px] overflow-auto">
              <pre className="text-[11px] text-foreground font-mono">
                {JSON.stringify(keycloakExportJson, null, 2)}
              </pre>
            </div>
          </TabsContent>
        </div>

        {/* Sticky Sheet Action Footer */}
        <div className="border-t border-border/80 bg-card px-4 sm:px-6 py-3 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            {settingsSuccess && (
              <span className="text-emerald-500 font-sans text-xs flex items-center gap-1.5">
                <RiCheckLine className="size-4 shrink-0" /> Client settings updated!
              </span>
            )}
            {scopesSuccess && (
              <span className="text-emerald-500 font-sans text-xs flex items-center gap-1.5">
                <RiCheckLine className="size-4 shrink-0" /> Scopes updated successfully!
              </span>
            )}
            {!settingsSuccess && !scopesSuccess && activeTab === "settings" && isSettingsDirty && (
              <Badge variant="outline" className="border-amber-500/40 bg-amber-500/10 text-amber-500 font-mono text-[10px]">
                Unsaved changes
              </Badge>
            )}
            {!settingsSuccess && !scopesSuccess && !(activeTab === "settings" && isSettingsDirty) && (
              <span className="text-muted-foreground/75 font-sans text-xs hidden sm:inline truncate">
                {activeTab === "settings" && "Configure endpoints, portal links, and OAuth 2.0 flows."}
                {activeTab === "credentials" && "Manage client secrets and zero-downtime rotation."}
                {activeTab === "scopes" && `${assignedScopeIds.length} scope${assignedScopeIds.length === 1 ? "" : "s"} assigned.`}
                {activeTab === "users" && `${assignedUsers.length} user${assignedUsers.length === 1 ? "" : "s"} assigned.`}
                {activeTab === "quickstart" && "Ready-to-use SDK snippets for frameworks."}
                {activeTab === "simulator" && "Test redirect URI matching rules."}
                {activeTab === "export" && "Export Keycloak-compatible JSON configuration."}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeTab === "settings" && isSettingsDirty && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="font-mono text-xs text-muted-foreground"
                onClick={handleResetSettings}
              >
                Reset
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="font-mono text-xs"
              onClick={onClose}
            >
              Close
            </Button>
            {activeTab === "settings" && (
              <Button
                type="button"
                size="sm"
                className="font-mono text-xs gap-1.5"
                onClick={handleSaveSettings}
                disabled={savingSettings}
              >
                {savingSettings && <RiLoader4Line className="size-3.5 animate-spin" />}
                Save Changes
              </Button>
            )}
            {activeTab === "scopes" && (
              <Button
                type="button"
                size="sm"
                className="font-mono text-xs gap-1.5"
                onClick={handleSaveScopes}
                disabled={savingScopes}
              >
                {savingScopes && <RiLoader4Line className="size-3.5 animate-spin" />}
                Save Scopes
              </Button>
            )}
          </div>
        </div>
      </Tabs>
    </SheetContent>
  )
}
