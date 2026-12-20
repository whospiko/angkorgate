import Link from "next/link"
import { Metadata } from "next"
import { EntraPageHeader } from "@/components/entra-page-header"
import { Button } from "@/components/ui/button"
import { RiArrowLeftLine, RiKey2Line } from "@remixicon/react"
import { ApiKeyForm, getSchemaResources } from "@/features/api-keys"

export const metadata: Metadata = {
  title: "Generate API Key - AngkorGate",
  description:
    "Create a scoped developer API key with granular endpoint policies and field projections.",
}

export const dynamic = "force-dynamic"

export default async function NewApiKeyPage() {
  const schemaResources = await getSchemaResources()

  return (
    <div className="flex flex-1 flex-col gap-6">
      <EntraPageHeader
        title="Generate developer API key"
        subtitle="Configure key identity, select specific API endpoints or full resources, and lock down PII fields."
        icon={<RiKey2Line />}
        meta={[
          { label: "Mode", value: "Create", mono: true },
          { label: "Resources", value: String(schemaResources.length), mono: true },
        ]}
        actions={
          <Button
            variant="outline"
            className="rounded-none font-mono text-xs gap-1.5 shadow-none"
            render={<Link href="/api-keys" />}
          >
            <RiArrowLeftLine className="size-3.5" />
            Back to API keys
          </Button>
        }
      />

      <ApiKeyForm mode="create" schemaResources={schemaResources} />
    </div>
  )
}
