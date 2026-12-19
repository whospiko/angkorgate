"use client"

import Link from "next/link"
import { Badge } from "@/components/ui/badge"
import {
  RiAppsLine,
  RiExternalLinkLine,
  RiGlobalLine,
  RiInformationLine,
  RiLockLine,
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
  extraCodes = [],
}: HrAppScopeBarProps) {
  const knownCodes = new Set(apps.map((a) => a.appCode))
  const mergedScopes = [
    ...apps.map((a) => ({ code: a.appCode, label: a.name, setting: a })),
    ...Array.from(new Set(extraCodes))
      .filter((c) => c && !knownCodes.has(c))
      .sort()
      .map((code) => ({ code, label: code, setting: undefined })),
  ]

  const activeSetting = apps.find((a) => a.appCode === selectedApp)

  return (
    <div className="rounded-none border border-border/60 bg-card p-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mr-1">
          <RiAppsLine className="size-3.5 text-primary" />
          Target Application:
        </span>

        <button
          type="button"
          onClick={() => onSelectApp("all")}
          className={`px-2.5 py-1 rounded-none text-[11px] font-mono whitespace-nowrap transition-colors border ${
            selectedApp === "all"
              ? "bg-primary text-primary-foreground border-primary font-semibold"
              : "bg-muted/50 text-muted-foreground border-border/50 hover:bg-muted hover:text-foreground"
          }`}
        >
          All Apps{selectedApp === "all" && activeCount !== undefined ? ` (${activeCount})` : ""}
        </button>

        <button
          type="button"
          onClick={() => onSelectApp("_global")}
          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-none text-[11px] font-mono whitespace-nowrap transition-colors border ${
            selectedApp === "_global"
              ? "bg-primary text-primary-foreground border-primary font-semibold"
              : "bg-muted/50 text-muted-foreground border-border/50 hover:bg-muted hover:text-foreground"
          }`}
        >
          <RiGlobalLine className="size-3" />
          Shared / Global
          {selectedApp === "_global" && activeCount !== undefined ? ` (${activeCount})` : ""}
        </button>

        {mergedScopes.map((item) => {
          const isActive = selectedApp === item.code
          const restricted = Boolean(item.setting?.requireAppAssignment)
          return (
            <button
              key={item.code}
              type="button"
              onClick={() => onSelectApp(item.code)}
              title={`${item.label} (${item.code})`}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-none text-[11px] font-mono whitespace-nowrap transition-colors border ${
                isActive
                  ? "bg-primary text-primary-foreground border-primary font-semibold"
                  : "bg-muted/50 text-muted-foreground border-border/50 hover:bg-muted hover:text-foreground"
              }`}
            >
              {restricted && <RiLockLine className="size-3 opacity-80" />}
              <span>{item.code}</span>
              {isActive && activeCount !== undefined && (
                <span className="opacity-75">({activeCount})</span>
              )}
            </button>
          )
        })}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-border/40 text-xs">
        <div className="flex items-start gap-2 text-muted-foreground font-mono text-[11px] leading-relaxed">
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
