import { Suspense } from "react"
import { requirePlatformAdmin } from "@/features/auth"
import { getPublicOAuthConfig } from "@/features/oauth-providers"
import {
  getBranding,
  getPublicAuthMethods,
  LoginCustomizerStudio,
} from "@/features/system"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "Login Page Customizer | AngkorGate",
  description:
    "Visually customize AngkorGate login page blocks, layout, styling, and copy with drag-and-drop.",
}

export default async function LoginCustomizerPage() {
  await requirePlatformAdmin()
  const [branding, oauthConfig, authMethods] = await Promise.all([
    getBranding(),
    getPublicOAuthConfig().catch(() => ({
      providers: [],
      callbackBaseUrl: null,
      webUrl: null,
    })),
    getPublicAuthMethods(),
  ])

  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center font-mono text-xs text-muted-foreground">
          Loading Login Customizer Studio...
        </div>
      }
    >
      <LoginCustomizerStudio
        initialBranding={branding}
        oauthProviders={oauthConfig.providers}
        oauthBaseUrl={oauthConfig.callbackBaseUrl}
        oauthWebUrl={oauthConfig.webUrl}
        authMethods={authMethods}
      />
    </Suspense>
  )
}
