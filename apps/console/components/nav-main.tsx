"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from "@/components/ui/sidebar"
import { cn } from "@/lib/utils"
import { RiArrowRightSLine } from "@remixicon/react"

const ACTIVE_LINK_CLASS =
  "border-l-2 border-primary bg-primary/10 font-semibold text-foreground data-active:border-l-2 data-active:border-primary data-active:bg-primary/10 data-active:font-semibold data-active:text-foreground hover:bg-primary/15 hover:text-foreground"

function isSubItemActive(
  pathname: string,
  url: string,
  allSubUrls: string[]
): boolean {
  if (!url.startsWith("/") || url.includes("?")) {
    return false
  }
  if (pathname === url) {
    return true
  }
  if (url === "/dashboard") {
    return false
  }
  if (!pathname.startsWith(`${url}/`)) {
    return false
  }
  // Avoid highlighting a parent prefix like /oidc when a sibling /oidc/discovery matches more specifically
  return !allSubUrls.some(
    (other) =>
      other !== url &&
      !other.includes("?") &&
      other.length > url.length &&
      (pathname === other || pathname.startsWith(`${other}/`))
  )
}

export function NavMain({
  items,
  label = "Navigation",
}: {
  label?: string
  items: {
    title: string
    url: string
    icon: React.ReactNode
    isActive?: boolean
    items?: {
      title: string
      url: string
      badge?: number | string
    }[]
  }[]
}) {
  const pathname = usePathname()
  const allSubUrls = items.flatMap((group) =>
    (group.items ?? []).map((sub) => sub.url)
  )

  return (
    <SidebarGroup>
      <SidebarGroupLabel>{label}</SidebarGroupLabel>
      <SidebarMenu>
        {items.map((item) => {
          const hasActiveSub = Boolean(
            item.items?.some((sub) =>
              isSubItemActive(pathname, sub.url, allSubUrls)
            )
          )
          const isGroupActive =
            !item.items?.length &&
            isSubItemActive(pathname, item.url, allSubUrls)

          return (
            <Collapsible
              key={item.title}
              defaultOpen={item.isActive || hasActiveSub}
              render={<SidebarMenuItem />}
            >
              <SidebarMenuButton
                isActive={isGroupActive}
                tooltip={item.title}
                className={cn(isGroupActive && ACTIVE_LINK_CLASS)}
                render={
                  item.url.startsWith("/") ? (
                    <Link href={item.url} />
                  ) : (
                    <a href={item.url} target="_blank" rel="noreferrer" />
                  )
                }
              >
                {item.icon}
                <span>{item.title}</span>
              </SidebarMenuButton>
              {item.items?.length ? (
                <>
                  <SidebarMenuAction
                    render={<CollapsibleTrigger />}
                    className="aria-expanded:rotate-90"
                  >
                    <RiArrowRightSLine />
                    <span className="sr-only">Toggle</span>
                  </SidebarMenuAction>
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {item.items.map((subItem) => {
                        const subActive = isSubItemActive(
                          pathname,
                          subItem.url,
                          allSubUrls
                        )
                        return (
                          <SidebarMenuSubItem key={subItem.title}>
                            <SidebarMenuSubButton
                              isActive={subActive}
                              className={cn(subActive && ACTIVE_LINK_CLASS)}
                              render={
                                subItem.url.startsWith("/") ? (
                                  <Link href={subItem.url} />
                                ) : (
                                  <a
                                    href={subItem.url}
                                    target="_blank"
                                    rel="noreferrer"
                                  />
                                )
                              }
                            >
                              <span className="flex-1 truncate">
                                {subItem.title}
                              </span>
                              {subItem.badge !== undefined && (
                                <span className="ml-auto shrink-0 rounded-none bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-amber-600 dark:text-amber-400">
                                  {subItem.badge}
                                </span>
                              )}
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        )
                      })}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </>
              ) : null}
            </Collapsible>
          )
        })}
      </SidebarMenu>
    </SidebarGroup>
  )
}
