import { Suspense } from "react"
import { NotFoundExperience } from "@/features/auth"
import { getBranding } from "@/features/system"

export const dynamic = "force-dynamic"

export const metadata = {
  title: "404 Not Found | AngkorGate",
}

export default async function NotFound() {
  const branding = await getBranding().catch(() => null)

  return (
    <Suspense
      fallback={
        <div className="flex min-h-svh items-center justify-center bg-background font-mono text-xs text-muted-foreground">
          Loading...
        </div>
      }
    >
      <NotFoundExperience branding={branding} />
    </Suspense>
  )
}
