"use client"

import Link from "next/link"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { RiDragMove2Line, RiExternalLinkLine } from "@remixicon/react"
import {
  LOGIN_TEMPLATE_OPTIONS,
  type LoginTemplateId,
} from "../../types/branding.types"
import { BrandLogo } from "../brand-logo"
import { LoginTemplateWireframe } from "../login-template-picker"

export interface ContentLivePreviewProps {
  appName: string
  appDescription: string
  logoUrl: string
  logoSize: number | null
  sidebarLogoSize: number | null
  footerText: string
  loginTemplate: LoginTemplateId
  selectedDashboardRoles: string[]
}

export function ContentLivePreview({
  appName,
  appDescription,
  logoUrl,
  logoSize,
  sidebarLogoSize,
  footerText,
  loginTemplate,
  selectedDashboardRoles,
}: ContentLivePreviewProps) {
  const activeTemplateName =
    LOGIN_TEMPLATE_OPTIONS.find((t) => t.id === loginTemplate)?.name ??
    "Minimal Centered"

  return (
    <Card className="rounded-none border border-border/80 shadow-none xl:sticky xl:top-20">
      <CardHeader className="pb-3">
        <CardTitle className="font-heading text-base font-semibold">
          Live Brand Preview
        </CardTitle>
        <CardDescription className="font-mono text-xs">
          Instant preview across sidebar headers and the sign-in experience.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Sidebar Header Preview */}
        <div className="space-y-1.5 rounded-none border border-border/60 bg-sidebar p-3">
          <span className="block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Sidebar Brand Header
          </span>
          <div className="flex items-center gap-3 rounded-none border border-border/40 bg-card p-2">
            <div className="flex shrink-0 items-center justify-center rounded-none bg-transparent shadow-none">
              <BrandLogo
                logoUrl={logoUrl}
                sidebarLogoSize={sidebarLogoSize}
                surface="sidebar"
                maxWidth={140}
                alt="Logo"
              />
            </div>
            <div className="grid flex-1 text-left text-sm leading-tight">
              <span className="truncate font-heading font-semibold tracking-wide">
                {appName || "AngkorGate"}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                Admin Console
              </span>
            </div>
          </div>
        </div>

        {/* Login Card Preview */}
        <div className="space-y-3 rounded-none border border-border/60 bg-muted/20 p-4 text-center">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Login Screen
            </span>
            <Badge variant="outline" className="font-mono text-[10px]">
              {activeTemplateName}
            </Badge>
          </div>
          <LoginTemplateWireframe templateId={loginTemplate} active />
          <div className="flex flex-col items-center gap-2 pt-1">
            <div className="flex max-w-full items-center justify-center rounded-none bg-transparent shadow-none">
              <BrandLogo
                logoUrl={logoUrl}
                logoSize={logoSize}
                surface="login"
                maxWidth="100%"
                alt="Logo"
              />
            </div>
            <h3 className="font-heading text-base font-bold text-foreground leading-snug">
              Welcome to {appName || "AngkorGate"}
            </h3>
            <p className="font-mono text-xs text-muted-foreground leading-relaxed">
              {appDescription || "Enter your credentials to access the console"}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <Link
                href={`/settings/content/customizer?template=${loginTemplate}`}
                className="inline-flex items-center gap-1.5 rounded-none border border-primary/40 bg-primary/10 px-2.5 py-1 font-mono text-[11px] font-medium text-primary hover:bg-primary/15 transition-colors"
              >
                <RiDragMove2Line className="size-3" />
                <span>Customize Layout</span>
              </Link>
              <a
                href={`/login?template=${loginTemplate}&preview=1`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-none border border-border/60 bg-background px-2.5 py-1 font-mono text-[11px] text-primary hover:bg-muted/50 transition-colors"
              >
                <span>Live Preview</span>
                <RiExternalLinkLine className="size-3" />
              </a>
            </div>
          </div>
        </div>

        {/* Console Access Roles Preview */}
        <div className="space-y-1.5 rounded-none border border-border/60 bg-muted/20 p-3 font-mono text-xs">
          <span className="block text-[10px] uppercase tracking-wider text-muted-foreground">
            Authorized Console Roles
          </span>
          <div className="flex flex-wrap gap-1">
            {selectedDashboardRoles.map((r) => (
              <Badge
                key={r}
                variant="outline"
                className="border-primary/30 bg-card text-[10px]"
              >
                {r}
              </Badge>
            ))}
          </div>
        </div>

        {/* Footer Preview */}
        <div className="border-t border-border/40 pt-2 text-center font-mono text-[11px] text-muted-foreground">
          {footerText || "© 2026 AngkorGate Open Source"}
        </div>
      </CardContent>
    </Card>
  )
}
