import { getRoles, getPermissions, RbacTabsView } from "@/features/rbac"
import { getUsers } from "@/features/users"

export const metadata = {
  title: "Roles & Permissions | AngkorGate",
}

interface RbacPageProps {
  searchParams?: Promise<{
    tab?: "roles" | "permissions"
  }>
}

export default async function RbacPage({ searchParams }: RbacPageProps) {
  const resolvedParams = searchParams ? await searchParams : undefined
  const defaultTab = resolvedParams?.tab === "permissions" ? "permissions" : "roles"

  const [roles, permissions, usersData] = await Promise.all([
    getRoles(),
    getPermissions(),
    getUsers({ page: 1, limit: 100 }),
  ])

  return (
    <RbacTabsView
      roles={roles}
      permissions={permissions}
      users={usersData.items}
      defaultTab={defaultTab}
    />
  )
}
