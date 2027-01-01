"use client"

import { useEffect, useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import {
  RiCheckLine,
  RiCloseLine,
  RiCodeSSlashLine,
  RiDownloadLine,
  RiFileCopyLine,
  RiGroupLine,
  RiKey2Line,
  RiSettings4Line,
  RiShieldCheckLine,
  RiShieldUserLine,
  RiSparklingLine,
} from "@remixicon/react"
import type { AppAssignedUser, AppRbacMode, AppSetting } from "../types/apps.types"
import type { Permission, Role } from "@/features/rbac"
import type { Scope } from "@/features/scopes"
import {
  deleteAppAction,
  getAppUsersAction,
  regenerateSecretAction,
  updateAppAction,
  updateAppScopesAction,
} from "../server/apps-actions"
import { ClientUsersTab } from "./client-users-tab"
import { AppRbacPanel } from "./detail/app-rbac-panel"
import { SettingsBlade } from "./detail/settings-blade"
import { CredentialsPanel } from "./detail/credentials-panel"
import { ScopesPanel } from "./detail/scopes-panel"
import { SdkQuickstartPanel } from "./detail/sdk-quickstart-panel"
import { RedirectSimulatorPanel } from "./detail/redirect-simulator-panel"
import { KeycloakExportPanel } from "./detail/keycloak-export-panel"
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog"
import {
  buildKeycloakExportJson,
  getAppDetailHref,
  mergeUniqueUris,
  tryExtractOrigin,
  type AppSettingsSection,
  type ClientDetailTab,
} from "../lib/client-detail.helpers"

interface ClientDetailViewProps {
  app: AppSetting
  availableScopes?: Scope[]
  availableRoles?: Role[]
  availablePermissions?: Permission[]
  initialAssignedUsers?: AppAssignedUser[]
  initialUsersError?: string | null
  defaultTab?: ClientDetailTab
}

export function ClientDetailView({
  app,
  availableScopes = [],
  availableRoles = [],
  availablePermissions = [],
  initialAssignedUsers,
  initialUsersError = null,
  defaultTab = "settings",
}: ClientDetailViewProps) {
  const router = useRouter()
  const initialRedirects = app.validRedirectUris || app.allowedRedirectUrls || []
  const initialLogoutUris = app.validPostLogoutRedirectUris || []
  const initialOrigins = app.webOrigins || []

  const [activeTab, setActiveTab] = useState<ClientDetailTab>(defaultTab)
  const [settingsSection, setSettingsSection] = useState<AppSettingsSection>("overview")
  const [codeCopied, setCodeCopied] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  // Settings form state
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
  const [savingSettings, setSavingSettings] = useState(false)
  const [settingsSuccess, setSettingsSuccess] = useState(false)
  const [deletingApp, setDeletingApp] = useState(false)

  // Assigned Users state
  const [assignedUsers, setAssignedUsers] = useState<AppAssignedUser[]>(
    initialAssignedUsers ?? []
  )
  const [loadingUsers, setLoadingUsers] = useState(initialAssignedUsers === undefined)
  const [usersError, setUsersError] = useState<string | null>(initialUsersError)

  // Credentials state
  const [currentSecret, setCurrentSecret] = useState(app.clientSecret || "")
  const [secondarySecret, setSecondarySecret] = useState(app.secondaryClientSecret || "")
  const [secondaryExpires, setSecondaryExpires] = useState(app.secondarySecretExpiresAt || null)
  const [revealedSnippetSecret, setRevealedSnippetSecret] = useState<string | null>(null)
  const [graceHours, setGraceHours] = useState(24)
  const [regenerating, setRegenerating] = useState(false)

  // Scopes state
  const [assignedScopeIds, setAssignedScopeIds] = useState<string[]>(
    app.allowedScopes?.map((s) => s.id) || []
  )
  const [savingScopes, setSavingScopes] = useState(false)
  const [scopesSuccess, setScopesSuccess] = useState(false)
  const [scopeSearch, setScopeSearch] = useState("")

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

  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)

  const handleConfirmDeleteApp = async () => {
    setActionError(null)
    setDeletingApp(true)
    const res = await deleteAppAction(app.appCode)
    setDeletingApp(false)
    if (res.success) {
      router.push("/apps")
      router.refresh()
      return { success: true }
    }
    return { success: false, message: res.message || "Failed to delete application." }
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

  const appScopedRolesCount = useMemo(
    () => availableRoles.filter((r) => r.appCode === app.appCode).length,
    [availableRoles, app.appCode]
  )

  return (
    <div className="w-full space-y-5">
      {actionError && (
        <div className="flex items-center justify-between gap-2 rounded-none border border-destructive/40 bg-destructive/10 px-4 py-3 font-sans text-xs text-destructive">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-destructive/70 hover:text-destructive cursor-pointer"
          >
            <RiCloseLine className="size-4" />
          </button>
        </div>
      )}

      <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full space-y-5">
        {/* Clean Single Navigation Bar with Client ID Copy */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-2.5">
          <div className="overflow-x-auto">
            <TabsList className="inline-flex h-auto bg-muted/40 p-1 font-mono text-xs">
              <TabsTrigger
                value="settings"
                className="gap-2 px-3.5 py-1.5 data-[state=active]:border data-[state=active]:border-border/80 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-none"
              >
                <RiSettings4Line className="size-4" />
                <span>Settings</span>
                {isSettingsDirty && <span className="size-1.5 rounded-full bg-amber-500" />}
              </TabsTrigger>

              <TabsTrigger
                value="credentials"
                className="gap-2 px-3.5 py-1.5 data-[state=active]:border data-[state=active]:border-border/80 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-none"
              >
                <RiKey2Line className="size-4" />
                <span>Credentials</span>
              </TabsTrigger>

              <TabsTrigger
                value="scopes"
                className="gap-2 px-3.5 py-1.5 data-[state=active]:border data-[state=active]:border-border/80 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-none"
              >
                <RiShieldCheckLine className="size-4" />
                <span>Scopes</span>
                <Badge variant="secondary" className="h-4 bg-muted px-1.5 py-0 font-mono text-[10px]">
                  {assignedScopeIds.length}
                </Badge>
              </TabsTrigger>

              <TabsTrigger
                value="users"
                className="gap-2 px-3.5 py-1.5 data-[state=active]:border data-[state=active]:border-border/80 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-none"
              >
                <RiGroupLine className="size-4" />
                <span>Users</span>
                <Badge variant="secondary" className="h-4 bg-muted px-1.5 py-0 font-mono text-[10px]">
                  {assignedUsers.length}
                </Badge>
              </TabsTrigger>

              <TabsTrigger
                value="rbac"
                className="gap-2 px-3.5 py-1.5 data-[state=active]:border data-[state=active]:border-border/80 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-none"
              >
                <RiShieldUserLine className="size-4" />
                <span>Roles &amp; Permissions</span>
                <Badge variant="secondary" className="h-4 bg-muted px-1.5 py-0 font-mono text-[10px]">
                  {appScopedRolesCount}
                </Badge>
              </TabsTrigger>

              <TabsTrigger
                value="quickstart"
                className="gap-2 px-3.5 py-1.5 data-[state=active]:border data-[state=active]:border-border/80 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-none"
              >
                <RiCodeSSlashLine className="size-4" />
                <span>SDK</span>
              </TabsTrigger>

              <TabsTrigger
                value="simulator"
                className="gap-2 px-3.5 py-1.5 data-[state=active]:border data-[state=active]:border-border/80 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-none"
              >
                <RiSparklingLine className="size-4" />
                <span>Simulator</span>
              </TabsTrigger>

              <TabsTrigger
                value="export"
                className="gap-2 px-3.5 py-1.5 data-[state=active]:border data-[state=active]:border-border/80 data-[state=active]:bg-card data-[state=active]:text-foreground data-[state=active]:shadow-none"
              >
                <RiDownloadLine className="size-4" />
                <span>Export</span>
              </TabsTrigger>
            </TabsList>
          </div>

          <button
            type="button"
            title="Copy Client ID"
            onClick={() => {
              navigator.clipboard.writeText(app.appCode)
              setCodeCopied(true)
              setTimeout(() => setCodeCopied(false), 1500)
            }}
            className="inline-flex items-center gap-1.5 rounded-none border border-border/60 bg-muted/60 px-2.5 py-1.5 font-mono text-xs text-foreground transition-colors hover:bg-muted cursor-pointer"
          >
            <span className="text-[10px] text-muted-foreground">ID:</span>
            <span className="font-semibold">{app.appCode}</span>
            {codeCopied ? (
              <RiCheckLine className="size-3.5 text-emerald-500" />
            ) : (
              <RiFileCopyLine className="size-3.5 text-muted-foreground" />
            )}
          </button>
        </div>

        <TabsContent value="settings" className="m-0">
          <SettingsBlade
            appCode={app.appCode}
            tenantId={app.tenantId}
            activeSection={settingsSection}
            onSectionChange={setSettingsSection}
            name={name}
            description={description}
            rootUrl={rootUrl}
            homeUrl={homeUrl}
            onNameChange={setName}
            onDescriptionChange={setDescription}
            onRootUrlChange={setRootUrl}
            onHomeUrlChange={setHomeUrl}
            redirectUris={redirectUris}
            postLogoutUris={postLogoutUris}
            webOrigins={webOrigins}
            derivedOrigin={derivedOrigin}
            onRedirectUrisChange={setRedirectUris}
            onPostLogoutUrisChange={setPostLogoutUris}
            onWebOriginsChange={setWebOrigins}
            onAutoDeriveFromUrl={handleAutoDeriveFromUrl}
            onDeriveCorsFromRedirects={handleDeriveCorsFromRedirects}
            onOpenSimulator={() => handleTabChange("simulator")}
            isPublicClient={isPublicClient}
            standardFlowEnabled={standardFlowEnabled}
            directAccessGrantsEnabled={directAccessGrantsEnabled}
            serviceAccountsEnabled={serviceAccountsEnabled}
            requirePkce={requirePkce}
            requireAppAssignment={requireAppAssignment}
            rbacMode={rbacMode}
            assignedUsersCount={assignedUsers.length}
            onIsPublicClientChange={setIsPublicClient}
            onStandardFlowEnabledChange={setStandardFlowEnabled}
            onDirectAccessGrantsEnabledChange={setDirectAccessGrantsEnabled}
            onServiceAccountsEnabledChange={setServiceAccountsEnabled}
            onRequirePkceChange={setRequirePkce}
            onRequireAppAssignmentChange={setRequireAppAssignment}
            onRbacModeChange={setRbacMode}
            onApplyPreset={applyFlowPreset}
            onJumpToUsersTab={() => handleTabChange("users")}
            availableRoles={availableRoles}
            registrationEnabled={registrationEnabled}
            emailVerificationRequired={emailVerificationRequired}
            autoAssignOnRegister={autoAssignOnRegister}
            defaultRegisterRoles={defaultRegisterRoles}
            onRegistrationEnabledChange={setRegistrationEnabled}
            onEmailVerificationRequiredChange={setEmailVerificationRequired}
            onAutoAssignOnRegisterChange={setAutoAssignOnRegister}
            onDefaultRegisterRolesChange={setDefaultRegisterRoles}
            isDirty={isSettingsDirty}
            savingSettings={savingSettings}
            settingsSuccess={settingsSuccess}
            deletingApp={deletingApp}
            onReset={handleResetSettings}
            onSave={handleSaveSettings}
            onDelete={() => setDeleteDialogOpen(true)}
          />
        </TabsContent>

        <TabsContent value="credentials" className="m-0">
          <CredentialsPanel
            appCode={app.appCode}
            isPublicClient={isPublicClient}
            currentSecret={currentSecret}
            secondarySecret={secondarySecret}
            secondaryExpires={secondaryExpires}
            graceHours={graceHours}
            regenerating={regenerating}
            onGraceHoursChange={setGraceHours}
            onCurrentSecretChange={setCurrentSecret}
            onSecondarySecretChange={setSecondarySecret}
            onSecondaryExpiresChange={setSecondaryExpires}
            onRevealedSnippetSecretChange={setRevealedSnippetSecret}
            onRegenerate={handleRegenerate}
            onSwitchToFlows={() => {
              setSettingsSection("flows")
              handleTabChange("settings")
            }}
          />
        </TabsContent>

        <TabsContent value="scopes" className="m-0">
          <ScopesPanel
            availableScopes={availableScopes}
            assignedScopeIds={assignedScopeIds}
            scopeSearch={scopeSearch}
            savingScopes={savingScopes}
            scopesSuccess={scopesSuccess}
            onScopeSearchChange={setScopeSearch}
            onToggleScope={toggleScope}
            onSaveScopes={handleSaveScopes}
          />
        </TabsContent>

        <TabsContent value="users" className="m-0">
          <ClientUsersTab
            appCode={app.appCode}
            appName={app.name}
            availableRoles={availableRoles}
            requireAppAssignment={requireAppAssignment}
            onRequireAppAssignmentChange={setRequireAppAssignment}
            assignedUsers={assignedUsers}
            loadingUsers={loadingUsers}
            usersError={usersError}
            onAssignedUsersChange={setAssignedUsers}
            onReloadUsers={loadAppUsers}
          />
        </TabsContent>

        <TabsContent value="rbac" className="m-0">
          <AppRbacPanel
            app={app}
            roles={availableRoles}
            permissions={availablePermissions}
            assignedUsers={assignedUsers}
          />
        </TabsContent>

        <TabsContent value="quickstart" className="m-0">
          <SdkQuickstartPanel
            appCode={app.appCode}
            isPublicClient={isPublicClient}
            redirectUris={redirectUris}
            postLogoutUris={postLogoutUris}
            revealedSnippetSecret={revealedSnippetSecret}
          />
        </TabsContent>

        <TabsContent value="simulator" className="m-0">
          <RedirectSimulatorPanel redirectUris={redirectUris} />
        </TabsContent>

        <TabsContent value="export" className="m-0">
          <KeycloakExportPanel appCode={app.appCode} exportJson={keycloakExportJson} />
        </TabsContent>
      </Tabs>

      <ConfirmDeleteDialog
        open={deleteDialogOpen}
        onOpenChange={setDeleteDialogOpen}
        title="Delete Client Application"
        description={
          <>
            Permanently delete client application{" "}
            <strong className="text-foreground">{app.name || app.appCode}</strong> (
            <code className="font-mono text-foreground">{app.appCode}</code>)?
          </>
        }
        confirmText={app.appCode}
        confirmLabel="app code"
        consequences={[
          "OIDC configuration, client secrets, and user access assignments will be deleted immediately.",
          "Existing applications relying on this Client ID will stop authenticating immediately.",
        ]}
        confirmButtonLabel={`Delete ${app.appCode}`}
        onConfirm={handleConfirmDeleteApp}
      />
    </div>
  )
}
