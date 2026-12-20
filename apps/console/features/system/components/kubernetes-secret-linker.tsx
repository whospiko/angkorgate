"use client"

import * as React from "react"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  RiArrowDownSLine,
  RiArrowUpSLine,
  RiCheckboxCircleLine,
  RiCloseCircleLine,
  RiFolderKeyholeLine,
  RiKey2Line,
  RiLinksLine,
  RiLoader4Line,
  RiRefreshLine,
  RiServerLine,
  RiTerminalBoxLine,
} from "@remixicon/react"
import type {
  KubernetesEnvironmentHint,
  KubernetesSecretConfigInput,
  KubernetesSecretSafePreview,
  KubernetesSecretSource,
} from "../types/branding.types"
import { StepUpVerificationDialog } from "@/features/auth/components/step-up-dialog"

export interface KubernetesSecretFormState {
  enabled: boolean
  source: KubernetesSecretSource
  secretName: string
  namespace: string
  mountPath: string
  apiServerUrl: string
  bearerToken: string
  keepExistingBearerToken: boolean
  insecureSkipTlsVerify: boolean
  keyMap: Record<string, string>
  hasBearerToken?: boolean
  lastSyncedAt?: string | null
  linkedKeys?: string[]
}

export function buildAngkorGateK8sPayload(
  state: KubernetesSecretFormState
): KubernetesSecretConfigInput {
  if (!state.enabled) {
    return { enabled: false, source: state.source }
  }
  const cleanMap: Record<string, string> = {}
  for (const [k, v] of Object.entries(state.keyMap || {})) {
    if (v.trim()) {
      cleanMap[k] = v.trim()
    }
  }
  return {
    enabled: true,
    source: state.source,
    secretName: state.secretName.trim() || undefined,
    namespace: state.namespace.trim() || undefined,
    mountPath: state.mountPath.trim() || undefined,
    apiServerUrl: state.apiServerUrl.trim() || undefined,
    ...(state.bearerToken.trim()
      ? { bearerToken: state.bearerToken.trim() }
      : state.keepExistingBearerToken
        ? { keepExistingBearerToken: true }
        : {}),
    insecureSkipTlsVerify: state.insecureSkipTlsVerify,
    ...(Object.keys(cleanMap).length > 0 ? { keyMap: cleanMap } : {}),
  }
}

const KEY_MAPPING_FIELDS = [
  { target: "DATABASE_URL", hint: "Postgres connection URI" },
  { target: "DB_PASSWORD", hint: "PostgreSQL password" },
  { target: "REDIS_PASSWORD", hint: "Redis cache password" },
  { target: "JWT_ACCESS_SECRET", hint: "JWT signing key" },
  { target: "JWT_REFRESH_SECRET", hint: "JWT refresh key" },
  { target: "MFA_ENCRYPTION_KEY", hint: "AES-256-GCM 64-hex key" },
]

export interface KubernetesSecretLinkerProps {
  mode: "setup" | "settings"
  defaultSecretName?: string
  value: KubernetesSecretFormState
  onChange: (next: KubernetesSecretFormState) => void
  environment?: KubernetesEnvironmentHint | null
  onTestSecret: (
    payload: KubernetesSecretConfigInput
  ) => Promise<{
    success: boolean
    preview?: KubernetesSecretSafePreview
    stepUpRequired?: boolean
    message: string
  }>
  onSaveLink?: () => Promise<{ stepUpRequired?: boolean } | void>
  onSyncNow?: () => Promise<{ stepUpRequired?: boolean } | void>
  onApplyPreview?: (preview: KubernetesSecretSafePreview) => void
}

export function KubernetesSecretLinker({
  mode,
  defaultSecretName = "angkorgate-uat-secrets",
  value,
  onChange,
  environment,
  onTestSecret,
  onSaveLink,
  onSyncNow,
  onApplyPreview,
}: KubernetesSecretLinkerProps) {
  const [testing, setTesting] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [syncing, setSyncing] = React.useState(false)
  const [preview, setPreview] =
    React.useState<KubernetesSecretSafePreview | null>(null)
  const [feedback, setFeedback] = React.useState<{
    ok: boolean
    text: string
  } | null>(null)
  const [keyMapOpen, setKeyMapOpen] = React.useState(false)
  const [yamlOpen, setYamlOpen] = React.useState(false)
  const [stepUpOpen, setStepUpOpen] = React.useState(false)
  const [pendingK8sAction, setPendingK8sAction] = React.useState<
    "test" | "save" | "sync" | null
  >(null)

  const effectiveName = value.secretName.trim() || defaultSecretName
  const effectiveNs =
    value.namespace.trim() ||
    environment?.detectedNamespace ||
    "angkorgate-uat"

  const handleTest = async () => {
    setTesting(true)
    setFeedback(null)
    try {
      const payload = buildAngkorGateK8sPayload({ ...value, enabled: true })
      const res = await onTestSecret(payload)
      if (res.stepUpRequired) {
        setPendingK8sAction("test")
        setStepUpOpen(true)
        return
      }
      if (!res.success || !res.preview) {
        setFeedback({ ok: false, text: res.message })
        return
      }
      setPreview(res.preview)
      onChange({
        ...value,
        enabled: true,
        linkedKeys: res.preview.mappedTargets,
      })
      onApplyPreview?.(res.preview)
      setFeedback({ ok: true, text: res.message })
    } finally {
      setTesting(false)
    }
  }

  const handleSave = async () => {
    if (!onSaveLink) return
    setSaving(true)
    setFeedback(null)
    try {
      const res = await onSaveLink()
      if (res && res.stepUpRequired) {
        setPendingK8sAction("save")
        setStepUpOpen(true)
        return
      }
      setFeedback({
        ok: true,
        text: "Saved Kubernetes Secret link & refreshed active runtime environment.",
      })
    } catch (err) {
      setFeedback({
        ok: false,
        text:
          err instanceof Error
            ? err.message
            : "Failed to save Kubernetes Secret link.",
      })
    } finally {
      setSaving(false)
    }
  }

  const handleSync = async () => {
    if (!onSyncNow) return
    setSyncing(true)
    setFeedback(null)
    try {
      const res = await onSyncNow()
      if (res && res.stepUpRequired) {
        setPendingK8sAction("sync")
        setStepUpOpen(true)
        return
      }
      setFeedback({
        ok: true,
        text: "Re-synced latest values from Kubernetes Secret cleanly.",
      })
    } catch (err) {
      setFeedback({
        ok: false,
        text:
          err instanceof Error
            ? err.message
            : "Failed to sync Kubernetes Secret.",
      })
    } finally {
      setSyncing(false)
    }
  }

  const handleStepUpVerified = () => {
    const action = pendingK8sAction
    setPendingK8sAction(null)
    if (action === "test") void handleTest()
    else if (action === "save") void handleSave()
    else if (action === "sync") void handleSync()
  }

  return (
    <Card
      className={cn(
        "rounded-none border bg-card shadow-none transition-colors",
        value.enabled ? "border-primary/50" : "border-border/80"
      )}
    >
      <CardHeader className="border-b border-border/50 pb-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex size-8 shrink-0 items-center justify-center rounded-none border border-primary/20 bg-primary/10 text-primary">
              <RiKey2Line className="size-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="font-heading text-base">
                  {mode === "setup"
                    ? "0. Kubernetes Secret Link (Optional)"
                    : "Kubernetes Secret Link"}
                </CardTitle>
                {environment?.inCluster ? (
                  <Badge
                    variant="outline"
                    className="h-5 border-emerald-500/40 font-mono text-[10px] text-emerald-600 dark:text-emerald-400"
                  >
                    In-Cluster · {environment.detectedNamespace || "k8s"}
                  </Badge>
                ) : (
                  <Badge variant="outline" className="h-5 font-mono text-[10px]">
                    K8s API / Volume / envFrom
                  </Badge>
                )}
              </div>
              <CardDescription className="font-mono text-xs mt-0.5">
                Resolve DB, Redis, and JWT/encryption secrets directly from a Kubernetes Secret (e.g.{" "}
                <span className="text-foreground">{defaultSecretName}</span>).
              </CardDescription>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {mode === "settings" && value.enabled && onSyncNow && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="rounded-none font-mono text-xs"
                disabled={syncing || saving || testing}
                onClick={handleSync}
              >
                {syncing ? (
                  <RiLoader4Line className="mr-1.5 size-3.5 animate-spin" />
                ) : (
                  <RiRefreshLine className="mr-1.5 size-3.5" />
                )}
                Sync Now
              </Button>
            )}
            <div className="flex items-center gap-2 border border-border/70 px-2.5 py-1.5">
              <Label
                htmlFor={`k8s-toggle-${mode}`}
                className="font-mono text-xs cursor-pointer"
              >
                {value.enabled ? "Linked" : "Link Secret"}
              </Label>
              <Switch
                id={`k8s-toggle-${mode}`}
                checked={value.enabled}
                onCheckedChange={(checked) => {
                  setFeedback(null)
                  onChange({ ...value, enabled: checked })
                }}
              />
            </div>
          </div>
        </div>
      </CardHeader>

      {value.enabled && (
        <CardContent className="space-y-4 pt-5">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => {
                setFeedback(null)
                onChange({ ...value, enabled: true, source: "k8s_api" })
              }}
              className={cn(
                "flex flex-col items-start rounded-none border p-3 text-left transition-colors",
                value.source === "k8s_api"
                  ? "border-primary bg-primary/10 text-foreground"
                  : "border-border/60 bg-background/50 text-muted-foreground hover:bg-muted/40"
              )}
            >
              <div className="flex items-center gap-1.5 font-heading text-xs font-semibold">
                <RiServerLine className="size-3.5 text-primary" />
                <span>Kubernetes API</span>
              </div>
              <span className="font-mono text-[10px] text-muted-foreground mt-0.5">
                Read Secret by name via Pod ServiceAccount
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setFeedback(null)
                onChange({ ...value, enabled: true, source: "mounted_dir" })
              }}
              className={cn(
                "flex flex-col items-start rounded-none border p-3 text-left transition-colors",
                value.source === "mounted_dir"
                  ? "border-primary bg-primary/10 text-foreground"
                  : "border-border/60 bg-background/50 text-muted-foreground hover:bg-muted/40"
              )}
            >
              <div className="flex items-center gap-1.5 font-heading text-xs font-semibold">
                <RiFolderKeyholeLine className="size-3.5 text-primary" />
                <span>Mounted Volume</span>
              </div>
              <span className="font-mono text-[10px] text-muted-foreground mt-0.5">
                Read files from pod secret volumeMount
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setFeedback(null)
                onChange({ ...value, enabled: true, source: "pod_env" })
              }}
              className={cn(
                "flex flex-col items-start rounded-none border p-3 text-left transition-colors",
                value.source === "pod_env"
                  ? "border-primary bg-primary/10 text-foreground"
                  : "border-border/60 bg-background/50 text-muted-foreground hover:bg-muted/40"
              )}
            >
              <div className="flex items-center gap-1.5 font-heading text-xs font-semibold">
                <RiTerminalBoxLine className="size-3.5 text-primary" />
                <span>Pod envFrom</span>
              </div>
              <span className="font-mono text-[10px] text-muted-foreground mt-0.5">
                {environment?.presentEnvKeys.length ?? 0} env keys detected
              </span>
            </button>
          </div>

          {value.source === "k8s_api" && (
            <div className="space-y-3 rounded-none border border-border/70 bg-muted/20 p-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor={`ag-k8s-secret-${mode}`} className="font-mono text-xs">
                    Secret Name
                  </Label>
                  <Input
                    id={`ag-k8s-secret-${mode}`}
                    value={value.secretName}
                    onChange={(e) =>
                      onChange({ ...value, secretName: e.target.value })
                    }
                    placeholder={defaultSecretName}
                    className="rounded-none font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`ag-k8s-ns-${mode}`} className="font-mono text-xs">
                    Namespace
                  </Label>
                  <Input
                    id={`ag-k8s-ns-${mode}`}
                    value={value.namespace}
                    onChange={(e) =>
                      onChange({ ...value, namespace: e.target.value })
                    }
                    placeholder={environment?.detectedNamespace || "angkorgate-uat"}
                    className="rounded-none font-mono text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor={`ag-k8s-url-${mode}`} className="font-mono text-xs">
                    Kubernetes API URL (optional)
                  </Label>
                  <Input
                    id={`ag-k8s-url-${mode}`}
                    value={value.apiServerUrl}
                    onChange={(e) =>
                      onChange({ ...value, apiServerUrl: e.target.value })
                    }
                    placeholder={
                      environment?.apiServerUrl || "Auto: https://kubernetes.default.svc:443"
                    }
                    className="rounded-none font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor={`ag-k8s-token-${mode}`} className="font-mono text-xs">
                    Bearer Token (optional)
                  </Label>
                  <Input
                    id={`ag-k8s-token-${mode}`}
                    type="password"
                    value={value.bearerToken}
                    onChange={(e) =>
                      onChange({ ...value, bearerToken: e.target.value })
                    }
                    placeholder={
                      value.hasBearerToken
                        ? "•••••••• (leave blank to keep saved)"
                        : environment?.inCluster
                          ? "Auto from Pod ServiceAccount"
                          : "Optional external SA token"
                    }
                    className="rounded-none font-mono text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between border border-border/60 bg-background/60 px-3 py-2">
                <span className="font-mono text-[11px] text-muted-foreground">
                  Skip TLS verification for tunneled/local custom API URLs only
                </span>
                <Switch
                  checked={value.insecureSkipTlsVerify}
                  onCheckedChange={(checked) =>
                    onChange({ ...value, insecureSkipTlsVerify: checked })
                  }
                />
              </div>
            </div>
          )}

          {value.source === "mounted_dir" && (
            <div className="grid grid-cols-1 gap-3 rounded-none border border-border/70 bg-muted/20 p-3.5 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor={`ag-k8s-mount-${mode}`} className="font-mono text-xs">
                  Mount Directory
                </Label>
                <Input
                  id={`ag-k8s-mount-${mode}`}
                  value={value.mountPath}
                  onChange={(e) =>
                    onChange({ ...value, mountPath: e.target.value })
                  }
                  placeholder="/etc/secrets"
                  className="rounded-none font-mono text-xs"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor={`ag-k8s-mname-${mode}`} className="font-mono text-xs">
                  Reference Secret Name
                </Label>
                <Input
                  id={`ag-k8s-mname-${mode}`}
                  value={value.secretName}
                  onChange={(e) =>
                    onChange({ ...value, secretName: e.target.value })
                  }
                  placeholder={defaultSecretName}
                  className="rounded-none font-mono text-xs"
                />
              </div>
            </div>
          )}

          {value.source === "pod_env" && (
            <div className="space-y-2 rounded-none border border-border/70 bg-muted/20 p-3.5">
              <div className="space-y-1.5">
                <Label htmlFor={`ag-k8s-envref-${mode}`} className="font-mono text-xs">
                  Referenced Secret Name (from Pod envFrom)
                </Label>
                <Input
                  id={`ag-k8s-envref-${mode}`}
                  value={value.secretName}
                  onChange={(e) =>
                    onChange({ ...value, secretName: e.target.value })
                  }
                  placeholder={defaultSecretName}
                  className="rounded-none font-mono text-xs"
                />
              </div>
              <p className="font-mono text-[11px] text-muted-foreground">
                Inspects keys injected via container envFrom secretRef with zero API permissions.
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={testing}
                onClick={handleTest}
                className="rounded-none font-mono text-xs"
              >
                {testing ? (
                  <RiLoader4Line className="mr-1.5 size-3.5 animate-spin" />
                ) : (
                  <RiLinksLine className="mr-1.5 size-3.5" />
                )}
                Fetch & Link Secret
              </Button>

              {mode === "settings" && onSaveLink && (
                <Button
                  type="button"
                  size="sm"
                  disabled={saving || testing}
                  onClick={handleSave}
                  className="rounded-none font-mono text-xs"
                >
                  {saving && (
                    <RiLoader4Line className="mr-1.5 size-3.5 animate-spin" />
                  )}
                  Save Secret Link
                </Button>
              )}
            </div>

            {value.lastSyncedAt && (
              <span className="font-mono text-[10px] text-muted-foreground">
                Last sync: {new Date(value.lastSyncedAt).toLocaleString()}
              </span>
            )}
          </div>

          <Collapsible open={keyMapOpen} onOpenChange={setKeyMapOpen}>
            <div className="flex items-center gap-3">
              <CollapsibleTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-7 rounded-none px-2 font-mono text-xs"
                  />
                }
              >
                {keyMapOpen ? (
                  <RiArrowUpSLine className="mr-1 size-3.5" />
                ) : (
                  <RiArrowDownSLine className="mr-1 size-3.5" />
                )}
                Custom Key Mapping
              </CollapsibleTrigger>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setYamlOpen((v) => !v)}
                className="h-7 rounded-none px-2 font-mono text-xs"
              >
                {yamlOpen ? (
                  <RiArrowUpSLine className="mr-1 size-3.5" />
                ) : (
                  <RiArrowDownSLine className="mr-1 size-3.5" />
                )}
                K8s RBAC YAML
              </Button>
            </div>

            <CollapsibleContent className="pt-2">
              <div className="grid grid-cols-1 gap-2.5 border border-border/70 bg-muted/15 p-3 sm:grid-cols-2">
                {KEY_MAPPING_FIELDS.map((item) => (
                  <div key={item.target} className="space-y-1">
                    <Label className="font-mono text-[10px] text-muted-foreground">
                      {item.target} ({item.hint})
                    </Label>
                    <Input
                      value={value.keyMap[item.target] || ""}
                      onChange={(e) =>
                        onChange({
                          ...value,
                          keyMap: {
                            ...value.keyMap,
                            [item.target]: e.target.value,
                          },
                        })
                      }
                      placeholder={item.target}
                      className="h-8 rounded-none font-mono text-xs"
                    />
                  </div>
                ))}
              </div>
            </CollapsibleContent>
          </Collapsible>

          {yamlOpen && (
            <div className="overflow-x-auto border border-border/70 bg-zinc-950 p-3 font-mono text-[11px] text-zinc-200">
              <div className="mb-1 text-zinc-400">
                # Least-privilege RBAC for {effectiveName} ({effectiveNs})
              </div>
              <pre className="whitespace-pre">{`apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: ${effectiveName}-reader
  namespace: ${effectiveNs}
rules:
  - apiGroups: [""]
    resources: ["secrets"]
    resourceNames: ["${effectiveName}"]
    verbs: ["get"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: ${effectiveName}-reader-binding
  namespace: ${effectiveNs}
subjects:
  - kind: ServiceAccount
    name: default
    namespace: ${effectiveNs}
roleRef:
  kind: Role
  name: ${effectiveName}-reader
  apiGroup: rbac.authorization.k8s.io`}</pre>
            </div>
          )}

          {feedback && (
            <div
              role="status"
              className={cn(
                "flex items-start gap-2 rounded-none border px-3 py-2 font-mono text-xs",
                feedback.ok
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-destructive/30 bg-destructive/10 text-destructive"
              )}
            >
              {feedback.ok ? (
                <RiCheckboxCircleLine className="mt-0.5 size-4 shrink-0" />
              ) : (
                <RiCloseCircleLine className="mt-0.5 size-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {(preview?.mappedTargets.length || value.linkedKeys?.length) ? (
            <div className="space-y-1.5">
              <div className="font-mono text-[11px] text-muted-foreground">
                Linked Keys (secret values masked on server):
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(preview?.mappedTargets || value.linkedKeys || []).map((k) => (
                  <Badge
                    key={k}
                    variant="secondary"
                    className="rounded-none font-mono text-[10px]"
                  >
                    {k}
                  </Badge>
                ))}
              </div>
            </div>
          ) : null}
        </CardContent>
      )}
      {mode === "settings" ? (
        <StepUpVerificationDialog
          open={stepUpOpen}
          onOpenChange={(open) => {
            setStepUpOpen(open)
            if (!open) setPendingK8sAction(null)
          }}
          onVerified={handleStepUpVerified}
          title="Verify Identity for Kubernetes Secret Link"
          description="Re-authenticate to test, save, or sync Kubernetes Secret runtime values. Sudo verification stays active for 5 minutes."
        />
      ) : null}
    </Card>
  )
}
