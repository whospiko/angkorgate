"use client"

import * as React from "react"
import Link from "next/link"
import { cn } from "cn"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import {
  RiAddLine,
  RiAlertLine,
  RiApps2Line,
  RiArrowLeftRightLine,
  RiArrowRightSLine,
  RiCheckLine,
  RiCpuLine,
  RiDeleteBinLine,
  RiExternalLinkLine,
  RiFileCopyLine,
  RiGlobalLine,
  RiKey2Line,
  RiLinksLine,
  RiLoader4Line,
  RiLockPasswordLine,
  RiMagicLine,
  RiMailCheckLine,
  RiSaveLine,
  RiServerLine,
  RiShieldCheckLine,
  RiShieldKeyholeLine,
  RiShieldUserLine,
  RiSparklingLine,
  RiUserAddLine,
} from "@remixicon/react"
import type { Role } from "@/features/rbac"
import type { AppRbacMode } from "../../types/apps.types"
import { transferAppWorkspaceAction } from "../../server/apps-actions"
import { TransferWorkspaceDialog } from "@/features/tenants"
import {
  mergeUniqueUris,
  resolveFlowPreset,
  type AppSettingsSection,
} from "../../lib/client-detail.helpers"
import { UriListEditor } from "./uri-list-editor"

export interface SettingsBladeProps {
  appCode: string
  tenantId?: string | null
  activeSection: AppSettingsSection
  onSectionChange: (section: AppSettingsSection) => void
  // Identity
  name: string
  description: string
  rootUrl: string
  homeUrl: string
  onNameChange: (v: string) => void
  onDescriptionChange: (v: string) => void
  onRootUrlChange: (v: string) => void
  onHomeUrlChange: (v: string) => void
  // URLs
  redirectUris: string[]
  postLogoutUris: string[]
  webOrigins: string[]
  derivedOrigin: string | null
  onRedirectUrisChange: (next: string[]) => void
  onPostLogoutUrisChange: (next: string[]) => void
  onWebOriginsChange: (next: string[]) => void
  onAutoDeriveFromUrl: () => void
  onDeriveCorsFromRedirects: () => void
  onOpenSimulator: () => void
  // Flows & RBAC
  isPublicClient: boolean
  standardFlowEnabled: boolean
  directAccessGrantsEnabled: boolean
  serviceAccountsEnabled: boolean
  requirePkce: boolean
  requireAppAssignment: boolean
  rbacMode: AppRbacMode
  assignedUsersCount: number
  onIsPublicClientChange: (v: boolean) => void
  onStandardFlowEnabledChange: (v: boolean) => void
  onDirectAccessGrantsEnabledChange: (v: boolean) => void
  onServiceAccountsEnabledChange: (v: boolean) => void
  onRequirePkceChange: (v: boolean) => void
  onRequireAppAssignmentChange: (v: boolean) => void
  onRbacModeChange: (v: AppRbacMode) => void
  onApplyPreset: (preset: "spa" | "confidential" | "m2m") => void
  onJumpToUsersTab: () => void
  // Self-registration
  availableRoles: Role[]
  registrationEnabled: boolean
  emailVerificationRequired: boolean
  autoAssignOnRegister: boolean
  defaultRegisterRoles: string[]
  onRegistrationEnabledChange: (v: boolean) => void
  onEmailVerificationRequiredChange: (v: boolean) => void
  onAutoAssignOnRegisterChange: (v: boolean) => void
  onDefaultRegisterRolesChange: React.Dispatch<React.SetStateAction<string[]>>
  // Save & Delete
  isDirty: boolean
  savingSettings: boolean
  settingsSuccess: boolean
  deletingApp: boolean
  onReset: () => void
  onSave: () => void
  onDelete: () => void
}

const SECTION_ITEMS: {
  id: AppSettingsSection
  label: string
  description: string
}[] = [
  { id: "overview", label: "Overview", description: "Identity & template" },
  { id: "urls", label: "URLs & CORS", description: "Redirect & origins" },
  { id: "flows", label: "Flows & RBAC", description: "OAuth & permissions" },
  { id: "registration", label: "Self-Registration", description: "Sign-up & roles" },
  { id: "danger", label: "Danger Zone", description: "Delete client" },
]

function SectionIcon({ section, active }: { section: AppSettingsSection; active?: boolean }) {
  const cls = cn(
    "size-4 shrink-0",
    section === "danger"
      ? "text-destructive"
      : active
        ? "text-primary"
        : "text-muted-foreground"
  )
  switch (section) {
    case "overview":
      return <RiApps2Line className={cls} />
    case "urls":
      return <RiLinksLine className={cls} />
    case "flows":
      return <RiShieldKeyholeLine className={cls} />
    case "registration":
      return <RiUserAddLine className={cls} />
    case "danger":
      return <RiDeleteBinLine className={cls} />
  }
}

export function SettingsBlade(props: SettingsBladeProps) {
  const [copiedRegisterUrl, setCopiedRegisterUrl] = React.useState(false)
  const [transferOpen, setTransferOpen] = React.useState(false)

  const activePreset = resolveFlowPreset({
    isPublicClient: props.isPublicClient,
    standardFlowEnabled: props.standardFlowEnabled,
    requirePkce: props.requirePkce,
    directAccessGrantsEnabled: props.directAccessGrantsEnabled,
    serviceAccountsEnabled: props.serviceAccountsEnabled,
  })

  const presetLabel =
    activePreset === "spa"
      ? "Browser SPA"
      : activePreset === "confidential"
        ? "Confidential Web"
        : activePreset === "m2m"
          ? "M2M Service"
          : "Custom"

  const presetBadgeLabel =
    activePreset === "spa"
      ? "SPA"
      : activePreset === "confidential"
        ? "Web"
        : activePreset === "m2m"
          ? "M2M"
          : "Custom"

  const getSectionBadge = (id: AppSettingsSection): string => {
    switch (id) {
      case "overview":
        return presetBadgeLabel
      case "urls":
        return `${props.redirectUris.length} URI`
      case "flows":
        return props.rbacMode === "CENTRALIZED" ? "Central" : "Local"
      case "registration":
        return props.registrationEnabled ? "Open" : "Closed"
      case "danger":
        return "Delete"
    }
  }

  const appScopedRoles = props.availableRoles.filter((r) => r.appCode === props.appCode)
  const globalRoles = props.availableRoles.filter((r) => !r.appCode)

  const launchPreviewUrl = props.homeUrl.trim() || props.rootUrl.trim() || null

  return (
    <div className="space-y-5">
      {/* Persistent Top Save Bar (No Scrolling Required) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-none border border-border/70 bg-card px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          {props.settingsSuccess ? (
            <Badge
              variant="outline"
              className="gap-1.5 rounded-none border-emerald-500/40 bg-emerald-500/10 font-mono text-[11px] text-emerald-700 dark:text-emerald-300"
            >
              <RiCheckLine className="size-3.5" />
              Saved
            </Badge>
          ) : props.isDirty ? (
            <Badge
              variant="outline"
              className="rounded-none border-amber-500/40 bg-amber-500/10 font-mono text-[11px] text-amber-700 dark:text-amber-300"
            >
              Unsaved changes
            </Badge>
          ) : (
            <Badge variant="secondary" className="rounded-none font-mono text-[11px]">
              Synced
            </Badge>
          )}
          <span className="truncate font-sans text-xs text-muted-foreground">
            {props.settingsSuccess
              ? "Client configuration updated live."
              : props.isDirty
                ? "You have pending edits across this app. Save when ready."
                : "Select a section on the left to inspect or configure settings."}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {props.isDirty && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={props.onReset}
              disabled={props.savingSettings}
              className="h-9 rounded-none font-mono text-xs text-muted-foreground"
            >
              Discard
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            onClick={props.onSave}
            disabled={props.savingSettings || !props.isDirty}
            className="h-9 gap-1.5 rounded-none font-mono text-xs"
          >
            {props.savingSettings ? (
              <RiLoader4Line className="size-3.5 animate-spin" />
            ) : (
              <RiSaveLine className="size-3.5" />
            )}
            Save Changes
          </Button>
        </div>
      </div>

      {/* Mobile / Tablet Section Pills (<lg) */}
      <div
        role="tablist"
        aria-label="App settings sections"
        className="flex gap-1.5 overflow-x-auto pb-1 lg:hidden"
      >
        {SECTION_ITEMS.map((item) => {
          const active = props.activeSection === item.id
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => props.onSectionChange(item.id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-none border px-3 py-1.5 font-mono text-xs transition-colors cursor-pointer",
                active
                  ? "border-primary/50 bg-primary/10 font-medium text-foreground"
                  : "border-border/60 bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              <SectionIcon section={item.id} active={active} />
              <span>{item.label}</span>
            </button>
          )
        })}
      </div>

      {/* Split Entra Settings Blade */}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        {/* Desktop Vertical Category Rail */}
        <nav
          aria-label="App settings sections"
          className="hidden w-64 shrink-0 flex-col gap-1 lg:flex"
        >
          {SECTION_ITEMS.map((item) => {
            const active = props.activeSection === item.id
            const badgeText = getSectionBadge(item.id)
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => props.onSectionChange(item.id)}
                className={cn(
                  "flex items-center justify-between gap-2 rounded-none border px-3 py-2.5 text-left transition-all cursor-pointer",
                  active
                    ? item.id === "danger"
                      ? "border-destructive/50 bg-destructive/10 text-destructive"
                      : "border-primary/40 bg-primary/10 text-foreground"
                    : "border-transparent bg-transparent text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                )}
              >
                <span className="flex min-w-0 items-start gap-2.5">
                  <span className="mt-0.5">
                    <SectionIcon section={item.id} active={active} />
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-mono text-xs font-medium">
                      {item.label}
                    </span>
                    <span className="block truncate font-sans text-[10px] text-muted-foreground">
                      {item.description}
                    </span>
                  </span>
                </span>
                <Badge
                  variant={active ? "outline" : "secondary"}
                  className={cn(
                    "h-4 shrink-0 px-1.5 py-0 font-mono text-[9px]",
                    item.id === "registration" &&
                      props.registrationEnabled &&
                      "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
                    item.id === "danger" && "border-destructive/40 text-destructive"
                  )}
                >
                  {badgeText}
                </Badge>
              </button>
            )
          })}
        </nav>

        {/* Active Settings Content Pane */}
        <div className="min-w-0 flex-1 space-y-5">
          {props.activeSection === "overview" && (
            <>
              {/* 4-Card Interactive At-a-Glance Summary */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <button
                  type="button"
                  onClick={() => props.onSectionChange("flows")}
                  className="group rounded-none border border-border/60 bg-card p-3.5 text-left transition-colors hover:border-primary/40 hover:bg-muted/20 cursor-pointer"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
                    <span>APP ARCHITECTURE</span>
                    <RiArrowRightSLine className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                  </div>
                  <div className="mt-1.5 font-heading text-sm font-semibold text-foreground">
                    {presetLabel}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                    {props.isPublicClient ? "PKCE · No secret" : "Confidential secret"}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => props.onSectionChange("urls")}
                  className="group rounded-none border border-border/60 bg-card p-3.5 text-left transition-colors hover:border-primary/40 hover:bg-muted/20 cursor-pointer"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
                    <span>CALLBACKS &amp; CORS</span>
                    <RiArrowRightSLine className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                  </div>
                  <div className="mt-1.5 font-heading text-sm font-semibold text-foreground">
                    {props.redirectUris.length} Redirect · {props.webOrigins.length} CORS
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                    {props.redirectUris.length > 0 ? "Callback routes ready" : "Add redirect URI"}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={props.onJumpToUsersTab}
                  className="group rounded-none border border-border/60 bg-card p-3.5 text-left transition-colors hover:border-primary/40 hover:bg-muted/20 cursor-pointer"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
                    <span>SIGN-IN ACCESS</span>
                    <RiArrowRightSLine className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                  </div>
                  <div className="mt-1.5 font-heading text-sm font-semibold text-foreground">
                    {props.requireAppAssignment ? "Assigned Only" : "All Active Users"}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-muted-foreground">
                    {props.assignedUsersCount} user{props.assignedUsersCount === 1 ? "" : "s"} assigned
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => props.onSectionChange("registration")}
                  className="group rounded-none border border-border/60 bg-card p-3.5 text-left transition-colors hover:border-primary/40 hover:bg-muted/20 cursor-pointer"
                >
                  <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
                    <span>SELF-REGISTRATION</span>
                    <RiArrowRightSLine className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                  </div>
                  <div className="mt-1.5 flex items-center gap-1.5 font-heading text-sm font-semibold text-foreground">
                    <span>{props.registrationEnabled ? "Open" : "Closed"}</span>
                    <span
                      className={cn(
                        "size-2 rounded-full",
                        props.registrationEnabled ? "bg-emerald-500" : "bg-muted-foreground/40"
                      )}
                    />
                  </div>
                  <div className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">
                    {props.defaultRegisterRoles.length > 0
                      ? `Role: ${props.defaultRegisterRoles.join(", ")}`
                      : "Role: Global Default"}
                  </div>
                </button>
              </div>

              {/* Quick Setup Preset Card */}
              <Card className="rounded-none border-border/60 bg-card shadow-none">
                <CardHeader className="pb-3">
                  <CardTitle className="font-heading text-base font-semibold">
                    Quick App Template
                  </CardTitle>
                  <CardDescription className="font-sans text-xs">
                    Pick the architecture that matches your app to configure OAuth 2.0, PKCE, and secrets safely in one click.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => props.onApplyPreset("spa")}
                    className={cn(
                      "rounded-none border p-3.5 text-left transition-colors cursor-pointer",
                      activePreset === "spa"
                        ? "border-primary bg-primary/10"
                        : "border-border/60 bg-background/60 hover:bg-muted/40"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-mono text-xs font-semibold text-foreground">
                        <RiGlobalLine className="size-3.5 text-emerald-500" />
                        SPA / React
                      </span>
                      {activePreset === "spa" && (
                        <Badge className="h-4 px-1.5 font-mono text-[9px]">Active</Badge>
                      )}
                    </div>
                    <p className="mt-1.5 font-sans text-[11px] leading-relaxed text-muted-foreground">
                      Browser apps (Next.js frontend, React, Vite). Public client with PKCE S256 and no client secret.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => props.onApplyPreset("confidential")}
                    className={cn(
                      "rounded-none border p-3.5 text-left transition-colors cursor-pointer",
                      activePreset === "confidential"
                        ? "border-primary bg-primary/10"
                        : "border-border/60 bg-background/60 hover:bg-muted/40"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-mono text-xs font-semibold text-foreground">
                        <RiServerLine className="size-3.5 text-primary" />
                        Confidential Web
                      </span>
                      {activePreset === "confidential" && (
                        <Badge className="h-4 px-1.5 font-mono text-[9px]">Active</Badge>
                      )}
                    </div>
                    <p className="mt-1.5 font-sans text-[11px] leading-relaxed text-muted-foreground">
                      SSR or backend-for-frontend servers storing a client secret safely while exchanging OIDC codes.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => props.onApplyPreset("m2m")}
                    className={cn(
                      "rounded-none border p-3.5 text-left transition-colors cursor-pointer",
                      activePreset === "m2m"
                        ? "border-primary bg-primary/10"
                        : "border-border/60 bg-background/60 hover:bg-muted/40"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-mono text-xs font-semibold text-foreground">
                        <RiCpuLine className="size-3.5 text-primary" />
                        M2M Service
                      </span>
                      {activePreset === "m2m" && (
                        <Badge className="h-4 px-1.5 font-mono text-[9px]">Active</Badge>
                      )}
                    </div>
                    <p className="mt-1.5 font-sans text-[11px] leading-relaxed text-muted-foreground">
                      Headless backend workers, cron jobs, or APIs authenticating via <code className="font-mono">client_credentials</code>.
                    </p>
                  </button>
                </CardContent>
              </Card>

              {/* App Identity & Portal Launcher */}
              <Card className="rounded-none border-border/60 bg-card shadow-none">
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
                  <div>
                    <CardTitle className="font-heading text-base font-semibold">
                      App Identity &amp; Portal Launcher
                    </CardTitle>
                    <CardDescription className="font-sans text-xs">
                      Display name and URLs used on the Dashboard Connected Apps launcher.
                    </CardDescription>
                  </div>
                  {launchPreviewUrl && (
                    <a
                      href={launchPreviewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-none border border-border bg-background px-2.5 py-1 font-mono text-xs text-primary transition-colors hover:bg-muted"
                    >
                      Open App <RiExternalLinkLine className="size-3.5" />
                    </a>
                  )}
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="edit-name" className="text-xs text-muted-foreground">
                      Client Name <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="edit-name"
                      value={props.name}
                      onChange={(e) => props.onNameChange(e.target.value)}
                      placeholder="e.g. Clinic Dental App"
                      className="bg-background"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="edit-desc" className="text-xs text-muted-foreground">
                      Description
                    </Label>
                    <Input
                      id="edit-desc"
                      value={props.description}
                      onChange={(e) => props.onDescriptionChange(e.target.value)}
                      placeholder="Short description shown on portal card"
                      className="bg-background"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="edit-root" className="text-xs text-muted-foreground">
                      Root URL
                    </Label>
                    <Input
                      id="edit-root"
                      value={props.rootUrl}
                      onChange={(e) => props.onRootUrlChange(e.target.value)}
                      placeholder="http://localhost:3001"
                      className="bg-background font-mono text-xs"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="edit-home" className="text-xs text-muted-foreground">
                      Home / Launch URL
                    </Label>
                    <Input
                      id="edit-home"
                      value={props.homeUrl}
                      onChange={(e) => props.onHomeUrlChange(e.target.value)}
                      placeholder="http://localhost:3001/dashboard"
                      className="bg-background font-mono text-xs"
                    />
                  </div>
                </CardContent>
              </Card>
            </>
          )}

          {props.activeSection === "urls" && (
            <Card className="rounded-none border-border/60 bg-card shadow-none">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
                <div>
                  <CardTitle className="font-heading text-base font-semibold">
                    Redirect URIs &amp; Web Origins (CORS)
                  </CardTitle>
                  <CardDescription className="font-sans text-xs">
                    Whitelist the exact callback URLs and browser origins allowed to sign in through AngkorGate.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {props.derivedOrigin && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={props.onAutoDeriveFromUrl}
                      className="h-8 gap-1.5 rounded-none border-primary/40 px-3 font-mono text-xs text-primary hover:bg-primary/10"
                    >
                      <RiMagicLine className="size-3.5" />
                      Auto-fill from {props.derivedOrigin}
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={props.onOpenSimulator}
                    className="h-8 gap-1.5 rounded-none font-mono text-xs"
                  >
                    <RiSparklingLine className="size-3.5" />
                    Test in Simulator
                  </Button>
                </div>
              </CardHeader>
              <CardContent className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <UriListEditor
                  id="edit-redirect"
                  label="Valid Redirect URIs"
                  description="Callback URLs where AngkorGate returns the OAuth authorization code (supports wildcards in dev like http://localhost:*)."
                  items={props.redirectUris}
                  onChange={props.onRedirectUrisChange}
                  placeholder="http://localhost:3001/callback"
                  allowWildcard
                />

                <UriListEditor
                  id="edit-logout"
                  label="Post-Logout Redirect URIs"
                  description="Where users return after signing out through /oidc/session/end."
                  items={props.postLogoutUris}
                  onChange={props.onPostLogoutUrisChange}
                  placeholder="http://localhost:3001"
                  allowWildcard
                />

                <div className="lg:col-span-2">
                  <UriListEditor
                    id="edit-origins"
                    label="Web Origins (CORS)"
                    description="Allowed browser origins calling /oidc/token & /oidc/me. Use + to inherit origins from your Redirect URIs."
                    items={props.webOrigins}
                    onChange={props.onWebOriginsChange}
                    placeholder="http://localhost:3001 (or +)"
                    allowPlusInherit
                    quickActions={
                      <div className="flex items-center gap-1.5">
                        {!props.webOrigins.includes("+") && (
                          <button
                            type="button"
                            onClick={() =>
                              props.onWebOriginsChange(
                                mergeUniqueUris(props.webOrigins, ["+"])
                              )
                            }
                            className="rounded-none border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            + Inherit (+)
                          </button>
                        )}
                        {props.redirectUris.length > 0 && (
                          <button
                            type="button"
                            onClick={props.onDeriveCorsFromRedirects}
                            className="rounded-none border border-border bg-background px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            Sync from Redirects
                          </button>
                        )}
                      </div>
                    }
                  />
                </div>
              </CardContent>
            </Card>
          )}

          {props.activeSection === "flows" && (
            <div className="space-y-5">
              {/* Access Control & Authentication Flows */}
              <Card className="rounded-none border-border/60 bg-card shadow-none">
                <CardHeader className="pb-3">
                  <CardTitle className="font-heading text-base font-semibold">
                    OAuth 2.0 Flows &amp; User Access Policy
                  </CardTitle>
                  <CardDescription className="font-sans text-xs">
                    Fine-tune how this application authenticates users and backend services.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <div className="flex items-start justify-between gap-3 rounded-none border border-border/60 bg-background/60 p-3.5">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                        <RiShieldKeyholeLine className="size-3.5 text-primary" />
                        <span>Confidential Client</span>
                      </div>
                      <p className="font-sans text-[11px] text-muted-foreground">
                        Requires <code className="font-mono">client_secret</code> on token exchange. Keep OFF for browser SPAs.
                      </p>
                    </div>
                    <Switch
                      checked={!props.isPublicClient}
                      onCheckedChange={(c) => props.onIsPublicClientChange(!c)}
                      aria-label="Confidential Client"
                    />
                  </div>

                  <div className="flex items-start justify-between gap-3 rounded-none border border-border/60 bg-background/60 p-3.5">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                        <RiShieldCheckLine className="size-3.5 text-emerald-500" />
                        <span>Enforce PKCE (S256)</span>
                      </div>
                      <p className="font-sans text-[11px] text-muted-foreground">
                        Protects browser and mobile logins against authorization code interception.
                      </p>
                    </div>
                    <Switch
                      checked={props.requirePkce}
                      onCheckedChange={props.onRequirePkceChange}
                      aria-label="Enforce PKCE (S256)"
                    />
                  </div>

                  <div className="flex items-start justify-between gap-3 rounded-none border border-border/60 bg-background/60 p-3.5">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                        <RiGlobalLine className="size-3.5 text-primary" />
                        <span>Authorization Code Flow</span>
                      </div>
                      <p className="font-sans text-[11px] text-muted-foreground">
                        Standard OIDC browser sign-in redirect flow used by web and mobile apps.
                      </p>
                    </div>
                    <Switch
                      checked={props.standardFlowEnabled}
                      onCheckedChange={props.onStandardFlowEnabledChange}
                      aria-label="Authorization Code"
                    />
                  </div>

                  <div className="flex items-start justify-between gap-3 rounded-none border border-border/60 bg-background/60 p-3.5">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                        <RiCpuLine className="size-3.5 text-primary" />
                        <span>Service Accounts (M2M)</span>
                      </div>
                      <p className="font-sans text-[11px] text-muted-foreground">
                        Allows backend services to fetch tokens via <code className="font-mono">client_credentials</code>.
                      </p>
                    </div>
                    <Switch
                      checked={props.serviceAccountsEnabled}
                      onCheckedChange={props.onServiceAccountsEnabledChange}
                      aria-label="Service Accounts (M2M)"
                    />
                  </div>

                  <div className="flex items-start justify-between gap-3 rounded-none border border-border/60 bg-background/60 p-3.5">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-foreground">
                        <RiShieldUserLine className="size-3.5 text-primary" />
                        <span>Require User Assignment</span>
                        <button
                          type="button"
                          onClick={props.onJumpToUsersTab}
                          className="font-mono text-[10px] text-primary underline-offset-2 hover:underline cursor-pointer"
                        >
                          Manage ({props.assignedUsersCount})
                        </button>
                      </div>
                      <p className="font-sans text-[11px] leading-relaxed text-muted-foreground">
                        Only explicitly assigned users can sign in. Turn off to allow any active directory user.
                      </p>
                    </div>
                    <Switch
                      checked={props.requireAppAssignment}
                      onCheckedChange={props.onRequireAppAssignmentChange}
                      aria-label="Require User Assignment"
                    />
                  </div>

                  <div className="flex items-start justify-between gap-3 rounded-none border border-border/60 bg-background/60 p-3.5">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                        <RiLockPasswordLine className="size-3.5 text-muted-foreground" />
                        <span>Direct Access Grants (Legacy)</span>
                      </div>
                      <p className="font-sans text-[11px] text-muted-foreground">
                        Metadata compatibility toggle for Keycloak imports; use <code className="font-mono">/auth/login</code> for password sign-in.
                      </p>
                    </div>
                    <Switch
                      checked={props.directAccessGrantsEnabled}
                      onCheckedChange={props.onDirectAccessGrantsEnabledChange}
                      aria-label="Direct Access Grants"
                    />
                  </div>
                </CardContent>
              </Card>

              {/* RBAC & Permission Strategy */}
              <Card className="rounded-none border-border/60 bg-card shadow-none">
                <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
                  <div>
                    <CardTitle className="flex items-center gap-1.5 font-heading text-base font-semibold">
                      <RiKey2Line className="size-4 text-primary" />
                      RBAC &amp; Permission Strategy
                    </CardTitle>
                    <CardDescription className="font-sans text-xs">
                      Choose whether permissions for <code className="font-mono text-foreground">{props.appCode}</code> live in your app code or inside AngkorGate.
                    </CardDescription>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-none font-mono text-xs"
                      render={
                        <Link
                          href={`/rbac?tab=roles&app=${encodeURIComponent(props.appCode)}`}
                        />
                      }
                    >
                      Manage App Roles
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-8 rounded-none font-mono text-xs"
                      render={
                        <Link
                          href={`/rbac?tab=permissions&app=${encodeURIComponent(props.appCode)}`}
                        />
                      }
                    >
                      Manage Permissions
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => props.onRbacModeChange("APP_LOCAL")}
                    aria-pressed={props.rbacMode === "APP_LOCAL"}
                    className={cn(
                      "rounded-none border p-3.5 text-left transition-colors cursor-pointer",
                      props.rbacMode === "APP_LOCAL"
                        ? "border-primary bg-primary/10"
                        : "border-border/60 bg-background/60 hover:bg-muted/40"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-foreground">
                        Option A — App-Local Roles
                      </span>
                      {props.rbacMode === "APP_LOCAL" && (
                        <Badge className="h-4 px-1.5 font-mono text-[10px]">Active</Badge>
                      )}
                    </div>
                    <p className="mt-1.5 font-sans text-[11px] leading-relaxed text-muted-foreground">
                      AngkorGate issues user roles (e.g. <code className="font-mono">CASHIER</code>, <code className="font-mono">DOCTOR</code>). Your application maps those roles to its own permission checks.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => props.onRbacModeChange("CENTRALIZED")}
                    aria-pressed={props.rbacMode === "CENTRALIZED"}
                    className={cn(
                      "rounded-none border p-3.5 text-left transition-colors cursor-pointer",
                      props.rbacMode === "CENTRALIZED"
                        ? "border-primary bg-primary/10"
                        : "border-border/60 bg-background/60 hover:bg-muted/40"
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-foreground">
                        Option B — Centralized Permissions
                      </span>
                      {props.rbacMode === "CENTRALIZED" && (
                        <Badge className="h-4 px-1.5 font-mono text-[10px]">Active</Badge>
                      )}
                    </div>
                    <p className="mt-1.5 font-sans text-[11px] leading-relaxed text-muted-foreground">
                      AngkorGate manages granular <code className="font-mono">app:resource:action</code> permissions &amp; user overrides and injects <code className="font-mono">rbac_mode=&quot;CENTRALIZED&quot;</code> into tokens.
                    </p>
                  </button>
                </CardContent>
              </Card>
            </div>
          )}

          {props.activeSection === "registration" && (
            <Card className="rounded-none border-border/60 bg-card shadow-none">
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
                <div>
                  <CardTitle className="flex items-center gap-2 font-heading text-base font-semibold">
                    <RiUserAddLine className="size-4 text-primary" />
                    Self-Registration &amp; Default Roles
                  </CardTitle>
                  <CardDescription className="font-sans text-xs">
                    Allow new customers or staff to self-register directly into <code className="font-mono text-foreground">{props.appCode}</code> with automatic roles.
                  </CardDescription>
                </div>
                <Badge
                  variant={props.registrationEnabled ? "outline" : "secondary"}
                  className={
                    props.registrationEnabled
                      ? "border-emerald-500/40 bg-emerald-500/10 font-mono text-[10px] text-emerald-600 dark:text-emerald-400"
                      : "font-mono text-[10px] text-muted-foreground"
                  }
                >
                  {props.registrationEnabled ? "Sign-Up Open" : "Sign-Up Closed"}
                </Badge>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Direct Hosted Sign-Up Link right at top */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-none border border-primary/25 bg-primary/5 px-3.5 py-2.5 font-mono text-xs">
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="text-[11px] font-semibold text-foreground">
                      Hosted Sign-Up URL &amp; OIDC Hint
                    </div>
                    <div className="truncate text-[11px] text-muted-foreground">
                      <code className="text-foreground">
                        /register?app={props.appCode}
                      </code>{" "}
                      · OIDC:{" "}
                      <code className="text-foreground">screen_hint=signup</code>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1.5 rounded-none bg-background font-mono text-[11px]"
                      onClick={() => {
                        const origin =
                          typeof window !== "undefined" ? window.location.origin : ""
                        navigator.clipboard.writeText(
                          `${origin}/register?app=${encodeURIComponent(props.appCode)}`
                        )
                        setCopiedRegisterUrl(true)
                        setTimeout(() => setCopiedRegisterUrl(false), 1500)
                      }}
                    >
                      {copiedRegisterUrl ? (
                        <>
                          <RiCheckLine className="size-3.5 text-emerald-500" />
                          Copied
                        </>
                      ) : (
                        <>
                          <RiFileCopyLine className="size-3.5" />
                          Copy Sign-Up URL
                        </>
                      )}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 gap-1 rounded-none bg-background font-mono text-[11px]"
                      render={
                        <Link
                          href={`/register?app=${encodeURIComponent(props.appCode)}`}
                          target="_blank"
                        />
                      }
                    >
                      Preview <RiExternalLinkLine className="size-3" />
                    </Button>
                  </div>
                </div>

                {/* 3 Registration Policy Toggles */}
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                  <div className="flex items-start justify-between gap-3 rounded-none border border-border/60 bg-background/60 p-3.5">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                        <RiUserAddLine className="size-3.5 text-primary" />
                        <span>Allow Self-Registration</span>
                      </div>
                      <p className="font-sans text-[11px] text-muted-foreground">
                        Enables &quot;Create an account&quot; on Login &amp; <code className="font-mono">/auth/register</code>.
                      </p>
                    </div>
                    <Switch
                      checked={props.registrationEnabled}
                      onCheckedChange={props.onRegistrationEnabledChange}
                      aria-label="Allow Self-Registration"
                    />
                  </div>

                  <div className="flex items-start justify-between gap-3 rounded-none border border-border/60 bg-background/60 p-3.5">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                        <RiMailCheckLine className="size-3.5 text-primary" />
                        <span>Require Email Verification</span>
                      </div>
                      <p className="font-sans text-[11px] text-muted-foreground">
                        Turn off to issue tokens immediately on sign-up.
                      </p>
                    </div>
                    <Switch
                      checked={props.emailVerificationRequired}
                      onCheckedChange={props.onEmailVerificationRequiredChange}
                      aria-label="Require Email Verification"
                    />
                  </div>

                  <div className="flex items-start justify-between gap-3 rounded-none border border-border/60 bg-background/60 p-3.5">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                        <RiShieldUserLine className="size-3.5 text-emerald-500" />
                        <span>Auto-Enroll in App</span>
                      </div>
                      <p className="font-sans text-[11px] text-muted-foreground">
                        Adds registered users to <code className="font-mono">{props.appCode}</code> automatically.
                      </p>
                    </div>
                    <Switch
                      checked={props.autoAssignOnRegister}
                      onCheckedChange={props.onAutoAssignOnRegisterChange}
                      aria-label="Auto-Enroll in Application"
                    />
                  </div>
                </div>

                {/* Workspace Hierarchy Reminder */}
                <div className="rounded-none border border-border/60 bg-muted/20 px-3.5 py-2 font-sans text-[11px] text-muted-foreground">
                  Tip: If this app belongs to a custom Workspace, ensure{" "}
                  <Link href="/tenants" className="font-medium text-primary underline-offset-2 hover:underline">
                    Workspaces → Allow App Self-Registration
                  </Link>{" "}
                  is also enabled so the workspace does not block sign-ups globally.
                </div>

                {/* Default Role Picker */}
                <div className="space-y-3 rounded-none border border-border/60 bg-muted/15 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <Label className="text-xs font-semibold text-foreground">
                        Default Role(s) Assigned on Registration
                      </Label>
                      <p className="font-sans text-[11px] text-muted-foreground">
                        {props.defaultRegisterRoles.length === 0
                          ? "None selected — falls back to global default registration role(s) in Settings."
                          : `New accounts registering via ${props.name} receive: ${props.defaultRegisterRoles.join(", ")}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {props.defaultRegisterRoles.length > 0 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 rounded-none font-mono text-[11px] text-muted-foreground"
                          onClick={() => props.onDefaultRegisterRolesChange([])}
                        >
                          Use Global Default
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 rounded-none font-mono text-[11px]"
                        render={
                          <Link
                            href={`/rbac?tab=roles&app=${encodeURIComponent(props.appCode)}`}
                          />
                        }
                      >
                        <RiAddLine className="mr-1 size-3.5" />
                        Create App Role
                      </Button>
                    </div>
                  </div>

                  {props.defaultRegisterRoles.some((code) =>
                    ["ADMIN", "SUPER_ADMIN"].includes(code.toUpperCase())
                  ) && (
                    <div className="flex items-start gap-2 rounded-none border border-amber-500/40 bg-amber-500/10 p-2.5 font-mono text-[11px] text-amber-700 dark:text-amber-300">
                      <RiAlertLine className="mt-0.5 size-3.5 shrink-0" />
                      <span>
                        Warning: Assigning administrative roles on public self-registration grants elevated privileges to anyone who signs up.
                      </span>
                    </div>
                  )}

                  {props.availableRoles.length === 0 ? (
                    <div className="rounded-none border border-dashed border-border/60 bg-background/50 p-3 font-mono text-xs text-muted-foreground">
                      No roles loaded. Create a role in RBAC or leave empty to inherit the global default (CUSTOMER).
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {[...appScopedRoles, ...globalRoles].map((role) => {
                        const selected = props.defaultRegisterRoles.includes(role.code)
                        const isAppRole = role.appCode === props.appCode
                        return (
                          <button
                            key={role.id}
                            type="button"
                            onClick={() =>
                              props.onDefaultRegisterRolesChange((prev) =>
                                prev.includes(role.code)
                                  ? prev.filter((c) => c !== role.code)
                                  : [...prev, role.code]
                              )
                            }
                            aria-pressed={selected}
                            className={cn(
                              "flex items-start justify-between gap-2 rounded-none border p-2.5 text-left transition-colors cursor-pointer",
                              selected
                                ? "border-primary bg-primary/10"
                                : "border-border/60 bg-card hover:bg-muted/40"
                            )}
                          >
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-xs font-semibold text-foreground">
                                  {role.code}
                                </span>
                                <Badge
                                  variant={isAppRole ? "outline" : "secondary"}
                                  className="h-4 px-1 py-0 font-mono text-[9px]"
                                >
                                  {isAppRole ? props.appCode : "Global"}
                                </Badge>
                              </div>
                              <p className="truncate font-sans text-[11px] text-muted-foreground">
                                {role.name}
                              </p>
                            </div>
                            <div
                              className={cn(
                                "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-none border",
                                selected
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-muted-foreground/40 bg-background"
                              )}
                            >
                              {selected && <RiCheckLine className="size-3" />}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          {props.activeSection === "danger" && (
            <div className="space-y-4">
              {props.appCode !== "angkorgate-console" && (
                <Card className="rounded-none border-border/60 bg-card shadow-none">
                  <CardHeader className="pb-2">
                    <CardTitle className="font-heading text-base font-semibold flex items-center gap-2">
                      <RiArrowLeftRightLine className="size-4 text-primary" />
                      Transfer to Another Workspace
                    </CardTitle>
                    <CardDescription className="font-sans text-xs">
                      Moves ONLY <code className="font-mono text-foreground">{props.appCode}</code> to another tenant workspace. Users, roles, and permissions stay in their current workspace unless transferred separately.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="gap-1.5 rounded-none font-mono text-xs"
                      onClick={() => setTransferOpen(true)}
                    >
                      <RiArrowLeftRightLine className="size-3.5" />
                      Transfer {props.appCode}
                    </Button>
                  </CardContent>
                </Card>
              )}

              <Card className="rounded-none border-destructive/35 bg-destructive/5 shadow-none">
                <CardHeader className="pb-2">
                  <CardTitle className="font-heading text-base font-semibold text-destructive">
                    Delete Client Application
                  </CardTitle>
                  <CardDescription className="font-sans text-xs">
                    This permanently removes <code className="font-mono text-foreground">{props.appCode}</code>, its OIDC configuration, secrets, and user access assignments. Existing applications relying on this Client ID will stop authenticating immediately.
                  </CardDescription>
                </CardHeader>
                <CardContent className="pt-2">
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    className="gap-1.5 rounded-none font-mono text-xs"
                    onClick={props.onDelete}
                    disabled={props.deletingApp}
                  >
                    {props.deletingApp ? (
                      <RiLoader4Line className="size-3.5 animate-spin" />
                    ) : (
                      <RiDeleteBinLine className="size-3.5" />
                    )}
                    Delete {props.appCode}
                  </Button>
                </CardContent>
              </Card>

              <TransferWorkspaceDialog
                open={transferOpen}
                onOpenChange={setTransferOpen}
                resourceKind="app"
                resourceLabel={props.name}
                resourceIdentifier={props.appCode}
                currentTenantId={props.tenantId}
                onConfirm={({ targetTenantId }) =>
                  transferAppWorkspaceAction(props.appCode, targetTenantId)
                }
              />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
