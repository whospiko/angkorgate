"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { useAppColorMode } from "@/components/theme-provider"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet"
import { UserAvatar } from "@/components/user-avatar"
import { InterfaceThemeSwitcher } from "@/components/interface-theme-switcher"
import { BrandLogo } from "@/features/system"
import { AccountSwitcherMenu, type SignedInAccountSummary } from "@/features/auth"
import { NotificationBell } from "@/features/notifications"
import { AccountDeveloperRequestCard } from "@/features/developer-requests"
import {
  RiArrowLeftLine,
  RiBriefcase4Line,
  RiCheckLine,
  RiCloseLine,
  RiCodeBoxLine,
  RiDashboardLine,
  RiExternalLinkLine,
  RiFileCopyLine,
  RiHome4Line,
  RiLinksLine,
  RiMacbookLine,
  RiMenuLine,
  RiMoonLine,
  RiSearchLine,
  RiShieldKeyholeLine,
  RiSunLine,
  RiUserLine,
} from "@remixicon/react"
import type {
  AccountQuickAction,
  AccountSectionId,
  MfaStatus,
  MyLinkedOAuthOverview,
  MyWorkspaceData,
  PendingEmailChangeStatus,
  UserProfile,
} from "../types/account.types"
import {
  buildAccountSectionHref,
  filterAccountSearchItems,
  resolveAccountSection,
  type AccountSearchItem,
} from "../lib/account-navigation"
import { AccountHomeView } from "./account-home-view"
import { AccountProfileTab } from "./account-profile-tab"
import { AccountSecurityTab } from "./account-security-tab"
import { AccountSessionsTab } from "./account-sessions-tab"
import { AccountLinkedTab } from "./account-linked-tab"
import { AccountWorkspaceTab } from "./account-workspace-tab"

interface AccountPortalShellProps {
  initialProfile: UserProfile
  initialWorkspace?: MyWorkspaceData
  initialMfaStatus?: MfaStatus
  initialLinkedOAuth?: MyLinkedOAuthOverview
  initialPendingEmail?: PendingEmailChangeStatus
  initialSessionsCount?: number
  appName?: string
  logoUrl?: string
  sidebarLogoSize?: number | null
  canAccessDashboard?: boolean
  consolePortalHref?: string
  signinPortalHref?: string
  signedInAccounts?: SignedInAccountSummary[]
}

interface NavItemConfig {
  id: AccountSectionId
  label: string
  description: string
  icon: React.ReactNode
  badgeClass: string
  badgeCount?: number
}

export function AccountPortalShell({
  initialProfile,
  initialWorkspace,
  initialMfaStatus,
  initialLinkedOAuth,
  initialPendingEmail,
  initialSessionsCount,
  appName = "AngkorGate",
  logoUrl,
  sidebarLogoSize,
  canAccessDashboard = false,
  consolePortalHref = "/dashboard",
  signinPortalHref = "/login",
  signedInAccounts = [],
}: AccountPortalShellProps) {
  const searchParams = useSearchParams()
  const returnUrl = searchParams.get("return_url")
  const clientAppName = searchParams.get("app_name") || "Your Application"

  const [profile, setProfile] = useState<UserProfile>(initialProfile)
  const [mfaStatus, setMfaStatus] = useState<MfaStatus>(
    initialMfaStatus ?? {
      isEnabled: initialProfile.mfaEnabled,
      enabledAt: null,
      lastUsedAt: null,
      remainingBackupCodes: 0,
    }
  )
  const [activeSection, setActiveSection] = useState<AccountSectionId>(() =>
    resolveAccountSection(searchParams.get("tab"))
  )
  const [quickAction, setQuickAction] = useState<AccountQuickAction>(null)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  // Google Account-style search bar state
  const [searchQuery, setSearchQuery] = useState("")
  const [searchFocused, setSearchFocused] = useState(false)
  const searchContainerRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  const [copiedId, setCopiedId] = useState(false)
  const { resolvedTheme, setTheme } = useAppColorMode()

  const workspaceData: MyWorkspaceData = initialWorkspace ?? {
    employee: null,
    schedules: [],
    overrides: [],
    leaveRequests: [],
    teamApprovals: [],
    attendance: [],
    balances: null,
  }

  const linkedOAuthData: MyLinkedOAuthOverview = initialLinkedOAuth ?? {
    accounts: [],
    availableProviders: [],
  }

  const pendingApprovalsCount = workspaceData.teamApprovals.filter(
    (a) => a.status === "PENDING"
  ).length

  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search)
      setActiveSection(resolveAccountSection(params.get("tab")))
    }
    window.addEventListener("popstate", handlePopState)
    return () => window.removeEventListener("popstate", handlePopState)
  }, [])

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setSearchFocused(false)
      }
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        searchInputRef.current?.focus()
        setSearchFocused(true)
      } else if (e.key === "Escape") {
        setSearchFocused(false)
      }
    }
    document.addEventListener("mousedown", handleOutside)
    window.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("mousedown", handleOutside)
      window.removeEventListener("keydown", handleKeyDown)
    }
  }, [])

  const searchResults = useMemo(
    () => filterAccountSearchItems(searchQuery, Boolean(workspaceData.employee)),
    [searchQuery, workspaceData.employee]
  )

  const navigateToSection = (
    section: AccountSectionId,
    action?: AccountQuickAction
  ) => {
    setActiveSection(section)
    setQuickAction(action ?? null)
    setMobileNavOpen(false)
    setSearchFocused(false)
    if (typeof window !== "undefined") {
      const targetUrl = new URL(window.location.href)
      if (section === "home") {
        targetUrl.searchParams.delete("tab")
      } else {
        targetUrl.searchParams.set("tab", section)
      }
      window.history.replaceState(null, "", targetUrl.toString())
    }
  }

  const handleSelectSearchItem = (item: AccountSearchItem) => {
    setSearchQuery("")
    navigateToSection(item.section, item.action ?? null)
  }

  const handleCopyAccountId = () => {
    navigator.clipboard.writeText(profile.id)
    setCopiedId(true)
    setTimeout(() => setCopiedId(false), 2000)
  }

  const navItems: NavItemConfig[] = [
    {
      id: "home",
      label: "Home",
      description: "Account summary and posture",
      icon: <RiHome4Line className="size-4" />,
      badgeClass: "border-primary/30 bg-primary/15 text-primary",
    },
    {
      id: "profile",
      label: "Personal info",
      description: "Basic info, avatar, and contact details",
      icon: <RiUserLine className="size-4" />,
      badgeClass:
        "border-cyan-500/30 bg-cyan-500/15 text-cyan-600 dark:text-cyan-400",
    },
    {
      id: "security",
      label: "Security & sign-in",
      description: "Password, passkeys, and 2FA authenticator",
      icon: <RiShieldKeyholeLine className="size-4" />,
      badgeClass:
        "border-emerald-500/30 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
    },
    {
      id: "sessions",
      label: "Your devices",
      description: "Active browser sessions and sign-outs",
      icon: <RiMacbookLine className="size-4" />,
      badgeClass:
        "border-violet-500/30 bg-violet-500/15 text-violet-600 dark:text-violet-400",
      badgeCount: initialSessionsCount,
    },
    {
      id: "linked",
      label: "Linked accounts",
      description: "Connected third-party OAuth providers",
      icon: <RiLinksLine className="size-4" />,
      badgeClass:
        "border-sky-500/30 bg-sky-500/15 text-sky-600 dark:text-sky-400",
      badgeCount: linkedOAuthData.accounts.length || undefined,
    },
    {
      id: "workspace",
      label: "My Workspace",
      description: "Shifts, clock in/out, and leave requests",
      icon: <RiBriefcase4Line className="size-4" />,
      badgeClass:
        "border-amber-500/30 bg-amber-500/15 text-amber-600 dark:text-amber-400",
      badgeCount: pendingApprovalsCount || undefined,
    },
    {
      id: "developer",
      label: "Developer access",
      description: "Create your own workspaces, apps, and API keys",
      icon: <RiCodeBoxLine className="size-4" />,
      badgeClass:
        "border-indigo-500/30 bg-indigo-500/15 text-indigo-600 dark:text-indigo-400",
    },
  ]

  const currentNavMeta =
    navItems.find((n) => n.id === activeSection) ?? navItems[0]

  const renderSidebarNav = () => (
    <div className="flex h-full flex-col justify-between py-4">
      <div className="space-y-1 px-2">
        <p className="px-3 pb-2 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          AngkorGate Account
        </p>
        <nav aria-label="Account sections" className="space-y-1">
          {navItems.map((item) => {
            const isActive = activeSection === item.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateToSection(item.id)}
                className={`flex w-full cursor-pointer items-center justify-between gap-2.5 rounded-none px-3 py-2.5 text-left text-sm transition-colors ${
                  isActive
                    ? "border-l-2 border-primary bg-primary/10 font-semibold text-foreground"
                    : "border-l-2 border-transparent text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                }`}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span
                    className={`flex size-7 shrink-0 items-center justify-center rounded-none border ${item.badgeClass}`}
                  >
                    {item.icon}
                  </span>
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badgeCount === "number" && item.badgeCount > 0 ? (
                  <span className="shrink-0 border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] leading-none text-muted-foreground">
                    {item.badgeCount}
                  </span>
                ) : null}
              </button>
            )
          })}
        </nav>
      </div>

      {/* Sidebar Bottom Legal & Utility Links */}
      <div className="space-y-3 border-t border-border px-4 pt-4">
        <button
          type="button"
          onClick={handleCopyAccountId}
          className="flex w-full cursor-pointer items-center justify-between border border-border bg-card px-2.5 py-1.5 font-mono text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
        >
          <span className="truncate">ID: {profile.id.slice(0, 12)}...</span>
          {copiedId ? (
            <RiCheckLine className="size-3.5 shrink-0 text-emerald-500" />
          ) : (
            <RiFileCopyLine className="size-3.5 shrink-0" />
          )}
        </button>

        <div className="flex items-center gap-3 font-mono text-[11px] text-muted-foreground">
          <Link href="/privacy" className="hover:text-foreground hover:underline">
            Privacy
          </Link>
          <span>·</span>
          <Link href="/terms" className="hover:text-foreground hover:underline">
            Terms
          </Link>
          {canAccessDashboard ? (
            <>
              <span>·</span>
              {consolePortalHref.startsWith("/") ? (
                <Link href={consolePortalHref} className="hover:text-foreground hover:underline">
                  Console
                </Link>
              ) : (
                <a href={consolePortalHref} className="hover:text-foreground hover:underline">
                  Console
                </a>
              )}
            </>
          ) : null}
        </div>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      {/* Top Bar matching Console SiteHeader (h-12, sharp 0px Fluent 2) */}
      <header className="sticky top-0 z-50 flex h-12 w-full items-center border-b border-border bg-card shadow-none">
        <div className="flex h-12 w-full items-center justify-between gap-2 px-3 sm:px-4">
          {/* Left: Mobile drawer + Brand + Return Link */}
          <div className="flex shrink-0 items-center gap-2">
            <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
              <SheetTrigger
                render={
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label="Open account navigation"
                    className="h-8 w-8 rounded-none md:hidden"
                  />
                }
              >
                <RiMenuLine className="size-4" />
              </SheetTrigger>
              <SheetContent side="left" className="w-72 p-0 bg-sidebar">
                <SheetHeader className="border-b border-border px-4 py-3">
                  <SheetTitle className="flex items-center gap-2 font-heading text-sm font-semibold">
                    <BrandLogo
                      logoUrl={logoUrl}
                      sidebarLogoSize={sidebarLogoSize}
                      surface="compact"
                      maxWidth={120}
                      alt={appName}
                    />
                    <span>{appName}</span>
                  </SheetTitle>
                </SheetHeader>
                {renderSidebarNav()}
              </SheetContent>
            </Sheet>

            <Link
              href={buildAccountSectionHref("home")}
              onClick={(e) => {
                e.preventDefault()
                navigateToSection("home")
              }}
              className="flex items-center gap-2 font-heading text-sm font-semibold tracking-tight text-foreground"
            >
              <BrandLogo
                logoUrl={logoUrl}
                sidebarLogoSize={sidebarLogoSize}
                surface="header"
                maxWidth={140}
                alt={appName}
              />
              <span className="hidden sm:inline">{appName}</span>
              <Badge
                variant="outline"
                className="hidden border-border bg-muted/50 font-mono text-[10px] font-normal text-muted-foreground md:inline-flex"
              >
                Account
              </Badge>
            </Link>

            {returnUrl ? (
              <div className="hidden items-center border-l border-border pl-3 lg:flex">
                <a
                  href={returnUrl}
                  className="inline-flex items-center gap-1.5 border border-primary/30 bg-primary/10 px-2.5 py-1 font-mono text-[11px] font-medium text-primary transition-colors hover:bg-primary/20"
                >
                  <RiArrowLeftLine className="size-3.5" />
                  Return to {clientAppName}
                </a>
              </div>
            ) : null}
          </div>

          {/* Center: Google Account-style Search Bar */}
          <div
            ref={searchContainerRef}
            className="relative flex min-w-0 flex-1 justify-center px-1 sm:px-4"
          >
            <div className="relative w-full max-w-md">
              <RiSearchLine className="pointer-events-none absolute top-2.5 left-3 size-3.5 text-muted-foreground" />
              <Input
                ref={searchInputRef}
                value={searchQuery}
                onFocus={() => setSearchFocused(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setSearchFocused(true)
                }}
                placeholder="Search AngkorGate Account..."
                aria-label="Search AngkorGate Account"
                className="h-8 w-full rounded-none border-input bg-background pr-14 pl-8 text-xs"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute top-2 right-2 text-muted-foreground hover:text-foreground"
                >
                  <RiCloseLine className="size-4" />
                </button>
              ) : (
                <kbd className="pointer-events-none absolute top-1.5 right-2 hidden border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-block">
                  ⌘K
                </kbd>
              )}

              {searchFocused ? (
                <div className="absolute top-9 left-0 z-50 w-full border border-border bg-popover text-popover-foreground">
                  <div className="border-b border-border px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                    {searchQuery.trim()
                      ? `Matching settings (${searchResults.length})`
                      : "Quick jump"}
                  </div>
                  {searchResults.length === 0 ? (
                    <div className="px-3 py-4 text-center font-mono text-xs text-muted-foreground">
                      No account settings matched &ldquo;{searchQuery}&rdquo;
                    </div>
                  ) : (
                    <div className="max-h-72 divide-y divide-border overflow-y-auto">
                      {searchResults.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectSearchItem(item)}
                          className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-muted/60"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-foreground">
                              {item.title}
                            </p>
                            <p className="truncate text-[11px] text-muted-foreground">
                              {item.description}
                            </p>
                          </div>
                          <Badge
                            variant="secondary"
                            className="shrink-0 font-mono text-[10px] capitalize"
                          >
                            {item.section}
                          </Badge>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </div>

          {/* Right: Admin Console link + Theme toggle + User menu */}
          <div className="flex shrink-0 items-center gap-1.5">
            {canAccessDashboard ? (
              consolePortalHref.startsWith("/") ? (
                <Link
                  href={consolePortalHref}
                  className="hidden items-center gap-1.5 px-2.5 py-1.5 font-mono text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:inline-flex"
                >
                  <RiDashboardLine className="size-3.5 text-primary" />
                  <span>Admin Console</span>
                </Link>
              ) : (
                <a
                  href={consolePortalHref}
                  className="hidden items-center gap-1.5 px-2.5 py-1.5 font-mono text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:inline-flex"
                >
                  <RiDashboardLine className="size-3.5 text-primary" />
                  <span>Admin Console</span>
                </a>
              )
            ) : null}

            <NotificationBell />
            <InterfaceThemeSwitcher />

            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-none text-muted-foreground hover:text-foreground"
              onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
              title="Toggle theme"
              aria-label="Toggle theme"
            >
              {resolvedTheme === "dark" ? (
                <RiSunLine className="size-4" />
              ) : (
                <RiMoonLine className="size-4" />
              )}
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger
                render={<button type="button" />}
                className="relative flex cursor-pointer items-center gap-2 rounded-none focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <UserAvatar
                  src={profile.avatarUrl}
                  fallbackSeed={profile.id || profile.email}
                  name={profile.fullName}
                  email={profile.email}
                  className="size-8 border border-border bg-muted"
                  fallbackClassName="text-xs font-bold text-primary font-mono"
                />
                {signedInAccounts.length > 1 ? (
                  <span className="border border-primary/40 bg-primary/15 px-1 py-0.5 font-mono text-[9px] font-semibold leading-none text-primary">
                    {signedInAccounts.length}
                  </span>
                ) : null}
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-80 rounded-none border-border bg-card p-0 shadow-none"
              >
                <AccountSwitcherMenu
                  activeUser={{
                    id: profile.id,
                    fullName: profile.fullName,
                    email: profile.email,
                    avatarUrl: profile.avatarUrl,
                    roles: profile.roles,
                  }}
                  signedInAccounts={signedInAccounts}
                  currentPortal="account"
                  manageAccountHref="/account"
                  addAccountHref={`${signinPortalHref}?add_account=1&redirect=${encodeURIComponent("/account")}`}
                  onManageAccountClick={() => navigateToSection("home")}
                  middleItems={
                    <>
                      <DropdownMenuItem
                        onClick={() => navigateToSection("profile")}
                        className="cursor-pointer rounded-none px-3 py-2"
                      >
                        <RiUserLine className="mr-2 size-4 text-primary" />
                        <span>Personal info</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => navigateToSection("security")}
                        className="cursor-pointer rounded-none px-3 py-2"
                      >
                        <RiShieldKeyholeLine className="mr-2 size-4 text-primary" />
                        <span>Security &amp; sign-in</span>
                      </DropdownMenuItem>
                      {canAccessDashboard ? (
                        <DropdownMenuItem
                          render={
                            consolePortalHref.startsWith("/") ? (
                              <Link href={consolePortalHref} />
                            ) : (
                              <a href={consolePortalHref} />
                            )
                          }
                          className="cursor-pointer rounded-none px-3 py-2"
                        >
                          <RiDashboardLine className="mr-2 size-4 text-primary" />
                          <span>Admin Console</span>
                        </DropdownMenuItem>
                      ) : null}
                      {returnUrl ? (
                        <DropdownMenuItem
                          render={<a href={returnUrl} />}
                          className="cursor-pointer rounded-none px-3 py-2"
                        >
                          <RiExternalLinkLine className="mr-2 size-4 text-primary" />
                          <span>Back to {clientAppName}</span>
                        </DropdownMenuItem>
                      ) : null}
                    </>
                  }
                />
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </header>

      {/* Mobile Return Banner */}
      {returnUrl ? (
        <div className="flex items-center justify-between border-b border-primary/20 bg-primary/10 px-4 py-2 lg:hidden">
          <span className="font-mono text-xs text-muted-foreground">
            Linked from {clientAppName}
          </span>
          <a
            href={returnUrl}
            className="inline-flex items-center gap-1 font-mono text-xs font-medium text-primary underline"
          >
            Return <RiArrowLeftLine className="size-3" />
          </a>
        </div>
      ) : null}

      {/* Mobile Horizontal Quick Nav (< md) */}
      <nav
        aria-label="Mobile account sections"
        className="flex items-center gap-1 overflow-x-auto border-b border-border bg-card px-3 py-2 md:hidden"
      >
        {navItems.map((item) => {
          const isActive = activeSection === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateToSection(item.id)}
              className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 px-2.5 py-1.5 text-xs transition-colors ${
                isActive
                  ? "border-b-2 border-primary bg-primary/10 font-semibold text-foreground"
                  : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          )
        })}
      </nav>

      {/* Google Account-style Two-Column Body */}
      <div className="flex flex-1">
        {/* Persistent Left Navigation Rail (visible from md: 768px+ like Google Account) */}
        <aside className="hidden w-56 shrink-0 border-r border-border bg-sidebar/60 md:block lg:w-64">
          <div className="sticky top-12 h-[calc(100vh-3rem)] overflow-y-auto">
            {renderSidebarNav()}
          </div>
        </aside>

        {/* Main Content Canvas */}
        <main className="@container min-w-0 flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <div className="mx-auto w-full max-w-4xl space-y-6">
            {activeSection !== "home" ? (
              <div className="border-b border-border pb-4">
                <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                  {currentNavMeta.label}
                </h1>
                <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
                  {currentNavMeta.description}
                </p>
              </div>
            ) : null}

            {activeSection === "home" ? (
              <AccountHomeView
                profile={profile}
                mfaStatus={mfaStatus}
                linkedOAuth={linkedOAuthData}
                workspace={workspaceData}
                sessionsCount={initialSessionsCount}
                onNavigate={navigateToSection}
              />
            ) : null}

            {activeSection === "profile" ? (
              <AccountProfileTab
                profile={profile}
                initialPendingEmail={initialPendingEmail}
                quickAction={quickAction}
                onQuickActionHandled={() => setQuickAction(null)}
                onProfileUpdated={(updated) => setProfile(updated)}
                onOpenWorkspace={() => navigateToSection("workspace")}
              />
            ) : null}

            {activeSection === "security" ? (
              <AccountSecurityTab
                profile={profile}
                initialMfaStatus={mfaStatus}
                quickAction={quickAction}
                onQuickActionHandled={() => setQuickAction(null)}
                onMfaChanged={(enabled) => {
                  setMfaStatus((prev) => ({ ...prev, isEnabled: enabled }))
                  setProfile((prev) => ({ ...prev, mfaEnabled: enabled }))
                }}
              />
            ) : null}

            {activeSection === "sessions" ? <AccountSessionsTab /> : null}

            {activeSection === "linked" ? (
              <AccountLinkedTab initialData={linkedOAuthData} />
            ) : null}

            {activeSection === "workspace" ? (
              <AccountWorkspaceTab
                initialData={workspaceData}
                canAccessDashboard={canAccessDashboard}
                userEmail={profile.email}
              />
            ) : null}

            {activeSection === "developer" ? (
              <AccountDeveloperRequestCard
                userRoles={profile.roles}
                consoleHref={consolePortalHref}
              />
            ) : null}
          </div>
        </main>
      </div>
    </div>
  )
}
