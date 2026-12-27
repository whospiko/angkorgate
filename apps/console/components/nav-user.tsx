"use client"

import { useSyncExternalStore } from "react"
import { useAppColorMode } from "@/components/theme-provider"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"
import { Switch } from "@/components/ui/switch"
import {
  RiArrowUpDownLine,
  RiSunLine,
  RiMoonLine,
} from "@remixicon/react"
import { AccountSwitcherMenu, type SignedInAccountSummary } from "@/features/auth"
import { usePortal } from "@/components/portal-context"

export interface NavUserProps {
  user: {
    id?: string
    name: string
    email: string
    avatar?: string
    role?: string
    roles?: string[]
  }
  signedInAccounts?: SignedInAccountSummary[]
  signinPortalHref?: string
}

const emptySubscribe = () => () => {}

export function NavUser({
  user,
  signedInAccounts = [],
  signinPortalHref = "/login",
}: NavUserProps) {
  const { isMobile } = useSidebar()
  const { profilePortalHref } = usePortal()
  const { colorMode, resolvedTheme, setTheme } = useAppColorMode()
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  )

  const isDark = mounted ? resolvedTheme === "dark" : colorMode !== "light"

  const initials = user.name
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : user.email
    ? user.email.slice(0, 2).toUpperCase()
    : "AG"

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <SidebarMenuButton
                size="lg"
                className="aria-expanded:bg-muted aria-expanded:text-foreground"
              />
            }
          >
            <Avatar>
              {user.avatar ? (
                <AvatarImage
                  src={user.avatar}
                  alt={user.name}
                  keepMounted
                  className="data-[loading]:hidden data-[error]:hidden"
                />
              ) : null}
              <AvatarFallback className="font-mono text-xs">{initials}</AvatarFallback>
            </Avatar>
            <div className="grid flex-1 text-left text-sm leading-tight">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="truncate font-medium">{user.name}</span>
                {signedInAccounts.length > 1 ? (
                  <span className="shrink-0 border border-primary/40 bg-primary/15 px-1 py-0.5 font-mono text-[9px] font-semibold leading-none text-primary">
                    {signedInAccounts.length}
                  </span>
                ) : null}
              </div>
              <span className="truncate text-xs text-muted-foreground font-mono">{user.email}</span>
            </div>
            <RiArrowUpDownLine className="ml-auto size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-80 rounded-none border-border bg-card p-0 shadow-none"
            side={isMobile ? "bottom" : "right"}
            align="end"
            sideOffset={4}
          >
            <AccountSwitcherMenu
              activeUser={{
                id: user.id,
                fullName: user.name,
                email: user.email,
                avatarUrl: user.avatar,
                roles: user.roles ?? (user.role ? user.role.split(",").map((r) => r.trim()) : []),
              }}
              signedInAccounts={signedInAccounts}
              currentPortal="dashboard"
              manageAccountHref={profilePortalHref}
              addAccountHref={`${signinPortalHref}?add_account=1&redirect=${encodeURIComponent("/dashboard")}`}
              middleItems={
                <DropdownMenuItem
                  className="flex cursor-pointer items-center justify-between rounded-none px-3 py-2"
                  onClick={() => setTheme(isDark ? "light" : "dark")}
                >
                  <div className="flex items-center gap-2">
                    {isDark ? (
                      <RiMoonLine className="size-4 text-primary" />
                    ) : (
                      <RiSunLine className="size-4 text-amber-500" />
                    )}
                    <span className="font-mono text-xs">
                      {isDark ? "Dark Mode" : "Light Mode"}
                    </span>
                  </div>
                  <Switch
                    checked={isDark}
                    onCheckedChange={(checked) => setTheme(checked ? "dark" : "light")}
                    className="pointer-events-none scale-75"
                  />
                </DropdownMenuItem>
              }
            />
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
