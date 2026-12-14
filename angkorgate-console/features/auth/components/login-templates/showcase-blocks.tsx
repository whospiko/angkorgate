"use client"

import { cn } from "cn"
import {
  RiExchangeLine,
  RiFingerprintLine,
  RiGlobalLine,
  RiKey2Line,
  RiLock2Line,
  RiMagicLine,
  RiPulseLine,
  RiRouterLine,
  RiServerLine,
  RiShieldCheckLine,
} from "@remixicon/react"
import type { PublicAuthMethods } from "@/features/system"
import type { PublicOAuthProvider } from "@/features/oauth-providers"
import {
  SHOWCASE_BLOCK_CATALOG,
  type ResolvedLoginTemplateCustomization,
  type ShowcaseBlockId,
} from "../../types/login-customization"
import { resolveLoginCopy, type LoginBrandingData } from "../login-auth-surface"
import {
  DraggableShowcaseBlock,
  type LoginEditorModeProps,
} from "./editor-block-wrapper"
import { getCardRadiusClass, getCardShadowClass } from "./style-utils"

const SHOWCASE_LABEL_MAP: Record<ShowcaseBlockId, string> = Object.fromEntries(
  SHOWCASE_BLOCK_CATALOG.map((item) => [item.id, item.label])
) as Record<ShowcaseBlockId, string>

interface ShowcaseBlockListProps {
  customization: ResolvedLoginTemplateCustomization
  editorMode?: LoginEditorModeProps
  branding?: LoginBrandingData
  authMethods: PublicAuthMethods
  oauthProviders: PublicOAuthProvider[]
  anyPasswordlessEnabled: boolean
  tone: "editorial-dark" | "bento-card"
  layout?: "stack" | "bento-grid"
}

export function ShowcaseBlockList({
  customization,
  editorMode,
  branding,
  authMethods,
  oauthProviders,
  anyPasswordlessEnabled,
  tone,
  layout = "stack",
}: ShowcaseBlockListProps) {
  const {
    appName,
    appDescription,
    organizationName,
    supportEmail,
    footerText,
  } = resolveLoginCopy(branding)
  const { style, copy } = customization
  const hiddenSet = new Set(customization.hiddenShowcaseBlocks)
  const visibleShowcase = customization.showcaseOrder.filter(
    (id) => !hiddenSet.has(id)
  )

  const enabledFactorCount =
    1 +
    (authMethods.passkeyEnabled ? 1 : 0) +
    (anyPasswordlessEnabled ? 1 : 0) +
    (oauthProviders.length > 0 ? 1 : 0)

  const isEditorial = tone === "editorial-dark"
  const cardRadius = getCardRadiusClass(style.cardRadius)
  const cardShadow = getCardShadowClass(style.cardShadow)
  const isEditor = Boolean(editorMode?.enabled)

  const renderTile = (id: ShowcaseBlockId): React.ReactNode => {
    switch (id) {
      case "hero-headline":
        if (isEditorial) {
          return (
            <div className="space-y-4">
              <div className="inline-flex items-center gap-2 rounded-none border border-primary/40 bg-primary/15 px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-indigo-200">
                <RiShieldCheckLine className="size-3.5 text-primary" />
                Zero-Trust Access Gateway
              </div>
              <h2 className="font-heading text-3xl leading-tight font-bold tracking-tight text-white xl:text-4xl">
                Unified Identity &amp; API Gateway Control.
              </h2>
              <p className="font-mono text-xs leading-relaxed text-zinc-300/90 sm:text-sm">
                {appDescription}
              </p>
            </div>
          )
        }
        return (
          <div
            className={cn(
              "relative overflow-hidden border border-border/80 bg-card/95 p-6",
              cardRadius,
              cardShadow
            )}
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-12 -top-12 size-44 bg-[radial-gradient(circle,color-mix(in_oklch,var(--primary)_16%,transparent),transparent_70%)]"
            />
            <div className="relative space-y-3">
              <div className="inline-flex items-center gap-1.5 rounded-none border border-primary/30 bg-primary/10 px-2.5 py-1 font-mono text-[11px] font-medium text-primary">
                <RiServerLine className="size-3.5" />
                Enterprise Identity &amp; Policy Plane
              </div>
              <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-[26px]">
                Welcome to {appName}
              </h1>
              <p className="max-w-xl font-mono text-xs leading-relaxed text-muted-foreground">
                {appDescription}
              </p>
              <div className="flex flex-wrap gap-2 pt-1 font-mono text-[11px] text-muted-foreground">
                <span className="rounded-none border border-border bg-muted/40 px-2 py-1">
                  PKCE S256
                </span>
                <span className="rounded-none border border-border bg-muted/40 px-2 py-1">
                  Scoped RBAC
                </span>
                <span className="rounded-none border border-border bg-muted/40 px-2 py-1">
                  Step-Up Auth
                </span>
                <span className="rounded-none border border-border bg-muted/40 px-2 py-1">
                  Signed Audit Logs
                </span>
              </div>
            </div>
          </div>
        )

      case "pipeline-card":
        return (
          <div
            className={cn(
              "border p-5",
              cardRadius,
              isEditorial
                ? "border-white/10 bg-white/[0.04] text-zinc-100"
                : cn("border-border/80 bg-card/95 text-foreground", cardShadow)
            )}
          >
            <div
              className={cn(
                "mb-4 flex items-center justify-between font-mono text-[11px]",
                isEditorial ? "text-zinc-400" : "text-muted-foreground"
              )}
            >
              <span>AUTHENTICATION PIPELINE</span>
              <span className="text-primary">OAUTH 2.1 / PKCE S256</span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              {[
                { icon: RiKey2Line, title: "Verify", sub: "Passkey / MFA" },
                {
                  icon: RiExchangeLine,
                  title: "Authorize",
                  sub: "OIDC Token Mint",
                },
                { icon: RiRouterLine, title: "Route", sub: "Gateway Policy" },
              ].map((step) => {
                const Icon = step.icon
                return (
                  <div
                    key={step.title}
                    className={cn(
                      "rounded-none border p-3",
                      isEditorial
                        ? "border-white/10 bg-black/25"
                        : "border-border/70 bg-muted/35"
                    )}
                  >
                    <Icon className="mb-2 size-4 text-primary" />
                    <div
                      className={cn(
                        "font-mono text-xs font-medium",
                        isEditorial ? "text-white" : "text-foreground"
                      )}
                    >
                      {step.title}
                    </div>
                    <div
                      className={cn(
                        "mt-0.5 font-mono text-[10px]",
                        isEditorial ? "text-zinc-400" : "text-muted-foreground"
                      )}
                    >
                      {step.sub}
                    </div>
                  </div>
                )
              })}
            </div>

            <div
              className={cn(
                "mt-4 flex flex-wrap items-center gap-2 border-t pt-3 font-mono text-[10px]",
                isEditorial
                  ? "border-white/10 text-zinc-300"
                  : "border-border/70 text-muted-foreground"
              )}
            >
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-none px-2 py-0.5",
                  isEditorial ? "bg-white/5" : "bg-muted/60"
                )}
              >
                <RiLock2Line className="size-3 text-primary" />
                RS256 / EdDSA JWKS
              </span>
              {authMethods.passkeyEnabled && (
                <span
                  className={cn(
                    "rounded-none px-2 py-0.5",
                    isEditorial ? "bg-white/5" : "bg-muted/60"
                  )}
                >
                  WebAuthn FIDO2
                </span>
              )}
              {oauthProviders.length > 0 && (
                <span
                  className={cn(
                    "rounded-none px-2 py-0.5",
                    isEditorial ? "bg-white/5" : "bg-muted/60"
                  )}
                >
                  {oauthProviders.length} Federated Provider
                  {oauthProviders.length > 1 ? "s" : ""}
                </span>
              )}
            </div>
          </div>
        )

      case "auth-factors":
        return (
          <div
            className={cn(
              "flex h-full flex-col justify-between border p-5",
              cardRadius,
              isEditorial
                ? "border-white/10 bg-white/[0.04] text-zinc-100"
                : cn("border-border/80 bg-card/95", cardShadow)
            )}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span
                  className={cn(
                    "font-mono text-[11px] font-semibold uppercase tracking-wider",
                    isEditorial ? "text-zinc-400" : "text-muted-foreground"
                  )}
                >
                  Auth Factors
                </span>
                <span className="rounded-none bg-primary/15 px-2 py-0.5 font-mono text-[11px] font-medium text-primary">
                  {enabledFactorCount} Active
                </span>
              </div>
              <ul className="space-y-2 font-mono text-xs">
                <li className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2">
                    <RiKey2Line className="size-3.5 text-primary" />
                    Credentials
                  </span>
                  <span className="text-[11px] text-emerald-500">Enabled</span>
                </li>
                <li className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2">
                    <RiFingerprintLine className="size-3.5 text-primary" />
                    WebAuthn Passkeys
                  </span>
                  <span
                    className={cn(
                      "text-[11px]",
                      authMethods.passkeyEnabled
                        ? "text-emerald-500"
                        : isEditorial
                          ? "text-zinc-400"
                          : "text-muted-foreground"
                    )}
                  >
                    {authMethods.passkeyEnabled ? "Enabled" : "Off"}
                  </span>
                </li>
                <li className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2">
                    <RiMagicLine className="size-3.5 text-primary" />
                    Magic Link / OTP
                  </span>
                  <span
                    className={cn(
                      "text-[11px]",
                      anyPasswordlessEnabled
                        ? "text-emerald-500"
                        : isEditorial
                          ? "text-zinc-400"
                          : "text-muted-foreground"
                    )}
                  >
                    {anyPasswordlessEnabled ? "Enabled" : "Off"}
                  </span>
                </li>
                <li className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2">
                    <RiGlobalLine className="size-3.5 text-primary" />
                    Federated OAuth
                  </span>
                  <span
                    className={cn(
                      "text-[11px]",
                      isEditorial ? "text-zinc-400" : "text-muted-foreground"
                    )}
                  >
                    {oauthProviders.length > 0
                      ? `${oauthProviders.length} Provider${oauthProviders.length > 1 ? "s" : ""}`
                      : "None"}
                  </span>
                </li>
              </ul>
            </div>
          </div>
        )

      case "trust-posture":
        return (
          <div
            className={cn(
              "flex h-full flex-col justify-between border p-5",
              cardRadius,
              isEditorial
                ? "border-white/10 bg-white/[0.04] text-zinc-100"
                : cn("border-border/80 bg-card/95", cardShadow)
            )}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span
                  className={cn(
                    "font-mono text-[11px] font-semibold uppercase tracking-wider",
                    isEditorial ? "text-zinc-400" : "text-muted-foreground"
                  )}
                >
                  Trust Posture
                </span>
                <RiShieldCheckLine className="size-4 text-primary" />
              </div>
              <div className="space-y-2.5 font-mono text-xs">
                <div className="flex items-start gap-2">
                  <RiLock2Line className="mt-0.5 size-3.5 shrink-0 text-primary" />
                  <div>
                    <div className="font-medium">Zero-Trust Token Issuance</div>
                    <div
                      className={cn(
                        "text-[11px]",
                        isEditorial ? "text-zinc-400" : "text-muted-foreground"
                      )}
                    >
                      Short-lived JWTs with strict audience &amp; scope binding.
                    </div>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <RiPulseLine className="mt-0.5 size-3.5 shrink-0 text-primary" />
                  <div>
                    <div className="font-medium">Session &amp; Device Guard</div>
                    <div
                      className={cn(
                        "text-[11px]",
                        isEditorial ? "text-zinc-400" : "text-muted-foreground"
                      )}
                    >
                      Real-time session revocation &amp; anomaly telemetry.
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )

      case "custom-feature":
        return (
          <div
            className={cn(
              "flex flex-wrap items-center justify-between gap-3 border px-5 py-4 font-mono text-xs",
              cardRadius,
              isEditorial
                ? "border-white/10 bg-white/[0.04] text-zinc-200"
                : "border-border/80 bg-muted/35 text-foreground"
            )}
          >
            <div className="space-y-0.5">
              <div className="font-medium">
                {organizationName || `${appName} Organization`}
              </div>
              <div
                className={cn(
                  "text-[11px]",
                  isEditorial ? "text-zinc-400" : "text-muted-foreground"
                )}
              >
                {copy.customFooterText ||
                  footerText ||
                  "Protected by AngkorGate OIDC & Gateway Access Controls"}
              </div>
            </div>
            {supportEmail && (
              <a
                href={`mailto:${supportEmail}`}
                onClick={isEditor ? (e) => e.preventDefault() : undefined}
                className={cn(
                  "rounded-none border px-3 py-1.5 text-[11px] transition-colors",
                  isEditorial
                    ? "border-white/15 bg-white/5 text-zinc-100 hover:border-primary"
                    : "border-border bg-background text-foreground hover:border-primary/50 hover:text-primary"
                )}
              >
                Support: {supportEmail}
              </a>
            )}
          </div>
        )

      default:
        return null
    }
  }

  return (
    <div
      className={cn(
        layout === "bento-grid"
          ? "grid grid-cols-1 gap-4 sm:grid-cols-2"
          : "space-y-6"
      )}
    >
      {visibleShowcase.map((id) => {
        const spanFull =
          layout === "bento-grid" &&
          (id === "hero-headline" ||
            id === "pipeline-card" ||
            id === "custom-feature")

        return (
          <div key={id} className={cn(spanFull && "sm:col-span-2")}>
            <DraggableShowcaseBlock
              id={id}
              label={SHOWCASE_LABEL_MAP[id]}
              order={visibleShowcase}
              editorMode={editorMode}
              darkSurface={isEditorial}
            >
              {renderTile(id)}
            </DraggableShowcaseBlock>
          </div>
        )
      })}
    </div>
  )
}
