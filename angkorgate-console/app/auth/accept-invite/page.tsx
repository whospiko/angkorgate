import { Suspense } from "react"
import { AcceptInviteForm } from "@/features/users"

export const dynamic = "force-dynamic"

export default function AcceptInvitePage() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center bg-background p-6 md:p-10">
      <Suspense
        fallback={
          <div className="text-center font-mono text-xs text-muted-foreground">
            Loading invitation...
          </div>
        }
      >
        <AcceptInviteForm />
      </Suspense>
    </div>
  )
}
