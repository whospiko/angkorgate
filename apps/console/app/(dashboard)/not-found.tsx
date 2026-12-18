import { Suspense } from "react"
import { NotFoundExperience } from "@/features/auth"
import { getBranding } from "@/features/system"

export const dynamic = "force-dynamic"

export default async function DashboardNotFound() {
  const branding = await getBranding().catch(() => null)

  return (
    <Suspense
      fallback={
        <div className="flex min-h-[50vh] flex-1 items-center justify-center font-mono text-xs text-muted-foreground">
          Loading...
        </div>
      }
    >
      <NotFoundExperience branding={branding} embedded />
    </Suspense>
  )
}
