import { redirect } from "next/navigation"
import { cookies } from "next/headers"
import { getCurrentUser } from "@/features/auth"
import {
  getSetupStatus,
  getBranding,
  BrandingProvider,
  GlobalAppearanceAdminFlag,
} from "@/features/system"

export const dynamic = "force-dynamic"

export default async function AccountLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const status = await getSetupStatus()
  if (!status.isInitialized) {
    redirect("/setup")
  }

  const cookieStore = await cookies()
  const token = cookieStore.get("angkorgate_token")?.value

  if (!token) {
    redirect("/auth/sso?redirect=/account")
  }

  const [branding, currentUser] = await Promise.all([
    getBranding(),
    getCurrentUser().catch(() => null),
  ])
  if (!currentUser) {
    redirect("/login")
  }
  const isPlatformAdmin = Boolean(
    currentUser.roles?.some((r) => {
      const upper = r.toUpperCase()
      return upper === "SUPER_ADMIN" || upper === "ADMIN"
    })
  )

  return (
    <BrandingProvider initialBranding={branding}>
      <GlobalAppearanceAdminFlag enabled={isPlatformAdmin} />
      {children}
    </BrandingProvider>
  )
}
