import Link from "next/link"
import { notFound } from "next/navigation"
import { Metadata } from "next"
import { EntraPageHeader } from "@/components/entra-page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { RiArrowLeftLine, RiKey2Line } from "@remixicon/react"
import {
  ApiKeyForm,
  getApiKeyById,
  getSchemaResources,
} from "@/features/api-keys"

export const metadata: Metadata = {
  title: "Edit API Key Policy - AngkorGate",
  description:
    "Update allowed endpoints, HTTP methods, rate limits, and field projections for an API key.",
}

export const dynamic = "force-dynamic"

interface EditApiKeyPageProps {
  params: Promise<{ id: string }>
}

export default async function EditApiKeyPage({ params }: EditApiKeyPageProps) {
  const { id } = await params
  const [apiKey, schemaResources] = await Promise.all([
    getApiKeyById(id),
    getSchemaResources(),
  ])

  if (!apiKey) {
    notFound()
  }

  return (
    <div className="flex flex-1 flex-col gap-6">
      <EntraPageHeader
        title={`Edit policy: ${apiKey.name}`}
        subtitle="Adjust allowed API routes, HTTP methods, rate limits, and field projections."
        icon={<RiKey2Line />}
        badge={
          <Badge variant="outline" className="rounded-none font-mono text-xs shadow-none">
            {apiKey.status}
          </Badge>
        }
        meta={[
          {
            label: "Prefix",
            value: `${apiKey.keyPrefix}••••${apiKey.lastFour}`,
            mono: true,
          },
          {
            label: "Calls",
            value: Number(apiKey.totalRequests || 0).toLocaleString(),
            mono: true,
          },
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

      <ApiKeyForm
        mode="edit"
        initialApiKey={apiKey}
        schemaResources={schemaResources}
      />
    </div>
  )
}
