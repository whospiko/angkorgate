"use client"

import { RiArrowRightLine, RiArrowRightUpLine, RiStethoscopeLine } from "@remixicon/react"
import { portalIcon, usePortal } from "@/components/portal-context"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { PORTALS } from "@/lib/portals"
import { cn } from "@/lib/utils"

export function PortalHubCards() {
  const { switchPortal } = usePortal()
  const portals = PORTALS.filter((p) => p.id !== "all")

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-heading text-sm font-semibold tracking-tight text-foreground">
            Admin Centers &amp; Portals
          </h2>
          <p className="text-xs text-muted-foreground">
            Choose a focused workspace portal — or use the 9-dot App Launcher in the top-left at any time.
          </p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {portals.map((portal) => (
          <Card
            key={portal.id}
            onClick={() => switchPortal(portal.id, true)}
            className="group cursor-pointer border border-border/60 transition-all hover:border-primary/40 hover:shadow-sm"
          >
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <div
                  className={cn(
                    "flex size-9 items-center justify-center rounded-lg border",
                    portal.accentClass
                  )}
                >
                  {portalIcon(portal.id, "size-4")}
                </div>
                <RiArrowRightLine className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
              </div>
              <CardTitle className="mt-2.5 text-sm font-semibold">{portal.name}</CardTitle>
              <CardDescription className="line-clamp-2 text-xs">
                {portal.description}
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-0">
              <span className="text-[11px] font-medium text-primary">
                Open {portal.shortName} →
              </span>
            </CardContent>
          </Card>
        ))}

        {/* Connected Clinic App Card */}
        <Card
          onClick={() => window.open("http://localhost:3001", "_blank", "noopener,noreferrer")}
          className="group cursor-pointer border border-border/60 transition-all hover:border-teal-500/40 hover:shadow-sm"
        >
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <div className="flex size-9 items-center justify-center rounded-lg border border-teal-500/20 bg-teal-500/10 text-teal-600">
                <RiStethoscopeLine className="size-4" />
              </div>
              <RiArrowRightUpLine className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-teal-600" />
            </div>
            <CardTitle className="mt-2.5 text-sm font-semibold">
              AngkorSmile Dental Clinic
            </CardTitle>
            <CardDescription className="line-clamp-2 text-xs">
              Patient EMR, FDI Tooth Chart, Medical Inventory, Billing &amp; Doctor Payroll.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            <span className="text-[11px] font-medium text-teal-600">
              Launch App ↗
            </span>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
