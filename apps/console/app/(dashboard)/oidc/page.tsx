import Link from "next/link"
import { EntraPageHeader } from "@/components/entra-page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  RiArrowRightLine,
  RiApps2Line,
  RiShieldCheckLine,
} from "@remixicon/react"
import {
  getOidcDiscovery,
  getOidcJwks,
  getOidcSettings,
  OidcDiscoveryCard,
  OidcSettingsCard,
} from "@/features/oidc"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "OpenID Connect Provider | AngkorGate",
}

export default async function OidcPage() {
  const [discovery, jwks, settings] = await Promise.all([
    getOidcDiscovery(),
    getOidcJwks(),
    getOidcSettings(),
  ])

  return (
    <div className="flex flex-1 flex-col gap-6">
      <EntraPageHeader
        title="OpenID Connect provider"
        subtitle="Discovery configuration metadata, token endpoints, and published cryptographic keys (JWKS)."
        icon={<RiShieldCheckLine />}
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
            {discovery ? "Metadata Active" : "Metadata Unavailable"}
          </Badge>
        }
        meta={[
          { label: "Issuer", value: settings.issuer, mono: true },
          {
            label: "JWKS Keys",
            value: String(jwks?.keys?.length ?? 0),
            mono: true,
          },
        ]}
        actions={
          <Button
            variant="outline"
            size="sm"
            className="rounded-none"
            render={<Link href="/oidc/discovery" />}
          >
            Discovery inspector
            <RiArrowRightLine className="ml-1.5 size-4" />
          </Button>
        }
        commandBar={
          <Button
            variant="ghost"
            size="sm"
            className="h-7 rounded-none text-xs"
            render={<Link href="/apps" />}
          >
            <RiApps2Line className="mr-1.5 size-3.5" />
            App registrations
          </Button>
        }
      />

      <OidcSettingsCard initialSettings={settings} />

      <OidcDiscoveryCard discovery={discovery} jwks={jwks} />
    </div>
  )
}
