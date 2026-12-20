"use client"

import * as React from "react"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { RiAlertLine, RiServerLine } from "@remixicon/react"
import type { RuntimeSettingView } from "../../types/runtime-config.schemas"
import type { KubernetesEnvironmentHint } from "../../types/branding.types"
import {
  getKubernetesSecretLinkAction,
  saveKubernetesSecretLinkAction,
  syncKubernetesSecretLinkAction,
  testKubernetesSecretLinkAction,
} from "../../server/runtime-config-actions"
import {
  buildAngkorGateK8sPayload,
  KubernetesSecretLinker,
  type KubernetesSecretFormState,
} from "../kubernetes-secret-linker"
import { RuntimeField, RuntimeFieldHeader } from "./runtime-field"

const KNOWN_SYSTEM_KEYS = new Set(["MAINTENANCE_MODE"])

export interface SystemSettingsPanelProps {
  items: RuntimeSettingView[]
  drafts: Record<string, string>
  onDraftChange: (key: string, value: string) => void
  onResetKey: (key: string) => void
  saving: boolean
}

export function SystemSettingsPanel({
  items,
  drafts,
  onDraftChange,
  onResetKey,
  saving,
}: SystemSettingsPanelProps) {
  const byKey = new Map(items.map((item) => [item.key, item]))
  const maintenanceItem = byKey.get("MAINTENANCE_MODE")
  const extraItems = items.filter((item) => !KNOWN_SYSTEM_KEYS.has(item.key))

  const [k8sEnv, setK8sEnv] = React.useState<KubernetesEnvironmentHint | null>(null)
  const [k8sState, setK8sState] = React.useState<KubernetesSecretFormState>({
    enabled: false,
    source: "k8s_api",
    secretName: "angkorgate-uat-secrets",
    namespace: "",
    mountPath: "/etc/secrets",
    apiServerUrl: "",
    bearerToken: "",
    keepExistingBearerToken: false,
    insecureSkipTlsVerify: false,
    keyMap: {},
    hasBearerToken: false,
    lastSyncedAt: null,
    linkedKeys: [],
  })

  React.useEffect(() => {
    let mounted = true
    void getKubernetesSecretLinkAction().then((res) => {
      if (!mounted || !res.success || !res.data) return
      setK8sEnv(res.data.environment)
      const l = res.data.link
      setK8sState({
        enabled: l.enabled,
        source: l.source,
        secretName: l.secretName || "angkorgate-uat-secrets",
        namespace: l.namespace || res.data.environment.detectedNamespace || "",
        mountPath: l.mountPath || "/etc/secrets",
        apiServerUrl: l.apiServerUrl || "",
        bearerToken: "",
        keepExistingBearerToken: l.hasBearerToken,
        insecureSkipTlsVerify: l.insecureSkipTlsVerify,
        keyMap: l.keyMap || {},
        hasBearerToken: l.hasBearerToken,
        lastSyncedAt: l.lastSyncedAt,
        linkedKeys: l.linkedKeys || [],
      })
    })
    return () => {
      mounted = false
    }
  }, [])

  const maintenanceVal =
    drafts.MAINTENANCE_MODE ?? maintenanceItem?.value ?? "false"
  const isMaintenance = maintenanceVal === "true"

  return (
    <div className="space-y-4">
      <KubernetesSecretLinker
        mode="settings"
        defaultSecretName="angkorgate-uat-secrets"
        value={k8sState}
        onChange={setK8sState}
        environment={k8sEnv}
        onTestSecret={testKubernetesSecretLinkAction}
        onSaveLink={async () => {
          const res = await saveKubernetesSecretLinkAction(
            buildAngkorGateK8sPayload(k8sState)
          )
          if (res.stepUpRequired) {
            return { stepUpRequired: true }
          }
          if (!res.success || !res.data) {
            throw new Error(res.message)
          }
          const l = res.data.link
          setK8sState((prev) => ({
            ...prev,
            bearerToken: "",
            keepExistingBearerToken: l.hasBearerToken,
            hasBearerToken: l.hasBearerToken,
            lastSyncedAt: l.lastSyncedAt,
            linkedKeys: l.linkedKeys,
          }))
        }}
        onSyncNow={async () => {
          const res = await syncKubernetesSecretLinkAction()
          if (res.stepUpRequired) {
            return { stepUpRequired: true }
          }
          if (!res.success || !res.data) {
            throw new Error(res.message)
          }
          const l = res.data.link
          setK8sState((prev) => ({
            ...prev,
            lastSyncedAt: l.lastSyncedAt,
            linkedKeys: l.linkedKeys,
          }))
        }}
      />
      {maintenanceItem && (
        <Card
          className={cn(
            "rounded-none border shadow-none transition-colors",
            isMaintenance
              ? "border-amber-500/50 bg-amber-500/8"
              : "border-border/80 bg-card"
          )}
        >
          <CardContent className="flex items-center justify-between gap-4 py-5">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={cn(
                  "flex size-9 shrink-0 items-center justify-center rounded-none border",
                  isMaintenance
                    ? "border-amber-500/40 bg-amber-500/15 text-amber-500"
                    : "border-border/60 bg-muted/40 text-muted-foreground"
                )}
              >
                {isMaintenance ? (
                  <RiAlertLine className="size-4" />
                ) : (
                  <RiServerLine className="size-4" />
                )}
              </div>
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <RuntimeFieldHeader
                    item={maintenanceItem}
                    value={maintenanceVal}
                    onResetKey={onResetKey}
                    saving={saving}
                  />
                  <Badge
                    variant={isMaintenance ? "outline" : "secondary"}
                    className={cn(
                      "font-mono text-[10px]",
                      isMaintenance &&
                        "border-amber-500/50 text-amber-600 dark:text-amber-400"
                    )}
                  >
                    {isMaintenance ? "Paused (503)" : "Normal"}
                  </Badge>
                </div>
                <p className="font-mono text-[11px] text-muted-foreground">
                  {isMaintenance
                    ? "Public sign-up and OAuth/OIDC flows return HTTP 503. Admin console stays open."
                    : "All public authentication and OAuth/OIDC flows are operating normally."}
                </p>
              </div>
            </div>

            <Switch
              id={maintenanceItem.key}
              checked={isMaintenance}
              onCheckedChange={(checked) =>
                onDraftChange(
                  maintenanceItem.key,
                  checked ? "true" : "false"
                )
              }
            />
          </CardContent>
        </Card>
      )}

      {extraItems.length > 0 && (
        <Card className="rounded-none border border-border/80 bg-card shadow-none">
          <CardContent className="grid grid-cols-1 gap-4 pt-6 sm:grid-cols-2">
            {extraItems.map((item) => (
              <RuntimeField
                key={item.key}
                item={item}
                value={drafts[item.key] ?? ""}
                onChange={(v) => onDraftChange(item.key, v)}
                onResetKey={onResetKey}
                saving={saving}
              />
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
