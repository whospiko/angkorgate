import { Suspense } from "react"
import { redirect } from "next/navigation"
import { RegisterForm } from "@/features/auth"
import { getPublicOAuthConfig } from "@/features/oauth-providers"
import {
  getBranding,
  getPublicAuthMethods,
  getSetupStatus,
} from "@/features/system"

export const dynamic = "force-dynamic"

export default async function RegisterPage({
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

  const [branding, authMethods] = await Promise.all([
    getBranding(),
    getPublicAuthMethods(appParam, interactionUid),
  ])

  const oauthConfig = await getPublicOAuthConfig(
    appParam || authMethods.app?.appCode
  )

  return (
    <Suspense
      fallback={
        <div className="flex min-h-svh items-center justify-center bg-background font-mono text-xs text-muted-foreground">
          Loading registration...
        </div>
      }
    >
      <RegisterForm
        branding={branding}
        authMethods={authMethods}
        oauthProviders={oauthConfig.providers}
        oauthBaseUrl={oauthConfig.callbackBaseUrl}
        oauthWebUrl={oauthConfig.webUrl}
      />
    </Suspense>
  )
}
