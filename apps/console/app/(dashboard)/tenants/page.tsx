import { EntraPageHeader } from "@/components/entra-page-header"
import { getCurrentUser } from "@/features/auth"
import { getTenants, TenantsManager } from "@/features/tenants"
import { RiBuilding2Line } from "@remixicon/react"

export const metadata = {
  title: "Workspaces & Tenants | AngkorGate",
}

export default async function TenantsPage() {
  const [tenants, currentUser] = await Promise.all([getTenants(), getCurrentUser()])

  return (
    <div className="flex flex-1 flex-col gap-6">
      <EntraPageHeader
        title="Workspaces & tenants"
        subtitle="Isolate applications, users, roles, API keys, webhooks, and workforce records across independent workspaces."
        icon={<RiBuilding2Line />}
        meta={[
          { label: "Workspaces", value: String(tenants.length), mono: true },
        ]}
      />

      <TenantsManager tenants={tenants} currentUserId={currentUser?.id} />
    </div>
  )
}
