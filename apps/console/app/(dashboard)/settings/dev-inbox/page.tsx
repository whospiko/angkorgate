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
import { DevOutboxViewer, getDevOutboxAction } from "@/features/system"

export const dynamic = "force-dynamic"

export default async function DevInboxPage() {
  await requirePlatformAdmin()
  const res = await getDevOutboxAction()
  const messages = res.messages ?? []
  const emailCount = messages.filter((m) => m.channel === "email").length
  const smsCount = messages.filter((m) => m.channel === "sms").length

  return (
    <div className="flex flex-1 flex-col gap-6">
      <EntraPageHeader
        title="Dev Outbox (Links & OTP)"
        subtitle="Inspect Magic Links and 6-digit Email or SMS OTPs sent via the console provider without checking server terminal logs."
        icon={<RiInboxLine />}
        badge={
          <Badge
            variant="outline"
            className="rounded-none border-border font-mono text-[11px] shadow-none"
          >
            Console Provider
          </Badge>
        }
        meta={
          res.success && res.messages
            ? [
                { label: "Total", value: String(messages.length), mono: true },
                { label: "Email", value: String(emailCount), mono: true },
                { label: "SMS", value: String(smsCount), mono: true },
              ]
            : undefined
        }
        commandBar={
          <>
            <Button
              variant="outline"
              size="xs"
              render={<Link href="/settings/environment" />}
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiSettings3Line className="size-3.5" />
              Environment &amp; Providers
            </Button>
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
              render={<Link href="/system/health" />}
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiHeartPulseLine className="size-3.5" />
              Core Health
            </Button>
          </>
        }
      />

      {!res.success || !res.messages ? (
        <div className="rounded-none border border-destructive/40 bg-destructive/10 p-4 font-mono text-xs text-destructive shadow-none">
          {res.message || "Unable to load dev outbox messages."}
        </div>
      ) : (
        <DevOutboxViewer initialMessages={res.messages} />
      )}
    </div>
  )
}
