"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { SecretDisplayField } from "@/components/secret-field"
import {
  RiAlertLine,
  RiArrowDownSLine,
  RiArrowLeftLine,
  RiArrowUpSLine,
  RiCodeSSlashLine,
  RiFilter3Line,
  RiKey2Line,
  RiLoader4Line,
  RiLockLine,
  RiSaveLine,
  RiShieldCheckLine,
  RiTerminalBoxLine,
} from "@remixicon/react"
import {
  createApiKeyAction,
  updateApiKeyAction,
} from "../server/api-keys-actions"
import {
  buildApiKeyPermissions,
  buildEffectiveAllowedMethods,
  DEFAULT_RESOURCE_PROJECTIONS,
  FALLBACK_RESOURCE_SCHEMAS,
  getSnippetResourcePath,
  resolveResourceEndpoints,
} from "../lib/api-key-policy"
import type {
  ApiKey,
  ApiKeyCreatedResponse,
  ResourceSchemaMeta,
} from "../types/api-keys.types"
import { EndpointScopeSelector } from "./endpoint-scope-selector"
import { ResourceEndpointsPanel } from "./resource-endpoints-panel"

interface ApiKeyFormProps {
  mode: "create" | "edit"
  initialApiKey?: ApiKey
  schemaResources?: ResourceSchemaMeta[]
}

const SAMPLE_PREVIEW_RECORDS: Record<string, Record<string, unknown>> = {
  employees: {
    id: "e9f7a1b4-2345-4de2-8a9f-43e192315b22",
    userId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
    appCode: "clinic-portal",
    employeeCode: "EMP-0018",
    fullName: "Dara Sok",
    gender: "MALE",
    employmentStatus: "ACTIVE",
    employmentType: "FULL_TIME",
    managerId: null,
    dateOfBirth: "1988-11-04",
    hireDate: "2023-01-15",
    terminationDate: null,
    phone: "+85598765432",
    nationalId: "CAM-123456789",
    address: "Siem Reap, Cambodia",
    avatarUrl: "/auth/avatars/cute/emp-0018",
    annualLeaveQuota: 18,
    sickLeaveQuota: 10,
    usedAnnualDays: 2,
    usedSickDays: 0,
    positions: [
      {
        isPrimary: true,
        jobTitle: { code: "PHYSICIAN", name: "Physician" },
        department: { code: "CARDIOLOGY", name: "Cardiology" },
      },
    ],
    schedules: [{ dayOfWeek: 1, startTime: "08:00", endTime: "17:00" }],
    createdAt: "2026-11-15T08:00:00.000Z",
    updatedAt: "2026-11-20T09:30:00.000Z",
  },
  users: {
    id: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a11",
    email: "dara.sok@angkorgate.local",
    phone: "+85598765432",
    fullName: "Dara Sok",
    roles: ["EMPLOYEE"],
    isActive: true,
    isEmailVerified: true,
    isPhoneVerified: false,
    lastLoginAt: "2026-12-08T10:15:00.000Z",
    mustChangePassword: false,
    failedAttempts: 0,
    lockedUntil: null,
    oauthProviders: ["google"],
    createdAt: "2026-11-15T08:00:00.000Z",
    updatedAt: "2026-12-08T10:15:00.000Z",
  },
  roles: {
    id: "3f2504e0-4f89-11d3-9a0c-0305e82c3301",
    code: "CLINIC_ADMIN",
    name: "Clinic Admin",
    appCode: "clinic-portal",
    tenantId: "7a1d5b92-3c44-4f10-8a2b-11e8f9c02d44",
    description: "Manage clinic operations, staff schedules, and patient access",
    isSystem: false,
    rolePermissions: [
      { permission: { code: "clinic:patients:read", resource: "patients", action: "read" } },
      { permission: { code: "clinic:hr:manage", resource: "hr", action: "manage" } },
    ],
    createdAt: "2026-11-15T08:00:00.000Z",
  },
  permissions: {
    id: "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
    code: "clinic:patients:read",
    appCode: "clinic-portal",
    tenantId: "7a1d5b92-3c44-4f10-8a2b-11e8f9c02d44",
    resource: "patients",
    action: "read",
    description: "Read patient directory and appointment schedules",
  },
}

export function ApiKeyForm({
  mode,
  initialApiKey,
  schemaResources = [],
}: ApiKeyFormProps) {
  const router = useRouter()
  const effectiveResources = useMemo(
    () => (schemaResources.length > 0 ? schemaResources : FALLBACK_RESOURCE_SCHEMAS),
    [schemaResources]
  )

  const [name, setName] = useState(initialApiKey?.name ?? "")
  const [environment, setEnvironment] = useState<"live" | "test">("live")
  const [expirationDays, setExpirationDays] = useState<number>(90)
  const [rateLimit, setRateLimit] = useState<number>(initialApiKey?.rateLimit ?? 120)

  const [selectedResources, setSelectedResources] = useState<string[]>(
    initialApiKey?.allowedResources?.length
      ? initialApiKey.allowedResources
      : ["employees"]
  )
  const [allowedMethods, setAllowedMethods] = useState<Record<string, string[]>>(
    initialApiKey?.allowedMethods && Object.keys(initialApiKey.allowedMethods).length > 0
      ? initialApiKey.allowedMethods
      : { employees: ["GET"] }
  )
  const [endpointModeByResource, setEndpointModeByResource] = useState<
    Record<string, "all" | "specific">
  >(() => {
    const initial: Record<string, "all" | "specific"> = {}
    for (const res of effectiveResources) {
      const configured = initialApiKey?.allowedEndpoints?.[res.resource]
      initial[res.resource] = configured && configured.length > 0 ? "specific" : "all"
    }
    return initial
  })
  const [allowedEndpoints, setAllowedEndpoints] = useState<Record<string, string[]>>(
    () => initialApiKey?.allowedEndpoints ?? {}
  )
  const [expandedApiPreview, setExpandedApiPreview] = useState<string | null>(null)

  const [activeFieldTab, setActiveFieldTab] = useState<string>(
    initialApiKey?.allowedResources?.[0] ?? "employees"
  )
  const [fieldProjections, setFieldProjections] = useState<Record<string, string[]>>(() => {
    if (mode === "edit") {
      return initialApiKey?.fieldProjections ?? {}
    }
    return { ...DEFAULT_RESOURCE_PROJECTIONS }
  })

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [createdKey, setCreatedKey] = useState<ApiKeyCreatedResponse | null>(null)
  const [showCreatedSecret, setShowCreatedSecret] = useState(false)
  const [codeTab, setCodeTab] = useState<"curl" | "sdk" | "ts" | "python">("curl")

  const handleToggleResource = (res: string) => {
    setSelectedResources((prev) => {
      const isRemoving = prev.includes(res)
      const next = isRemoving ? prev.filter((r) => r !== res) : [...prev, res]
      if (!isRemoving) {
        setAllowedMethods((m) => (m[res]?.length ? m : { ...m, [res]: ["GET"] }))
        setFieldProjections((fp) =>
          fp[res] !== undefined
            ? fp
            : { ...fp, [res]: DEFAULT_RESOURCE_PROJECTIONS[res] ?? [] }
        )
      }
      if (!next.includes(activeFieldTab) && next.length > 0) {
        setActiveFieldTab(next[0])
      } else if (!isRemoving && next.length === 1) {
        setActiveFieldTab(res)
      }
      return next
    })
  }

  const handleToggleMethod = (res: string, method: string) => {
    setAllowedMethods((prev) => {
      const current = prev[res] ?? []
      const next = current.includes(method)
        ? current.filter((m) => m !== method)
        : [...current, method]
      return { ...prev, [res]: next }
    })
  }

  const handleSetEndpointMode = (res: string, nextMode: "all" | "specific") => {
    setEndpointModeByResource((prev) => ({ ...prev, [res]: nextMode }))
    if (nextMode === "specific") {
      setAllowedEndpoints((prev) => {
        if (prev[res]?.length) return prev
        const meta = effectiveResources.find((r) => r.resource === res)
        const endpoints = meta ? resolveResourceEndpoints(meta) : []
        const firstGroup = endpoints[0]?.group
        const defaultSelection = endpoints
          .filter((ep) => ep.group === firstGroup && ep.method === "GET")
          .map((ep) => `${ep.method} ${ep.path}`)
        return { ...prev, [res]: defaultSelection }
      })
    }
  }

  const handleToggleField = (res: string, fieldName: string) => {
    setFieldProjections((prev) => {
      const current = prev[res] ?? []
      const next = current.includes(fieldName)
        ? current.filter((f) => f !== fieldName)
        : [...current, fieldName]
      return { ...prev, [res]: next }
    })
  }

  const handleSelectAllFields = (res: string) => {
    const meta = effectiveResources.find((r) => r.resource === res)
    if (!meta) return
    setFieldProjections((prev) => ({
      ...prev,
      [res]: meta.fields.map((f) => f.name),
    }))
  }

  const handleClearAllFields = (res: string) => {
    setFieldProjections((prev) => ({ ...prev, [res]: [] }))
  }

  const handleSetSafePiiPreset = (res: string) => {
    const meta = effectiveResources.find((r) => r.resource === res)
    if (!meta) return
    setFieldProjections((prev) => ({
      ...prev,
      [res]: meta.fields.filter((f) => !f.isPii).map((f) => f.name),
    }))
  }

  const previewJson = useMemo(() => {
    const sample =
      SAMPLE_PREVIEW_RECORDS[activeFieldTab] ?? SAMPLE_PREVIEW_RECORDS.employees
    const allowed = fieldProjections[activeFieldTab] ?? []
    if (allowed.length === 0) {
      return JSON.stringify(sample, null, 2)
    }
    const filtered: Record<string, unknown> = {}
    for (const key of Object.keys(sample)) {
      if (allowed.includes(key)) {
        filtered[key] = sample[key]
      }
    }
    return JSON.stringify(filtered, null, 2)
  }, [activeFieldTab, fieldProjections])

  const snippetExamplePath = useMemo(() => {
    const primary = selectedResources[0] ?? "employees"
    if (endpointModeByResource[primary] === "specific") {
      const selected = allowedEndpoints[primary] ?? []
      const firstGet = selected.find((sig) => sig.startsWith("GET "))
      if (firstGet) {
        return firstGet.slice(4).trim()
      }
    }
    return getSnippetResourcePath(selectedResources, effectiveResources)
  }, [allowedEndpoints, effectiveResources, endpointModeByResource, selectedResources])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) {
      setError("Please specify a name for this API key.")
      return
    }
    if (selectedResources.length === 0) {
      setError("Please select at least one API resource.")
      return
    }

    const scopedEndpoints: Record<string, string[]> = {}
    for (const resKey of selectedResources) {
      if (endpointModeByResource[resKey] === "specific") {
        const list = allowedEndpoints[resKey] ?? []
        if (list.length === 0) {
          const title =
            effectiveResources.find((r) => r.resource === resKey)?.title ?? resKey
          setError(
            `Select at least one endpoint for ${title}, or switch its scope to "All Endpoints".`
          )
          return
        }
        scopedEndpoints[resKey] = list
      }
    }

    const scopedMethods = buildEffectiveAllowedMethods(
      selectedResources,
      allowedMethods,
      scopedEndpoints
    )
    const scopedProjections: Record<string, string[]> = {}
    for (const resKey of selectedResources) {
      if (fieldProjections[resKey]) {
        scopedProjections[resKey] = fieldProjections[resKey]
      }
    }
    const permissions = buildApiKeyPermissions(selectedResources, scopedMethods)

    setLoading(true)
    setError(null)

    if (mode === "create") {
      const res = await createApiKeyAction({
        name: name.trim(),
        environment,
        expirationDays,
        allowedResources: selectedResources,
        allowedMethods: scopedMethods,
        allowedEndpoints: scopedEndpoints,
        permissions,
        fieldProjections: scopedProjections,
      })
      setLoading(false)
      if (res.success && res.data) {
        setCreatedKey(res.data)
        router.refresh()
      } else {
        setError(res.message ?? "Failed to generate API key.")
      }
      return
    }

    if (!initialApiKey) {
      setLoading(false)
      setError("Missing API key record.")
      return
    }

    const res = await updateApiKeyAction(initialApiKey.id, {
      name: name.trim(),
      rateLimit,
      allowedResources: selectedResources,
      allowedMethods: scopedMethods,
      allowedEndpoints: scopedEndpoints,
      permissions,
      fieldProjections: scopedProjections,
    })
    setLoading(false)
    if (res.success) {
      router.push("/api-keys")
      router.refresh()
    } else {
      setError(res.message ?? "Failed to update API key policy.")
    }
  }

  if (createdKey) {
    const displayedSecret = showCreatedSecret
      ? createdKey.secretKey
      : `${createdKey.keyPrefix}${"•".repeat(16)}${createdKey.lastFour}`

    return (
      <div className="space-y-6">
        <Card className="rounded-none border-amber-500/40 bg-amber-500/10 shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-heading text-base text-amber-600 dark:text-amber-300">
              <RiLockLine className="size-4" />
              Zero-Trust Secret Key Generated
            </CardTitle>
            <CardDescription className="font-mono text-xs text-foreground/80">
              This secret key will <strong>never be shown again</strong>. Copy it
              now and store it safely in your environment variables (
              <code>ANGKORGATE_API_KEY</code>).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label className="font-mono text-xs text-muted-foreground">
                Your Secret API Key
              </Label>
              <SecretDisplayField
                key={`${createdKey.keyPrefix}:${createdKey.lastFour}`}
                value={createdKey.secretKey}
                requireStepUp={true}
                onRevealedChange={(val) => setShowCreatedSecret(val !== null)}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
              <Badge variant="outline" className="rounded-none shadow-none">
                Resources: {createdKey.allowedResources.join(", ")}
              </Badge>
              {Object.entries(createdKey.allowedEndpoints ?? {}).map(
                ([res, eps]) =>
                  eps.length > 0 ? (
                    <Badge
                      key={res}
                      variant="secondary"
                      className="rounded-none shadow-none"
                    >
                      {res}: {eps.length} specific APIs
                    </Badge>
                  ) : null
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="rounded-none border-border bg-card shadow-none">
          <CardHeader>
            <CardTitle className="font-heading text-base">
              Quick Integration Examples
            </CardTitle>
            <CardDescription className="font-mono text-xs">
              Verified requests using your newly scoped key.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Tabs
              value={codeTab}
              onValueChange={(v) =>
                setCodeTab(v as "curl" | "sdk" | "ts" | "python")
              }
              className="w-full"
            >
              <TabsList className="h-8 rounded-none">
                <TabsTrigger value="curl" className="rounded-none font-mono text-xs">
                  cURL
                </TabsTrigger>
                <TabsTrigger value="sdk" className="rounded-none font-mono text-xs">
                  @angkorgate/sdk
                </TabsTrigger>
                <TabsTrigger value="ts" className="rounded-none font-mono text-xs">
                  TypeScript / Fetch
                </TabsTrigger>
                <TabsTrigger value="python" className="rounded-none font-mono text-xs">
                  Python Requests
                </TabsTrigger>
              </TabsList>

              <TabsContent value="curl" className="mt-3">
                <pre className="overflow-x-auto rounded-none border border-border bg-muted/40 p-3 font-mono text-xs text-foreground">
                  {`curl -X GET "http://localhost:8080${snippetExamplePath}" \\
  -H "x-api-key: ${displayedSecret}" \\
  -H "Accept: application/json"`}
                </pre>
              </TabsContent>

              <TabsContent value="sdk" className="mt-3">
                <pre className="overflow-x-auto rounded-none border border-border bg-muted/40 p-3 font-mono text-xs text-foreground">
                  {`import { AngkorGateClient } from "@angkorgate/sdk";

const ag = new AngkorGateClient({ baseUrl: "http://localhost:8080" });
const apiKey = "${displayedSecret}";

${
  selectedResources[0] === "users"
    ? `const users = await ag.listUsers(apiKey, {
  fields: ${JSON.stringify(fieldProjections.users ?? DEFAULT_RESOURCE_PROJECTIONS.users)},
  limit: 20,
});`
    : selectedResources[0] === "roles"
      ? `const roles = await ag.rbac.listRoles(apiKey);`
      : selectedResources[0] === "permissions"
        ? `const permissions = await ag.rbac.listPermissions(apiKey);`
        : `const employees = await ag.listEmployees(apiKey, {
  fields: ${JSON.stringify(fieldProjections.employees ?? DEFAULT_RESOURCE_PROJECTIONS.employees)},
  limit: 20,
});`
}`}
                </pre>
              </TabsContent>

              <TabsContent value="ts" className="mt-3">
                <pre className="overflow-x-auto rounded-none border border-border bg-muted/40 p-3 font-mono text-xs text-foreground">
                  {`const response = await fetch("http://localhost:8080${snippetExamplePath}", {
  headers: {
    "x-api-key": "${displayedSecret}",
    "Accept": "application/json"
  }
});
const data = await response.json();`}
                </pre>
              </TabsContent>

              <TabsContent value="python" className="mt-3">
                <pre className="overflow-x-auto rounded-none border border-border bg-muted/40 p-3 font-mono text-xs text-foreground">
                  {`import requests

headers = {
    "x-api-key": "${displayedSecret}",
    "Accept": "application/json"
}
response = requests.get("http://localhost:8080${snippetExamplePath}", headers=headers)
print(response.json())`}
                </pre>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            className="rounded-none font-mono text-xs shadow-none"
            render={<Link href={`/api-keys/${createdKey.id}/edit`} />}
          >
            Edit This Policy
          </Button>
          <Button
            type="button"
            className="rounded-none font-mono text-xs shadow-none"
            render={<Link href="/api-keys" />}
          >
            Done & Back to API Keys
          </Button>
        </div>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {error && (
        <div className="flex items-center gap-2 rounded-none border border-destructive/40 bg-destructive/10 p-3 font-mono text-xs text-destructive">
          <RiAlertLine className="size-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Section 1: Identity & Settings */}
      <Card className="rounded-none border-border bg-card shadow-none">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 font-heading text-base">
            <RiKey2Line className="size-4 text-primary" />
            Key Identity & Gateway Policy
          </CardTitle>
          <CardDescription className="font-mono text-xs">
            {mode === "create"
              ? "Configure the key name, environment prefix, and expiration window."
              : `Key Prefix: ${initialApiKey?.keyPrefix}••••${initialApiKey?.lastFour}`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
              <Label htmlFor="api-key-name" className="text-xs font-medium">
                Key Name
              </Label>
              <Input
                id="api-key-name"
                placeholder="e.g. Clinic Staff Directory Sync"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="rounded-none font-mono text-xs shadow-none"
              />
            </div>

            {mode === "create" ? (
              <>
                <div className="space-y-1.5">
                  <Label className="text-xs font-medium">Environment</Label>
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant={environment === "live" ? "default" : "outline"}
                      className="flex-1 rounded-none font-mono text-xs gap-1.5 shadow-none"
                      onClick={() => setEnvironment("live")}
                    >
                      <Badge
                        variant="secondary"
                        className="rounded-none px-1 text-[10px] font-mono"
                      >
                        ag_live_
                      </Badge>
                      Production
                    </Button>
                    <Button
                      type="button"
                      variant={environment === "test" ? "default" : "outline"}
                      className="flex-1 rounded-none font-mono text-xs gap-1.5 shadow-none"
                      onClick={() => setEnvironment("test")}
                    >
                      <Badge
                        variant="secondary"
                        className="rounded-none px-1 text-[10px] font-mono"
                      >
                        ag_test_
                      </Badge>
                      Sandbox
                    </Button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="api-key-expiration" className="text-xs font-medium">
                    Expiration Period
                  </Label>
                  <select
                    id="api-key-expiration"
                    value={expirationDays}
                    onChange={(e) => setExpirationDays(Number(e.target.value))}
                    className="h-9 w-full rounded-none border border-input bg-background px-3 py-1 font-mono text-xs shadow-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <option value={30}>30 Days (Recommended)</option>
                    <option value={60}>60 Days</option>
                    <option value={90}>90 Days</option>
                    <option value={365}>1 Year</option>
                    <option value={0}>Never Expires</option>
                  </select>
                </div>
              </>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="api-key-rate-limit" className="text-xs font-medium">
                  Rate Limit (req/min)
                </Label>
                <Input
                  id="api-key-rate-limit"
                  type="number"
                  min={1}
                  value={rateLimit}
                  onChange={(e) => setRateLimit(Number(e.target.value))}
                  className="rounded-none font-mono text-xs shadow-none"
                />
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Section 2: Resources, Methods & Granular Endpoint Allowlist */}
      <Card className="rounded-none border-border bg-card shadow-none">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 font-heading text-base">
            <RiShieldCheckLine className="size-4 text-primary" />
            Resources & Granular Endpoint Access
          </CardTitle>
          <CardDescription className="font-mono text-xs">
            Grant either all endpoints of a resource or restrict the key to specific API
            groups/routes (for example, allow <code>/employees</code> while blocking{" "}
            <code>/attendance-policies</code>).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {effectiveResources.map((res) => {
            const isSelected = selectedResources.includes(res.resource)
            const methods = allowedMethods[res.resource] ?? []
            const endpoints = resolveResourceEndpoints(res)
            const scopeMode = endpointModeByResource[res.resource] ?? "all"
            const selectedEps = allowedEndpoints[res.resource] ?? []
            const isPreviewOpen = expandedApiPreview === res.resource
            const supportedMethods = res.supportedMethods?.length
              ? res.supportedMethods
              : (["GET", "POST", "PATCH", "DELETE"] as const)

            return (
              <div
                key={res.resource}
                className={`rounded-none border p-4 transition-colors ${
                  isSelected
                    ? "border-primary/50 bg-primary/5"
                    : isPreviewOpen
                      ? "border-border bg-card"
                      : "border-border/50 bg-muted/10"
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <label className="flex cursor-pointer items-start gap-2.5">
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={() => handleToggleResource(res.resource)}
                      className="mt-0.5"
                    />
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-heading text-sm font-semibold text-foreground">
                          {res.title}
                        </h3>
                        <Badge
                          variant="outline"
                          className="rounded-none font-mono text-[10px] shadow-none"
                        >
                          {res.basePath}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {res.description}
                      </p>
                    </div>
                  </label>

                  <div className="flex flex-wrap items-center gap-2">
                    {isSelected && (
                      <div className="flex items-center border border-border bg-background p-0.5">
                        <button
                          type="button"
                          onClick={() => handleSetEndpointMode(res.resource, "all")}
                          className={`px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer ${
                            scopeMode === "all"
                              ? "bg-primary text-primary-foreground font-semibold"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          All Endpoints ({endpoints.length})
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetEndpointMode(res.resource, "specific")}
                          className={`px-2.5 py-1 font-mono text-[11px] transition-colors cursor-pointer ${
                            scopeMode === "specific"
                              ? "bg-primary text-primary-foreground font-semibold"
                              : "text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          Specific APIs
                          {scopeMode === "specific" ? ` (${selectedEps.length})` : ""}
                        </button>
                      </div>
                    )}

                    {(!isSelected || scopeMode === "all") && endpoints.length > 0 && (
                      <Button
                        type="button"
                        size="xs"
                        variant={isPreviewOpen ? "default" : "outline"}
                        onClick={() =>
                          setExpandedApiPreview((prev) =>
                            prev === res.resource ? null : res.resource
                          )
                        }
                        className="h-7 rounded-none font-mono text-[11px] gap-1 shadow-none"
                      >
                        <RiCodeSSlashLine className="size-3.5" />
                        <span>View APIs ({endpoints.length})</span>
                        {isPreviewOpen ? (
                          <RiArrowUpSLine className="size-3.5" />
                        ) : (
                          <RiArrowDownSLine className="size-3.5" />
                        )}
                      </Button>
                    )}
                  </div>
                </div>

                {isSelected && scopeMode === "all" && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-border/50 pt-3">
                    <span className="mr-1 font-mono text-xs text-muted-foreground">
                      Allowed Methods:
                    </span>
                    {supportedMethods.map((m) => {
                      const isAllowed = methods.includes(m)
                      let badgeStyle =
                        "bg-muted text-muted-foreground hover:bg-muted/80 border-border/50"
                      if (isAllowed) {
                        if (m === "GET") {
                          badgeStyle =
                            "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/40"
                        } else if (m === "POST") {
                          badgeStyle =
                            "bg-primary/20 text-primary border-primary/40"
                        } else if (m === "PATCH" || m === "PUT") {
                          badgeStyle =
                            "bg-amber-500/20 text-amber-600 dark:text-amber-400 border-amber-500/40"
                        } else if (m === "DELETE") {
                          badgeStyle =
                            "bg-rose-500/20 text-rose-600 dark:text-rose-400 border-rose-500/40"
                        }
                      }

                      return (
                        <button
                          key={m}
                          type="button"
                          onClick={() => handleToggleMethod(res.resource, m)}
                          className={`cursor-pointer rounded-none border px-2.5 py-1 font-mono text-xs font-semibold transition-all ${badgeStyle}`}
                        >
                          {m} {isAllowed ? "✓" : "+"}
                        </button>
                      )
                    })}
                  </div>
                )}

                {(!isSelected || scopeMode === "all") && isPreviewOpen && (
                  <ResourceEndpointsPanel
                    resourceTitle={res.title}
                    endpoints={endpoints}
                    supportedMethods={[...supportedMethods]}
                    activeMethods={methods}
                    isResourceEnabled={isSelected}
                  />
                )}

                {isSelected && scopeMode === "specific" && (
                  <EndpointScopeSelector
                    resourceTitle={res.title}
                    endpoints={endpoints}
                    supportedMethods={[...supportedMethods]}
                    selectedEndpoints={selectedEps}
                    onChange={(next) =>
                      setAllowedEndpoints((prev) => ({
                        ...prev,
                        [res.resource]: next,
                      }))
                    }
                  />
                )}
              </div>
            )
          })}
        </CardContent>
      </Card>

      {/* Section 3: Field Projections & Live Preview */}
      <Card className="rounded-none border-border bg-card shadow-none">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 font-heading text-base">
            <RiFilter3Line className="size-4 text-primary" />
            Field Projections & PII Protection
          </CardTitle>
          <CardDescription className="font-mono text-xs">
            Select allowed response fields for each resource. Unchecked fields are
            stripped automatically (or leave all unchecked to expose the full schema).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                {selectedResources.map((r) => (
                  <Button
                    key={r}
                    type="button"
                    size="sm"
                    variant={activeFieldTab === r ? "default" : "outline"}
                    className="rounded-none font-mono text-xs uppercase shadow-none"
                    onClick={() => setActiveFieldTab(r)}
                  >
                    {r}
                  </Button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  className="h-7 rounded-none font-mono text-[11px] shadow-none"
                  onClick={() => handleSelectAllFields(activeFieldTab)}
                >
                  Select All
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  className="h-7 rounded-none font-mono text-[11px] shadow-none"
                  onClick={() => handleSetSafePiiPreset(activeFieldTab)}
                >
                  Safe Non-PII
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  className="h-7 rounded-none font-mono text-[11px] text-muted-foreground shadow-none"
                  onClick={() => handleClearAllFields(activeFieldTab)}
                >
                  Clear All (Full Schema)
                </Button>
              </div>

              <div className="grid max-h-[300px] grid-cols-1 gap-1.5 overflow-y-auto rounded-none border border-border/60 bg-background p-3 sm:grid-cols-2">
                {effectiveResources
                  .find((r) => r.resource === activeFieldTab)
                  ?.fields.map((f) => {
                    const isChecked = (fieldProjections[activeFieldTab] ?? []).includes(
                      f.name
                    )

                    return (
                      <label
                        key={f.name}
                        className="flex cursor-pointer items-center justify-between rounded-none p-1.5 text-xs hover:bg-muted/40"
                      >
                        <div className="flex items-center gap-2">
                          <Checkbox
                            checked={isChecked}
                            onCheckedChange={() =>
                              handleToggleField(activeFieldTab, f.name)
                            }
                          />
                          <span className="font-mono text-foreground">{f.name}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {f.isPii && (
                            <Badge
                              variant="destructive"
                              className="rounded-none px-1 text-[9px] font-mono"
                            >
                              PII
                            </Badge>
                          )}
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {f.type}
                          </span>
                        </div>
                      </label>
                    )
                  })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                  <RiTerminalBoxLine className="size-3.5 text-primary" />
                  <span>Live Response Shape Preview</span>
                </div>
                <Badge
                  variant="outline"
                  className="rounded-none font-mono text-[10px] shadow-none"
                >
                  {(fieldProjections[activeFieldTab] ?? []).length === 0
                    ? "All fields"
                    : `${(fieldProjections[activeFieldTab] ?? []).length} fields exposed`}
                </Badge>
              </div>

              <div className="max-h-[340px] overflow-x-auto rounded-none border border-border/60 bg-muted/30 p-3 font-mono text-xs text-emerald-600 dark:text-emerald-400">
                <pre className="text-[11px] leading-relaxed">{previewJson}</pre>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Bottom Sticky / Clean Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
        <Button
          type="button"
          variant="outline"
          className="rounded-none font-mono text-xs gap-1.5 shadow-none"
          render={<Link href="/api-keys" />}
        >
          <RiArrowLeftLine className="size-3.5" />
          Cancel
        </Button>

        <Button
          type="submit"
          disabled={loading}
          className="rounded-none font-mono text-xs gap-1.5 shadow-none"
        >
          {loading ? (
            <RiLoader4Line className="size-4 animate-spin" />
          ) : mode === "create" ? (
            <RiShieldCheckLine className="size-4" />
          ) : (
            <RiSaveLine className="size-4" />
          )}
          {mode === "create" ? "Generate Secret Key" : "Save Policy Changes"}
        </Button>
      </div>
    </form>
  )
}
