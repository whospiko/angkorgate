import Link from "next/link"
import { Metadata } from "next"
import { EntraPageHeader } from "@/components/entra-page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { RiArrowLeftLine, RiShieldKeyholeLine } from "@remixicon/react"
import {
  getOidcDiscovery,
  getOidcJwks,
  OidcDiscoveryInspector,
} from "@/features/oidc"
import { getPublicCoreUrl } from "@/lib/env"

export const metadata: Metadata = {
  title: "OpenID Discovery - AngkorGate",
  description:
    "Inspect published OpenID Connect discovery metadata and JWKS signing keys.",
}

export const dynamic = "force-dynamic"

export default async function OidcDiscoveryPage() {
  const [discovery, jwks] = await Promise.all([
    getOidcDiscovery(),
    getOidcJwks(),
  ])

  return (
    <div className="flex flex-1 flex-col gap-6">
      <EntraPageHeader
        title="OIDC discovery & JWKS"
        subtitle="Inspect published OpenID Connect discovery metadata, endpoints, and cryptographic signing keys."
        icon={<RiShieldKeyholeLine />}
        badge={
          <Badge
            variant={discovery ? "outline" : "destructive"}
            className="rounded-none gap-1.5 font-mono text-xs"
          >
            <span
              className={`inline-block size-1.5 rounded-none ${
                discovery ? "bg-emerald-500" : "bg-destructive"
              }`}
            />
            {discovery ? "Active" : "Unavailable"}
          </Badge>
        }
        meta={[
          {
            label: "Issuer",
            value: discovery?.issuer || "Unavailable",
            mono: true,
          },
          {
            label: "Signing Keys",
            value: String(jwks?.keys?.length ?? 0),
            mono: true,
          },
        ]}
        actions={
          <Button
            variant="outline"
            size="sm"
            className="rounded-none"
            render={<Link href="/oidc" />}
          >
            <RiArrowLeftLine className="mr-1.5 size-4" />
            OIDC provider
          </Button>
        }
      />

      <OidcDiscoveryInspector
        discovery={discovery}
        jwks={jwks}
        coreApiUrl={getPublicCoreUrl()}
      />
    </div>
  )
}
