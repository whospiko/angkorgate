"use client"

import * as React from "react"
import { useActionState } from "react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  RiDatabase2Line,
  RiServerLine,
  RiGlobalLine,
  RiShieldUserLine,
  RiCheckDoubleLine,
  RiCheckboxCircleLine,
  RiCloseCircleLine,
  RiUpload2Line,
  RiEyeLine,
  RiEyeOffLine,
  RiLoader4Line,
  RiAlertLine,
  RiSparklingLine,
  RiLockLine,
  RiPaletteLine,
  RiArrowDownSLine,
  RiArrowUpSLine,
  RiPlugLine,
} from "@remixicon/react"
import {
  executeSetupAction,
  testSetupConnectionAction,
  testSetupKubernetesSecretAction,
} from "../server/system-actions"
import type {
  KubernetesSecretSafePreview,
  SetupActionResult,
  SetupCacheProvider,
  SetupConnectionTestResult,
  SetupDatabaseType,
  SetupStatus,
} from "../types/branding.types"
import { BrandLogo } from "./brand-logo"
import {
  buildAngkorGateK8sPayload,
  KubernetesSecretLinker,
  type KubernetesSecretFormState,
} from "./kubernetes-secret-linker"

export interface SetupWizardProps {
  setupStatus?: SetupStatus
}

function ConnectionTestFeedback({
  result,
}: {
  result: SetupConnectionTestResult | null
}) {
  if (!result) return null

  return (
    <div
      role="status"
      className={cn(
        "flex items-start gap-2.5 rounded-none border px-3 py-2 font-mono text-xs",
        result.ok
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
          : "border-destructive/30 bg-destructive/10 text-destructive"
      )}
    >
      {result.ok ? (
        <RiCheckboxCircleLine className="mt-0.5 size-4 shrink-0" />
      ) : (
        <RiCloseCircleLine className="mt-0.5 size-4 shrink-0" />
      )}
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">
            {result.ok ? "Connection verified" : "Connection failed"}
          </span>
          {result.latencyMs > 0 && (
            <Badge variant="outline" className="h-4 px-1.5 text-[10px]">
              {result.latencyMs} ms
            </Badge>
          )}
          {result.version && (
            <Badge variant="outline" className="h-4 px-1.5 text-[10px]">
              {result.version}
            </Badge>
          )}
        </div>
        <p className="break-words text-[11px] opacity-90">{result.message}</p>
      </div>
    </div>
  )
}

export function SetupWizard({ setupStatus }: SetupWizardProps) {
  const isSetupMode = Boolean(setupStatus?.setupMode)

  // Password visibility toggles
  const [showDbPassword, setShowDbPassword] = React.useState(false)
  const [showRedisPassword, setShowRedisPassword] = React.useState(false)
  const [showPassword, setShowPassword] = React.useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = React.useState(false)
  const [brandingOpen, setBrandingOpen] = React.useState(false)

  // Section 1: Database Settings (Setup Mode)
  const [dbType, setDbType] = React.useState<SetupDatabaseType>(
    setupStatus?.defaults?.dbType ?? "postgres"
  )
  const [dbHost, setDbHost] = React.useState("127.0.0.1")
  const [dbPort, setDbPort] = React.useState("5432")
  const [dbUsername, setDbUsername] = React.useState("angkorgate")
  const [dbPassword, setDbPassword] = React.useState("")
  const [dbName, setDbName] = React.useState("angkorgate")
  const [dbSsl, setDbSsl] = React.useState(false)
  const [sqlitePath, setSqlitePath] = React.useState(
    setupStatus?.defaults?.sqlitePath ?? "/data/angkorgate.sqlite"
  )

  // Section 2: Cache Settings (Setup Mode)
  const [cacheProvider, setCacheProvider] = React.useState<SetupCacheProvider>(
    setupStatus?.defaults?.cacheProvider ?? "memory"
  )
  const [redisHost, setRedisHost] = React.useState("angkorgate-redis")
  const [redisPort, setRedisPort] = React.useState("6379")
  const [redisPassword, setRedisPassword] = React.useState("")
  const [redisDb, setRedisDb] = React.useState("0")
  const [redisKeyPrefix, setRedisKeyPrefix] = React.useState("angkorgate:")

  // Section 3: General & Application Settings
  const [appName, setAppName] = React.useState(
    setupStatus?.appName || "AngkorGate"
  )
  const [serverUrl, setServerUrl] = React.useState(
    setupStatus?.defaults?.serverUrl || ""
  )
  const [organizationName, setOrganizationName] = React.useState(
    "AngkorGate Community"
  )
  const [supportEmail, setSupportEmail] = React.useState("")
  const [appDescription, setAppDescription] = React.useState(
    "Enterprise Open-Source Identity & Access Management"
  )
  const [logoUrl, setLogoUrl] = React.useState("")
  const [faviconUrl] = React.useState("")
  const [footerText, setFooterText] = React.useState(
    "© 2026 AngkorGate Open Source"
  )

  // Section 4: Administrator Account
  const [adminEmail, setAdminEmail] = React.useState("")
  const [adminName, setAdminName] = React.useState("")
  const [adminPhone, setAdminPhone] = React.useState("")
  const [adminPassword, setAdminPassword] = React.useState("")
  const [confirmPassword, setConfirmPassword] = React.useState("")

  // Connection test states
  const [isTestingDb, setIsTestingDb] = React.useState(false)
  const [dbTestResult, setDbTestResult] =
    React.useState<SetupConnectionTestResult | null>(null)
  const [isTestingRedis, setIsTestingRedis] = React.useState(false)
  const [redisTestResult, setRedisTestResult] =
    React.useState<SetupConnectionTestResult | null>(null)

  // Section 0: Optional Kubernetes Secret link
  const [k8sSecret, setK8sSecret] = React.useState<KubernetesSecretFormState>({
    enabled: false,
    source: setupStatus?.kubernetes?.inCluster
      ? "k8s_api"
      : setupStatus?.kubernetes?.defaultMountExists
        ? "mounted_dir"
        : "k8s_api",
    secretName: "angkorgate-uat-secrets",
    namespace: setupStatus?.kubernetes?.detectedNamespace || "",
    mountPath: setupStatus?.kubernetes?.defaultMountPath || "/etc/secrets",
    apiServerUrl: "",
    bearerToken: "",
    keepExistingBearerToken: false,
    insecureSkipTlsVerify: false,
    keyMap: {},
    linkedKeys: [],
  })
  const [linkedDbPassword, setLinkedDbPassword] = React.useState(false)
  const [linkedRedisPassword, setLinkedRedisPassword] = React.useState(false)

  // Validation and submission state
  const [clientErrors, setClientErrors] = React.useState<
    Record<string, string>
  >({})
  const errorBannerRef = React.useRef<HTMLDivElement | null>(null)

  const [state, formAction, isPending] = useActionState(
    executeSetupAction,
    null as SetupActionResult | null
  )

  // Auto-prefill Server Base URL from browser origin when not provided by Core defaults
  React.useEffect(() => {
    if (!serverUrl && typeof window !== "undefined") {
      setServerUrl(window.location.origin)
    }
  }, [serverUrl])

  const clearFieldError = (key: string) => {
    setClientErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  const handleLogoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith("image/")) {
      setClientErrors((prev) => ({
        ...prev,
        logo: "Please select an image file (PNG, SVG, JPG, WebP).",
      }))
      return
    }

    if (file.size > 2 * 1024 * 1024) {
      setClientErrors((prev) => ({
        ...prev,
        logo: "Logo file size must be less than 2MB.",
      }))
      return
    }

    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setLogoUrl(reader.result)
        clearFieldError("logo")
      }
    }
    reader.readAsDataURL(file)
  }

  const handleApplyK8sPreview = (preview: KubernetesSecretSafePreview) => {
    const s = preview.safeSuggestedConfig
    if (s.database.type) setDbType(s.database.type)
    if (s.database.host) setDbHost(s.database.host)
    if (s.database.port) setDbPort(String(s.database.port))
    if (s.database.username) setDbUsername(s.database.username)
    if (s.database.name) setDbName(s.database.name)
    if (s.database.ssl !== undefined) setDbSsl(s.database.ssl)
    if (s.database.sqlitePath) setSqlitePath(s.database.sqlitePath)

    if (s.cache.provider) setCacheProvider(s.cache.provider)
    if (s.cache.host) setRedisHost(s.cache.host)
    if (s.cache.port) setRedisPort(String(s.cache.port))
    if (s.cache.db !== undefined) setRedisDb(String(s.cache.db))
    if (s.cache.keyPrefix) setRedisKeyPrefix(s.cache.keyPrefix)

    if (s.serverUrl) setServerUrl(s.serverUrl)
    if (s.adminEmail && !adminEmail.trim()) setAdminEmail(s.adminEmail)

    setLinkedDbPassword(s.database.hasPassword || s.database.hasDatabaseUrl)
    setLinkedRedisPassword(s.cache.hasPassword)
  }

  const handleTestDatabase = async () => {
    setIsTestingDb(true)
    setDbTestResult(null)
    try {
      const parsedPort = Number(dbPort)
      const k8sPayload = buildAngkorGateK8sPayload(k8sSecret)
      const res = await testSetupConnectionAction({
        target: "database",
        ...(k8sPayload.enabled ? { kubernetesSecret: k8sPayload } : {}),
        database:
          dbType === "postgres"
            ? {
                type: "postgres",
                host: dbHost.trim(),
                port:
                  Number.isInteger(parsedPort) && parsedPort > 0
                    ? parsedPort
                    : 5432,
                username: dbUsername.trim(),
                password: dbPassword || undefined,
                name: dbName.trim(),
                ssl: dbSsl,
              }
            : {
                type: "sqlite",
                sqlitePath: sqlitePath.trim(),
              },
      })
      setDbTestResult(res)
    } catch {
      setDbTestResult({
        ok: false,
        target: "database",
        message: "Failed to run database connection check.",
        latencyMs: 0,
      })
    } finally {
      setIsTestingDb(false)
    }
  }

  const handleTestRedis = async () => {
    setIsTestingRedis(true)
    setRedisTestResult(null)
    try {
      const parsedPort = Number(redisPort)
      const parsedDb = Number(redisDb)
      const k8sPayload = buildAngkorGateK8sPayload(k8sSecret)
      const res = await testSetupConnectionAction({
        target: "redis",
        ...(k8sPayload.enabled ? { kubernetesSecret: k8sPayload } : {}),
        redis: {
          host: redisHost.trim(),
          port:
            Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : 6379,
          password: redisPassword || undefined,
          db: Number.isInteger(parsedDb) && parsedDb >= 0 ? parsedDb : 0,
        },
      })
      setRedisTestResult(res)
    } catch {
      setRedisTestResult({
        ok: false,
        target: "redis",
        message: "Failed to run Redis connection check.",
        latencyMs: 0,
      })
    } finally {
      setIsTestingRedis(false)
    }
  }

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {}

    if (isSetupMode) {
      if (dbType === "postgres") {
        if (!dbHost.trim()) errors["database.host"] = "Database host is required"
        const portNum = Number(dbPort)
        if (!dbPort.trim() || !Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
          errors["database.port"] = "Port must be between 1 and 65535"
        }
        if (!dbUsername.trim()) errors["database.username"] = "Database username is required"
        if (!dbName.trim()) errors["database.name"] = "Database name is required"
      } else if (!sqlitePath.trim()) {
        errors["database.sqlitePath"] = "SQLite database path is required"
      }

      if (cacheProvider === "redis") {
        if (!redisHost.trim()) errors["cache.host"] = "Redis host is required"
        const rPort = Number(redisPort)
        if (!redisPort.trim() || !Number.isInteger(rPort) || rPort < 1 || rPort > 65535) {
          errors["cache.port"] = "Redis port must be between 1 and 65535"
        }
        const rDb = Number(redisDb)
        if (redisDb.trim() !== "" && (!Number.isInteger(rDb) || rDb < 0 || rDb > 15)) {
          errors["cache.db"] = "Redis DB index must be between 0 and 15"
        }
      }
    }

    if (!appName.trim() || appName.trim().length < 2) {
      errors.appName = "Application name must be at least 2 characters long"
    }

    if (serverUrl.trim()) {
      try {
        const parsed = new URL(serverUrl.trim())
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
          errors.serverUrl = "Server Base URL must start with http:// or https://"
        }
      } catch {
        errors.serverUrl = "Please enter a valid http:// or https:// URL"
      }
    }

    if (
      supportEmail.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(supportEmail.trim())
    ) {
      errors.supportEmail = "Please enter a valid support email address"
    }

    if (!adminEmail.trim()) {
      errors.adminEmail = "Administrator email is required"
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail.trim())) {
      errors.adminEmail = "Please enter a valid email address"
    }

    if (!adminPassword) {
      errors.adminPassword = "Password is required"
    } else if (adminPassword.length < 8) {
      errors.adminPassword = "Password must be at least 8 characters long"
    }

    if (!confirmPassword) {
      errors.confirmPassword = "Confirm password is required"
    } else if (adminPassword !== confirmPassword) {
      errors.confirmPassword = "Passwords do not match"
    }

    setClientErrors(errors)
    return Object.keys(errors).length === 0
  }

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    if (!validateForm()) {
      e.preventDefault()
      errorBannerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" })
    }
  }

  const getFieldError = (key: string): string | undefined =>
    clientErrors[key] || state?.errors?.[key]?.[0]

  const hasClientErrorSummary = Object.keys(clientErrors).length > 0

  return (
    <div className="min-h-svh bg-background px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto w-full max-w-3xl space-y-6">
        {/* Top Header */}
        <header className="space-y-3 text-center">
          <div className="mx-auto flex items-center justify-center rounded-none bg-transparent shadow-none">
            <BrandLogo
              logoUrl={logoUrl || setupStatus?.logoUrl}
              logoSize={setupStatus?.logoSize}
              surface="setup"
              alt={appName || "AngkorGate"}
            />
          </div>
          <div className="inline-flex items-center gap-2 rounded-none border border-primary/20 bg-primary/10 px-3 py-1 font-mono text-xs text-primary">
            <RiSparklingLine className="size-3.5" />
            {isSetupMode ? "Initial Configuration" : "First-Time Onboarding"}
          </div>
          <h1 className="font-heading text-3xl font-bold tracking-tight text-foreground">
            {appName || "AngkorGate"} Initial Configuration
          </h1>
          <p className="mx-auto max-w-xl font-mono text-xs text-muted-foreground">
            {isSetupMode
              ? "Configure your database, cache, application URL, and root administrator account to initialize this instance."
              : "Review your application details and create the root administrator account to finish onboarding."}
          </p>
        </header>

        {/* Error Banners */}
        <div ref={errorBannerRef}>
          {state && !state.success && (
            <div className="mb-4 flex items-start gap-3 rounded-none border border-destructive/30 bg-destructive/10 p-4 font-mono text-xs text-destructive">
              <RiAlertLine className="mt-0.5 size-4 shrink-0" />
              <div className="space-y-1">
                <p className="font-semibold">{state.message}</p>
                {state.errors && (
                  <ul className="list-inside list-disc space-y-0.5 text-muted-foreground">
                    {Object.entries(state.errors).map(([key, msgs]) =>
                      msgs?.map((msg, i) => (
                        <li key={`${key}-${i}`}>
                          <span className="font-semibold text-destructive">
                            {key}:
                          </span>{" "}
                          {msg}
                        </li>
                      ))
                    )}
                  </ul>
                )}
              </div>
            </div>
          )}

          {hasClientErrorSummary && (
            <div className="flex items-start gap-3 rounded-none border border-destructive/30 bg-destructive/10 p-4 font-mono text-xs text-destructive">
              <RiAlertLine className="mt-0.5 size-4 shrink-0" />
              <div>
                <p className="font-semibold">
                  Please fix the highlighted fields below before installing.
                </p>
              </div>
            </div>
          )}
        </div>

        <form action={formAction} onSubmit={handleSubmit} className="space-y-6">
          {/* Hidden fields submitted via FormData */}
          <input type="hidden" name="setupMode" value={isSetupMode ? "true" : "false"} />
          {isSetupMode && (
            <>
              <input type="hidden" name="databaseType" value={dbType} />
              <input type="hidden" name="databaseHost" value={dbHost} />
              <input type="hidden" name="databasePort" value={dbPort} />
              <input type="hidden" name="databaseUsername" value={dbUsername} />
              <input type="hidden" name="databasePassword" value={dbPassword} />
              <input type="hidden" name="databaseName" value={dbName} />
              <input type="hidden" name="databaseSsl" value={dbSsl ? "true" : "false"} />
              <input type="hidden" name="sqlitePath" value={sqlitePath} />
              <input type="hidden" name="cacheProvider" value={cacheProvider} />
              <input type="hidden" name="redisHost" value={redisHost} />
              <input type="hidden" name="redisPort" value={redisPort} />
              <input type="hidden" name="redisPassword" value={redisPassword} />
              <input type="hidden" name="redisDb" value={redisDb} />
              <input type="hidden" name="redisKeyPrefix" value={redisKeyPrefix} />
              <input
                type="hidden"
                name="kubernetesSecretJson"
                value={
                  k8sSecret.enabled
                    ? JSON.stringify(buildAngkorGateK8sPayload(k8sSecret))
                    : ""
                }
              />
            </>
          )}
          <input type="hidden" name="appName" value={appName} />
          <input type="hidden" name="serverUrl" value={serverUrl} />
          <input type="hidden" name="organizationName" value={organizationName} />
          <input type="hidden" name="supportEmail" value={supportEmail} />
          <input type="hidden" name="appDescription" value={appDescription} />
          <input type="hidden" name="logoUrl" value={logoUrl} />
          <input type="hidden" name="faviconUrl" value={faviconUrl} />
          <input type="hidden" name="footerText" value={footerText} />
          <input type="hidden" name="adminEmail" value={adminEmail} />
          <input type="hidden" name="adminName" value={adminName} />
          <input type="hidden" name="adminPhone" value={adminPhone} />
          <input type="hidden" name="adminPassword" value={adminPassword} />
          <input type="hidden" name="confirmPassword" value={confirmPassword} />

          {/* SECTION 0 (Setup Mode): Optional Kubernetes Secret Link */}
          {isSetupMode && (
            <KubernetesSecretLinker
              mode="setup"
              defaultSecretName="angkorgate-uat-secrets"
              value={k8sSecret}
              onChange={setK8sSecret}
              environment={setupStatus?.kubernetes}
              onTestSecret={testSetupKubernetesSecretAction}
              onApplyPreview={handleApplyK8sPreview}
            />
          )}

          {/* SECTION 1: Database Settings */}
          {isSetupMode ? (
            <Card className="rounded-none border border-border/80 bg-card shadow-none">
              <CardHeader className="border-b border-border/50 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex size-8 items-center justify-center rounded-none border border-primary/20 bg-primary/10 text-primary">
                      <RiDatabase2Line className="size-4" />
                    </div>
                    <div>
                      <CardTitle className="font-heading text-base">
                        1. Database Settings
                      </CardTitle>
                      <CardDescription className="font-mono text-xs">
                        Select your primary database engine and verify connectivity.
                      </CardDescription>
                    </div>
                  </div>
                  <Badge variant="outline" className="font-mono text-xs">
                    {dbType === "postgres" ? "PostgreSQL" : "SQLite"}
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-5 pt-5">
                {/* Database Type Selector */}
                <div className="space-y-2">
                  <Label className="font-mono text-xs">Database Type</Label>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDbType("postgres")
                        setDbTestResult(null)
                      }}
                      className={cn(
                        "flex flex-col items-start rounded-none border p-3.5 text-left transition-colors",
                        dbType === "postgres"
                          ? "border-primary bg-primary/10 text-foreground"
                          : "border-border/60 bg-background/50 text-muted-foreground hover:bg-muted/40"
                      )}
                    >
                      <span className="font-heading text-sm font-semibold">
                        PostgreSQL
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        Recommended for production & multi-node clusters
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setDbType("sqlite")
                        setDbTestResult(null)
                      }}
                      className={cn(
                        "flex flex-col items-start rounded-none border p-3.5 text-left transition-colors",
                        dbType === "sqlite"
                          ? "border-primary bg-primary/10 text-foreground"
                          : "border-border/60 bg-background/50 text-muted-foreground hover:bg-muted/40"
                      )}
                    >
                      <span className="font-heading text-sm font-semibold">
                        SQLite
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        Embedded zero-dependency database file on /data
                      </span>
                    </button>
                  </div>
                </div>

                {dbType === "postgres" ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="databaseHost" className="font-mono text-xs">
                          Host <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="databaseHost"
                          type="text"
                          placeholder="angkorgate-db or 127.0.0.1"
                          value={dbHost}
                          onChange={(e) => {
                            setDbHost(e.target.value)
                            setDbTestResult(null)
                            clearFieldError("database.host")
                          }}
                          className={cn(
                            "font-mono text-xs",
                            getFieldError("database.host") && "border-destructive"
                          )}
                        />
                        {getFieldError("database.host") ? (
                          <p className="font-mono text-xs text-destructive">
                            {getFieldError("database.host")}
                          </p>
                        ) : (
                          <p className="font-mono text-[11px] text-muted-foreground">
                            Use <span className="text-foreground">angkorgate-db</span> for Docker Compose or{" "}
                            <span className="text-foreground">127.0.0.1</span> for local/host DB.
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="databasePort" className="font-mono text-xs">
                          Port <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="databasePort"
                          type="number"
                          min={1}
                          max={65535}
                          placeholder="5432"
                          value={dbPort}
                          onChange={(e) => {
                            setDbPort(e.target.value)
                            setDbTestResult(null)
                            clearFieldError("database.port")
                          }}
                          className={cn(
                            "font-mono text-xs",
                            getFieldError("database.port") && "border-destructive"
                          )}
                        />
                        {getFieldError("database.port") && (
                          <p className="font-mono text-xs text-destructive">
                            {getFieldError("database.port")}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="databaseUsername" className="font-mono text-xs">
                          Username <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="databaseUsername"
                          type="text"
                          placeholder="angkorgate"
                          value={dbUsername}
                          onChange={(e) => {
                            setDbUsername(e.target.value)
                            setDbTestResult(null)
                            clearFieldError("database.username")
                          }}
                          className={cn(
                            "font-mono text-xs",
                            getFieldError("database.username") && "border-destructive"
                          )}
                        />
                        {getFieldError("database.username") && (
                          <p className="font-mono text-xs text-destructive">
                            {getFieldError("database.username")}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="databasePassword" className="font-mono text-xs">
                          Password {linkedDbPassword ? "(Linked from K8s Secret)" : ""}
                        </Label>
                        <div className="relative">
                          <Input
                            id="databasePassword"
                            type={showDbPassword ? "text" : "password"}
                            placeholder={
                              linkedDbPassword
                                ? "•••••••• (from K8s Secret)"
                                : "••••••••••••"
                            }
                            value={dbPassword}
                            onChange={(e) => {
                              setDbPassword(e.target.value)
                              setDbTestResult(null)
                            }}
                            className="pr-9 font-mono text-xs"
                          />
                          <button
                            type="button"
                            aria-label="Toggle database password visibility"
                            className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                            onClick={() => setShowDbPassword((v) => !v)}
                          >
                            {showDbPassword ? (
                              <RiEyeOffLine className="size-4" />
                            ) : (
                              <RiEyeLine className="size-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="databaseName" className="font-mono text-xs">
                          Database Name <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="databaseName"
                          type="text"
                          placeholder="angkorgate"
                          value={dbName}
                          onChange={(e) => {
                            setDbName(e.target.value)
                            setDbTestResult(null)
                            clearFieldError("database.name")
                          }}
                          className={cn(
                            "font-mono text-xs",
                            getFieldError("database.name") && "border-destructive"
                          )}
                        />
                        {getFieldError("database.name") && (
                          <p className="font-mono text-xs text-destructive">
                            {getFieldError("database.name")}
                          </p>
                        )}
                      </div>

                      <div className="flex h-9 items-center justify-between rounded-none border border-border/60 bg-muted/20 px-3">
                        <Label
                          htmlFor="databaseSslSwitch"
                          className="cursor-pointer font-mono text-xs"
                        >
                          Require SSL / TLS
                        </Label>
                        <Switch
                          id="databaseSslSwitch"
                          checked={dbSsl}
                          onCheckedChange={(checked) => {
                            setDbSsl(Boolean(checked))
                            setDbTestResult(null)
                          }}
                        />
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label htmlFor="sqlitePath" className="font-mono text-xs">
                      Database Path <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="sqlitePath"
                      type="text"
                      placeholder="/data/angkorgate.sqlite"
                      value={sqlitePath}
                      onChange={(e) => {
                        setSqlitePath(e.target.value)
                        setDbTestResult(null)
                        clearFieldError("database.sqlitePath")
                      }}
                      className={cn(
                        "font-mono text-xs",
                        getFieldError("database.sqlitePath") && "border-destructive"
                      )}
                    />
                    {getFieldError("database.sqlitePath") ? (
                      <p className="font-mono text-xs text-destructive">
                        {getFieldError("database.sqlitePath")}
                      </p>
                    ) : (
                      <p className="font-mono text-[11px] text-muted-foreground">
                        Ensure the parent directory is mounted to persistent storage (e.g.{" "}
                        <span className="text-foreground">/data</span>).
                      </p>
                    )}
                  </div>
                )}

                <div className="space-y-3 border-t border-border/40 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="font-mono text-[11px] text-muted-foreground">
                      Test connectivity before installing to catch credential or network errors early.
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isTestingDb}
                      onClick={handleTestDatabase}
                      className="gap-2"
                    >
                      {isTestingDb ? (
                        <>
                          <RiLoader4Line className="size-3.5 animate-spin" />
                          Testing Database...
                        </>
                      ) : (
                        <>
                          <RiPlugLine className="size-3.5" />
                          Test Database Connection
                        </>
                      )}
                    </Button>
                  </div>
                  <ConnectionTestFeedback result={dbTestResult} />
                </div>
              </CardContent>
            </Card>
          ) : (
            <Card className="rounded-none border border-border/60 bg-muted/20 shadow-none">
              <CardHeader className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex size-8 items-center justify-center rounded-none border border-border/60 bg-background text-muted-foreground">
                      <RiLockLine className="size-4" />
                    </div>
                    <div>
                      <CardTitle className="font-heading text-sm">
                        Database &amp; Cache Pre-configured
                      </CardTitle>
                      <CardDescription className="font-mono text-xs">
                        Persistence ({setupStatus?.defaults?.dbType?.toUpperCase() || "Env-managed"}) and cache backends are already configured via environment variables.
                      </CardDescription>
                    </div>
                  </div>
                  <Badge variant="secondary" className="font-mono text-[11px]">
                    Environment Managed
                  </Badge>
                </div>
              </CardHeader>
            </Card>
          )}

          {/* SECTION 2: Cache Settings (Setup Mode) */}
          {isSetupMode && (
            <Card className="rounded-none border border-border/80 bg-card shadow-none">
              <CardHeader className="border-b border-border/50 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex size-8 items-center justify-center rounded-none border border-primary/20 bg-primary/10 text-primary">
                      <RiServerLine className="size-4" />
                    </div>
                    <div>
                      <CardTitle className="font-heading text-base">
                        2. Cache Settings
                      </CardTitle>
                      <CardDescription className="font-mono text-xs">
                        Choose in-memory caching or external Redis for distributed deployments.
                      </CardDescription>
                    </div>
                  </div>
                  <Badge variant="outline" className="font-mono text-xs">
                    {cacheProvider === "redis" ? "Redis" : "In-Memory"}
                  </Badge>
                </div>
              </CardHeader>

              <CardContent className="space-y-5 pt-5">
                <div className="space-y-2">
                  <Label className="font-mono text-xs">Cache Provider</Label>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCacheProvider("memory")
                        setRedisTestResult(null)
                      }}
                      className={cn(
                        "flex flex-col items-start rounded-none border p-3.5 text-left transition-colors",
                        cacheProvider === "memory"
                          ? "border-primary bg-primary/10 text-foreground"
                          : "border-border/60 bg-background/50 text-muted-foreground hover:bg-muted/40"
                      )}
                    >
                      <span className="font-heading text-sm font-semibold">
                        In-Memory
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        Built-in fast cache for single-instance setups
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setCacheProvider("redis")
                        setRedisTestResult(null)
                      }}
                      className={cn(
                        "flex flex-col items-start rounded-none border p-3.5 text-left transition-colors",
                        cacheProvider === "redis"
                          ? "border-primary bg-primary/10 text-foreground"
                          : "border-border/60 bg-background/50 text-muted-foreground hover:bg-muted/40"
                      )}
                    >
                      <span className="font-heading text-sm font-semibold">
                        Redis
                      </span>
                      <span className="font-mono text-[11px] text-muted-foreground">
                        Shared sessions, tokens, and rate-limit state
                      </span>
                    </button>
                  </div>
                </div>

                {cacheProvider === "redis" ? (
                  <>
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div className="space-y-1.5 sm:col-span-2">
                        <Label htmlFor="redisHost" className="font-mono text-xs">
                          Redis Host <span className="text-destructive">*</span>
                        </Label>
                        <Input
                          id="redisHost"
                          type="text"
                          placeholder="angkorgate-redis"
                          value={redisHost}
                          onChange={(e) => {
                            setRedisHost(e.target.value)
                            setRedisTestResult(null)
                            clearFieldError("cache.host")
                          }}
                          className={cn(
                            "font-mono text-xs",
                            getFieldError("cache.host") && "border-destructive"
                          )}
                        />
                        {getFieldError("cache.host") && (
                          <p className="font-mono text-xs text-destructive">
                            {getFieldError("cache.host")}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="redisPort" className="font-mono text-xs">
                          Port
                        </Label>
                        <Input
                          id="redisPort"
                          type="number"
                          min={1}
                          max={65535}
                          placeholder="6379"
                          value={redisPort}
                          onChange={(e) => {
                            setRedisPort(e.target.value)
                            setRedisTestResult(null)
                            clearFieldError("cache.port")
                          }}
                          className={cn(
                            "font-mono text-xs",
                            getFieldError("cache.port") && "border-destructive"
                          )}
                        />
                        {getFieldError("cache.port") && (
                          <p className="font-mono text-xs text-destructive">
                            {getFieldError("cache.port")}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="redisPassword" className="font-mono text-xs">
                          Password (Optional)
                        </Label>
                        <div className="relative">
                          <Input
                            id="redisPassword"
                            type={showRedisPassword ? "text" : "password"}
                            placeholder={
                              linkedRedisPassword
                                ? "•••••••• (from K8s Secret)"
                                : "••••••••"
                            }
                            value={redisPassword}
                            onChange={(e) => {
                              setRedisPassword(e.target.value)
                              setRedisTestResult(null)
                            }}
                            className="pr-9 font-mono text-xs"
                          />
                          <button
                            type="button"
                            aria-label="Toggle Redis password visibility"
                            className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                            onClick={() => setShowRedisPassword((v) => !v)}
                          >
                            {showRedisPassword ? (
                              <RiEyeOffLine className="size-4" />
                            ) : (
                              <RiEyeLine className="size-4" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="redisDb" className="font-mono text-xs">
                          DB Index (0–15)
                        </Label>
                        <Input
                          id="redisDb"
                          type="number"
                          min={0}
                          max={15}
                          placeholder="0"
                          value={redisDb}
                          onChange={(e) => {
                            setRedisDb(e.target.value)
                            setRedisTestResult(null)
                            clearFieldError("cache.db")
                          }}
                          className={cn(
                            "font-mono text-xs",
                            getFieldError("cache.db") && "border-destructive"
                          )}
                        />
                        {getFieldError("cache.db") && (
                          <p className="font-mono text-xs text-destructive">
                            {getFieldError("cache.db")}
                          </p>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <Label htmlFor="redisKeyPrefix" className="font-mono text-xs">
                          Key Prefix
                        </Label>
                        <Input
                          id="redisKeyPrefix"
                          type="text"
                          placeholder="angkorgate:"
                          value={redisKeyPrefix}
                          onChange={(e) => {
                            setRedisKeyPrefix(e.target.value)
                            setRedisTestResult(null)
                          }}
                          className="font-mono text-xs"
                        />
                      </div>
                    </div>

                    <div className="space-y-3 border-t border-border/40 pt-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <span className="font-mono text-[11px] text-muted-foreground">
                          Verify Redis reachability and authentication.
                        </span>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isTestingRedis}
                          onClick={handleTestRedis}
                          className="gap-2"
                        >
                          {isTestingRedis ? (
                            <>
                              <RiLoader4Line className="size-3.5 animate-spin" />
                              Testing Redis...
                            </>
                          ) : (
                            <>
                              <RiPlugLine className="size-3.5" />
                              Test Redis Connection
                            </>
                          )}
                        </Button>
                      </div>
                      <ConnectionTestFeedback result={redisTestResult} />
                    </div>
                  </>
                ) : (
                  <p className="rounded-none border border-border/50 bg-muted/20 px-3 py-2.5 font-mono text-xs text-muted-foreground">
                    Using built-in in-memory cache. No external Redis server is required.
                  </p>
                )}
              </CardContent>
            </Card>
          )}

          {/* SECTION 3: General & Application Settings */}
          <Card className="rounded-none border border-border/80 bg-card shadow-none">
            <CardHeader className="border-b border-border/50 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="flex size-8 items-center justify-center rounded-none border border-primary/20 bg-primary/10 text-primary">
                  <RiGlobalLine className="size-4" />
                </div>
                <div>
                  <CardTitle className="font-heading text-base">
                    {isSetupMode
                      ? "3. General & Application Settings"
                      : "1. General & Application Settings"}
                  </CardTitle>
                  <CardDescription className="font-mono text-xs">
                    Configure application identity, public base URL, and support contact.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>

            <CardContent className="space-y-4 pt-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="appName" className="font-mono text-xs">
                    Application Name <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="appName"
                    type="text"
                    placeholder="AngkorGate"
                    value={appName}
                    onChange={(e) => {
                      setAppName(e.target.value)
                      clearFieldError("appName")
                    }}
                    className={cn(getFieldError("appName") && "border-destructive")}
                  />
                  {getFieldError("appName") && (
                    <p className="font-mono text-xs text-destructive">
                      {getFieldError("appName")}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="serverUrl" className="font-mono text-xs">
                    Server Base URL
                  </Label>
                  <Input
                    id="serverUrl"
                    type="url"
                    placeholder="https://auth.yourdomain.com"
                    value={serverUrl}
                    onChange={(e) => {
                      setServerUrl(e.target.value)
                      clearFieldError("serverUrl")
                    }}
                    className={cn(
                      "font-mono text-xs",
                      getFieldError("serverUrl") && "border-destructive"
                    )}
                  />
                  {getFieldError("serverUrl") ? (
                    <p className="font-mono text-xs text-destructive">
                      {getFieldError("serverUrl")}
                    </p>
                  ) : (
                    <p className="font-mono text-[11px] text-muted-foreground">
                      Used for OIDC issuer, OAuth callbacks, and WebAuthn origins.
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="organizationName" className="font-mono text-xs">
                    Organization Name
                  </Label>
                  <Input
                    id="organizationName"
                    type="text"
                    placeholder="AngkorGate Community"
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="supportEmail" className="font-mono text-xs">
                    Support Email
                  </Label>
                  <Input
                    id="supportEmail"
                    type="email"
                    placeholder="support@yourdomain.com"
                    value={supportEmail}
                    onChange={(e) => {
                      setSupportEmail(e.target.value)
                      clearFieldError("supportEmail")
                    }}
                    className={cn(
                      getFieldError("supportEmail") && "border-destructive"
                    )}
                  />
                  {getFieldError("supportEmail") && (
                    <p className="font-mono text-xs text-destructive">
                      {getFieldError("supportEmail")}
                    </p>
                  )}
                </div>
              </div>

              {/* Optional Branding Sub-section */}
              <Collapsible open={brandingOpen} onOpenChange={setBrandingOpen}>
                <CollapsibleTrigger
                  render={
                    <button
                      type="button"
                      className="flex w-full items-center justify-between rounded-none border border-border/50 bg-muted/20 px-3 py-2 text-left font-mono text-xs text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground"
                    />
                  }
                >
                  <span className="flex items-center gap-2">
                    <RiPaletteLine className="size-3.5 text-primary" />
                    Branding &amp; Appearance (Optional)
                  </span>
                  {brandingOpen ? (
                    <RiArrowUpSLine className="size-4" />
                  ) : (
                    <RiArrowDownSLine className="size-4" />
                  )}
                </CollapsibleTrigger>

                <CollapsibleContent className="mt-3 space-y-4 rounded-none border border-border/50 bg-muted/10 p-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="appDescription" className="font-mono text-xs">
                      Application Tagline / Subtitle
                    </Label>
                    <Input
                      id="appDescription"
                      type="text"
                      placeholder="Unified Identity & Access Gateway"
                      value={appDescription}
                      onChange={(e) => setAppDescription(e.target.value)}
                    />
                  </div>

                  <div className="rounded-none border border-border/50 bg-card/60 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <Label className="font-mono text-xs font-semibold">
                        Application Logo
                      </Label>
                      <Badge variant="outline" className="font-mono text-xs">
                        SVG, PNG, WebP
                      </Badge>
                    </div>

                    <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-3">
                      <div className="space-y-2 sm:col-span-2">
                        <Input
                          type="text"
                          placeholder="Paste image URL (https://...)"
                          value={logoUrl}
                          onChange={(e) => setLogoUrl(e.target.value)}
                          className="font-mono text-xs"
                        />
                        <div className="flex items-center gap-2">
                          <label
                            htmlFor="logo-file-upload"
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-none border border-border/60 bg-background px-3 py-1.5 font-mono text-xs transition-colors hover:bg-muted/50"
                          >
                            <RiUpload2Line className="size-3.5" /> Upload Image
                          </label>
                          <input
                            id="logo-file-upload"
                            type="file"
                            accept="image/*"
                            onChange={handleLogoFileUpload}
                            className="hidden"
                          />
                          {logoUrl && (
                            <button
                              type="button"
                              onClick={() => setLogoUrl("")}
                              className="font-mono text-xs text-muted-foreground underline hover:text-destructive"
                            >
                              Reset
                            </button>
                          )}
                        </div>
                        {clientErrors.logo && (
                          <p className="font-mono text-xs text-destructive">
                            {clientErrors.logo}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-col items-center justify-center rounded-none border border-border/40 bg-card p-3">
                        <span className="mb-1 font-mono text-[10px] text-muted-foreground">
                          Live Preview
                        </span>
                        <div className="flex items-center justify-center rounded-none bg-transparent">
                          <BrandLogo
                            logoUrl={logoUrl}
                            logoSize={setupStatus?.logoSize}
                            surface="setup"
                            alt="Logo Preview"
                            onError={() =>
                              setClientErrors((p) => ({
                                ...p,
                                logo: "Invalid image URL",
                              }))
                            }
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="footerText" className="font-mono text-xs">
                      Footer Copyright
                    </Label>
                    <Input
                      id="footerText"
                      type="text"
                      placeholder="© 2026 AngkorGate Open Source"
                      value={footerText}
                      onChange={(e) => setFooterText(e.target.value)}
                    />
                  </div>
                </CollapsibleContent>
              </Collapsible>
            </CardContent>
          </Card>

          {/* SECTION 4: Administrator Account */}
          <Card className="rounded-none border border-border/80 bg-card shadow-none">
            <CardHeader className="border-b border-border/50 pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex size-8 items-center justify-center rounded-none border border-primary/20 bg-primary/10 text-primary">
                    <RiShieldUserLine className="size-4" />
                  </div>
                  <div>
                    <CardTitle className="font-heading text-base">
                      {isSetupMode
                        ? "4. Administrator Account"
                        : "2. Administrator Account"}
                    </CardTitle>
                    <CardDescription className="font-mono text-xs">
                      Create the permanent root administrator (ADMIN role). Setup locks automatically afterward.
                    </CardDescription>
                  </div>
                </div>
                <Badge variant="outline" className="font-mono text-xs">
                  ADMIN
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="space-y-4 pt-5">
              <div className="space-y-1.5">
                <Label htmlFor="adminEmail" className="font-mono text-xs">
                  Administrator Email <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="adminEmail"
                  type="email"
                  placeholder="admin@yourdomain.com"
                  value={adminEmail}
                  onChange={(e) => {
                    setAdminEmail(e.target.value)
                    clearFieldError("adminEmail")
                  }}
                  className={cn(getFieldError("adminEmail") && "border-destructive")}
                />
                {getFieldError("adminEmail") && (
                  <p className="font-mono text-xs text-destructive">
                    {getFieldError("adminEmail")}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="adminName" className="font-mono text-xs">
                    Full Display Name
                  </Label>
                  <Input
                    id="adminName"
                    type="text"
                    placeholder="System Administrator"
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="adminPhone" className="font-mono text-xs">
                    Phone Number (Optional)
                  </Label>
                  <Input
                    id="adminPhone"
                    type="tel"
                    placeholder="+855 12 345 678"
                    value={adminPhone}
                    onChange={(e) => setAdminPhone(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="adminPassword" className="font-mono text-xs">
                    Password <span className="text-destructive">*</span>
                  </Label>
                  <div className="relative">
                    <Input
                      id="adminPassword"
                      type={showPassword ? "text" : "password"}
                      placeholder="Minimum 8 characters"
                      value={adminPassword}
                      onChange={(e) => {
                        setAdminPassword(e.target.value)
                        clearFieldError("adminPassword")
                      }}
                      className={cn(
                        "pr-9",
                        getFieldError("adminPassword") && "border-destructive"
                      )}
                    />
                    <button
                      type="button"
                      aria-label="Toggle administrator password visibility"
                      className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                      onClick={() => setShowPassword((v) => !v)}
                    >
                      {showPassword ? (
                        <RiEyeOffLine className="size-4" />
                      ) : (
                        <RiEyeLine className="size-4" />
                      )}
                    </button>
                  </div>
                  {getFieldError("adminPassword") && (
                    <p className="font-mono text-xs text-destructive">
                      {getFieldError("adminPassword")}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="confirmPassword" className="font-mono text-xs">
                    Confirm Password <span className="text-destructive">*</span>
                  </Label>
                  <div className="relative">
                    <Input
                      id="confirmPassword"
                      type={showConfirmPassword ? "text" : "password"}
                      placeholder="Re-enter password"
                      value={confirmPassword}
                      onChange={(e) => {
                        setConfirmPassword(e.target.value)
                        clearFieldError("confirmPassword")
                      }}
                      className={cn(
                        "pr-9",
                        getFieldError("confirmPassword") && "border-destructive"
                      )}
                    />
                    <button
                      type="button"
                      aria-label="Toggle confirm password visibility"
                      className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground"
                      onClick={() => setShowConfirmPassword((v) => !v)}
                    >
                      {showConfirmPassword ? (
                        <RiEyeOffLine className="size-4" />
                      ) : (
                        <RiEyeLine className="size-4" />
                      )}
                    </button>
                  </div>
                  {getFieldError("confirmPassword") && (
                    <p className="font-mono text-xs text-destructive">
                      {getFieldError("confirmPassword")}
                    </p>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Submit Footer */}
          <div className="flex flex-col items-center justify-between gap-4 rounded-none border border-border/80 bg-card p-5 sm:flex-row">
            <p className="font-mono text-xs text-muted-foreground">
              Once installed, <span className="text-foreground">/setup</span> is permanently locked and you will be signed in to the dashboard.
            </p>
            <Button
              type="submit"
              size="lg"
              disabled={isPending}
              className="w-full shrink-0 gap-2 sm:w-auto"
            >
              {isPending ? (
                <>
                  <RiLoader4Line className="size-4 animate-spin" />
                  Initializing AngkorGate...
                </>
              ) : (
                <>
                  <RiCheckDoubleLine className="size-4" />
                  Install AngkorGate
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
