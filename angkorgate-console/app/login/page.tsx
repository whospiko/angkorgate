import { Suspense } from "react"
import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { getCurrentUser, LoginForm } from "@/features/auth"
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
  searchParams?: Promise<{ interaction?: string }>
}) {
  const status = await getSetupStatus()

  if (!status.isInitialized) {
    redirect("/setup")
  }

  const resolvedParams = searchParams ? await searchParams : {}
  const interactionUid = resolvedParams?.interaction

  const [branding, oauthConfig, authMethods] = await Promise.all([
    getBranding(),
    getPublicOAuthConfig(),
    getPublicAuthMethods(),
  ])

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
    <div className="flex min-h-svh flex-col items-center justify-center gap-6 bg-background p-6 md:p-10">
      <div className="w-full max-w-sm">
        <Suspense
          fallback={
            <div className="text-center font-mono text-xs text-muted-foreground">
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
          />
        </Suspense>
      </div>
    </div>
  )
}
