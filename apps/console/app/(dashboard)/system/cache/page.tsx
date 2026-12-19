import Link from "next/link"
import { Metadata } from "next"
import {
  RiCodeSSlashLine,
  RiDatabase2Line,
  RiHeartPulseLine,
} from "@remixicon/react"
import { EntraPageHeader } from "@/components/entra-page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { requirePlatformAdmin } from "@/features/auth"
import { CacheMetricsView, getCacheStatus } from "@/features/system"

export const metadata: Metadata = {
  title: "Cache Metrics - AngkorGate",
  description: "Inspect Redis and in-memory cache status, prefixes, and purge cache.",
}

export const dynamic = "force-dynamic"

export default async function CacheMetricsPage() {
  await requirePlatformAdmin()
  const cache = await getCacheStatus()

  return (
    <div className="flex flex-1 flex-col gap-6">
      <EntraPageHeader
        title="Cache Metrics"
        subtitle="Redis and in-memory cache health, key namespace prefix, and live purge controls."
        icon={<RiDatabase2Line />}
        badge={
          <Badge
            variant="outline"
            className={
              cache.connected
                ? "rounded-none border-emerald-500/40 bg-emerald-500/10 font-mono text-[11px] text-emerald-600 dark:text-emerald-400 shadow-none"
                : "rounded-none border-amber-500/40 bg-amber-500/10 font-mono text-[11px] text-amber-600 dark:text-amber-400 shadow-none"
            }
          >
            {cache.connected ? "Connected" : "Disconnected"}
          </Badge>
        }
        meta={[
          { label: "Provider", value: cache.provider, mono: true },
          { label: "Prefix", value: cache.prefix || "default", mono: true },
          { label: "Cached Keys", value: String(cache.itemCount), mono: true },
        ]}
        commandBar={
          <>
            <Button
              variant="outline"
              size="xs"
              render={<Link href="/system/health" />}
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiHeartPulseLine className="size-3.5" />
              Core Health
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
          </>
        }
      />

      <div className="[&>div>div:first-child>div:first-child]:hidden [&>div>div:first-child]:justify-end [&>div>div:first-child]:border [&>div>div:first-child]:border-border [&>div>div:first-child]:bg-card [&>div>div:first-child]:px-3 [&>div>div:first-child]:py-2">
        <CacheMetricsView cache={cache} />
      </div>
    </div>
  )
}
