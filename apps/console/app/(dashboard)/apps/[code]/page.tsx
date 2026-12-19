import Link from "next/link"
import { notFound } from "next/navigation"
import { EntraPageHeader } from "@/components/entra-page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  RiApps2Line,
  RiArrowLeftLine,
  RiContactsBook2Line,
  RiGlobalLine,
  RiGroupLine,
  RiShieldKeyholeLine,
  RiShieldUserLine,
} from "@remixicon/react"
import {
  ClientDetailView,
  getAppByCode,
  getAppUsersAction,
} from "@/features/apps"
import { resolveClientDetailTab } from "@/features/apps/lib/client-detail.helpers"
import { getRoles } from "@/features/rbac"
import { getScopes } from "@/features/scopes"

export const metadata = {
  title: "App Details | AngkorGate",
}

interface AppDetailPageProps {
  params: Promise<{
    code: string
  }>
  searchParams?: Promise<{
    tab?: string
  }>
}

export default async function AppDetailPage({
  params,
  searchParams,
}: AppDetailPageProps) {
  const { code } = await params
  const decodedCode = decodeURIComponent(code)
  const resolvedSearchParams = searchParams ? await searchParams : undefined
  const defaultTab = resolveClientDetailTab(resolvedSearchParams?.tab)

  const [app, scopes, appUsersRes, roles] = await Promise.all([
    getAppByCode(decodedCode),
    getScopes(),
    getAppUsersAction(decodedCode),
    getRoles().catch(() => []),
  ])

  if (!app) {
    notFound()
  }

  const redirectCount = (app.validRedirectUris || app.allowedRedirectUrls || []).length
  const scopeCount = app.allowedScopes?.length ?? 0
  const assignedUserCount = appUsersRes.success && appUsersRes.data ? appUsersRes.data.users.length : 0

  return (
    <div className="flex flex-1 flex-col gap-6">
      <EntraPageHeader
        title={app.name}
        subtitle={app.description || "OIDC Client Configuration & Security Policy"}
        icon={<RiApps2Line />}
        badge={
          <div className="flex flex-wrap items-center gap-1.5">
            {app.isPublicClient ? (
              <Badge variant="secondary" className="rounded-none gap-1 font-mono text-xs">
                <RiGlobalLine className="size-3.5 text-emerald-500" />
                Public SPA
              </Badge>
            ) : (
              <Badge variant="outline" className="rounded-none gap-1 font-mono text-xs">
                <RiShieldKeyholeLine className="size-3.5 text-primary" />
                Confidential
              </Badge>
            )}
            {app.requireAppAssignment && (
              <Badge
                variant="outline"
                className="rounded-none border-amber-500/40 bg-amber-500/10 font-mono text-xs text-amber-600 dark:text-amber-400"
              >
                Assigned Only
              </Badge>
            )}
            <Badge
              variant="outline"
              className={
                app.registrationEnabled
                  ? "rounded-none border-emerald-500/40 bg-emerald-500/10 font-mono text-xs text-emerald-700 dark:text-emerald-300"
                  : "rounded-none font-mono text-xs text-muted-foreground"
              }
            >
              {app.registrationEnabled ? "Sign-Up Open" : "Sign-Up Closed"}
            </Badge>
          </div>
        }
        meta={[
          { label: "Client ID", value: app.appCode, mono: true },
          { label: "Scopes", value: String(scopeCount), mono: true },
          { label: "Assigned Users", value: String(assignedUserCount), mono: true },
          { label: "Redirect URIs", value: String(redirectCount), mono: true },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="rounded-none font-mono text-xs"
              render={<Link href={`/users?app=${encodeURIComponent(app.appCode)}`} />}
            >
              <RiGroupLine className="mr-1.5 size-3.5" />
              Users
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="rounded-none font-mono text-xs"
              render={<Link href={`/rbac?app=${encodeURIComponent(app.appCode)}`} />}
            >
              <RiShieldUserLine className="mr-1.5 size-3.5" />
              Roles
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="rounded-none font-mono text-xs"
              render={<Link href={`/employees?app=${encodeURIComponent(app.appCode)}`} />}
            >
              <RiContactsBook2Line className="mr-1.5 size-3.5" />
              Staff &amp; HR
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="rounded-none"
              render={<Link href="/apps" />}
            >
              <RiArrowLeftLine className="mr-1.5 size-4" />
              All apps
            </Button>
          </div>
        }
      />

      <ClientDetailView
        key={`${app.appCode}:${app.updatedAt ?? ""}`}
        app={app}
        availableScopes={scopes}
        availableRoles={roles}
        initialAssignedUsers={appUsersRes.success && appUsersRes.data ? appUsersRes.data.users : []}
        initialUsersError={appUsersRes.success ? null : (appUsersRes.message ?? null)}
        defaultTab={defaultTab}
      />
    </div>
  )
}
