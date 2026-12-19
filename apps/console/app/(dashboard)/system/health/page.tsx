import Link from "next/link"
import { Metadata } from "next"
import {
  RiCodeSSlashLine,
  RiDatabase2Line,
  RiHeartPulseLine,
  RiSettings3Line,
} from "@remixicon/react"
import { EntraPageHeader } from "@/components/entra-page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { requirePlatformAdmin } from "@/features/auth"
import {
  CoreHealthView,
  getCacheStatus,
  getMaintenanceModeAction,
  getSystemHealth,
} from "@/features/system"
import { getPublicCoreUrl } from "@/lib/env"

export const metadata: Metadata = {
  title: "Core API Health - AngkorGate",
  description: "Live operational telemetry and readiness probe for AngkorGate Core.",
}

export const dynamic = "force-dynamic"

export default async function CoreHealthPage() {
  await requirePlatformAdmin()
  const [health, cache, maintenance] = await Promise.all([
    getSystemHealth(),
    getCacheStatus(),
    getMaintenanceModeAction(),
  ])

  const coreApiUrl = getPublicCoreUrl()
  const isHealthy = health.status === "ok" || health.status === "healthy"

  return (
    <div className="flex flex-1 flex-col gap-6">
      <EntraPageHeader
        title="Core API Health"
        subtitle="Live operational telemetry, service readiness probes, and maintenance controls for AngkorGate Core."
        icon={<RiHeartPulseLine />}
        badge={
          <Badge
            variant="outline"
            className={
              isHealthy
                ? "rounded-none border-emerald-500/40 bg-emerald-500/10 font-mono text-[11px] text-emerald-600 dark:text-emerald-400 shadow-none"
                : "rounded-none border-destructive/40 bg-destructive/10 font-mono text-[11px] text-destructive shadow-none"
            }
          >
            {isHealthy ? "Healthy" : health.status}
          </Badge>
        }
        meta={[
          { label: "Core API", value: coreApiUrl, mono: true },
          {
            label: "Cache",
            value: `${cache.provider} (${cache.connected ? "connected" : "offline"})`,
            mono: true,
          },
          {
            label: "Maintenance",
            value: maintenance.maintenanceMode ? "Enabled" : "Disabled",
            mono: true,
          },
        ]}
        commandBar={
          <>
            <Button
              variant="outline"
              size="xs"
              render={<Link href="/system/cache" />}
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiDatabase2Line className="size-3.5" />
              Cache Metrics
            </Button>
            <Button
              variant="outline"
              size="xs"
              render={<Link href="/api-explorer" />}
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiCodeSSlashLine className="size-3.5" />
              API Explorer
            </Button>
            <Button
              variant="outline"
              size="xs"
              render={<Link href="/settings/environment" />}
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiSettings3Line className="size-3.5" />
              Environment &amp; Providers
            </Button>
          </>
        }
      />

      <div className="[&>div>div:first-child>div:first-child]:hidden [&>div>div:first-child]:justify-end [&>div>div:first-child]:border [&>div>div:first-child]:border-border [&>div>div:first-child]:bg-card [&>div>div:first-child]:px-3 [&>div>div:first-child]:py-2">
        <CoreHealthView
          health={health}
          cache={cache}
          initialMaintenanceMode={maintenance.maintenanceMode}
          coreApiUrl={coreApiUrl}
        />
      </div>
    </div>
  )
}
