import { redirect } from "next/navigation"
import {
  getMyLinkedOAuthAccountsAction,
  getMyMfaStatusAction,
  getMyProfile,
  getMySessionsAction,
  getMyWorkspaceAction,
  getPendingEmailChangeAction,
} from "@/features/account"
import { getSignedInAccounts } from "@/features/auth/server/account-vault-server"
import { getBranding } from "@/features/system"
import { AccountPortalShell } from "@/features/account/components/account-portal-shell"
import { getConsolePortalHref, getSigninPortalHref } from "@/lib/env"

export const dynamic = "force-dynamic"

export default async function AccountPage() {
  const [
    profile,
    workspace,
    branding,
    mfaStatus,
    linkedOAuth,
    pendingEmail,
    sessions,
    signedInAccounts,
  ] = await Promise.all([
    getMyProfile(),
    getMyWorkspaceAction(),
    getBranding(),
    getMyMfaStatusAction(),
    getMyLinkedOAuthAccountsAction(),
    getPendingEmailChangeAction(),
    getMySessionsAction(),
    getSignedInAccounts(),
  ])

  if (!profile) {
    redirect(getSigninPortalHref("/auth/sso?redirect=/account"))
  }
  const allowedRoles =
    branding?.allowedDashboardRoles && branding.allowedDashboardRoles.length > 0
      ? branding.allowedDashboardRoles
      : ["ADMIN"]

  const userRoles = profile.roles || []
  const canAccessDashboard = userRoles.some((r) =>
    allowedRoles.some((allowed) => allowed.toUpperCase() === r.toUpperCase())
  )

  return (
    <AccountPortalShell
      initialProfile={profile}
      initialWorkspace={workspace}
      initialMfaStatus={mfaStatus}
      initialLinkedOAuth={linkedOAuth}
      initialPendingEmail={pendingEmail}
      initialSessionsCount={sessions.length}
      appName={branding?.appName || "AngkorGate"}
      logoUrl={branding?.logoUrl ?? undefined}
      sidebarLogoSize={branding?.sidebarLogoSize ?? null}
      canAccessDashboard={canAccessDashboard}
      consolePortalHref={getConsolePortalHref("/dashboard")}
      signinPortalHref={getSigninPortalHref("/login")}
      signedInAccounts={signedInAccounts}
    />
  )
}
