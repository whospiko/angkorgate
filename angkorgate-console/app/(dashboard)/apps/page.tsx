import Link from "next/link"
import { EntraPageHeader } from "@/components/entra-page-header"
import { Button } from "@/components/ui/button"
import {
  RiApps2Line,
  RiKey2Line,
  RiShieldKeyholeLine,
} from "@remixicon/react"
import { getApps, AppsTable, CreateClientWizard } from "@/features/apps"
import { getScopes } from "@/features/scopes"

export const metadata = {
  title: "App Registrations | AngkorGate",
}

export default async function AppsPage() {
  const [apps, scopes] = await Promise.all([getApps(), getScopes()])

  return (
    <div className="flex flex-1 flex-col gap-6">
      <EntraPageHeader
        title="App registrations"
        subtitle="Manage OpenID Connect & OAuth 2.0 client registrations, credentials, and granted scopes."
        icon={<RiApps2Line />}
        meta={[
          { label: "Registrations", value: String(apps.length), mono: true },
          { label: "Scopes", value: String(scopes.length), mono: true },
        ]}
        actions={<CreateClientWizard availableScopes={scopes} />}
        commandBar={
          <>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 rounded-none text-xs"
              render={<Link href="/oidc/discovery" />}
            >
              <RiShieldKeyholeLine className="mr-1.5 size-3.5" />
              OIDC Discovery
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 rounded-none text-xs"
              render={<Link href="/api-keys" />}
            >
              <RiKey2Line className="mr-1.5 size-3.5" />
              API Keys
            </Button>
          </>
        }
      />

      <AppsTable apps={apps} availableScopes={scopes} />
    </div>
  )
}
