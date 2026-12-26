import { redirect } from "next/navigation"
import { AppSidebar } from "@/components/app-sidebar"
import { PortalProvider } from "@/components/portal-context"
import { SiteBreadcrumbBar, SiteHeader } from "@/components/site-header"
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar"
import { AppContextProvider, getActiveAppCookie, getApps } from "@/features/apps"
import { getCurrentUser, getCurrentUserPermissions } from "@/features/auth"
import { getSignedInAccounts } from "@/features/auth/server/account-vault-server"
import { getLeaveRequests } from "@/features/employees"
import { getPendingDeveloperRequestsCountAction } from "@/features/developer-requests"
import {
  getActiveTenantCookie,
  getTenants,
  TenantProvider,
} from "@/features/tenants"
import type { ConnectedAppItem } from "@/lib/portals"
import {
  getSetupStatus,
  getBranding,
  getMaintenanceModeAction,
  BrandingProvider,
  GlobalAppearanceAdminFlag,
} from "@/features/system"
import {
  getConsolePortalHref,
  getProfilePortalHref,
  getSigninPortalHref,
} from "@/lib/env"
import { CommandPalette } from "@/features/command-palette"

export const dynamic = "force-dynamic"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const status = await getSetupStatus()
  if (!status.isInitialized) {
    redirect("/setup")
  }

  const currentUser = await getCurrentUser()

  if (!currentUser) {
    redirect(getSigninPortalHref("/login?unauthorized=1"))
  }

  const [branding, maintenanceStatus, userPermissions, allApps, tenants, activeTenantId, activeAppCode, signedInAccounts] =
    await Promise.all([
      getBranding(),
      getMaintenanceModeAction(),
      getCurrentUserPermissions(),
      getApps().catch(() => []),
      getTenants(),
      getActiveTenantCookie(),
      getActiveAppCookie(),
      getSignedInAccounts(),
    ])

  const connectedApps: ConnectedAppItem[] = allApps
    .filter(
      (app) =>
        app.appCode !== "angkorgate-console" &&
        Boolean(app.homeUrl?.trim() || app.rootUrl?.trim())
    )
    .map((app) => ({
      id: app.id || app.appCode,
      appCode: app.appCode,
      name: app.name,
      description: app.description,
      launchUrl: (app.homeUrl?.trim() || app.rootUrl?.trim()) as string,
    }))

  const userRoles = currentUser.roles || []
  const isPlatformAdmin = userRoles.some((r) => {
    const upper = r.toUpperCase()
    return upper === "SUPER_ADMIN" || upper === "ADMIN"
  })

  const canReadEmployees = userPermissions.includes("employee:read")
  const [pendingLeaveRequests, pendingDeveloperRequestsCount] =
    await Promise.all([
      branding.enableErpHrModules !== false && canReadEmployees
        ? getLeaveRequests({ status: "PENDING" })
        : Promise.resolve([]),
      isPlatformAdmin
        ? getPendingDeveloperRequestsCountAction()
        : Promise.resolve(0),
    ])

  // Enforce configurable dashboard access by role (default: ADMIN, supports multi-role)
  const allowedRoles =
    branding.allowedDashboardRoles && branding.allowedDashboardRoles.length > 0
      ? branding.allowedDashboardRoles
      : ["ADMIN"]

  const hasAccess = userRoles.some((r) =>
    allowedRoles.some((allowed) => allowed.toUpperCase() === r.toUpperCase())
  )

  if (!hasAccess) {
    redirect(getProfilePortalHref("/account"))
  }

  const profilePortalHref = getProfilePortalHref("/account")
  const consolePortalHref = getConsolePortalHref("/dashboard")

  return (
    <BrandingProvider initialBranding={branding}>
      <GlobalAppearanceAdminFlag enabled={isPlatformAdmin} />
      <TenantProvider
        initialTenants={tenants}
        initialActiveTenantId={activeTenantId}
        isPlatformAdmin={isPlatformAdmin}
      >
        <AppContextProvider
          initialApps={allApps}
          initialActiveAppCode={activeAppCode}
        >
        <PortalProvider
          connectedApps={connectedApps}
          userRoles={userRoles}
          userPermissions={userPermissions}
          profilePortalHref={profilePortalHref}
          consolePortalHref={consolePortalHref}
        >
        <div className="[--header-height:calc(--spacing(12))] min-h-svh flex flex-col">
        <SidebarProvider className="flex flex-col flex-1">
          <SiteHeader />
          <div className="flex flex-1 min-w-0">
            <AppSidebar
              currentUser={currentUser}
              userPermissions={userPermissions}
              pendingLeaveCount={pendingLeaveRequests.length}
              pendingDeveloperRequestsCount={pendingDeveloperRequestsCount}
              signedInAccounts={signedInAccounts}
              signinPortalHref={getSigninPortalHref("/login")}
            />
            <SidebarInset className="flex-1 min-w-0 overflow-x-hidden flex flex-col">
              <SiteBreadcrumbBar />
              <div className="flex-1 p-6">
                {maintenanceStatus.maintenanceMode && (
                  <div className="mb-4 flex items-center justify-between rounded-none border border-amber-500/40 bg-amber-500/10 px-4 py-2 font-mono text-xs text-amber-500">
                    <span>
                      Maintenance Mode is active — public registration and OAuth/OIDC flows are paused.
                    </span>
                    {isPlatformAdmin && (
                      <span className="font-semibold">⌘K to toggle</span>
                    )}
                  </div>
                )}
                {children}
              </div>
            </SidebarInset>
          </div>
          <CommandPalette
            initialMaintenanceMode={maintenanceStatus.maintenanceMode}
            isPlatformAdmin={isPlatformAdmin}
          />
        </SidebarProvider>
        </div>
        </PortalProvider>
        </AppContextProvider>
      </TenantProvider>
    </BrandingProvider>
  )
}
