import Link from "next/link"
import {
  RiHeartPulseLine,
  RiInboxLine,
  RiPaletteLine,
  RiSettings3Line,
} from "@remixicon/react"
import { EntraPageHeader } from "@/components/entra-page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { requirePlatformAdmin } from "@/features/auth"
import {
  getRuntimeConfigAction,
  RuntimeConfigForm,
} from "@/features/system"

export const dynamic = "force-dynamic"

export default async function EnvironmentSettingsPage() {
  await requirePlatformAdmin()
  const res = await getRuntimeConfigAction()
  const settings = res.settings ?? []
  const categoriesCount = new Set(settings.map((s) => s.category)).size
  const dbOverridesCount = settings.filter((s) => s.source === "database").length

  return (
    <div className="flex flex-1 flex-col gap-6">
      <EntraPageHeader
        title="Environment & Providers"
        subtitle="Live delivery providers, passwordless auth, passkeys, and session configuration."
        icon={<RiSettings3Line />}
        badge={
          res.success && res.settings ? (
            <Badge
              variant="outline"
              className="rounded-none border-emerald-500/40 bg-emerald-500/10 font-mono text-[11px] text-emerald-600 dark:text-emerald-400 shadow-none"
            >
              Runtime Connected
            </Badge>
          ) : (
            <Badge
              variant="outline"
              className="rounded-none border-destructive/40 bg-destructive/10 font-mono text-[11px] text-destructive shadow-none"
            >
              Config Unavailable
            </Badge>
          )
        }
        meta={
          res.success && res.settings
            ? [
                { label: "Settings", value: String(settings.length), mono: true },
                { label: "Categories", value: String(categoriesCount), mono: true },
                { label: "DB Overrides", value: String(dbOverridesCount), mono: true },
              ]
            : undefined
        }
        commandBar={
          <>
            <Button
              variant="outline"
              size="xs"
              render={<Link href="/settings/content" />}
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiPaletteLine className="size-3.5" />
              Company Branding
            </Button>
            <Button
              variant="outline"
              size="xs"
              render={<Link href="/settings/dev-inbox" />}
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiInboxLine className="size-3.5" />
              Dev Outbox
            </Button>
            <Button
              variant="outline"
              size="xs"
              render={<Link href="/system/health" />}
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiHeartPulseLine className="size-3.5" />
              Core Health
            </Button>
          </>
        }
      />

      {!res.success || !res.settings ? (
        <div className="rounded-none border border-destructive/40 bg-destructive/10 p-4 font-mono text-xs text-destructive shadow-none">
          {res.message || "Unable to load runtime environment settings."}
        </div>
      ) : (
        <RuntimeConfigForm initialSettings={res.settings} />
      )}
    </div>
  )
}
