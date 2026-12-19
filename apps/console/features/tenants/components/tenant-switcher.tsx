"use client"

import Link from "next/link"
import {
  RiArrowDownSLine,
  RiBuilding2Line,
  RiCheckLine,
  RiGlobalLine,
  RiSettings3Line,
} from "@remixicon/react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Badge } from "@/components/ui/badge"
import { useTenantContext } from "./tenant-context"

export function TenantSwitcher() {
  const { tenants, activeTenant, isPlatformAdmin, isSwitching, switchTenant } = useTenantContext()

  const label = activeTenant
    ? activeTenant.name
    : isPlatformAdmin
      ? "All Workspaces"
      : "My Owned Apps"

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isSwitching}
            className="h-8 max-w-56 shrink-0 gap-1.5 rounded-none border-border/70 bg-background/80 px-2.5 text-xs font-medium shadow-none"
          />
        }
      >
        {activeTenant ? (
          <RiBuilding2Line className="size-3.5 shrink-0 text-primary" />
        ) : (
          <RiGlobalLine className="size-3.5 shrink-0 text-muted-foreground" />
        )}
        <span className="truncate">{label}</span>
        <RiArrowDownSLine className="size-3.5 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72 rounded-none">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Workspace Context
          </DropdownMenuLabel>
          {isPlatformAdmin && (
            <DropdownMenuItem
              onClick={() => void switchTenant(null)}
              className="flex items-center justify-between gap-2 rounded-none"
            >
              <span className="flex items-center gap-2 text-xs font-medium">
                <RiGlobalLine className="size-3.5 text-primary" />
                All Workspaces (Platform)
              </span>
              {!activeTenant && <RiCheckLine className="size-3.5 text-primary" />}
            </DropdownMenuItem>
          )}
          {tenants.map((tenant) => {
            const isSelected = activeTenant?.id === tenant.id
            return (
              <DropdownMenuItem
                key={tenant.id}
                onClick={() => void switchTenant(tenant.id)}
                className="flex items-center justify-between gap-2 rounded-none"
              >
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-xs font-medium">{tenant.name}</span>
                  <span className="truncate font-mono text-[10px] text-muted-foreground">
                    {tenant.slug}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <Badge
                    variant="outline"
                    className="rounded-none px-1.5 py-0 font-mono text-[9px]"
                  >
                    {tenant.memberRole}
                  </Badge>
                  {isSelected && <RiCheckLine className="size-3.5 text-primary" />}
                </div>
              </DropdownMenuItem>
            )
          })}
          {tenants.length === 0 && !isPlatformAdmin && (
            <div className="px-2 py-2 font-mono text-[11px] text-muted-foreground">
              No workspaces yet. Create one to isolate your apps.
            </div>
          )}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          render={<Link href="/tenants" />}
          className="flex items-center gap-2 rounded-none text-xs font-medium text-primary"
        >
          <RiSettings3Line className="size-3.5" />
          Manage Workspaces &amp; Team
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
