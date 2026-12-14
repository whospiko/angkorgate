"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import {
  SidebarGroup,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "@/components/ui/sidebar"
import { cn } from "@/lib/utils"

const ACTIVE_SECONDARY_CLASS =
  "border-l-2 border-primary bg-primary/10 font-semibold text-foreground data-active:border-l-2 data-active:border-primary data-active:bg-primary/10 data-active:font-semibold data-active:text-foreground hover:bg-primary/15 hover:text-foreground"

export function NavSecondary({
  items,
  ...props
}: {
  items: {
    title: string
    url: string
    icon: React.ReactNode
  }[]
} & React.ComponentPropsWithoutRef<typeof SidebarGroup>) {
  const pathname = usePathname()

  return (
    <SidebarGroup {...props}>
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((item) => {
            const isActive =
              item.url.startsWith("/") &&
              (pathname === item.url || pathname.startsWith(`${item.url}/`))

            return (
              <SidebarMenuItem key={item.title}>
                <SidebarMenuButton
                  size="sm"
                  isActive={isActive}
                  className={cn(isActive && ACTIVE_SECONDARY_CLASS)}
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
              </SidebarMenuItem>
            )
          })}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  )
}
