"use client"

import Link from "next/link"
import { Badge } from "@/components/ui/badge"
import {
  RiAppsLine,
  RiExternalLinkLine,
  RiInformationLine,
} from "@remixicon/react"
import type { AppSetting } from "@/features/apps/types/apps.types"

interface HrAppScopeBarProps {
  apps: AppSetting[]
  selectedApp: string
  onSelectApp: (appCode: string) => void
  scopeLabel?: string
  activeCount?: number
  extraCodes?: string[]
}

export function HrAppScopeBar({
  apps,
  selectedApp,
  onSelectApp,
  scopeLabel = "records",
  activeCount,
}: HrAppScopeBarProps) {
  const activeSetting = apps.find((a) => a.appCode === selectedApp)
  const scopeTitle =
    selectedApp === "all"
      ? `All Apps${activeCount !== undefined ? ` (${activeCount})` : ""}`
      : selectedApp === "_global"
        ? `Shared / Global${activeCount !== undefined ? ` (${activeCount})` : ""}`
        : `${selectedApp}${activeCount !== undefined ? ` (${activeCount})` : ""}${
            activeSetting?.requireAppAssignment ? " [Assigned Only]" : ""
          }`

  return (
    <div className="rounded-none border border-border/60 bg-card px-3.5 py-2.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-muted-foreground shrink-0">
            <RiAppsLine className="size-3.5 text-primary" />
            Scope:
          </span>
          <Badge
            variant="outline"
            className="rounded-none border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[11px] text-primary"
          >
            {scopeTitle}
          </Badge>
          {selectedApp !== "all" && (
            <button
              type="button"
              onClick={() => onSelectApp("all")}
              className="cursor-pointer border border-border px-2 py-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              Clear scope
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0 font-mono text-[11px]">
          <Link
            href={
              selectedApp && selectedApp !== "all"
                ? `/users?app=${encodeURIComponent(selectedApp)}`
                : "/users"
            }
            className="inline-flex items-center gap-1 text-primary hover:underline"
          >
            <span>Users</span>
            <RiExternalLinkLine className="size-3" />
          </Link>
          <Link
            href={
              selectedApp && selectedApp !== "all"
                ? `/rbac?app=${encodeURIComponent(selectedApp)}`
                : "/rbac"
            }
            className="inline-flex items-center gap-1 text-primary hover:underline"
          >
            <span>Roles &amp; Permissions</span>
            <RiExternalLinkLine className="size-3" />
          </Link>
          {selectedApp && selectedApp !== "all" && selectedApp !== "_global" && (
            <Link
              href={`/apps/${encodeURIComponent(selectedApp)}`}
              className="inline-flex items-center gap-1 text-primary hover:underline"
            >
              <span>App Settings</span>
              <RiExternalLinkLine className="size-3" />
            </Link>
          )}
        </div>
      </div>

      <div className="flex items-start gap-2 pt-1.5 border-t border-border/40 text-muted-foreground font-mono text-[11px] leading-relaxed">
        <RiInformationLine className="size-3.5 text-primary shrink-0 mt-0.5" />
        {selectedApp === "all" ? (
          <span>
            Showing all <strong className="text-foreground">Shared / Global</strong> and{" "}
            <strong className="text-foreground">App-Scoped</strong> {scopeLabel} across registered clients.
          </span>
        ) : selectedApp === "_global" ? (
          <span>
            <strong className="text-foreground">Shared / Global</strong>: Organization {scopeLabel} not tied to a single client app (shared staff, national holidays, or platform-wide policies).
          </span>
        ) : (
          <span className="flex flex-wrap items-center gap-1.5">
            <span>
              Scoped to{" "}
              <strong className="text-foreground">{activeSetting?.name || selectedApp}</strong> (
              <code className="text-foreground">{selectedApp}</code>)
            </span>
            {activeSetting && (
              <Badge
                variant="outline"
                className="rounded-none font-mono text-[10px] border-primary/30 bg-primary/10 text-primary"
              >
                {activeSetting.rbacMode || "APP_LOCAL"}
              </Badge>
            )}
          </span>
        )}
      </div>
    </div>
  )
}

export function HrAppScopeSelect({
  id,
  value,
  onChange,
  apps = [],
  className = "flex h-9 w-full min-w-0 rounded-none border border-input bg-background/90 dark:bg-black/25 px-3 py-1.5 text-xs font-mono text-foreground outline-none",
  globalLabel = "Shared / Global (All Apps)",
}: {
  id?: string
  value: string
  onChange: (nextAppCode: string) => void
  apps?: AppSetting[]
  className?: string
  globalLabel?: string
}) {
  return (
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={className}
    >
      <option value="">{globalLabel}</option>
      {apps.map((app) => (
        <option key={app.appCode} value={app.appCode}>
          {app.name} ({app.appCode})
        </option>
      ))}
    </select>
  )
}

export function HrAppScopeBadge({ appCode }: { appCode?: string | null }) {
  if (!appCode) {
    return (
      <Badge
        variant="outline"
        className="rounded-none font-mono text-[10px] border-border/60 text-muted-foreground"
      >
        Global
      </Badge>
    )
  }
  return (
    <Badge
      variant="outline"
      className="rounded-none font-mono text-[10px] border-primary/35 bg-primary/10 text-primary"
    >
      {appCode}
    </Badge>
  )
}
