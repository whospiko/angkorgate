import Link from "next/link"
import { EntraPageHeader } from "@/components/entra-page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { RiGlobalLine, RiShieldKeyholeLine } from "@remixicon/react"
import { requirePlatformAdmin } from "@/features/auth"
import {
  getOAuthProviders,
  getOAuthSettings,
  OAuthSettingsCard,
  OAuthProvidersTable,
  CreateOAuthProviderDialog,
} from "@/features/oauth-providers"

export const metadata = {
  title: "External Identity Providers | AngkorGate",
}

export default async function OAuthProvidersPage() {
  await requirePlatformAdmin()
  const [providers, settings] = await Promise.all([
    getOAuthProviders(),
    getOAuthSettings(),
  ])

  const activeCount = providers.filter((p) => p.isActive).length

  return (
    <div className="flex flex-1 flex-col gap-6">
      <EntraPageHeader
        title="External identity providers"
        subtitle="Configure and toggle federated social identity providers (Google, GitHub, Discord, Microsoft Entra ID, Telegram)."
        icon={<RiGlobalLine />}
        badge={
          <Badge
            variant={settings.oauthEnabled ? "outline" : "secondary"}
            className="rounded-none gap-1.5 font-mono text-xs"
          >
            <span
              className={`inline-block size-1.5 rounded-none ${
                settings.oauthEnabled ? "bg-emerald-500" : "bg-muted-foreground"
              }`}
            />
            {settings.oauthEnabled ? "Federation Enabled" : "Federation Paused"}
          </Badge>
        }
        meta={[
          { label: "Providers", value: String(providers.length), mono: true },
          { label: "Active", value: String(activeCount), mono: true },
        ]}
        actions={
          <CreateOAuthProviderDialog callbackBaseUrl={settings.callbackBaseUrl} />
        }
        commandBar={
          <Button
            variant="ghost"
            size="sm"
            className="h-7 rounded-none text-xs"
            render={<Link href="/oidc" />}
          >
            <RiShieldKeyholeLine className="mr-1.5 size-3.5" />
            OIDC Provider
          </Button>
        }
      />

      <OAuthSettingsCard initialSettings={settings} />

      <OAuthProvidersTable
        providers={providers}
        callbackBaseUrl={settings.callbackBaseUrl}
      />
    </div>
  )
}
