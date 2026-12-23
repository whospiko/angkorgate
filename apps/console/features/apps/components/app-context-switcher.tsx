"use client"

import Link from "next/link"
import {
  RiApps2Line,
  RiArrowDownSLine,
  RiCheckLine,
  RiGlobalLine,
  RiSettings3Line,
} from "@remixicon/react"
import { Badge } from "@/components/ui/badge"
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
import { useAppContext } from "./app-context"

export function AppContextSwitcher() {
  const { apps, activeAppCode, activeApp, isSwitching, switchApp } =
    useAppContext()

  const label =
    activeAppCode === "all"
      ? "All Apps"
      : activeAppCode === "_global"
        ? "Platform Global"
        : activeApp?.name || activeAppCode

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isSwitching}
            aria-label="Switch global application scope"
            className="h-8 max-w-52 shrink-0 gap-1.5 rounded-none border-border/70 bg-background/80 px-2.5 text-xs font-medium shadow-none"
          />
        }
      >
        {activeAppCode === "_global" ? (
          <RiGlobalLine className="size-3.5 shrink-0 text-primary" />
        ) : activeAppCode !== "all" ? (
          <RiApps2Line className="size-3.5 shrink-0 text-primary" />
        ) : (
          <RiApps2Line className="size-3.5 shrink-0 text-muted-foreground" />
        )}
        <span className="truncate">{label}</span>
        <RiArrowDownSLine className="size-3.5 shrink-0 text-muted-foreground" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-72 rounded-none">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Application Scope
          </DropdownMenuLabel>
          <DropdownMenuItem
            onClick={() => void switchApp("all")}
            className="flex items-center justify-between gap-2 rounded-none"
          >
            <div className="flex min-w-0 flex-col">
              <span className="flex items-center gap-2 text-xs font-medium">
                <RiApps2Line className="size-3.5 text-primary" />
                All Apps
              </span>
              <span className="pl-5.5 font-mono text-[10px] text-muted-foreground">
                Show global + workspace apps
              </span>
            </div>
            {activeAppCode === "all" && (
              <RiCheckLine className="size-3.5 shrink-0 text-primary" />
            )}
          </DropdownMenuItem>
          <DropdownMenuItem
            onClick={() => void switchApp("_global")}
            className="flex items-center justify-between gap-2 rounded-none"
          >
            <div className="flex min-w-0 flex-col">
              <span className="flex items-center gap-2 text-xs font-medium">
                <RiGlobalLine className="size-3.5 text-primary" />
                Platform Global
              </span>
              <span className="pl-5.5 font-mono text-[10px] text-muted-foreground">
                Shared roles, policies &amp; unassigned staff
              </span>
            </div>
            {activeAppCode === "_global" && (
              <RiCheckLine className="size-3.5 shrink-0 text-primary" />
            )}
          </DropdownMenuItem>
        </DropdownMenuGroup>

        {apps.length > 0 ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuLabel className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Applications ({apps.length})
              </DropdownMenuLabel>
              <div className="max-h-60 overflow-y-auto">
                {apps.map((app) => {
                  const isSelected = activeAppCode === app.appCode
                  return (
                    <DropdownMenuItem
                      key={app.id || app.appCode}
                      onClick={() => void switchApp(app.appCode)}
                      className="flex items-center justify-between gap-2 rounded-none"
                    >
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate text-xs font-medium">
                          {app.name}
                        </span>
                        <span className="truncate font-mono text-[10px] text-muted-foreground">
                          {app.appCode}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        {app.requireAppAssignment ? (
                          <Badge
                            variant="outline"
                            className="rounded-none px-1 py-0 font-mono text-[9px] text-amber-600 dark:text-amber-400"
                          >
                            Assigned
                          </Badge>
                        ) : null}
                        {isSelected && (
                          <RiCheckLine className="size-3.5 text-primary" />
                        )}
                      </div>
                    </DropdownMenuItem>
                  )
                })}
              </div>
            </DropdownMenuGroup>
          </>
        ) : null}

        <DropdownMenuSeparator />
        {activeApp ? (
          <DropdownMenuItem
            render={
              <Link href={`/apps/${encodeURIComponent(activeApp.appCode)}`} />
            }
            className="flex items-center gap-2 rounded-none text-xs font-medium text-primary"
          >
            <RiSettings3Line className="size-3.5" />
            Open {activeApp.appCode} settings
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem
            render={<Link href="/apps" />}
            className="flex items-center gap-2 rounded-none text-xs font-medium text-primary"
          >
            <RiSettings3Line className="size-3.5" />
            Manage Applications
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
