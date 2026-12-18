"use client"

import { useMemo } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  RiArrowLeftLine,
  RiArrowRightUpLine,
  RiBookOpenLine,
  RiCommandLine,
  RiCompass3Line,
  RiDashboardLine,
  RiLoginBoxLine,
  RiShieldUserLine,
  RiTerminalBoxLine,
} from "@remixicon/react"
import {
  resolveEffectiveCustomization,
  type LoginCustomizationMap,
  type LoginTemplateCustomization,
  type ResolvedLoginTemplateCustomization,
} from "../types/login-customization"
import {
  resolveLoginTemplate,
  type LoginTemplateId,
} from "../types/login-templates"
import { BrandLogo } from "@/features/system/components/brand-logo"
import type { LoginBrandingData } from "./login-auth-surface"
import { DraggableCardFrame } from "./login-templates/draggable-card-frame"
import {
  LoginBackgroundBackdrop,
  buildCardSurfaceStyle,
  buildLoginThemeStyle,
  buildSplitPanelBackgroundStyle,
  getButtonStyleClass,
  getCardBlurClass,
  getCardRadiusClass,
  getCardShadowClass,
  getCardWidthClass,
} from "./login-templates/style-utils"

export interface NotFoundExperienceProps {
  branding?: LoginBrandingData | null
  template?: LoginTemplateId | string | null
  embedded?: boolean
  className?: string
}

export interface NotFoundExperienceShellProps extends NotFoundExperienceProps {
  activeTemplate: LoginTemplateId
  customization: ResolvedLoginTemplateCustomization
  pathname: string
  onGoBack?: () => void
}

interface QuickDestination {
  title: string
  shortLabel: string
  subtitle: string
  href: string
  icon: typeof RiDashboardLine
  external: boolean
}

const QUICK_DESTINATIONS: readonly QuickDestination[] = [
  {
    title: "Dashboard",
    shortLabel: "Dashboard",
    subtitle: "Overview & portals",
    href: "/dashboard",
    icon: RiDashboardLine,
    external: false,
  },
  {
    title: "API Explorer",
    shortLabel: "API Explorer",
    subtitle: "Swagger endpoints",
    href: "/api-explorer",
    icon: RiTerminalBoxLine,
    external: false,
  },
  {
    title: "Account Portal",
    shortLabel: "Account",
    subtitle: "Profile & security",
    href: "/account",
    icon: RiShieldUserLine,
    external: false,
  },
  {
    title: "Online Docs",
    shortLabel: "Online Docs",
    subtitle: "Guides & SDKs",
    href: "https://angkorgate-site-doc.vercel.app",
    icon: RiBookOpenLine,
    external: true,
  },
] as const

function resolveBrandingCopy(branding?: LoginBrandingData | null) {
  return {
    appName: branding?.appName || "AngkorGate",
    logoUrl: branding?.logoUrl ?? null,
    logoSize: branding?.logoSize ?? null,
    organizationName: branding?.organizationName || null,
    supportEmail: branding?.supportEmail || null,
    footerText: branding?.footerText || null,
  }
}

function NotFoundBrandMark({
  logoUrl,
  logoSize,
  appName,
  size = "md",
}: {
  logoUrl?: string | null
  logoSize?: number | null
  appName: string
  size?: "sm" | "md"
}) {
  const surface = size === "sm" ? "compact" : "login"
  const maxWidth = size === "sm" ? 120 : "100%"

  return (
    <Link href="/" className="inline-flex max-w-full items-center gap-2 font-medium">
      <div className="flex max-w-full shrink-0 items-center justify-center rounded-none bg-transparent shadow-none">
        <BrandLogo
          logoUrl={logoUrl}
          logoSize={logoSize}
          surface={surface}
          maxWidth={maxWidth}
          alt={appName}
        />
      </div>
      <span className="sr-only">{appName}</span>
    </Link>
  )
}

function NotFoundLegalFooter({
  footerText,
  supportEmail,
  align = "center",
}: {
  footerText?: string | null
  supportEmail?: string | null
  align?: "center" | "left"
}) {
  return (
    <div
      className={cn(
        "space-y-1.5 font-mono text-xs text-muted-foreground",
        align === "center" ? "text-center" : "text-left"
      )}
    >
      <div
        className={cn(
          "flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]",
          align === "center" ? "justify-center" : "justify-start"
        )}
      >
        <Link
          href="/terms"
          className="underline underline-offset-4 hover:text-primary"
        >
          Terms of Service
        </Link>
        <Link
          href="/privacy"
          className="underline underline-offset-4 hover:text-primary"
        >
          Privacy Policy
        </Link>
      </div>
      {(footerText || supportEmail) && (
        <div
          className={cn(
            "flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground/85",
            align === "center" ? "justify-center" : "justify-start"
          )}
        >
          {footerText && <span>{footerText}</span>}
          {supportEmail && (
            <a
              href={`mailto:${supportEmail}`}
              className="underline underline-offset-4 hover:text-primary"
            >
              {supportEmail}
            </a>
          )}
        </div>
      )}
    </div>
  )
}

function parseSearchParamCustomization(
  rawConfig: string | null
): LoginCustomizationMap | LoginTemplateCustomization | null {
  if (!rawConfig) return null
  try {
    const parsed: unknown = JSON.parse(rawConfig)
    return parsed && typeof parsed === "object"
      ? (parsed as LoginCustomizationMap | LoginTemplateCustomization)
      : null
  } catch {
    return null
  }
}

function NotFoundRouteBar({
  pathname,
  terminal = false,
}: {
  pathname: string
  terminal?: boolean
}) {
  return (
    <div
      className={cn(
        "flex w-full items-center justify-between gap-2.5 rounded-none border px-3 py-2 font-mono text-xs",
        terminal
          ? "border-border/90 bg-background/90"
          : "border-border/75 bg-muted/40"
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        <span className="shrink-0 rounded-none bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
          GET
        </span>
        <span className="truncate text-foreground">{pathname || "/"}</span>
      </div>
      <span className="shrink-0 font-semibold text-amber-600 dark:text-amber-400">
        {terminal ? "→ 404" : "404"}
      </span>
    </div>
  )
}

function NotFoundActionGroup({
  buttonStyleClass,
  onGoBack,
  align = "center",
}: {
  buttonStyleClass: string
  onGoBack?: () => void
  align?: "center" | "left"
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-2.5",
        align === "center" ? "justify-center" : "justify-start"
      )}
    >
      <Button
        render={<Link href="/dashboard" />}
        className={cn("gap-2 font-mono text-xs", buttonStyleClass)}
      >
        <RiDashboardLine className="size-4" />
        Back to Dashboard
      </Button>
      <Button
        type="button"
        variant="outline"
        onClick={onGoBack}
        className="gap-1.5 font-mono text-xs"
      >
        <RiArrowLeftLine className="size-4" />
        Go Back
      </Button>
    </div>
  )
}

function NotFoundQuickLinks({
  align = "center",
}: {
  align?: "center" | "left"
}) {
  const linkClass =
    "inline-flex items-center gap-1 rounded-none border border-border/70 bg-muted/35 px-2.5 py-1 font-mono text-[11px] text-muted-foreground transition-colors hover:border-primary/45 hover:text-foreground"

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-1.5",
        align === "center" ? "justify-center" : "justify-start"
      )}
    >
      <Link href="/login" className={linkClass}>
        <RiLoginBoxLine className="size-3 text-primary" />
        <span>Sign In</span>
      </Link>
      {QUICK_DESTINATIONS.slice(1).map((item) => {
        const Icon = item.icon
        if (item.external) {
          return (
            <a
              key={item.title}
              href={item.href}
              target="_blank"
              rel="noreferrer"
              className={linkClass}
            >
              <Icon className="size-3 text-primary" />
              <span>{item.shortLabel}</span>
              <RiArrowRightUpLine className="size-3 opacity-70" />
            </a>
          )
        }
        return (
          <Link key={item.title} href={item.href} className={linkClass}>
            <Icon className="size-3 text-primary" />
            <span>{item.shortLabel}</span>
          </Link>
        )
      })}
    </div>
  )
}

function NotFoundCardContent({
  appName,
  logoUrl,
  logoSize,
  organizationName,
  supportEmail,
  footerText,
  pathname,
  buttonStyleClass,
  onGoBack,
  align = "center",
  hideBrandMark = false,
  hideFooter = false,
  terminal = false,
}: {
  appName: string
  logoUrl?: string | null
  logoSize?: number | null
  organizationName: string | null
  supportEmail: string | null
  footerText: string | null
  pathname: string
  buttonStyleClass: string
  onGoBack?: () => void
  align?: "center" | "left"
  hideBrandMark?: boolean
  hideFooter?: boolean
  terminal?: boolean
}) {
  const isCentered = align === "center"

  return (
    <div
      className={cn(
        "flex flex-col gap-5",
        isCentered ? "items-center text-center" : "items-start text-left"
      )}
    >
      {!hideBrandMark && (
        <div
          className={cn(
            "flex flex-col gap-2.5",
            isCentered ? "items-center" : "items-start"
          )}
        >
          <span className="inline-flex items-center gap-1.5 rounded-none border border-primary/30 bg-primary/10 px-2.5 py-0.5 font-mono text-[10px] font-medium text-primary">
            <span className="size-1.5 rounded-full bg-primary" />
            {(organizationName || appName)} &bull; Gateway 404
          </span>
          <NotFoundBrandMark
            logoUrl={logoUrl}
            logoSize={logoSize}
            appName={appName}
            size="md"
          />
        </div>
      )}

      <div className="space-y-1.5">
        <div
          className={cn(
            "flex items-center gap-2",
            isCentered ? "justify-center" : "justify-start"
          )}
        >
          <Badge
            variant="outline"
            className="border-primary/35 bg-primary/10 font-mono text-[10px] font-semibold text-primary"
          >
            HTTP 404
          </Badge>
          <span className="font-mono text-[11px] text-muted-foreground">
            Route Unresolved
          </span>
        </div>

        <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
          Page not found
        </h1>
        <p className="font-mono text-xs leading-relaxed text-muted-foreground">
          The requested path does not match an active route in {appName}.
        </p>
      </div>

      <NotFoundRouteBar pathname={pathname} terminal={terminal} />

      <NotFoundActionGroup
        buttonStyleClass={buttonStyleClass}
        onGoBack={onGoBack}
        align={align}
      />

      <NotFoundQuickLinks align={align} />

      {!hideFooter && (
        <div className="w-full border-t border-border/60 pt-3">
          <NotFoundLegalFooter
            footerText={footerText}
            supportEmail={supportEmail}
            align={align}
          />
        </div>
      )}
    </div>
  )
}

export function NotFoundExperienceShell({
  activeTemplate,
  customization,
  branding,
  pathname,
  embedded = false,
  className,
  onGoBack,
}: NotFoundExperienceShellProps) {
  const { appName, logoUrl, logoSize, organizationName, supportEmail, footerText } =
    resolveBrandingCopy(branding)
  const { style, copy, splitDirection } = customization
  const themeStyle = buildLoginThemeStyle(style)
  const cardSurfaceStyle = buildCardSurfaceStyle(style)
  const splitPanelStyle = buildSplitPanelBackgroundStyle(style)
  const hasCustomBgColor = Boolean(
    style.backgroundColor || style.backgroundSecondaryColor
  )
  const hasCustomGradient = Boolean(
    style.backgroundColor &&
      style.backgroundSecondaryColor &&
      style.backgroundMode !== "solid"
  )
  const showSplitCardChrome =
    style.cardShadow !== "flat" || Boolean(style.cardBackgroundColor)
  const cardRadius = getCardRadiusClass(style.cardRadius)
  const cardShadow = getCardShadowClass(style.cardShadow)
  const cardBlur = getCardBlurClass(style.cardBlur)
  const cardWidth = getCardWidthClass(style.cardWidth)
  const buttonStyleClass = getButtonStyleClass(style.buttonStyle)
  const resolvedFooterText = copy.customFooterText || footerText

  if (embedded) {
    return (
      <div
        data-not-found-template={activeTemplate}
        data-not-found-embedded="true"
        style={themeStyle}
        className={cn(
          "relative flex min-h-[70vh] w-full flex-1 flex-col items-center justify-center overflow-hidden rounded-none border border-border/60 bg-background/60 p-6 sm:p-10",
          className
        )}
      >
        <LoginBackgroundBackdrop
          mode={style.backgroundMode}
          hasCustomBgColor={hasCustomBgColor}
        />
        <div
          style={cardSurfaceStyle}
          className={cn(
            "relative z-10 w-full border border-border/80 bg-card p-6 sm:p-8",
            style.cardBlur !== "none" && "bg-card/85",
            cardWidth,
            cardRadius,
            cardShadow,
            cardBlur
          )}
        >
          <NotFoundCardContent
            appName={appName}
            logoUrl={logoUrl}
            logoSize={logoSize}
            organizationName={organizationName}
            supportEmail={supportEmail}
            footerText={resolvedFooterText}
            pathname={pathname}
            buttonStyleClass={buttonStyleClass}
            onGoBack={onGoBack}
            align="center"
            hideFooter
          />
        </div>
      </div>
    )
  }

  switch (activeTemplate) {
    case "glass-aurora": {
      const useNativeAurora =
        style.backgroundMode === "default" || style.backgroundMode === "aurora"
      return (
        <div
          data-not-found-template="glass-aurora"
          style={themeStyle}
          className={cn(
            "relative flex min-h-svh w-full flex-col overflow-hidden bg-[#eef0fb] dark:bg-[#191b24]",
            className
          )}
        >
          {useNativeAurora ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden"
            >
              <div className="absolute -left-24 -top-28 h-[34rem] w-[34rem] rounded-full bg-[radial-gradient(circle,color-mix(in_oklch,var(--primary)_42%,transparent),transparent_68%)] blur-3xl dark:bg-[radial-gradient(circle,color-mix(in_oklch,var(--primary)_48%,transparent),transparent_68%)]" />
              <div className="absolute -right-24 top-1/4 h-[30rem] w-[30rem] rounded-full bg-[radial-gradient(circle,oklch(0.76_0.13_225_/_0.38),transparent_68%)] blur-3xl dark:bg-[radial-gradient(circle,oklch(0.68_0.15_225_/_0.30),transparent_68%)]" />
              <div className="absolute -bottom-32 left-1/3 h-[32rem] w-[32rem] rounded-full bg-[radial-gradient(circle,oklch(0.72_0.16_315_/_0.30),transparent_70%)] blur-3xl dark:bg-[radial-gradient(circle,oklch(0.62_0.18_310_/_0.32),transparent_70%)]" />
              <div className="absolute inset-0 bg-[radial-gradient(color-mix(in_oklch,var(--foreground)_7%,transparent)_1px,transparent_1px)] bg-[size:24px_24px] opacity-55" />
            </div>
          ) : (
            <LoginBackgroundBackdrop
              mode={style.backgroundMode}
              hasCustomBgColor={hasCustomBgColor}
            />
          )}

          <main className="relative z-10 flex w-full flex-1 flex-col px-4 py-10 sm:px-6">
            <DraggableCardFrame
              cardX={style.cardX}
              cardY={style.cardY}
              cardClassName={cardWidth}
            >
              <div
                style={cardSurfaceStyle}
                className={cn(
                  "relative w-full overflow-hidden border border-white/65 bg-white/75 p-6 sm:p-8 dark:border-white/15 dark:bg-card/65",
                  cardRadius,
                  cardShadow,
                  cardBlur
                )}
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/80 to-transparent"
                />
                <NotFoundCardContent
                  appName={appName}
                  logoUrl={logoUrl}
                  logoSize={logoSize}
                  organizationName={organizationName}
                  supportEmail={supportEmail}
                  footerText={resolvedFooterText}
                  pathname={pathname}
                  buttonStyleClass={buttonStyleClass}
                  onGoBack={onGoBack}
                  align="center"
                />
              </div>
            </DraggableCardFrame>
          </main>
        </div>
      )
    }

    case "terminal-cyber": {
      const useNativeGrid =
        style.backgroundMode === "default" || style.backgroundMode === "grid"
      return (
        <div
          data-not-found-template="terminal-cyber"
          style={themeStyle}
          className={cn(
            "relative flex min-h-svh w-full flex-col justify-between overflow-hidden bg-background text-foreground",
            className
          )}
        >
          {useNativeGrid ? (
            <>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,color-mix(in_oklch,var(--border)_55%,transparent)_1px,transparent_1px),linear-gradient(to_bottom,color-mix(in_oklch,var(--border)_55%,transparent)_1px,transparent_1px)] bg-[size:32px_32px] [mask-image:radial-gradient(ellipse_at_center,black_55%,transparent_100%)]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,color-mix(in_oklch,var(--primary)_10%,transparent),transparent_60%)]"
              />
            </>
          ) : (
            <LoginBackgroundBackdrop
              mode={style.backgroundMode}
              hasCustomBgColor={hasCustomBgColor}
            />
          )}

          {/* Top Monospace Telemetry Bar */}
          <header
            className={cn(
              "relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-border/80 px-4 py-3 font-mono text-[11px] backdrop-blur-xs sm:px-8",
              hasCustomGradient ? "bg-background/45" : "bg-background/85"
            )}
          >
            <div className="flex items-center gap-2.5">
              <RiTerminalBoxLine className="size-4 text-primary" />
              <span className="font-semibold tracking-wider text-foreground">
                OIDC // GATEWAY 404
              </span>
              <span className="hidden text-muted-foreground sm:inline">
                [{appName.toUpperCase()}]
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-emerald-500" />
                SYS:ONLINE
              </span>
              <span>STATUS:404</span>
              <span className="hidden sm:inline text-amber-600 dark:text-amber-400">
                ROUTE:UNRESOLVED
              </span>
            </div>
          </header>

          {/* Precision Console Frame */}
          <main className="relative z-10 flex flex-1 flex-col px-4 py-10 sm:px-6">
            <DraggableCardFrame
              cardX={style.cardX}
              cardY={style.cardY}
              cardClassName={cardWidth}
            >
              <div className="relative w-full">
                {/* Precision Corner Crosshairs */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-1.5 -top-1.5 size-3 border-l-2 border-t-2 border-primary"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-1.5 -top-1.5 size-3 border-r-2 border-t-2 border-primary"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-1.5 -left-1.5 size-3 border-b-2 border-l-2 border-primary"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -bottom-1.5 -right-1.5 size-3 border-b-2 border-r-2 border-primary"
                />

                <div
                  style={cardSurfaceStyle}
                  className={cn(
                    "overflow-hidden border border-border bg-card/95",
                    cardRadius,
                    cardShadow,
                    cardBlur
                  )}
                >
                  {/* Console Title Strip */}
                  <div className="flex items-center justify-between border-b border-border/80 bg-muted/40 px-5 py-3 font-mono text-[11px]">
                    <div className="flex items-center gap-2">
                      <NotFoundBrandMark
                        logoUrl={logoUrl}
                        logoSize={logoSize}
                        appName={appName}
                        size="sm"
                      />
                      <span className="font-medium text-foreground">
                        route.resolve.err
                      </span>
                    </div>
                    <span className="inline-flex items-center gap-1 text-primary">
                      <RiCommandLine className="size-3.5" />
                      404
                    </span>
                  </div>

                  <div className="p-6 sm:p-7">
                    <NotFoundCardContent
                      appName={appName}
                      logoUrl={logoUrl}
                      organizationName={organizationName}
                      supportEmail={supportEmail}
                      footerText={resolvedFooterText}
                      pathname={pathname}
                      buttonStyleClass={buttonStyleClass}
                      onGoBack={onGoBack}
                      align="left"
                      hideBrandMark
                      hideFooter
                      terminal
                    />
                  </div>
                </div>
              </div>
            </DraggableCardFrame>
          </main>

          {/* Bottom Telemetry Status Bar */}
          <footer
            className={cn(
              "relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-border/80 px-4 py-3 font-mono text-[11px] text-muted-foreground backdrop-blur-xs sm:px-8",
              hasCustomGradient ? "bg-background/45" : "bg-background/85"
            )}
          >
            <div className="flex flex-wrap items-center gap-3">
              <span>ORG // {(organizationName || appName).toUpperCase()}</span>
              {resolvedFooterText && (
                <span className="hidden sm:inline">• {resolvedFooterText}</span>
              )}
              {supportEmail && (
                <a
                  href={`mailto:${supportEmail}`}
                  className="underline underline-offset-4 hover:text-primary"
                >
                  {supportEmail}
                </a>
              )}
            </div>

            <div className="flex items-center gap-4">
              <Link href="/terms" className="hover:text-primary">
                TERMS
              </Link>
              <Link href="/privacy" className="hover:text-primary">
                PRIVACY
              </Link>
            </div>
          </footer>
        </div>
      )
    }

    case "split-editorial": {
      const isShowcaseRight = splitDirection === "showcase-right"
      return (
        <div
          data-not-found-template="split-editorial"
          style={themeStyle}
          className={cn(
            "grid min-h-svh w-full bg-background lg:grid-cols-2",
            className
          )}
        >
          {/* Architectural Showcase Panel (Desktop) */}
          <aside
            style={splitPanelStyle}
            className={cn(
              "relative hidden flex-col justify-between overflow-hidden bg-[#171921] p-10 text-zinc-100 lg:flex xl:p-14 dark:bg-[#1d1f28]",
              isShowcaseRight
                ? "lg:order-2 lg:border-l lg:border-border/80"
                : "lg:order-1 lg:border-r lg:border-border/80"
            )}
          >
            {style.backgroundMode === "default" ||
            style.backgroundMode === "grid" ? (
              <>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_18%_18%,color-mix(in_oklch,var(--primary)_28%,transparent),transparent_52%),radial-gradient(circle_at_85%_82%,color-mix(in_oklch,var(--primary)_18%,transparent),transparent_50%)]"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:radial-gradient(ellipse_at_center,black_45%,transparent_90%)]"
                />
              </>
            ) : (
              <LoginBackgroundBackdrop
                mode={style.backgroundMode}
                hasCustomBgColor={hasCustomBgColor}
              />
            )}

            {/* Top Identity Header */}
            <div className="relative z-10 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <NotFoundBrandMark
                  logoUrl={logoUrl}
                  logoSize={logoSize}
                  appName={appName}
                  size="md"
                />
                <div>
                  <div className="font-heading text-base font-semibold tracking-tight text-white">
                    {appName}
                  </div>
                  <div className="font-mono text-[11px] text-zinc-400">
                    {organizationName || "Identity & Gateway Plane"}
                  </div>
                </div>
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-none border border-white/15 bg-white/5 px-3 py-1 font-mono text-[11px] text-zinc-200">
                <span className="size-1.5 rounded-full bg-amber-400" />
                HTTP 404
              </span>
            </div>

            {/* Diagnostic Display Centerpiece */}
            <div className="relative z-10 my-auto max-w-lg space-y-6 py-10">
              <div className="space-y-3">
                <div className="font-mono text-7xl font-bold tracking-tighter text-white/95 xl:text-8xl">
                  404
                </div>
                <h2 className="font-heading text-2xl font-bold tracking-tight text-white">
                  Gateway Route Unresolved
                </h2>
                <p className="font-mono text-xs leading-relaxed text-zinc-300">
                  The edge router could not match this request path to an active
                  console module or OIDC endpoint.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-none border border-white/10 bg-white/5 p-4 font-mono text-[11px]">
                <div>
                  <div className="text-zinc-400">METHOD</div>
                  <div className="mt-0.5 font-semibold text-white">GET</div>
                </div>
                <div>
                  <div className="text-zinc-400">STATUS</div>
                  <div className="mt-0.5 font-semibold text-amber-300">
                    404 Not Found
                  </div>
                </div>
                <div className="col-span-2">
                  <div className="text-zinc-400">REQUEST PATH</div>
                  <div className="mt-0.5 truncate text-zinc-100">
                    {pathname || "/"}
                  </div>
                </div>
              </div>
            </div>

            {/* Bottom Org Footer */}
            <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-5 font-mono text-[11px] text-zinc-400">
              <span>
                {resolvedFooterText ||
                  organizationName ||
                  `${appName} Identity Platform`}
              </span>
              {supportEmail && (
                <a
                  href={`mailto:${supportEmail}`}
                  className="text-zinc-300 underline underline-offset-4 hover:text-white"
                >
                  {supportEmail}
                </a>
              )}
            </div>
          </aside>

          {/* Action Column */}
          <main
            className={cn(
              "flex flex-col justify-between px-5 py-8 sm:px-10 lg:px-14",
              isShowcaseRight ? "lg:order-1" : "lg:order-2"
            )}
          >
            {/* Compact Mobile Brand Header */}
            <div className="flex items-center justify-between border-b border-border/70 pb-4 lg:hidden">
              <div className="flex items-center gap-2.5">
                <NotFoundBrandMark
                  logoUrl={logoUrl}
                  logoSize={logoSize}
                  appName={appName}
                  size="sm"
                />
                <div className="font-heading text-sm font-semibold text-foreground">
                  {appName}
                </div>
              </div>
              <span className="rounded-none border border-border bg-muted/50 px-2.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                HTTP 404
              </span>
            </div>

            <DraggableCardFrame
              cardX={style.cardX}
              cardY={style.cardY}
              cardClassName={cardWidth}
              className="py-8 lg:py-0"
            >
              <div
                style={cardSurfaceStyle}
                className={cn(
                  "w-full",
                  showSplitCardChrome &&
                    cn(
                      "border border-border/75 bg-card/90 p-6 sm:p-7",
                      cardRadius,
                      cardShadow,
                      cardBlur
                    )
                )}
              >
                <NotFoundCardContent
                  appName={appName}
                  logoUrl={logoUrl}
                  organizationName={organizationName}
                  supportEmail={supportEmail}
                  footerText={resolvedFooterText}
                  pathname={pathname}
                  buttonStyleClass={buttonStyleClass}
                  onGoBack={onGoBack}
                  align="left"
                  hideBrandMark
                  hideFooter
                />
              </div>
            </DraggableCardFrame>

            <div className="mx-auto w-full max-w-[430px] pt-4">
              <NotFoundLegalFooter
                footerText={resolvedFooterText}
                supportEmail={supportEmail}
                align="left"
              />
            </div>
          </main>
        </div>
      )
    }

    case "enterprise-bento": {
      const isShowcaseLeft = splitDirection === "showcase-left"
      return (
        <div
          data-not-found-template="enterprise-bento"
          style={themeStyle}
          className={cn(
            "relative flex min-h-svh w-full flex-col justify-center overflow-hidden bg-background px-4 py-8 sm:px-6 lg:px-10",
            className
          )}
        >
          {style.backgroundMode === "default" ? (
            !hasCustomBgColor && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-10%,color-mix(in_oklch,var(--primary)_11%,transparent),transparent_70%)]"
              />
            )
          ) : (
            <LoginBackgroundBackdrop
              mode={style.backgroundMode}
              hasCustomBgColor={hasCustomBgColor}
            />
          )}

          <div className="relative z-10 mx-auto w-full max-w-6xl space-y-4">
            {/* Top Enterprise Header Bar */}
            <header
              className={cn(
                "flex flex-wrap items-center justify-between gap-3 border border-border/80 bg-card px-5 py-3.5 shadow-none",
                cardRadius
              )}
            >
              <div className="flex items-center gap-3">
                <NotFoundBrandMark
                  logoUrl={logoUrl}
                  logoSize={logoSize}
                  appName={appName}
                  size="sm"
                />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-heading text-sm font-bold text-foreground">
                    {appName}
                  </span>
                  {organizationName && (
                    <>
                      <span className="text-border">/</span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {organizationName}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                <span className="inline-flex items-center gap-1.5 rounded-none border border-amber-500/35 bg-amber-500/10 px-2.5 py-0.5 text-amber-700 dark:text-amber-300">
                  <span className="size-1.5 rounded-full bg-amber-500" />
                  HTTP 404 &bull; Route Unresolved
                </span>
                <span className="hidden rounded-none border border-border bg-muted/50 px-2.5 py-0.5 text-muted-foreground sm:inline-flex">
                  OIDC 1.0 &bull; OAuth 2.1
                </span>
              </div>
            </header>

            {/* Bento Grid */}
            <main className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              {/* Primary 404 Bento Tile */}
              <div
                className={cn(
                  "order-1 flex flex-col lg:col-span-5",
                  isShowcaseLeft ? "lg:order-2" : "lg:order-1"
                )}
              >
                <DraggableCardFrame
                  cardX={style.cardX}
                  cardY={style.cardY}
                  cardClassName={cardWidth}
                >
                  <section
                    style={cardSurfaceStyle}
                    className={cn(
                      "w-full border border-border/85 bg-card p-6 sm:p-7",
                      cardRadius,
                      cardShadow,
                      cardBlur
                    )}
                  >
                    <NotFoundCardContent
                      appName={appName}
                      logoUrl={logoUrl}
                      organizationName={organizationName}
                      supportEmail={supportEmail}
                      footerText={resolvedFooterText}
                      pathname={pathname}
                      buttonStyleClass={buttonStyleClass}
                      onGoBack={onGoBack}
                      align="left"
                      hideBrandMark
                      hideFooter
                    />
                  </section>
                </DraggableCardFrame>
              </div>

              {/* Quick-Jump Bento Matrix */}
              <aside
                className={cn(
                  "order-2 flex flex-col gap-4 lg:col-span-7",
                  isShowcaseLeft ? "lg:order-1" : "lg:order-2"
                )}
              >
                <div
                  className={cn(
                    "border border-border/80 bg-card/90 p-5 sm:p-6",
                    cardRadius
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-primary">
                      <RiCompass3Line className="size-3.5" />
                      Gateway Destinations
                    </span>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      4 available routes
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-xs text-muted-foreground">
                    Jump directly to an active console module or external SDK
                    documentation.
                  </p>
                </div>

                <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-2">
                  {QUICK_DESTINATIONS.map((item) => {
                    const Icon = item.icon
                    const tileInner = (
                      <>
                        <div className="flex items-center justify-between">
                          <span className="flex size-9 items-center justify-center rounded-none border border-border/70 bg-muted/50 text-primary transition-colors group-hover:border-primary/45 group-hover:bg-primary/10">
                            <Icon className="size-4" />
                          </span>
                          <RiArrowRightUpLine className="size-4 text-muted-foreground/70 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-primary" />
                        </div>
                        <div className="mt-4">
                          <div className="font-heading text-sm font-semibold text-foreground">
                            {item.title}
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                            {item.subtitle}
                          </div>
                        </div>
                      </>
                    )
                    const tileClass = cn(
                      "group flex flex-col justify-between border border-border/80 bg-card/85 p-5 transition-colors hover:border-primary/60 hover:bg-card",
                      cardRadius
                    )

                    if (item.external) {
                      return (
                        <a
                          key={item.title}
                          href={item.href}
                          target="_blank"
                          rel="noreferrer"
                          className={tileClass}
                        >
                          {tileInner}
                        </a>
                      )
                    }

                    return (
                      <Link
                        key={item.title}
                        href={item.href}
                        className={tileClass}
                      >
                        {tileInner}
                      </Link>
                    )
                  })}
                </div>

                <div
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-2 border border-border/70 bg-card/75 px-5 py-3 font-mono text-[11px] text-muted-foreground",
                    cardRadius
                  )}
                >
                  <span>
                    {resolvedFooterText ||
                      `${appName} Identity & Access Gateway`}
                  </span>
                  {supportEmail && (
                    <a
                      href={`mailto:${supportEmail}`}
                      className="underline underline-offset-4 hover:text-primary"
                    >
                      {supportEmail}
                    </a>
                  )}
                </div>
              </aside>
            </main>
          </div>
        </div>
      )
    }

    case "minimal":
    default:
      return (
        <div
          data-not-found-template="minimal"
          style={themeStyle}
          className={cn(
            "relative flex min-h-svh w-full flex-col overflow-hidden bg-background",
            className
          )}
        >
          {style.backgroundMode === "default" ? (
            !hasCustomBgColor && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_75%_45%_at_50%_0%,color-mix(in_oklch,var(--primary)_14%,transparent),transparent_70%)]"
              />
            )
          ) : (
            <LoginBackgroundBackdrop
              mode={style.backgroundMode}
              hasCustomBgColor={hasCustomBgColor}
            />
          )}

          <main className="relative z-10 flex w-full flex-1 flex-col px-4 py-10 sm:px-6">
            <DraggableCardFrame
              cardX={style.cardX}
              cardY={style.cardY}
              cardClassName={cardWidth}
            >
              <div
                style={cardSurfaceStyle}
                className={cn(
                  "w-full border border-border/85 bg-card p-6 sm:p-8",
                  style.cardBlur !== "none" && "bg-card/85",
                  cardRadius,
                  cardShadow,
                  cardBlur
                )}
              >
                <NotFoundCardContent
                  appName={appName}
                  logoUrl={logoUrl}
                  logoSize={logoSize}
                  organizationName={organizationName}
                  supportEmail={supportEmail}
                  footerText={resolvedFooterText}
                  pathname={pathname}
                  buttonStyleClass={buttonStyleClass}
                  onGoBack={onGoBack}
                  align="center"
                />
              </div>
            </DraggableCardFrame>
          </main>
        </div>
      )
  }
}

export function NotFoundExperience({
  branding,
  template,
  embedded = false,
  className,
}: NotFoundExperienceProps) {
  const pathname = usePathname()
  const router = useRouter()
  const searchParams = useSearchParams()

  const searchParamTemplate = searchParams.get("template")
  const rawConfigParam = searchParams.get("config")

  const activeTemplate = resolveLoginTemplate({
    propTemplate: template,
    searchParamTemplate,
    brandingTemplate: branding?.loginTemplate,
    envTemplate: process.env.NEXT_PUBLIC_LOGIN_TEMPLATE,
  })

  const configFromUrl = useMemo(
    () => parseSearchParamCustomization(rawConfigParam),
    [rawConfigParam]
  )

  const customization = useMemo(
    () =>
      resolveEffectiveCustomization(
        activeTemplate,
        configFromUrl ?? branding?.loginCustomization
      ),
    [activeTemplate, configFromUrl, branding?.loginCustomization]
  )

  return (
    <NotFoundExperienceShell
      activeTemplate={activeTemplate}
      customization={customization}
      branding={branding}
      pathname={pathname || "/"}
      embedded={embedded}
      className={className}
      onGoBack={() => router.back()}
    />
  )
}
