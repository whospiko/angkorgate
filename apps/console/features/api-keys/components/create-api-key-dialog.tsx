"use client"

import { useEffect, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  RiAddLine,
  RiArrowDownSLine,
  RiArrowLeftLine,
  RiArrowRightLine,
  RiArrowUpSLine,
  RiCheckLine,
  RiCodeSSlashLine,
  RiFileCopyLine,
  RiKey2Line,
  RiLoader4Line,
  RiShieldCheckLine,
  RiFilter3Line,
  RiLockLine,
  RiTerminalBoxLine,
  RiAlertLine,
} from "@remixicon/react"
import { createApiKeyAction } from "../server/api-keys-actions"
import type {
  ApiKeyCreatedResponse,
  ResourceSchemaMeta,
} from "../types/api-keys.types"
import {
  buildApiKeyPermissions,
  DEFAULT_RESOURCE_PROJECTIONS,
  FALLBACK_RESOURCE_SCHEMAS,
  getSnippetResourcePath,
  resolveResourceEndpoints,
} from "../lib/api-key-policy"
import { ResourceEndpointsPanel } from "./resource-endpoints-panel"
import { SecretDisplayField } from "@/components/secret-field"

interface CreateApiKeyDialogProps {
  schemaResources?: ResourceSchemaMeta[]
  onSuccess?: () => void
  defaultOpen?: boolean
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
}

export function CreateApiKeyDialog({
  schemaResources = [],
  onSuccess,
  defaultOpen = false,
}: CreateApiKeyDialogProps) {
  const [open, setOpen] = useState(defaultOpen)

  useEffect(() => {
    const handleOpen = () => setOpen(true)
    window.addEventListener("angkorgate:open-create-api-key", handleOpen)
    return () => {
      window.removeEventListener("angkorgate:open-create-api-key", handleOpen)
    }
  }, [])
  const [step, setStep] = useState(1)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Step 1: Details
  const [name, setName] = useState("")
  const [environment, setEnvironment] = useState<"live" | "test">("live")
  const [expirationDays, setExpirationDays] = useState<number>(90)

  // Step 2: Method & Resource Matrix
  const [selectedResources, setSelectedResources] = useState<string[]>([
    "employees",
  ])
  const [allowedMethods, setAllowedMethods] = useState<Record<string, string[]>>({
    employees: ["GET"],
  })
  const [expandedApiResource, setExpandedApiResource] = useState<string | null>(null)

  // Step 3: Field Projections
  const [activeResourceTab, setActiveResourceTab] = useState<string>("employees")
  const [fieldProjections, setFieldProjections] = useState<Record<string, string[]>>({
    employees: DEFAULT_RESOURCE_PROJECTIONS.employees,
    users: DEFAULT_RESOURCE_PROJECTIONS.users,
  })

  // Step 4: Success / Secret Key Reveal
  const [createdKey, setCreatedKey] = useState<ApiKeyCreatedResponse | null>(null)
  const [showCreatedSecret, setShowCreatedSecret] = useState(false)
  const [codeTab, setCodeTab] = useState<"curl" | "sdk" | "ts" | "python">("curl")

  // Fallback resources if backend did not supply
  const effectiveResources =
    schemaResources.length > 0 ? schemaResources : FALLBACK_RESOURCE_SCHEMAS

  const handleToggleResource = (res: string) => {
    setSelectedResources((prev) => {
      const next = prev.includes(res)
        ? prev.filter((r) => r !== res)
        : [...prev, res]
      if (!prev.includes(res)) {
        setAllowedMethods((m) => (m[res]?.length ? m : { ...m, [res]: ["GET"] }))
        setFieldProjections((fp) =>
          fp[res] !== undefined
            ? fp
            : { ...fp, [res]: DEFAULT_RESOURCE_PROJECTIONS[res] || [] }
        )
      }
      if (!next.includes(activeResourceTab) && next.length > 0) {
        setActiveResourceTab(next[0])
      } else if (!prev.includes(res) && next.length === 1) {
        setActiveResourceTab(res)
      }
      return next
    })
  }

  const handleToggleMethod = (res: string, method: string) => {
    setAllowedMethods((prev) => {
      const current = prev[res] || []
      const next = current.includes(method)
        ? current.filter((m) => m !== method)
        : [...current, method]
      return { ...prev, [res]: next }
    })
  }

  const handleToggleField = (res: string, fieldName: string) => {
    setFieldProjections((prev) => {
      const current = prev[res] || []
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
    setFieldProjections((prev) => ({
      ...prev,
      [res]: [],
    }))
  }

  const handleSetSafePiiPreset = (res: string) => {
    const meta = effectiveResources.find((r) => r.resource === res)
    if (!meta) return
    setFieldProjections((prev) => ({
      ...prev,
      [res]: meta.fields.filter((f) => !f.isPii).map((f) => f.name),
    }))
  }

  // Generate mock JSON for live preview terminal
  const currentPreviewData = () => {
    const sample = SAMPLE_PREVIEW_RECORDS[activeResourceTab] || SAMPLE_PREVIEW_RECORDS.employees
    const allowed = fieldProjections[activeResourceTab] || []
    if (allowed.length === 0) {
      return JSON.stringify(sample, null, 2)
    }
    const filtered: Record<string, any> = {}
    for (const key of Object.keys(sample)) {
      if (allowed.includes(key)) {
        filtered[key] = (sample as any)[key]
      }
    }
    return JSON.stringify(filtered, null, 2)
  }

  const handleGenerate = async () => {
    if (!name.trim()) {
      setError("Please specify a name for this API key.")
      setStep(1)
      return
    }
    if (selectedResources.length === 0) {
      setError("Please select at least one API resource.")
      setStep(2)
      return
    }

    setLoading(true)
    setError(null)

    const scopedMethods: Record<string, string[]> = {}
    const scopedProjections: Record<string, string[]> = {}
    for (const resKey of selectedResources) {
      scopedMethods[resKey] = allowedMethods[resKey] || ["GET"]
      if (fieldProjections[resKey]) {
        scopedProjections[resKey] = fieldProjections[resKey]
      }
    }

    const permissions = buildApiKeyPermissions(selectedResources, scopedMethods)

    const res = await createApiKeyAction({
      name: name.trim(),
      environment,
      expirationDays,
      allowedResources: selectedResources,
      allowedMethods: scopedMethods,
      permissions,
      fieldProjections: scopedProjections,
    })

    setLoading(false)

    if (res.success && res.data) {
      setCreatedKey(res.data)
      setStep(4)
      if (onSuccess) onSuccess()
    } else {
      setError(res.message || "Failed to generate API key.")
    }
  }

  const handleClose = () => {
    setOpen(false)
    // Reset wizard
    setTimeout(() => {
      setStep(1)
      setName("")
      setCreatedKey(null)
      setShowCreatedSecret(false)
      setError(null)
    }, 300)
  }

  return (
    <Dialog open={open} onOpenChange={(v) => (v ? setOpen(true) : handleClose())}>
      <DialogTrigger
        render={
          <Button className="font-sans font-medium gap-2">
            <RiAddLine className="size-4" />
            Generate API Key
          </Button>
        }
      />

      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <div className="size-8 rounded-none bg-primary/10 text-primary flex items-center justify-center">
              <RiKey2Line className="size-4" />
            </div>
            <div>
              <DialogTitle className="font-heading text-lg">
                {step === 4
                  ? "API Key Handshake Ready"
                  : "Generate Developer API Key"}
              </DialogTitle>
              <DialogDescription className="text-xs font-mono">
                {step === 1 && "Step 1 of 3: Key Identity & Expiration Policy"}
                {step === 2 && "Step 2 of 3: Granular HTTP Method & Route Control"}
                {step === 3 && "Step 3 of 3: Dynamic Field Projection & Live Preview"}
                {step === 4 && "Zero-Trust Secret Reveal — Copy before closing"}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {error && (
          <div className="p-3 rounded-none border border-destructive/40 bg-destructive/10 text-destructive text-xs font-mono flex items-center gap-2">
            <RiAlertLine className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* STEP 1: Details */}
        {step === 1 && (
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">Key Name</Label>
              <Input
                placeholder="e.g. Clinic User Sync, HR Portal Integration"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="font-mono text-sm"
              />
              <p className="text-xs text-muted-foreground font-mono">
                Give your API key an identifiable name describing its purpose.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Environment</Label>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant={environment === "live" ? "default" : "outline"}
                    className="flex-1 font-mono text-xs gap-1.5"
                    onClick={() => setEnvironment("live")}
                  >
                    <Badge variant="secondary" className="px-1 text-[10px] font-mono">
                      ag_live_
                    </Badge>
                    Production
                  </Button>
                  <Button
                    type="button"
                    variant={environment === "test" ? "default" : "outline"}
                    className="flex-1 font-mono text-xs gap-1.5"
                    onClick={() => setEnvironment("test")}
                  >
                    <Badge variant="secondary" className="px-1 text-[10px] font-mono">
                      ag_test_
                    </Badge>
                    Sandbox
                  </Button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm font-medium">Expiration Period</Label>
                <select
                  value={expirationDays}
                  onChange={(e) => setExpirationDays(Number(e.target.value))}
                  className="w-full h-9 rounded-none border border-input bg-background px-3 py-1 text-xs font-mono shadow-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value={30}>30 Days (Recommended)</option>
                  <option value={60}>60 Days</option>
                  <option value={90}>90 Days</option>
                  <option value={365}>1 Year</option>
                  <option value={0}>Never Expires</option>
                </select>
                <p className="text-[11px] text-muted-foreground font-mono">
                  Expired keys are automatically refused at the gateway.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: Granular Method & Route Control */}
        {step === 2 && (
          <div className="space-y-4 py-2">
            <p className="text-xs text-muted-foreground font-mono">
              Configure which HTTP operations this API key is permitted to execute.
              Any unselected method will be blocked with a 403 Forbidden status.
            </p>

            <div className="grid gap-3">
              {effectiveResources.map((res) => {
                const isSelected = selectedResources.includes(res.resource)
                const methods = allowedMethods[res.resource] || []
                const endpoints = resolveResourceEndpoints(res)
                const isEndpointsOpen = expandedApiResource === res.resource
                const supportedMethods = res.supportedMethods?.length
                  ? res.supportedMethods
                  : (["GET", "POST", "PATCH", "DELETE"] as const)

                return (
                  <div
                    key={res.resource}
                    className={`p-3 rounded-none border transition-all ${
                      isSelected
                        ? "border-primary/50 bg-primary/5"
                        : isEndpointsOpen
                          ? "border-border bg-card"
                          : "border-border/40 bg-card/50 opacity-75"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2">
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => handleToggleResource(res.resource)}
                        />
                        <div>
                          <h4 className="font-heading text-sm font-semibold text-foreground">
                            {res.title}
                          </h4>
                          <p className="text-xs text-muted-foreground font-mono">
                            Base Route: {res.basePath}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="rounded-none font-mono text-xs shadow-none">
                          {methods.length} methods active
                        </Badge>
                        {endpoints.length > 0 && (
                          <Button
                            type="button"
                            size="xs"
                            variant={isEndpointsOpen ? "default" : "outline"}
                            onClick={() =>
                              setExpandedApiResource((prev) =>
                                prev === res.resource ? null : res.resource
                              )
                            }
                            className="h-6 rounded-none font-mono text-[11px] gap-1 shadow-none"
                          >
                            <RiCodeSSlashLine className="size-3" />
                            <span>View APIs ({endpoints.length})</span>
                            {isEndpointsOpen ? (
                              <RiArrowUpSLine className="size-3.5" />
                            ) : (
                              <RiArrowDownSLine className="size-3.5" />
                            )}
                          </Button>
                        )}
                      </div>
                    </div>

                    {isSelected && (
                      <div className="mt-3 pt-2 border-t border-border/40 flex flex-wrap items-center gap-2">
                        <span className="text-xs text-muted-foreground font-mono mr-2">
                          Allowed Methods:
                        </span>
                        {supportedMethods.map((m) => {
                            const isAllowed = methods.includes(m)
                            let badgeStyle = "bg-muted text-muted-foreground hover:bg-muted/80"
                            if (isAllowed) {
                              if (m === "GET") badgeStyle = "bg-emerald-500/20 text-emerald-400 border-emerald-500/40"
                              else if (m === "POST") badgeStyle = "bg-primary/20 text-primary border-primary/40"
                              else if (m === "PATCH" || m === "PUT") badgeStyle = "bg-amber-500/20 text-amber-400 border-amber-500/40"
                              else if (m === "DELETE") badgeStyle = "bg-rose-500/20 text-rose-400 border-rose-500/40"
                            }

                            return (
                              <button
                                key={m}
                                type="button"
                                onClick={() => handleToggleMethod(res.resource, m)}
                                className={`px-2.5 py-1 rounded-none text-xs font-mono font-semibold border transition-all cursor-pointer ${badgeStyle}`}
                              >
                                {m} {isAllowed ? "✓" : "+"}
                              </button>
                            )
                          }
                        )}
                      </div>
                    )}

                    {isEndpointsOpen && (
                      <ResourceEndpointsPanel
                        resourceTitle={res.title}
                        endpoints={endpoints}
                        supportedMethods={[...supportedMethods]}
                        activeMethods={methods}
                        isResourceEnabled={isSelected}
                      />
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* STEP 3: Dynamic Field Projection & Live Preview */}
        {step === 3 && (
          <div className="space-y-4 py-2">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground font-mono">
                Select allowed fields for endpoint responses. Unchecked fields are
                automatically stripped, eliminating PII data leaks.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Left Column: Field Selectors */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  {selectedResources.map((r) => (
                    <Button
                      key={r}
                      type="button"
                      size="sm"
                      variant={activeResourceTab === r ? "default" : "outline"}
                      className="font-mono text-xs uppercase"
                      onClick={() => setActiveResourceTab(r)}
                    >
                      {r}
                    </Button>
                  ))}
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    className="text-[11px] font-mono h-7"
                    onClick={() => handleSelectAllFields(activeResourceTab)}
                  >
                    Select All
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    className="text-[11px] font-mono h-7"
                    onClick={() => handleSetSafePiiPreset(activeResourceTab)}
                  >
                    Safe Non-PII
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    className="text-[11px] font-mono h-7 text-muted-foreground"
                    onClick={() => handleClearAllFields(activeResourceTab)}
                  >
                    Clear All
                  </Button>
                </div>

                <div className="border border-border/50 rounded-none p-3 max-h-[260px] overflow-y-auto space-y-2 bg-card">
                  {effectiveResources
                    .find((r) => r.resource === activeResourceTab)
                    ?.fields.map((f) => {
                      const isChecked = (
                        fieldProjections[activeResourceTab] || []
                      ).includes(f.name)

                      return (
                        <label
                          key={f.name}
                          className="flex items-center justify-between p-1.5 rounded-none hover:bg-muted/40 cursor-pointer text-xs"
                        >
                          <div className="flex items-center gap-2">
                            <Checkbox
                              checked={isChecked}
                              onCheckedChange={() =>
                                handleToggleField(activeResourceTab, f.name)
                              }
                            />
                            <span className="font-mono text-foreground">
                              {f.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {f.isPii && (
                              <Badge
                                variant="destructive"
                                className="px-1 text-[9px] font-mono"
                              >
                                PII
                              </Badge>
                            )}
                            <span className="text-[10px] text-muted-foreground font-mono">
                              {f.type}
                            </span>
                          </div>
                        </label>
                      )
                    })}
                </div>
              </div>

              {/* Right Column: Live JSON Preview Terminal */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1 text-xs font-mono text-muted-foreground">
                    <RiTerminalBoxLine className="size-3.5 text-primary" />
                    <span>Live Response Shape Preview</span>
                  </div>
                  <Badge variant="outline" className="text-[10px] font-mono">
                    {(fieldProjections[activeResourceTab] || []).length} fields exposed
                  </Badge>
                </div>

                <div className="rounded-none border border-border/60 bg-muted/30 p-3 font-mono text-xs overflow-x-auto max-h-[290px] text-emerald-400">
                  <pre className="text-[11px] leading-relaxed">
                    {currentPreviewData()}
                  </pre>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: Secret Key Handshake Reveal Screen */}
        {step === 4 && createdKey && (
          <div className="space-y-4 py-2">
            <div className="p-4 rounded-none border border-amber-500/40 bg-amber-500/10 text-amber-300 space-y-2">
              <div className="flex items-center gap-2 font-heading font-semibold text-sm">
                <RiLockLine className="size-4" />
                Zero-Trust Secret Key Generated
              </div>
              <p className="text-xs font-mono">
                This secret key will <strong>never be shown again</strong>. Please copy
                it now and store it in your environment variables (<code className="text-foreground">ANGKORGATE_API_KEY</code>).
              </p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-mono text-muted-foreground">
                Your Secret API Key
              </Label>
              <SecretDisplayField
                key={`${createdKey.keyPrefix}:${createdKey.lastFour}`}
                value={createdKey.secretKey}
                requireStepUp={true}
                onRevealedChange={(val) => setShowCreatedSecret(val !== null)}
              />
            </div>

            {/* Quick Start Integration Code Snippets */}
            <div className="space-y-2 pt-2 border-t border-border/40">
              <Label className="text-xs font-mono text-muted-foreground">
                Quick Integration Examples
              </Label>
              <Tabs
                value={codeTab}
                onValueChange={(v) => setCodeTab(v as any)}
                className="w-full"
              >
                <TabsList className="h-8">
                  <TabsTrigger value="curl" className="text-xs font-mono">
                    cURL
                  </TabsTrigger>
                  <TabsTrigger value="sdk" className="text-xs font-mono">
                    @angkorgate/sdk
                  </TabsTrigger>
                  <TabsTrigger value="ts" className="text-xs font-mono">
                    TypeScript / Fetch
                  </TabsTrigger>
                  <TabsTrigger value="python" className="text-xs font-mono">
                    Python Requests
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="curl" className="mt-2">
                  <pre className="p-3 rounded-none border border-border/50 bg-muted/40 font-mono text-xs text-foreground overflow-x-auto">
                    {`curl -X GET "http://localhost:8080${getSnippetResourcePath(selectedResources, effectiveResources)}" \\
  -H "x-api-key: ${
    showCreatedSecret
      ? createdKey.secretKey
      : `${createdKey.keyPrefix}${"•".repeat(16)}${createdKey.lastFour}`
  }" \\
  -H "Accept: application/json"`}
                  </pre>
                </TabsContent>

                <TabsContent value="sdk" className="mt-2">
                  <pre className="p-3 rounded-none border border-border/50 bg-muted/40 font-mono text-xs text-foreground overflow-x-auto">
                    {`import { AngkorGateClient } from "@angkorgate/sdk";

const ag = new AngkorGateClient({ baseUrl: "http://localhost:8080" });
const apiKey = "${
  showCreatedSecret
    ? createdKey.secretKey
    : `${createdKey.keyPrefix}${"•".repeat(16)}${createdKey.lastFour}`
}";

${
  selectedResources[0] === "users"
    ? `const users = await ag.listUsers(apiKey, {
  fields: ${JSON.stringify(fieldProjections.users || DEFAULT_RESOURCE_PROJECTIONS.users)},
  limit: 20,
});`
    : `const employees = await ag.listEmployees(apiKey, {
  fields: ${JSON.stringify(fieldProjections.employees || DEFAULT_RESOURCE_PROJECTIONS.employees)},
  limit: 20,
});`
}`}
                  </pre>
                </TabsContent>

                <TabsContent value="ts" className="mt-2">
                  <pre className="p-3 rounded-none border border-border/50 bg-muted/40 font-mono text-xs text-foreground overflow-x-auto">
                    {`const response = await fetch("http://localhost:8080${getSnippetResourcePath(selectedResources, effectiveResources)}", {
  headers: {
    "x-api-key": "${
      showCreatedSecret
        ? createdKey.secretKey
        : `${createdKey.keyPrefix}${"•".repeat(16)}${createdKey.lastFour}`
    }",
    "Accept": "application/json"
  }
});
const data = await response.json();`}
                  </pre>
                </TabsContent>

                <TabsContent value="python" className="mt-2">
                  <pre className="p-3 rounded-none border border-border/50 bg-muted/40 font-mono text-xs text-foreground overflow-x-auto">
                    {`import requests

headers = {
    "x-api-key": "${
      showCreatedSecret
        ? createdKey.secretKey
        : `${createdKey.keyPrefix}${"•".repeat(16)}${createdKey.lastFour}`
    }",
    "Accept": "application/json"
}
response = requests.get("http://localhost:8080${getSnippetResourcePath(selectedResources, effectiveResources)}", headers=headers)
print(response.json())`}
                  </pre>
                </TabsContent>
              </Tabs>
            </div>
          </div>
        )}

        <DialogFooter className="flex items-center justify-between sm:justify-between pt-3 border-t border-border/40">
          {step === 4 ? (
            <Button
              type="button"
              onClick={handleClose}
              className="w-full font-mono text-xs"
            >
              Done & Close
            </Button>
          ) : (
            <>
              <div>
                {step > 1 && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setStep((s) => s - 1)}
                    className="font-mono text-xs gap-1.5"
                  >
                    <RiArrowLeftLine className="size-4" /> Back
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleClose}
                  className="font-mono text-xs"
                >
                  Cancel
                </Button>

                {step < 3 ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setStep((s) => s + 1)}
                    className="font-mono text-xs gap-1.5"
                  >
                    Next <RiArrowRightLine className="size-4" />
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    disabled={loading}
                    onClick={handleGenerate}
                    className="font-mono text-xs gap-1.5"
                  >
                    {loading ? (
                      <RiLoader4Line className="size-4 animate-spin" />
                    ) : (
                      <RiShieldCheckLine className="size-4" />
                    )}
                    Generate Secret Key
                  </Button>
                )}
              </div>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
