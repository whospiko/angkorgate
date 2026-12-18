import Link from "next/link"
import { notFound } from "next/navigation"
import { EntraPageHeader } from "@/components/entra-page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { RiArrowLeftLine, RiUserSettingsLine } from "@remixicon/react"
import {
  getUserById,
  getUserAppsAction,
  getUserLinkedAccount,
  getAdminUserOAuthAccounts,
  getAdminUserSessions,
  UserDetailTabsView,
} from "@/features/users"
import { getApps } from "@/features/apps"
import { getRoles, getPermissions } from "@/features/rbac"

export const metadata = {
  title: "User Details | AngkorGate",
}

interface UserDetailPageProps {
  params: Promise<{
    id: string
  }>
  searchParams?: Promise<{
    tab?: "information" | "assign" | "apps" | "security"
  }>
}

export default async function UserDetailPage({
  params,
  searchParams,
}: UserDetailPageProps) {
  const { id } = await params
  const resolvedSearchParams = searchParams ? await searchParams : undefined
  const defaultTab =
    resolvedSearchParams?.tab === "assign"
      ? "assign"
      : resolvedSearchParams?.tab === "apps"
      ? "apps"
      : resolvedSearchParams?.tab === "security"
      ? "security"
      : "information"

  const [
    user,
    allRoles,
    allPermissions,
    allApps,
    userAppsRes,
    linkedAccount,
    oauthAccounts,
    sessions,
  ] = await Promise.all([
    getUserById(id),
    getRoles(),
    getPermissions(),
    getApps(),
    getUserAppsAction(id),
    getUserLinkedAccount(id),
    getAdminUserOAuthAccounts(id),
    getAdminUserSessions(id),
  ])

  if (!user) {
    notFound()
  }

  const displayName =
    user.email ||
    user.phone ||
    (linkedAccount.type !== "none" ? linkedAccount.data.fullName : undefined) ||
    user.fullName ||
    "User Account"

  return (
    <div className="flex flex-1 flex-col gap-6">
      <EntraPageHeader
        title={displayName}
        subtitle="Inspect directory profile, assigned roles, linked external providers, and active sessions."
        icon={<RiUserSettingsLine />}
        badge={
          <Badge
            variant={user.isActive ? "outline" : "secondary"}
            className="rounded-none gap-1.5 font-mono text-xs"
          >
            <span
              className={`inline-block size-1.5 rounded-none ${
                user.isActive ? "bg-emerald-500" : "bg-muted-foreground"
              }`}
            />
            {user.isActive ? "Active" : "Deactivated"}
          </Badge>
        }
        meta={[
          { label: "User ID", value: user.id, mono: true },
          { label: "Sessions", value: String(sessions.length), mono: true },
          {
            label: "External Providers",
            value: String(oauthAccounts.length),
            mono: true,
          },
        ]}
        actions={
          <Button
            variant="outline"
            size="sm"
            className="rounded-none"
            render={<Link href="/users" />}
          >
            <RiArrowLeftLine className="mr-1.5 size-4" />
            All users
          </Button>
        }
      />

      <UserDetailTabsView
        user={user}
        allRoles={allRoles}
        allPermissions={allPermissions}
        allApps={allApps}
        initialUserApps={userAppsRes.success ? userAppsRes.data : []}
        linkedAccount={linkedAccount}
        oauthAccounts={oauthAccounts}
        sessions={sessions}
        defaultTab={defaultTab}
      />
    </div>
  )
}
