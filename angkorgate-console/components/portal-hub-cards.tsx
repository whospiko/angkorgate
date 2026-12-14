"use client"

import Link from "next/link"
import {
  RiAddLine,
  RiArrowRightLine,
  RiArrowRightUpLine,
  RiExternalLinkLine,
} from "@remixicon/react"
import { portalIcon, usePortal } from "@/components/portal-context"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"

export function PortalHubCards() {
  const { visiblePortals, connectedApps, canManageApps, switchPortal } = usePortal()
  const portals = visiblePortals.filter((p) => p.id !== "all")

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-heading text-sm font-semibold tracking-tight text-foreground">
            Admin Centers &amp; Connected Apps
          </h2>
          <p className="text-xs text-muted-foreground">
            Choose a focused portal, or launch any connected application configured in{" "}
            <Link href="/apps" className="text-primary hover:underline">
              App registrations
            </Link>
            .
          </p>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {portals.map((portal) => (
          <Card
            key={portal.id}
            onClick={() => switchPortal(portal.id, true)}
            className="group cursor-pointer rounded-none border border-border bg-card shadow-none transition-colors hover:border-primary/60"
          >
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <div
                  className={cn(
                    "flex size-9 items-center justify-center rounded-none border shadow-none",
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
      </div>

      {/* Dynamic Connected Applications from App registrations (/apps) */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {connectedApps.map((app) => (
          <Card
            key={app.id}
            onClick={() => window.open(app.launchUrl, "_blank", "noopener,noreferrer")}
            className="group cursor-pointer rounded-none border border-border bg-card shadow-none transition-colors hover:border-primary/60"
          >
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <div className="flex size-9 items-center justify-center rounded-none border border-teal-500/25 bg-teal-500/10 text-teal-600 shadow-none">
                  <RiExternalLinkLine className="size-4" />
                </div>
                <RiArrowRightUpLine className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-teal-600" />
              </div>
              <CardTitle className="mt-2.5 text-sm font-semibold">{app.name}</CardTitle>
              <CardDescription className="line-clamp-2 text-xs">
                {app.description || app.launchUrl}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex items-center justify-between pt-0">
              <span className="text-[11px] font-medium text-teal-600">
                Launch App ↗
              </span>
              <span className="font-mono text-[10px] text-muted-foreground">{app.appCode}</span>
            </CardContent>
          </Card>
        ))}

        {canManageApps && (
          <Link href="/apps" className="block">
            <Card className="group flex h-full min-h-[132px] cursor-pointer flex-col items-center justify-center rounded-none border border-dashed border-border bg-muted/20 p-4 text-center shadow-none transition-colors hover:border-primary/60 hover:bg-muted/40">
              <div className="flex size-8 items-center justify-center rounded-none border border-border bg-background text-muted-foreground shadow-none group-hover:text-primary">
                <RiAddLine className="size-4" />
              </div>
              <div className="mt-2 text-xs font-semibold text-foreground">
                Add / Edit Connected App
              </div>
              <div className="mt-0.5 text-[11px] text-muted-foreground">
                Configure Clinic CRM, Stock, etc. in /apps
              </div>
            </Card>
          </Link>
        )}
      </div>
    </div>
  )
}
