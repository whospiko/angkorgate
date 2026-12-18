import Link from "next/link"
import { Metadata } from "next"
import {
  RiCodeSSlashLine,
  RiExternalLinkLine,
  RiHeartPulseLine,
  RiKey2Line,
  RiRadarLine,
} from "@remixicon/react"
import { EntraPageHeader } from "@/components/entra-page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ApiExplorerView, getOpenApiSpec } from "@/features/system"
import { getPublicCoreUrl } from "@/lib/env"

export const metadata: Metadata = {
  title: "Swagger API Explorer - AngkorGate",
  description: "Interactive OpenAPI specification and endpoint catalog for AngkorGate Core.",
}

export const dynamic = "force-dynamic"

const HTTP_METHODS = ["get", "post", "put", "patch", "delete"] as const

export default async function ApiExplorerPage() {
  const spec = await getOpenApiSpec()
  const coreApiUrl = getPublicCoreUrl()

  let endpointCount = 0
  const tags = new Set<string>()
  if (spec?.paths) {
    for (const pathItem of Object.values(spec.paths)) {
      for (const method of HTTP_METHODS) {
        const op = pathItem[method]
        if (!op) continue
        endpointCount += 1
        tags.add(op.tags?.[0] || "General")
      }
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-6">
      <EntraPageHeader
        title={spec?.info?.title || "Swagger API Explorer"}
        subtitle={
          spec?.info?.description ||
          "Interactive OpenAPI specification and endpoint catalog for AngkorGate Core."
        }
        icon={<RiCodeSSlashLine />}
        badge={
          spec?.info?.version || spec?.openapi ? (
            <>
              {spec?.info?.version ? (
                <Badge
                  variant="secondary"
                  className="rounded-none font-mono text-[11px] shadow-none"
                >
                  v{spec.info.version}
                </Badge>
              ) : null}
              {spec?.openapi ? (
                <Badge
                  variant="outline"
                  className="rounded-none border-border font-mono text-[11px] shadow-none"
                >
                  OpenAPI {spec.openapi}
                </Badge>
              ) : null}
            </>
          ) : undefined
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            render={
              <a href={`${coreApiUrl}/api`} target="_blank" rel="noreferrer" />
            }
            className="rounded-none border-border bg-card font-mono text-xs shadow-none"
          >
            <RiExternalLinkLine className="size-3.5" />
            Open Standalone Swagger
          </Button>
        }
        meta={[
          { label: "Core API", value: coreApiUrl, mono: true },
          ...(spec
            ? [
                { label: "Endpoints", value: String(endpointCount), mono: true },
                { label: "Tags", value: String(tags.size), mono: true },
              ]
            : []),
        ]}
        commandBar={
          <>
            <Button
              variant="outline"
              size="xs"
              render={<Link href="/api-keys" />}
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiKey2Line className="size-3.5" />
              API Keys
            </Button>
            <Button
              variant="outline"
              size="xs"
              render={<Link href="/webhooks" />}
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiRadarLine className="size-3.5" />
              Webhooks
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

      <div className="[&>div>div:first-child]:hidden">
        <ApiExplorerView spec={spec} coreApiUrl={coreApiUrl} />
      </div>
    </div>
  )
}
