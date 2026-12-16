import Link from "next/link"
import { EntraPageHeader } from "@/components/entra-page-header"
import { Button } from "@/components/ui/button"
import {
  RiGlobalLine,
  RiGroupLine,
  RiShieldUserLine,
} from "@remixicon/react"
import {
  getUsers,
  UsersTable,
  CreateUserDialog,
  InviteUserDialog,
} from "@/features/users"
import { getApps } from "@/features/apps"

export const metadata = {
  title: "All Users | AngkorGate",
}

export default async function UsersPage() {
  const [usersData, apps] = await Promise.all([getUsers(), getApps()])
  const activeCount = usersData.items.filter((u) => u.isActive).length

  return (
    <div className="flex flex-1 flex-col gap-6">
      <EntraPageHeader
        title="All users"
        subtitle="Manage directory identities, account activation, credentials, and role assignments."
        icon={<RiGroupLine />}
        meta={[
          {
            label: "Total Users",
            value: String(usersData.total ?? usersData.items.length),
            mono: true,
          },
          {
            label: "Active (loaded)",
            value: String(activeCount),
            mono: true,
          },
        ]}
        actions={
          <>
            <InviteUserDialog apps={apps} />
            <CreateUserDialog apps={apps} />
          </>
        }
        commandBar={
          <>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 rounded-none text-xs"
              render={<Link href="/rbac" />}
            >
              <RiShieldUserLine className="mr-1.5 size-3.5" />
              Roles &amp; admins
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 rounded-none text-xs"
              render={<Link href="/oauth-providers" />}
            >
              <RiGlobalLine className="mr-1.5 size-3.5" />
              OAuth providers
            </Button>
          </>
        }
      />

      <UsersTable users={usersData.items} />
    </div>
  )
}
