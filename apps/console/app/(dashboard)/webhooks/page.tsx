import Link from "next/link"
import { EntraPageHeader } from "@/components/entra-page-header"
import { Button } from "@/components/ui/button"
import {
  RiCodeSSlashLine,
  RiKey2Line,
  RiWebhookLine,
} from "@remixicon/react"
import { getWebhookEndpoints, WebhooksManager } from "@/features/webhooks"

export const metadata = {
  title: "Webhooks & Events | AngkorGate",
}

export default async function WebhooksPage() {
  const endpoints = await getWebhookEndpoints()
  const activeCount = endpoints.filter((e) => e.isActive).length

  return (
    <div className="flex flex-1 flex-col gap-6">
      <EntraPageHeader
        title="Webhooks & event streams"
        subtitle="Stream signed real-time events to connected apps. Legacy HR events are kept for compatibility; new workforce webhooks belong in AngkorHR."
        icon={<RiWebhookLine />}
        meta={[
          { label: "Endpoints", value: String(endpoints.length), mono: true },
          { label: "Active", value: String(activeCount), mono: true },
        ]}
        actions={
          <Button
            variant="outline"
            size="sm"
            className="rounded-none"
            render={<Link href="/api-keys" />}
          >
            <RiKey2Line className="mr-1.5 size-4" />
            API keys
          </Button>
        }
        commandBar={
          <Button
            variant="ghost"
            size="sm"
            className="h-7 rounded-none text-xs"
            render={<Link href="/api-explorer" />}
          >
            <RiCodeSSlashLine className="mr-1.5 size-3.5" />
            API Explorer
          </Button>
        }
      />

      <WebhooksManager initialEndpoints={endpoints} />
    </div>
  )
}
