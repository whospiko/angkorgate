import { Suspense } from "react"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { getCurrentUser, LoginForm } from "@/features/auth"
import { getSignedInAccounts } from "@/features/auth/server/account-vault-server"
import { getPublicOAuthConfig } from "@/features/oauth-providers"
import {
  getSetupStatus,
  getBranding,
  getPublicAuthMethods,
} from "@/features/system"

export const dynamic = "force-dynamic"

export default async function LoginPage({
  searchParams,
}: {
  searchParams?: Promise<{ interaction?: string; app?: string }>
}) {
  const status = await getSetupStatus()

  if (!status.isInitialized) {
    redirect("/setup")
  }

  const resolvedParams = searchParams ? await searchParams : {}
  const interactionUid = resolvedParams?.interaction
  const appParam = resolvedParams?.app

  const [branding, authMethods, signedInAccounts] = await Promise.all([
    getBranding(),
    getPublicAuthMethods(appParam, interactionUid),
    getSignedInAccounts(),
  ])

  const oauthConfig = await getPublicOAuthConfig(
    appParam || authMethods.app?.appCode
  )

  let existingOidcSession: {
    email: string | null
    roles: string[]
    accessToken: string
  } | null = null

  if (interactionUid) {
    const cookieStore = await cookies()
    const token = cookieStore.get("angkorgate_token")?.value
    if (token) {
      const currentUser = await getCurrentUser()
      if (currentUser) {
        existingOidcSession = {
          email: currentUser.email,
          roles: currentUser.roles || [],
          accessToken: token,
        }
      }
    }
  }

  return (
    <Suspense
      fallback={
        <div className="flex min-h-svh items-center justify-center bg-background font-mono text-xs text-muted-foreground">
          Loading authentication...
        </div>
      }
    >
      <LoginForm
        branding={branding}
        oauthProviders={oauthConfig.providers}
        oauthBaseUrl={oauthConfig.callbackBaseUrl}
        oauthWebUrl={oauthConfig.webUrl}
        authMethods={authMethods}
        existingOidcSession={existingOidcSession}
        signedInAccounts={signedInAccounts}
      />
    </Suspense>
  )
}
