import Link from "next/link"
import {
  RiInboxLine,
  RiLayoutLine,
  RiPaletteLine,
  RiSettings3Line,
  RiSparklingLine,
} from "@remixicon/react"
import { EntraPageHeader } from "@/components/entra-page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { requirePlatformAdmin } from "@/features/auth"
import { getBranding, ContentManagementForm } from "@/features/system"
import { resolveContentSection } from "@/features/system/components/content-management/content-management.helpers"
import { getRoles } from "@/features/rbac"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "Content Management & Branding | AngkorGate",
  description:
    "Configure application logo, name, organization, appearance, and dashboard access roles",
}

interface ContentManagementPageProps {
  searchParams?: Promise<{
    section?: string
  }>
}

export default async function ContentManagementPage({
  searchParams,
}: ContentManagementPageProps) {
  await requirePlatformAdmin()
  const resolvedSearchParams = searchParams ? await searchParams : undefined
  const defaultSection = resolveContentSection(resolvedSearchParams?.section)

  const [branding, roles] = await Promise.all([getBranding(), getRoles()])

  return (
    <div className="flex flex-1 flex-col gap-6">
      <EntraPageHeader
        title="Company Branding & Login"
        subtitle="Configure application identity, logos, login template, and dashboard access roles."
        icon={<RiPaletteLine />}
        badge={
          <Badge
            variant="outline"
            className="rounded-none border-border font-mono text-[11px] gap-1.5 shadow-none"
          >
            <RiSparklingLine className="size-3 text-primary" />
            Live Dynamic Theming
          </Badge>
        }
        actions={
          <Button
            variant="outline"
            size="sm"
            render={<Link href="/settings/content/customizer" />}
            className="rounded-none border-border bg-card font-mono text-xs shadow-none"
          >
            <RiLayoutLine className="size-3.5" />
            Login Customizer Studio
          </Button>
        }
        meta={[
          { label: "App Name", value: branding.appName || "AngkorGate" },
          {
            label: "Login Template",
            value: branding.loginTemplate || "minimal",
            mono: true,
          },
          { label: "Roles", value: String(roles.length), mono: true },
        ]}
        commandBar={
          <>
            <Button
              variant="outline"
              size="xs"
              render={<Link href="/settings/content/customizer" />}
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiLayoutLine className="size-3.5" />
              Visual Customizer
            </Button>
            <Button
              variant="outline"
              size="xs"
              render={<Link href="/settings/environment" />}
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiSettings3Line className="size-3.5" />
              Environment &amp; Providers
            </Button>
            <Button
              variant="outline"
              size="xs"
              render={<Link href="/settings/dev-inbox" />}
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiInboxLine className="size-3.5" />
              Dev Outbox
            </Button>
          </>
        }
      />

      <ContentManagementForm
        initialBranding={branding}
        allRoles={roles}
        defaultSection={defaultSection}
      />
    </div>
  )
}
