import { redirect } from "next/navigation"
import { EntraPageHeader } from "@/components/entra-page-header"
import { RiCodeBoxLine } from "@remixicon/react"
import { getCurrentUser } from "@/features/auth"
import {
  DeveloperRequestsAdminView,
  listDeveloperRequestsAction,
} from "@/features/developer-requests"

export const metadata = {
  title: "Developer Requests | AngkorGate",
}

export default async function DeveloperRequestsPage() {
  const currentUser = await getCurrentUser()
  const isPlatformAdmin = (currentUser?.roles ?? []).some((r) =>
    ["SUPER_ADMIN", "ADMIN"].includes(r.toUpperCase())
  )
  if (!isPlatformAdmin) {
    redirect("/dashboard")
  }

  const items = await listDeveloperRequestsAction()

  return (
    <div className="flex flex-1 flex-col gap-5">
      <EntraPageHeader
        title="Developer Account Requests"
        subtitle="Review user requests for DEVELOPER role access, approve or decline with instant bell notifications."
        icon={<RiCodeBoxLine />}
      />
      <DeveloperRequestsAdminView initialItems={items} />
    </div>
  )
}
