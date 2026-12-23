import {
  getUsers,
  UsersDirectoryView,
} from "@/features/users"
import { getActiveAppCookie, getApps, resolveEffectiveAppScope } from "@/features/apps"
import { getRoles } from "@/features/rbac"

export const metadata = {
  title: "All Users | AngkorGate",
}

interface UsersPageProps {
  searchParams?: Promise<{
    app?: string
  }>
}

export default async function UsersPage({ searchParams }: UsersPageProps) {
  const resolvedParams = searchParams ? await searchParams : undefined
  const cookieApp = await getActiveAppCookie()
  const initialAppFilter = resolveEffectiveAppScope(resolvedParams?.app, cookieApp)

  const [usersData, apps, roles] = await Promise.all([
    getUsers({ page: 1, limit: 100 }),
    getApps(),
    getRoles(),
  ])

  return (
    <UsersDirectoryView
      key={initialAppFilter}
      users={usersData.items}
      totalUsers={usersData.total ?? usersData.items.length}
      apps={apps}
      roles={roles}
      initialAppFilter={initialAppFilter}
    />
  )
}
