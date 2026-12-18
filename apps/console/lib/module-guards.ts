import { redirect } from "next/navigation"
import { getCurrentUser, getCurrentUserPermissions } from "@/features/auth"
import { getBranding } from "@/features/system"
import {
  isGroupAllowedForRoles,
  type SidebarGroupKey,
} from "@/lib/sidebar-visibility"

/**
 * Server-side guard for ERP & HR console routes.
 * Redirects to /dashboard if ERP & HR modules are disabled,
 * or to /forbidden if the user lacks required permissions or section role access.
 */
export async function requireErpHrAccess(options: {
  allowedSections: SidebarGroupKey[]
  requiredPermission?: string
}): Promise<void> {
  const [branding, currentUser, userPermissions] = await Promise.all([
    getBranding(),
    getCurrentUser(),
    getCurrentUserPermissions(),
  ])

  if (!currentUser) {
    redirect("/login?unauthorized=1")
  }

  if (branding.enableErpHrModules === false) {
    redirect("/dashboard")
  }

  if (
    options.requiredPermission &&
    !userPermissions.includes(options.requiredPermission)
  ) {
    redirect("/forbidden")
  }

  const userRoles = currentUser.roles || []
  const hasSectionAccess = options.allowedSections.some((section) =>
    isGroupAllowedForRoles(section, userRoles, branding.sidebarGroupRoles)
  )

  if (!hasSectionAccess) {
    redirect("/forbidden")
  }
}
