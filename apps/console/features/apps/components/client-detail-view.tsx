"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import {
  RiAddLine,
  RiAlertLine,
  RiCheckLine,
  RiCheckboxCircleFill,
  RiCloseLine,
  RiCodeSSlashLine,
  RiCpuLine,
  RiDeleteBinLine,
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
  RiMailCheckLine,
  RiRefreshLine,
  RiSearchLine,
  RiSettings4Line,
  RiShieldCheckLine,
  RiShieldKeyholeLine,
  RiShieldUserLine,
  RiSparklingLine,
  RiTimeLine,
  RiUserAddLine,
} from "@remixicon/react"
import type { AppAssignedUser, AppRbacMode, AppSetting } from "../types/apps.types"
import type { Role } from "@/features/rbac"
import type { Scope } from "@/features/scopes"
import {
  deleteAppAction,
  getAppUsersAction,
  regenerateSecretAction,
  revealAppSecretAction,
  updateAppAction,
  updateAppScopesAction,
} from "../server/apps-actions"
import { SecretDisplayField } from "@/components/secret-field"
import { ClientUsersTab } from "./client-users-tab"
import {
  buildKeycloakExportJson,
  getAppDetailHref,
  matchesRedirectUriPattern,
  mergeUniqueUris,
  parseUriTokens,
  tryExtractOrigin,
  type ClientDetailTab,
} from "../lib/client-detail.helpers"

interface ClientDetailViewProps {
  app: AppSetting
  availableScopes?: Scope[]
  availableRoles?: Role[]
  initialAssignedUsers?: AppAssignedUser[]
  initialUsersError?: string | null
  defaultTab?: ClientDetailTab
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
            <div className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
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
              className="h-9 flex-1 bg-background font-mono text-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!draft.trim()}
              onClick={handleAddDraft}
              className="h-9 px-3 font-mono text-xs gap-1 shrink-0"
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

export function ClientDetailView({
  app,
  availableScopes = [],
  availableRoles = [],
  initialAssignedUsers,
  initialUsersError = null,
  defaultTab = "settings",
}: ClientDetailViewProps) {
  const router = useRouter()
  const initialRedirects = app.validRedirectUris || app.allowedRedirectUrls || []
  const initialLogoutUris = app.validPostLogoutRedirectUris || []
  const initialOrigins = app.webOrigins || []

  const [activeTab, setActiveTab] = useState<ClientDetailTab>(defaultTab)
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
  const [directAccessGrantsEnabled, setDirectAccessGrantsEnabled] = useState(
    app.directAccessGrantsEnabled
  )
  const [serviceAccountsEnabled, setServiceAccountsEnabled] = useState(app.serviceAccountsEnabled)
  const [requirePkce, setRequirePkce] = useState(app.requirePkce)
  const [isPublicClient, setIsPublicClient] = useState(app.isPublicClient)
  const [requireAppAssignment, setRequireAppAssignment] = useState(
    Boolean(app.requireAppAssignment)
  )
  const [rbacMode, setRbacMode] = useState<AppRbacMode>(
    app.rbacMode === "CENTRALIZED" ? "CENTRALIZED" : "APP_LOCAL"
  )
  const [registrationEnabled, setRegistrationEnabled] = useState(
    app.registrationEnabled ?? true
  )
  const [emailVerificationRequired, setEmailVerificationRequired] = useState(
    app.emailVerificationRequired ?? true
  )
  const [autoAssignOnRegister, setAutoAssignOnRegister] = useState(
    app.autoAssignOnRegister ?? true
  )
  const [defaultRegisterRoles, setDefaultRegisterRoles] = useState<string[]>(
    Array.isArray(app.defaultRegisterRoles) ? app.defaultRegisterRoles : []
  )
  const [copiedRegisterUrl, setCopiedRegisterUrl] = useState(false)
  const [savingSettings, setSavingSettings] = useState(false)
  const [settingsSuccess, setSettingsSuccess] = useState(false)
  const [deletingApp, setDeletingApp] = useState(false)

  // Tab: Assigned Users State
  const [assignedUsers, setAssignedUsers] = useState<AppAssignedUser[]>(
    initialAssignedUsers ?? []
  )
  const [loadingUsers, setLoadingUsers] = useState(initialAssignedUsers === undefined)
  const [usersError, setUsersError] = useState<string | null>(initialUsersError)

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
    if (initialAssignedUsers !== undefined) return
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
  }, [app.appCode, initialAssignedUsers])

  const handleTabChange = (nextTab: string) => {
    const resolved = nextTab as ClientDetailTab
    setActiveTab(resolved)
    if (typeof window !== "undefined") {
      window.history.replaceState(null, "", getAppDetailHref(app.appCode, resolved))
    }
  }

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
      requireAppAssignment !== Boolean(app.requireAppAssignment) ||
      rbacMode !== (app.rbacMode === "CENTRALIZED" ? "CENTRALIZED" : "APP_LOCAL") ||
      registrationEnabled !== (app.registrationEnabled ?? true) ||
      emailVerificationRequired !== (app.emailVerificationRequired ?? true) ||
      autoAssignOnRegister !== (app.autoAssignOnRegister ?? true) ||
      !arrEqual(defaultRegisterRoles, app.defaultRegisterRoles || [])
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
    rbacMode,
    registrationEnabled,
    emailVerificationRequired,
    autoAssignOnRegister,
    defaultRegisterRoles,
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
    setRbacMode(app.rbacMode === "CENTRALIZED" ? "CENTRALIZED" : "APP_LOCAL")
    setRegistrationEnabled(app.registrationEnabled ?? true)
    setEmailVerificationRequired(app.emailVerificationRequired ?? true)
    setAutoAssignOnRegister(app.autoAssignOnRegister ?? true)
    setDefaultRegisterRoles(Array.isArray(app.defaultRegisterRoles) ? app.defaultRegisterRoles : [])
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
      rbacMode,
      registrationEnabled,
      emailVerificationRequired,
      autoAssignOnRegister,
      defaultRegisterRoles,
    })

    setSavingSettings(false)
    if (res.success) {
      setSettingsSuccess(true)
      router.refresh()
      setTimeout(() => setSettingsSuccess(false), 2500)
    } else {
      setActionError(res.message || "Failed to save client settings.")
    }
  }

  const handleDeleteApp = async () => {
    if (
      !confirm(
        `Are you sure you want to permanently delete client application "${app.appCode}"?`
      )
    ) {
      return
    }
    setActionError(null)
    setDeletingApp(true)
    const res = await deleteAppAction(app.appCode)
    setDeletingApp(false)
    if (res.success) {
      router.push("/apps")
      router.refresh()
    } else {
      setActionError(res.message || "Failed to delete application.")
    }
  }

  const handleRegenerate = async () => {
    if (
      !confirm(
        `Regenerate secret with a ${graceHours}-hour grace period? Existing services can use the old secret during the grace period.`
      )
    ) {
      return
    }

    setActionError(null)
    setRegenerating(true)
    const res = await regenerateSecretAction(app.appCode, graceHours)
    setRegenerating(false)
    if (res.success && res.clientSecret) {
      setCurrentSecret(res.clientSecret)
      setSecondarySecret(res.secondaryClientSecret || "")
      setSecondaryExpires(res.secondarySecretExpiresAt || null)
      setRevealedSnippetSecret(null)
      router.refresh()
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
      router.refresh()
      setTimeout(() => setScopesSuccess(false), 2500)
    } else {
      setActionError(res.message || "Failed to save client scopes.")
    }
  }

  const handleSimulateRedirect = () => {
    if (!simUrl.trim()) return
    setSimResult(matchesRedirectUriPattern(redirectUris, simUrl))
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

  const keycloakExportJson = buildKeycloakExportJson({
    appCode: app.appCode,
    name,
    description,
    rootUrl,
    homeUrl,
    validRedirectUris: redirectUris,
    webOrigins,
    isPublicClient,
    standardFlowEnabled,
    directAccessGrantsEnabled,
    serviceAccountsEnabled,
  })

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
    ? homeUrl.trim() || rootUrl.trim()
    : null

  return (
    <div className="w-full space-y-5">
      {/* Compact Client Policy & Identity Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-none border border-border/60 bg-card px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            title="Copy Client ID"
            onClick={() => {
              navigator.clipboard.writeText(app.appCode)
              setHeaderCodeCopied(true)
              setTimeout(() => setHeaderCodeCopied(false), 1500)
            }}
            className="inline-flex items-center gap-1.5 rounded-none border border-border/60 bg-muted/80 px-2.5 py-1 font-mono text-xs font-bold text-foreground transition-colors hover:bg-muted"
          >
            <span>{app.appCode}</span>
            {codeCopied ? (
              <RiCheckLine className="size-3.5 text-emerald-500" />
            ) : (
              <RiFileCopyLine className="size-3.5 text-muted-foreground" />
            )}
          </button>

          <Badge
            variant={isPublicClient ? "secondary" : "outline"}
            className={`font-mono text-[10px] gap-1 px-2 py-0.5 ${
              isPublicClient
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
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
          {requireAppAssignment ? (
            <Badge
              variant="outline"
              className="font-mono text-[10px] border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
            >
              Assigned Only
            </Badge>
          ) : (
            <Badge variant="secondary" className="font-mono text-[10px] text-muted-foreground">
              All Active Users
            </Badge>
          )}
          {rbacMode === "CENTRALIZED" ? (
            <Badge
              variant="outline"
              className="font-mono text-[10px] border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-400"
            >
              Centralized RBAC
            </Badge>
          ) : (
            <Badge variant="outline" className="font-mono text-[10px] border-border/60 text-muted-foreground">
              App-Local RBAC
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-2 font-mono text-xs">
          {launchPreviewUrl && (
            <a
              href={launchPreviewUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-none border border-border bg-background px-2.5 py-1 text-xs text-primary transition-colors hover:bg-muted"
            >
              Open App <RiExternalLinkLine className="size-3.5" />
            </a>
          )}
        </div>
      </div>

      {actionError && (
        <div className="flex items-center justify-between gap-2 rounded-none border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs font-sans text-destructive">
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

      {/* Main Tabs Workspace */}
      <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full space-y-4">
        <div className="overflow-x-auto border-b border-border/50 pb-2">
          <TabsList className="inline-flex h-auto bg-muted/40 p-1 font-mono text-xs">
            <TabsTrigger
              value="settings"
              className="gap-2 px-4 py-1.5 data-[state=active]:border data-[state=active]:border-border/80 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-none"
            >
              <RiSettings4Line className="size-4" />
              <span>Settings</span>
            </TabsTrigger>

            <TabsTrigger
              value="credentials"
              className="gap-2 px-4 py-1.5 data-[state=active]:border data-[state=active]:border-border/80 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-none"
            >
              <RiKey2Line className="size-4" />
              <span>Credentials</span>
            </TabsTrigger>

            <TabsTrigger
              value="scopes"
              className="gap-2 px-4 py-1.5 data-[state=active]:border data-[state=active]:border-border/80 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-none"
            >
              <RiShieldCheckLine className="size-4" />
              <span>Scopes</span>
              <Badge variant="secondary" className="h-4 bg-muted px-1.5 py-0 font-mono text-[10px]">
                {assignedScopeIds.length}
              </Badge>
            </TabsTrigger>

            <TabsTrigger
              value="users"
              className="gap-2 px-4 py-1.5 data-[state=active]:border data-[state=active]:border-border/80 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-none"
            >
              <RiGroupLine className="size-4" />
              <span>Users</span>
              <Badge variant="secondary" className="h-4 bg-muted px-1.5 py-0 font-mono text-[10px]">
                {assignedUsers.length}
              </Badge>
            </TabsTrigger>

            <TabsTrigger
              value="quickstart"
              className="gap-2 px-4 py-1.5 data-[state=active]:border data-[state=active]:border-border/80 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-none"
            >
              <RiCodeSSlashLine className="size-4" />
              <span>SDK</span>
            </TabsTrigger>

            <TabsTrigger
              value="simulator"
              className="gap-2 px-4 py-1.5 data-[state=active]:border data-[state=active]:border-border/80 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-none"
            >
              <RiSparklingLine className="size-4" />
              <span>Simulator</span>
            </TabsTrigger>

            <TabsTrigger
              value="export"
              className="gap-2 px-4 py-1.5 data-[state=active]:border data-[state=active]:border-border/80 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-none"
            >
              <RiDownloadLine className="size-4" />
              <span>Export</span>
            </TabsTrigger>
          </TabsList>
        </div>

        {/* TAB 1: SETTINGS */}
        <TabsContent value="settings" className="m-0 space-y-5">
          {/* Section 1: App Identity & Portal Launcher */}
          <Card className="rounded-none border-border/60 bg-card shadow-none">
            <CardHeader className="pb-3">
              <CardTitle className="font-heading text-base font-semibold">
                1. App Identity & Portal Launcher
              </CardTitle>
              <CardDescription className="font-sans text-xs">
                Set Root and Home URLs so this application appears as a launchable Connected App card on the Dashboard.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                  className="bg-background font-mono text-xs"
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
                  className="bg-background font-mono text-xs"
                />
              </div>
            </CardContent>
          </Card>

          {/* Section 2: Redirect URIs & CORS Origins */}
          <Card className="rounded-none border-border/60 bg-card shadow-none">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
              <div className="flex items-center gap-2">
                <RiLinksLine className="size-4 text-primary" />
                <div>
                  <CardTitle className="font-heading text-base font-semibold">
                    2. Redirect URIs & Web Origins (CORS)
                  </CardTitle>
                  <CardDescription className="font-sans text-xs">
                    Add one URL per item, or switch to Bulk Edit to paste comma/newline lists.
                  </CardDescription>
                </div>
              </div>
              {derivedOrigin && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleAutoDeriveFromUrl}
                  className="h-8 gap-1.5 border-primary/40 px-3 font-mono text-xs text-primary hover:bg-primary/10"
                >
                  <RiMagicLine className="size-3.5" />
                  Auto-fill from {derivedOrigin}
                </Button>
              )}
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-4 lg:grid-cols-2">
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

              <div className="lg:col-span-2">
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
            </CardContent>
          </Card>

          {/* Section 3: Capabilities & Flows */}
          <Card className="rounded-none border-border/60 bg-card shadow-none">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
              <div>
                <CardTitle className="font-heading text-base font-semibold">
                  3. OAuth 2.0 & Security Flows
                </CardTitle>
                <CardDescription className="font-sans text-xs">
                  Choose a quick preset or fine-tune individual grant types and user assignment policies.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={
                    isPublicClient && standardFlowEnabled && requirePkce ? "secondary" : "outline"
                  }
                  onClick={() => applyFlowPreset("spa")}
                  className="h-8 px-2.5 font-mono text-xs"
                >
                  SPA / React
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={
                    !isPublicClient && standardFlowEnabled && !serviceAccountsEnabled
                      ? "secondary"
                      : "outline"
                  }
                  onClick={() => applyFlowPreset("confidential")}
                  className="h-8 px-2.5 font-mono text-xs"
                >
                  Confidential Web
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={
                    !isPublicClient && !standardFlowEnabled && serviceAccountsEnabled
                      ? "secondary"
                      : "outline"
                  }
                  onClick={() => applyFlowPreset("m2m")}
                  className="h-8 px-2.5 font-mono text-xs"
                >
                  M2M Service
                </Button>
              </div>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              <div className="flex items-start justify-between gap-3 rounded-none border border-border/60 bg-background/60 p-3.5">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <RiShieldKeyholeLine className="size-3.5 text-primary" />
                    <span>Confidential Client</span>
                  </div>
                  <p className="font-sans text-[11px] text-muted-foreground">
                    Requires client_secret. Turn off for browser SPAs.
                  </p>
                </div>
                <Switch checked={!isPublicClient} onCheckedChange={(c) => setIsPublicClient(!c)} />
              </div>

              <div className="flex items-start justify-between gap-3 rounded-none border border-border/60 bg-background/60 p-3.5">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <RiGlobalLine className="size-3.5 text-primary" />
                    <span>Authorization Code</span>
                  </div>
                  <p className="font-sans text-[11px] text-muted-foreground">
                    Standard OAuth 2.0 browser redirect login flow.
                  </p>
                </div>
                <Switch checked={standardFlowEnabled} onCheckedChange={setStandardFlowEnabled} />
              </div>

              <div className="flex items-start justify-between gap-3 rounded-none border border-border/60 bg-background/60 p-3.5">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <RiLockPasswordLine className="size-3.5 text-primary" />
                    <span>Direct Access Grants</span>
                  </div>
                  <p className="font-sans text-[11px] text-muted-foreground">
                    Password grant for trusted first-party apps only.
                  </p>
                </div>
                <Switch
                  checked={directAccessGrantsEnabled}
                  onCheckedChange={setDirectAccessGrantsEnabled}
                />
              </div>

              <div className="flex items-start justify-between gap-3 rounded-none border border-border/60 bg-background/60 p-3.5">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <RiCpuLine className="size-3.5 text-primary" />
                    <span>Service Accounts (M2M)</span>
                  </div>
                  <p className="font-sans text-[11px] text-muted-foreground">
                    Client credentials grant for backend microservices.
                  </p>
                </div>
                <Switch
                  checked={serviceAccountsEnabled}
                  onCheckedChange={setServiceAccountsEnabled}
                />
              </div>

              <div className="flex items-start justify-between gap-3 rounded-none border border-border/60 bg-background/60 p-3.5">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                    <RiShieldCheckLine className="size-3.5 text-emerald-500" />
                    <span>Enforce PKCE (S256)</span>
                  </div>
                  <p className="font-sans text-[11px] text-muted-foreground">
                    Enforces RFC 7636 code_challenge verification on code exchange.
                  </p>
                </div>
                <Switch checked={requirePkce} onCheckedChange={setRequirePkce} />
              </div>

              <div className="flex items-start justify-between gap-3 rounded-none border border-border/60 bg-background/60 p-3.5">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-foreground">
                    <RiShieldUserLine className="size-3.5 text-primary" />
                    <span>Require User Assignment</span>
                    <button
                      type="button"
                      onClick={() => handleTabChange("users")}
                      className="font-mono text-[10px] text-primary underline-offset-2 hover:underline"
                    >
                      Manage ({assignedUsers.length})
                    </button>
                  </div>
                  <p className="font-sans text-[11px] text-muted-foreground leading-relaxed">
                    Only assigned users can sign in. Leave off to allow all active users.
                  </p>
                </div>
                <Switch
                  checked={requireAppAssignment}
                  onCheckedChange={setRequireAppAssignment}
                  aria-label="Require User Assignment"
                />
              </div>

              <div className="sm:col-span-2 space-y-3 rounded-none border border-border/60 bg-background/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                      <RiKey2Line className="size-3.5 text-primary" />
                      <span>RBAC & Permission Strategy</span>
                    </div>
                    <p className="font-sans text-[11px] text-muted-foreground">
                      Select whether permissions for <code className="font-mono text-foreground">{app.appCode}</code> are mapped inside the app or managed centrally in AngkorGate.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 rounded-none font-mono text-[11px]"
                      render={<Link href={`/rbac?tab=roles&app=${encodeURIComponent(app.appCode)}`} />}
                    >
                      Manage App Roles
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 rounded-none font-mono text-[11px]"
                      render={<Link href={`/rbac?tab=permissions&app=${encodeURIComponent(app.appCode)}`} />}
                    >
                      Manage Permissions
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setRbacMode("APP_LOCAL")}
                    aria-pressed={rbacMode === "APP_LOCAL"}
                    className={`rounded-none border p-3 text-left transition-colors ${
                      rbacMode === "APP_LOCAL"
                        ? "border-primary bg-primary/10"
                        : "border-border/60 bg-card hover:bg-muted/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-foreground">
                        Option A — App-Local Roles
                      </span>
                      {rbacMode === "APP_LOCAL" && (
                        <Badge className="h-4 px-1.5 font-mono text-[10px]">Active</Badge>
                      )}
                    </div>
                    <p className="mt-1 font-sans text-[11px] text-muted-foreground leading-relaxed">
                      AngkorGate issues user roles (e.g. <code className="font-mono">CLINIC_ADMIN</code>, <code className="font-mono">DOCTOR</code>, <code className="font-mono">SHORT_COURSE_STAFF</code>). The app enforces its own local permission matrix.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRbacMode("CENTRALIZED")}
                    aria-pressed={rbacMode === "CENTRALIZED"}
                    className={`rounded-none border p-3 text-left transition-colors ${
                      rbacMode === "CENTRALIZED"
                        ? "border-primary bg-primary/10"
                        : "border-border/60 bg-card hover:bg-muted/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-foreground">
                        Option B — Centralized Permissions
                      </span>
                      {rbacMode === "CENTRALIZED" && (
                        <Badge className="h-4 px-1.5 font-mono text-[10px]">Active</Badge>
                      )}
                    </div>
                    <p className="mt-1 font-sans text-[11px] text-muted-foreground leading-relaxed">
                      AngkorGate manages granular <code className="font-mono">app:resource:action</code> permissions & per-user overrides and injects <code className="font-mono">rbac_mode=&quot;CENTRALIZED&quot;</code> + <code className="font-mono">permissions</code> in OIDC tokens automatically.
                    </p>
                  </button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Section 4: Self-Registration & Default Role Assignment */}
          <Card className="rounded-none border-border/60 bg-card shadow-none">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
              <div>
                <CardTitle className="flex items-center gap-2 font-heading text-base font-semibold">
                  <RiUserAddLine className="size-4 text-primary" />
                  4. Self-Registration &amp; Default Role Assignment
                </CardTitle>
                <CardDescription className="font-sans text-xs">
                  Configure sign-up behavior, auto-enrollment into{" "}
                  <code className="font-mono text-foreground">{app.appCode}</code>, and default role(s) assigned on registration.
                </CardDescription>
              </div>
              <Badge
                variant={registrationEnabled ? "outline" : "secondary"}
                className={
                  registrationEnabled
                    ? "border-emerald-500/40 bg-emerald-500/10 font-mono text-[10px] text-emerald-600 dark:text-emerald-400"
                    : "font-mono text-[10px] text-muted-foreground"
                }
              >
                {registrationEnabled ? "Sign-Up Open" : "Sign-Up Closed"}
              </Badge>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div className="flex items-start justify-between gap-3 rounded-none border border-border/60 bg-background/60 p-3.5">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                      <RiUserAddLine className="size-3.5 text-primary" />
                      <span>Allow Self-Registration</span>
                    </div>
                    <p className="font-sans text-[11px] text-muted-foreground">
                      Show &quot;Create an account&quot; on Hosted Login and allow sign-ups for this app.
                    </p>
                  </div>
                  <Switch
                    checked={registrationEnabled}
                    onCheckedChange={setRegistrationEnabled}
                    aria-label="Allow Self-Registration"
                  />
                </div>

                <div className="flex items-start justify-between gap-3 rounded-none border border-border/60 bg-background/60 p-3.5">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                      <RiMailCheckLine className="size-3.5 text-primary" />
                      <span>Require Email Verification</span>
                    </div>
                    <p className="font-sans text-[11px] text-muted-foreground">
                      When off, newly registered users sign straight into this app without email verification.
                    </p>
                  </div>
                  <Switch
                    checked={emailVerificationRequired}
                    onCheckedChange={setEmailVerificationRequired}
                    aria-label="Require Email Verification"
                  />
                </div>

                <div className="flex items-start justify-between gap-3 rounded-none border border-border/60 bg-background/60 p-3.5">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                      <RiShieldUserLine className="size-3.5 text-emerald-500" />
                      <span>Auto-Enroll in Application</span>
                    </div>
                    <p className="font-sans text-[11px] text-muted-foreground">
                      Automatically add newly registered users to <code className="font-mono">{app.appCode}</code> access list.
                    </p>
                  </div>
                  <Switch
                    checked={autoAssignOnRegister}
                    onCheckedChange={setAutoAssignOnRegister}
                    aria-label="Auto-Enroll in Application"
                  />
                </div>
              </div>

              {/* Default Role Picker */}
              <div className="space-y-3 rounded-none border border-border/60 bg-muted/15 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <Label className="text-xs font-semibold text-foreground">
                      Default Role(s) Assigned on Registration
                    </Label>
                    <p className="font-sans text-[11px] text-muted-foreground">
                      {defaultRegisterRoles.length === 0
                        ? "None selected — falls back to global default registration role(s) in Settings."
                        : `Users registering via ${app.name} will receive: ${defaultRegisterRoles.join(", ")}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {defaultRegisterRoles.length > 0 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-7 rounded-none font-mono text-[11px] text-muted-foreground"
                        onClick={() => setDefaultRegisterRoles([])}
                      >
                        Use Global Default
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 rounded-none font-mono text-[11px]"
                      render={
                        <Link
                          href={`/rbac?tab=roles&app=${encodeURIComponent(app.appCode)}`}
                        />
                      }
                    >
                      <RiAddLine className="mr-1 size-3.5" />
                      Create App Role
                    </Button>
                  </div>
                </div>

                {defaultRegisterRoles.some((code) =>
                  ["ADMIN", "SUPER_ADMIN"].includes(code.toUpperCase())
                ) && (
                  <div className="flex items-start gap-2 rounded-none border border-amber-500/40 bg-amber-500/10 p-2.5 font-mono text-[11px] text-amber-700 dark:text-amber-300">
                    <RiAlertLine className="mt-0.5 size-3.5 shrink-0" />
                    <span>
                      Warning: Assigning administrative roles on public self-registration grants elevated privileges to anyone who signs up.
                    </span>
                  </div>
                )}

                {availableRoles.length === 0 ? (
                  <div className="rounded-none border border-dashed border-border/60 bg-background/50 p-3 font-mono text-xs text-muted-foreground">
                    No roles loaded. Create a role in RBAC or leave empty to inherit the global default (CUSTOMER).
                  </div>
                ) : (
                  (() => {
                    const appScoped = availableRoles.filter(
                      (r) => r.appCode === app.appCode
                    )
                    const globalRoles = availableRoles.filter((r) => !r.appCode)
                    const sortedRoles = [...appScoped, ...globalRoles]

                    return (
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                        {sortedRoles.map((role) => {
                          const selected = defaultRegisterRoles.includes(role.code)
                          const isAppRole = role.appCode === app.appCode
                          return (
                            <button
                              key={role.id}
                              type="button"
                              onClick={() =>
                                setDefaultRegisterRoles((prev) =>
                                  prev.includes(role.code)
                                    ? prev.filter((c) => c !== role.code)
                                    : [...prev, role.code]
                                )
                              }
                              aria-pressed={selected}
                              className={`flex items-start justify-between gap-2 rounded-none border p-2.5 text-left transition-colors ${
                                selected
                                  ? "border-primary bg-primary/10"
                                  : "border-border/60 bg-card hover:bg-muted/40"
                              }`}
                            >
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono text-xs font-semibold text-foreground">
                                    {role.code}
                                  </span>
                                  <Badge
                                    variant={isAppRole ? "outline" : "secondary"}
                                    className="h-4 px-1 py-0 font-mono text-[9px]"
                                  >
                                    {isAppRole ? app.appCode : "Global"}
                                  </Badge>
                                </div>
                                <p className="truncate font-sans text-[11px] text-muted-foreground">
                                  {role.name}
                                </p>
                              </div>
                              <div
                                className={`mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-none border ${
                                  selected
                                    ? "border-primary bg-primary text-primary-foreground"
                                    : "border-muted-foreground/40 bg-background"
                                }`}
                              >
                                {selected && <RiCheckLine className="size-3" />}
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    )
                  })()
                )}
              </div>

              {/* Direct Hosted Sign-Up Link */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-none border border-border/60 bg-background/60 px-3.5 py-2.5 font-mono text-xs">
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-[11px] font-semibold text-foreground">
                    Direct App Sign-Up URL &amp; OIDC Hint
                  </div>
                  <div className="truncate text-[11px] text-muted-foreground">
                    Hosted URL:{" "}
                    <code className="text-foreground">
                      /register?app={app.appCode}
                    </code>{" "}
                    · OIDC param:{" "}
                    <code className="text-foreground">screen_hint=signup</code>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 shrink-0 gap-1.5 rounded-none font-mono text-[11px]"
                  onClick={() => {
                    const origin =
                      typeof window !== "undefined" ? window.location.origin : ""
                    navigator.clipboard.writeText(
                      `${origin}/register?app=${encodeURIComponent(app.appCode)}`
                    )
                    setCopiedRegisterUrl(true)
                    setTimeout(() => setCopiedRegisterUrl(false), 1500)
                  }}
                >
                  {copiedRegisterUrl ? (
                    <>
                      <RiCheckLine className="size-3.5 text-emerald-500" />
                      Copied
                    </>
                  ) : (
                    <>
                      <RiFileCopyLine className="size-3.5" />
                      Copy Sign-Up URL
                    </>
                  )}
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Settings Save Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-none border border-border/80 bg-card px-5 py-3.5">
            <div className="flex items-center gap-2 min-w-0">
              {settingsSuccess && (
                <span className="flex items-center gap-1.5 font-sans text-xs text-emerald-600 dark:text-emerald-400">
                  <RiCheckLine className="size-4 shrink-0" /> Client settings updated!
                </span>
              )}
              {!settingsSuccess && isSettingsDirty && (
                <Badge
                  variant="outline"
                  className="border-amber-500/40 bg-amber-500/10 font-mono text-[10px] text-amber-600 dark:text-amber-400"
                >
                  Unsaved changes
                </Badge>
              )}
              {!settingsSuccess && !isSettingsDirty && (
                <span className="font-sans text-xs text-muted-foreground">
                  Configure endpoints, portal links, and OAuth 2.0 flows.
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {isSettingsDirty && (
                <Button
                  type="button"
                  variant="ghost"
                  className="font-mono text-xs text-muted-foreground"
                  onClick={handleResetSettings}
                >
                  Reset
                </Button>
              )}
              <Button variant="outline" className="font-mono text-xs" render={<Link href="/apps" />}>
                Back to Apps
              </Button>
              <Button
                type="button"
                className="gap-1.5 font-mono text-xs"
                onClick={handleSaveSettings}
                disabled={savingSettings}
              >
                {savingSettings && <RiLoader4Line className="size-3.5 animate-spin" />}
                Save Changes
              </Button>
            </div>
          </div>

          {/* Danger Zone */}
          <Card className="rounded-none border-destructive/30 bg-destructive/5 shadow-none">
            <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
              <div className="space-y-1">
                <h4 className="font-heading text-sm font-semibold text-destructive">
                  Delete Client Application
                </h4>
                <p className="font-sans text-xs text-muted-foreground">
                  Permanently removes <code className="font-mono text-foreground">{app.appCode}</code>, its OIDC client config, and all user assignments.
                </p>
              </div>
              <Button
                type="button"
                variant="destructive"
                size="sm"
                className="gap-1.5 font-mono text-xs shrink-0"
                onClick={handleDeleteApp}
                disabled={deletingApp}
              >
                {deletingApp ? (
                  <RiLoader4Line className="size-3.5 animate-spin" />
                ) : (
                  <RiDeleteBinLine className="size-3.5" />
                )}
                Delete Client
              </Button>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: CREDENTIALS */}
        <TabsContent value="credentials" className="m-0 space-y-5">
          <Card className="rounded-none border-border/60 bg-card shadow-none">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
              <div>
                <CardTitle className="font-heading text-base font-semibold">
                  Active Client Secret
                </CardTitle>
                <CardDescription className="font-sans text-xs">
                  Cryptographic secret used for HTTP Basic Authentication and token exchange.
                </CardDescription>
              </div>
              <Badge variant="outline" className="font-mono text-[10px]">
                HS256 / Basic Auth
              </Badge>
            </CardHeader>
            <CardContent>
              {isPublicClient ? (
                <div className="space-y-2 rounded-none border border-border/50 bg-muted/40 p-4 font-sans text-xs text-muted-foreground">
                  <div className="flex items-center gap-2 font-medium text-foreground">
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
            </CardContent>
          </Card>

          {secondarySecret && (
            <Card className="rounded-none border-amber-500/30 bg-amber-500/5 shadow-none">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                  <RiTimeLine className="size-4" /> Expiring Secondary Secret (Grace Period)
                </div>
                <Badge
                  variant="outline"
                  className="border-amber-500/40 font-mono text-[10px] text-amber-600 dark:text-amber-400"
                >
                  Active until {secondaryExpires ? new Date(secondaryExpires).toLocaleTimeString() : "24h"}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-3">
                <p className="font-sans text-xs leading-relaxed text-muted-foreground">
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
              </CardContent>
            </Card>
          )}

          {!isPublicClient && (
            <Card className="rounded-none border-border/60 bg-muted/20 shadow-none">
              <CardHeader className="pb-3">
                <CardTitle className="font-heading text-base font-semibold">
                  Zero-Downtime Secret Rotation
                </CardTitle>
                <CardDescription className="font-sans text-xs">
                  Rotate your client secret seamlessly without interrupting live traffic. The current key transitions into an expiring secondary secret for your selected grace period.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Label htmlFor="grace-select" className="shrink-0 text-xs text-muted-foreground">
                    Grace Window:
                  </Label>
                  <select
                    id="grace-select"
                    value={graceHours}
                    onChange={(e) => setGraceHours(Number(e.target.value))}
                    className="rounded-none border border-border/60 bg-card px-3 py-1.5 font-mono text-xs text-foreground outline-none focus:border-primary"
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
                  className="gap-1.5 font-mono text-xs"
                  onClick={handleRegenerate}
                  disabled={regenerating}
                >
                  {regenerating ? (
                    <RiLoader4Line className="size-3.5 animate-spin" />
                  ) : (
                    <RiRefreshLine className="size-3.5" />
                  )}
                  Rotate Secret
                </Button>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* TAB 3: CLIENT SCOPES */}
        <TabsContent value="scopes" className="m-0 space-y-4">
          <Card className="rounded-none border-border/60 bg-card shadow-none">
            <CardHeader className="pb-3">
              <CardTitle className="font-heading text-base font-semibold">
                Assigned OIDC Scopes
              </CardTitle>
              <CardDescription className="font-sans text-xs">
                Assigned scopes control which user claims and RBAC permissions are minted into Access and ID tokens issued for this client application.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="relative">
                <RiSearchLine className="absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground/60" />
                <Input
                  value={scopeSearch}
                  onChange={(e) => setScopeSearch(e.target.value)}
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
                      <div
                        key={scope.id}
                        onClick={() => toggleScope(scope.id)}
                        className={`flex cursor-pointer select-none items-start justify-between rounded-none border p-3.5 transition-all ${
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
                      </div>
                    )
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border/50 pt-4">
                <div className="flex items-center gap-2">
                  {scopesSuccess ? (
                    <span className="flex items-center gap-1.5 font-sans text-xs text-emerald-600 dark:text-emerald-400">
                      <RiCheckLine className="size-4 shrink-0" /> Scopes updated successfully!
                    </span>
                  ) : (
                    <span className="font-mono text-xs text-muted-foreground">
                      {assignedScopeIds.length} scope{assignedScopeIds.length === 1 ? "" : "s"} selected.
                    </span>
                  )}
                </div>
                <Button
                  type="button"
                  className="gap-1.5 font-mono text-xs"
                  onClick={handleSaveScopes}
                  disabled={savingScopes}
                >
                  {savingScopes && <RiLoader4Line className="size-3.5 animate-spin" />}
                  Save Scopes
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: ASSIGNED USERS */}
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

        {/* TAB 5: QUICKSTART SDK SNIPPETS */}
        <TabsContent value="quickstart" className="m-0 space-y-4">
          <Card className="rounded-none border-border/60 bg-card shadow-none">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
              <div>
                <CardTitle className="font-heading text-base font-semibold">
                  SDK Quickstart Snippets
                </CardTitle>
                <CardDescription className="font-sans text-xs">
                  Ready-to-use OIDC integration snippets pre-filled with <code className="font-mono">{app.appCode}</code>.
                </CardDescription>
              </div>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 font-mono text-xs"
                onClick={() => {
                  navigator.clipboard.writeText(getSnippets())
                  setSnippetCopied(true)
                  setTimeout(() => setSnippetCopied(false), 2000)
                }}
              >
                {snippetCopied ? (
                  <RiCheckLine className="size-3.5 text-emerald-500" />
                ) : (
                  <RiFileCopyLine className="size-3.5" />
                )}
                {snippetCopied ? "Copied" : "Copy Code"}
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="inline-flex flex-wrap gap-1 rounded-none border border-border/60 bg-muted/40 p-1 font-mono text-xs">
                {(
                  [
                    { id: "nextauth", label: "NextAuth v5" },
                    { id: "nestjs", label: "NestJS" },
                    { id: "react", label: "React SPA" },
                    { id: "curl", label: "cURL" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSdkType(item.id)}
                    className={`rounded-none border px-3 py-1 transition-colors ${
                      sdkType === item.id
                        ? "border-border/80 bg-card font-semibold text-primary shadow-none"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              <div className="overflow-x-auto rounded-none border border-border/50 bg-zinc-950 p-4 text-zinc-100">
                <pre className="font-mono text-xs leading-relaxed">{getSnippets()}</pre>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 6: REDIRECT URI SIMULATOR */}
        <TabsContent value="simulator" className="m-0 space-y-4">
          <Card className="rounded-none border-border/60 bg-card shadow-none">
            <CardHeader className="pb-3">
              <CardTitle className="font-heading text-base font-semibold">
                Redirect URI Simulator
              </CardTitle>
              <CardDescription className="font-sans text-xs">
                Test and debug your application callback URLs against this client&apos;s configured redirect URI patterns and wildcards before testing in a live browser.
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
                      if (e.key === "Enter") handleSimulateRedirect()
                    }}
                    className="font-mono text-xs"
                  />
                  <Button
                    className="shrink-0 gap-1.5 font-mono text-xs"
                    onClick={handleSimulateRedirect}
                  >
                    <RiSparklingLine className="size-3.5" /> Test URI
                  </Button>
                </div>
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
                        <strong>MATCH VALIDATED:</strong> The test URI matches an authorized redirect URI pattern:
                        <div className="mt-1 rounded-none border border-emerald-500/20 bg-emerald-500/10 px-2 py-1 font-mono text-[11px]">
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
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 7: KEYCLOAK EXPORT */}
        <TabsContent value="export" className="m-0 space-y-4">
          <Card className="rounded-none border-border/60 bg-card shadow-none">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
              <div>
                <CardTitle className="font-heading text-base font-semibold">
                  Keycloak Client JSON
                </CardTitle>
                <CardDescription className="font-sans text-xs">
                  Export standard Keycloak-compatible JSON representation for import into other clusters.
                </CardDescription>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 font-mono text-xs"
                  onClick={() => {
                    navigator.clipboard.writeText(JSON.stringify(keycloakExportJson, null, 2))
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
            </CardHeader>
            <CardContent>
              <div className="max-h-[480px] overflow-auto rounded-none border border-border/50 bg-zinc-950 p-4 text-zinc-100">
                <pre className="font-mono text-xs">{JSON.stringify(keycloakExportJson, null, 2)}</pre>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
