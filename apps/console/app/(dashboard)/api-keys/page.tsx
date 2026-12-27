import Link from "next/link"
import { redirect } from "next/navigation"
import { Metadata } from "next"
import { EntraPageHeader } from "@/components/entra-page-header"
import { Button } from "@/components/ui/button"
import {
  RiAddLine,
  RiCodeSSlashLine,
  RiKey2Line,
  RiWebhookLine,
} from "@remixicon/react"
import {
  getApiKeys,
  getSchemaResources,
  ApiKeysStats,
  ApiKeysTable,
} from "@/features/api-keys"

export const metadata: Metadata = {
  title: "API Keys & Developer Integrations - AngkorGate",
  description:
    "Manage developer API keys, granular HTTP method policies, and field-level response filtering.",
}

export const dynamic = "force-dynamic"

export default async function ApiKeysPage({
  searchParams,
}: {
  searchParams: Promise<{ create?: string }>
}) {
  const { create } = await searchParams
  if (create === "1") {
    redirect("/api-keys/new")
  }

  const [apiKeys, schemaResources] = await Promise.all([
    getApiKeys(),
    getSchemaResources(),
  ])

  const activeCount = apiKeys.filter((k) => k.status === "ACTIVE").length

  return (
    <div className="flex flex-1 flex-col gap-6">
      <EntraPageHeader
        title="API keys & integrations"
        subtitle="Developer portal and machine-to-machine handshake gateway for Users, Roles & Permissions Open APIs."
        icon={<RiKey2Line />}
        meta={[
          { label: "Total Keys", value: String(apiKeys.length), mono: true },
          { label: "Active", value: String(activeCount), mono: true },
          {
            label: "Resources",
            value: String(schemaResources.length),
            mono: true,
          },
        ]}
        actions={
          <Button
            className="rounded-none font-sans font-medium gap-2 shadow-none"
            render={<Link href="/api-keys/new" />}
          >
            <RiAddLine className="size-4" />
            Generate API Key
          </Button>
        }
        commandBar={
          <>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 rounded-none text-xs"
              render={<Link href="/webhooks" />}
            >
              <RiWebhookLine className="mr-1.5 size-3.5" />
              Webhooks
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 rounded-none text-xs"
              render={<Link href="/api-explorer" />}
            >
              <RiCodeSSlashLine className="mr-1.5 size-3.5" />
              API Explorer
            </Button>
          </>
        }
      />

      <ApiKeysStats apiKeys={apiKeys} />

      <section className="rounded-none border border-border bg-card p-5 shadow-none">
        <div className="mb-4 border-b border-border pb-3">
          <h2 className="font-heading text-base font-semibold text-foreground">
            Active integration keys
          </h2>
          <p className="mt-0.5 font-mono text-xs text-muted-foreground">
            Keys authenticated via{" "}
            <code className="text-foreground">x-api-key</code> or{" "}
            <code className="text-foreground">Authorization: Bearer</code>{" "}
            headers.
          </p>
        </div>

        <ApiKeysTable apiKeys={apiKeys} />
      </section>
    </div>
  )
}
