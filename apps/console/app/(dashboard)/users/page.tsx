import {
  getUsers,
  UsersDirectoryView,
} from "@/features/users"
import { getApps } from "@/features/apps"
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
  const initialAppFilter = resolvedParams?.app?.trim() || "all"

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
