import { getActiveAppCookie, getApps, resolveEffectiveAppScope } from "@/features/apps"
import { getPermissions, getRoles, RbacTabsView } from "@/features/rbac"
import { getUsers } from "@/features/users"

export const metadata = {
  title: "Roles & Permissions | AngkorGate",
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
  const cookieApp = await getActiveAppCookie()
  const initialAppFilter = resolveEffectiveAppScope(resolvedParams?.app, cookieApp)

  const [roles, permissions, usersData, apps] = await Promise.all([
    getRoles(),
    getPermissions(),
    getUsers({ page: 1, limit: 100 }),
    getApps(),
  ])

  return (
    <RbacTabsView
      key={`${defaultTab}:${initialAppFilter}`}
      roles={roles}
      permissions={permissions}
      users={usersData.items}
      totalUsers={usersData.total ?? usersData.items.length}
      apps={apps}
      defaultTab={defaultTab}
      initialAppFilter={initialAppFilter}
    />
  )
}
