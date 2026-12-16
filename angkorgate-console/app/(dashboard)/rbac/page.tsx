import Link from "next/link"
import { EntraPageHeader } from "@/components/entra-page-header"
import { Button } from "@/components/ui/button"
import { RiGroupLine, RiShieldUserLine } from "@remixicon/react"
import { getRoles, getPermissions, RbacTabsView } from "@/features/rbac"
import { getApps } from "@/features/apps"
import { getUsers } from "@/features/users"

export const metadata = {
  title: "Roles & Administrators | AngkorGate",
}

interface RbacPageProps {
  searchParams?: Promise<{
    tab?: "roles" | "permissions"
    app?: string
  }>
}

export default async function RbacPage({ searchParams }: RbacPageProps) {
  const resolvedParams = searchParams ? await searchParams : undefined
  const defaultTab =
    resolvedParams?.tab === "permissions" ? "permissions" : "roles"
  const initialAppFilter = resolvedParams?.app?.trim() || "all"

  const [roles, permissions, usersData, apps] = await Promise.all([
    getRoles(),
    getPermissions(),
    getUsers({ page: 1, limit: 100 }),
    getApps(),
  ])

  return (
    <div className="flex flex-1 flex-col gap-6">
      <EntraPageHeader
        title="Roles & administrators"
        subtitle="Configure directory RBAC role hierarchies, permission catalogs, and user overrides."
        icon={<RiShieldUserLine />}
        meta={[
          { label: "Roles", value: String(roles.length), mono: true },
          {
            label: "Permissions",
            value: String(permissions.length),
            mono: true,
          },
          {
            label: "Directory Users",
            value: String(usersData.total ?? usersData.items.length),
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
            <RiGroupLine className="mr-1.5 size-4" />
            Manage user assignments
          </Button>
        }
      />

      <RbacTabsView
        key={`${defaultTab}:${initialAppFilter}`}
        roles={roles}
        permissions={permissions}
        users={usersData.items}
        apps={apps}
        defaultTab={defaultTab}
        initialAppFilter={initialAppFilter}
      />
    </div>
  )
}
