"use client"

import Link from "next/link"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldSeparator,
} from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { BrandLogo, type PublicAuthMethods } from "@/features/system"
import type { PublicOAuthProvider } from "@/features/oauth-providers"
import {
  RiAlertLine,
  RiCheckDoubleLine,
  RiEyeLine,
  RiEyeOffLine,
  RiFingerprintLine,
  RiGlobalLine,
  RiInformationLine,
  RiLoader4Line,
  RiLock2Line,
  RiMagicLine,
  RiMegaphoneLine,
  RiShieldCheckLine,
  RiShieldKeyholeLine,
  RiTimerLine,
  RiVerifiedBadgeLine,
} from "@remixicon/react"
import type {
  ExistingOidcSession,
  LoginController,
} from "../hooks/use-login-controller"
import {
  LOGIN_BLOCK_CATALOG,
  type LoginBlockId,
  type LoginCustomizationMap,
  type ResolvedLoginTemplateCustomization,
} from "../types/login-customization"
import { OAuthProviders } from "./oauth-providers"
import { PasswordlessLogin } from "./passwordless-login"
import {
  DraggableLoginBlock,
  type LoginEditorModeProps,
} from "./login-templates/editor-block-wrapper"
import { getButtonStyleClass } from "./login-templates/style-utils"

export interface LoginBrandingData {
  appName: string
  appDescription?: string | null
  logoUrl?: string | null
  logoSize?: number | null
  faviconUrl?: string | null
  organizationName?: string | null
  supportEmail?: string | null
  footerText?: string | null
  loginTemplate?: string | null
  loginCustomization?: LoginCustomizationMap | null
}

export interface LoginAuthSurfaceProps {
  controller: LoginController
  customization: ResolvedLoginTemplateCustomization
  editorMode?: LoginEditorModeProps
  branding?: LoginBrandingData
  oauthProviders?: PublicOAuthProvider[]
  oauthBaseUrl?: string | null
  oauthWebUrl?: string | null
  authMethods: PublicAuthMethods
  existingOidcSession?: ExistingOidcSession | null
  headerAlign?: "center" | "left"
  hideLogo?: boolean
  hideFooter?: boolean
  surfaceTone?: "default" | "glass" | "terminal"
  headingTitle?: string
  headingDescription?: string
}

const BLOCK_LABEL_MAP: Record<LoginBlockId, string> = Object.fromEntries(
  LOGIN_BLOCK_CATALOG.map((item) => [item.id, item.label])
) as Record<LoginBlockId, string>

export function resolveLoginCopy(branding?: LoginBrandingData) {
  return {
    appName: branding?.appName || "AngkorGate",
    logoUrl: branding?.logoUrl,
    logoSize: branding?.logoSize ?? null,
    appDescription:
      branding?.appDescription ||
      "Sign in to manage API routes, gateway policies, and OIDC identity.",
    organizationName: branding?.organizationName || null,
    supportEmail: branding?.supportEmail || null,
    footerText: branding?.footerText || null,
  }
}

export function LoginBrandMark({
  logoUrl,
  logoSize,
  appName,
  size = "md",
  className,
}: {
  logoUrl?: string | null
  logoSize?: number | null
  appName: string
  size?: "sm" | "md" | "lg"
  className?: string
}) {
  const surface =
    size === "sm" ? "compact" : size === "lg" ? "login-lg" : "login"
  const maxWidth = size === "sm" ? 120 : "100%"

  return (
    <Link
      href="/"
      className={cn(
        "inline-flex max-w-full items-center gap-2 font-medium",
        className
      )}
    >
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

export function LoginLegalFooter({
  footerText,
  supportEmail,
  align = "center",
  className,
}: {
  footerText?: string | null
  supportEmail?: string | null
  align?: "center" | "left"
  className?: string
}) {
  return (
    <div
      className={cn(
        "space-y-2 font-mono text-xs text-muted-foreground",
        align === "center" ? "text-center" : "text-left",
        className
      )}
    >
      <FieldDescription
        className={cn(
          "font-mono text-xs text-muted-foreground",
          align === "center" ? "px-2 text-center" : "text-left"
        )}
      >
        By clicking continue, you agree to the{" "}
        <Link
          href="/terms"
          className="underline underline-offset-4 hover:text-primary"
        >
          Terms of Service
        </Link>{" "}
        and{" "}
        <Link
          href="/privacy"
          className="underline underline-offset-4 hover:text-primary"
        >
          Privacy Policy
        </Link>
        .
      </FieldDescription>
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

export function LoginAuthSurface({
  controller,
  customization,
  editorMode,
  branding,
  oauthProviders = [],
  oauthBaseUrl,
  oauthWebUrl,
  authMethods,
  existingOidcSession = null,
  headerAlign = "center",
  hideLogo = false,
  hideFooter = false,
  surfaceTone = "default",
  headingTitle,
  headingDescription,
}: LoginAuthSurfaceProps) {
  const {
    appName,
    logoUrl,
    logoSize,
    appDescription,
    organizationName,
    footerText,
    supportEmail,
  } = resolveLoginCopy(branding)

  const isEditor = Boolean(editorMode?.enabled)
  const { style, copy } = customization
  const hiddenSet = new Set(customization.hiddenBlocks)

  const visibleBlocks = customization.blockOrder.filter((blockId) => {
    if (hiddenSet.has(blockId)) return false
    if (blockId === "legal-footer" && hideFooter) return false
    return true
  })

  const inputSurfaceClass =
    surfaceTone === "glass"
      ? "bg-background/70 backdrop-blur-sm border-border/75 focus-visible:bg-background/90"
      : surfaceTone === "terminal"
        ? "rounded-none bg-background/90 border-border/90"
        : ""

  const secondaryBtnSurfaceClass =
    surfaceTone === "glass"
      ? "bg-background/60 hover:bg-background/85 backdrop-blur-sm"
      : ""

  const submitButtonStyleClass = getButtonStyleClass(style.buttonStyle)

  if (!isEditor && controller.isResumingSsoView && existingOidcSession) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-none border border-border/80 bg-muted/20 p-6 text-center">
        <LoginBrandMark logoUrl={logoUrl} logoSize={logoSize} appName={appName} />
        <div className="space-y-1">
          <h1 className="font-heading text-lg font-semibold text-foreground">
            Completing Single Sign-On
          </h1>
          <p className="font-mono text-xs text-muted-foreground">
            Continuing as{" "}
            <span className="font-semibold text-foreground">
              {existingOidcSession.email || "signed-in user"}
            </span>
            ...
          </p>
        </div>
        <div className="flex items-center gap-2 font-mono text-xs text-primary">
          <RiLoader4Line className="size-4 animate-spin" />
          <span>Redirecting back to application...</span>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => controller.setUseDifferentAccount(true)}
          className="mt-1 font-mono text-xs text-muted-foreground"
        >
          Use a different account
        </Button>
      </div>
    )
  }

  if (
    !isEditor &&
    controller.passwordlessMode &&
    controller.anyPasswordlessEnabled
  ) {
    return (
      <div className="flex flex-col gap-6">
        <div
          className={cn(
            "flex flex-col gap-2",
            headerAlign === "center"
              ? "items-center text-center"
              : "items-start text-left"
          )}
        >
          {!hideLogo && (
            <LoginBrandMark logoUrl={logoUrl} logoSize={logoSize} appName={appName} />
          )}
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
            Passwordless Sign In
          </h1>
          <FieldDescription className="font-mono text-xs">
            Sign in with a one-click magic link or 6-digit OTP.
          </FieldDescription>
        </div>

        <PasswordlessLogin
          redirectUrl={controller.redirectParam}
          interaction={controller.interactionParam}
          enabledMethods={authMethods}
          onBackToPassword={() => controller.setPasswordlessMode(false)}
        />
      </div>
    )
  }

  const credentialsIndex = visibleBlocks.indexOf("credentials-form")
  const hasCredentialsBlock = credentialsIndex >= 0
  const hasPasskeyOrPasswordless =
    authMethods.passkeyEnabled || controller.anyPasswordlessEnabled
  const hasOAuth = oauthProviders.length > 0

  const firstAltBlockId: LoginBlockId | null = (() => {
    for (const id of visibleBlocks) {
      if (id === "alternative-auth" && (hasPasskeyOrPasswordless || isEditor)) {
        return id
      }
      if (id === "oauth-providers" && (hasOAuth || isEditor)) {
        return id
      }
    }
    return null
  })()

  const statusBanners = (
    <div className="space-y-3">
      {controller.interactionParam && (
        <div className="flex items-start gap-2.5 rounded-none border border-primary/40 bg-primary/10 p-3 font-mono text-xs text-primary shadow-none">
          <RiShieldKeyholeLine className="mt-0.5 size-4 shrink-0" />
          <div className="flex-1 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider">
              <span className="inline-block size-1.5 animate-pulse rounded-full bg-primary" />
              OpenID Connect Authorization
            </div>
            <div className="text-xs leading-relaxed text-foreground/90">
              An external application is requesting authorization. Sign in to
              grant access.
            </div>
          </div>
        </div>
      )}

      {controller.isUnauthorized && !controller.state?.message && (
        <div className="flex items-start gap-2.5 rounded-none border border-amber-500/40 bg-amber-500/10 p-3 font-mono text-xs text-amber-900 shadow-none dark:text-amber-300">
          <RiShieldKeyholeLine className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="flex-1 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              <span className="inline-block size-1.5 animate-pulse rounded-full bg-amber-500" />
              401 Unauthorized
            </div>
            <div className="text-xs leading-relaxed text-foreground/90">
              You are unauthorized to access{" "}
              <span className="font-semibold underline decoration-amber-500/50">
                {controller.redirectParam}
              </span>
              . Please sign in with an authorized account to continue.
            </div>
          </div>
        </div>
      )}

      {controller.isExpired && !controller.state?.message && (
        <div className="flex items-start gap-2.5 rounded-none border border-amber-500/40 bg-amber-500/10 p-3 font-mono text-xs text-amber-900 shadow-none dark:text-amber-300">
          <RiTimerLine className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="flex-1 space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              Session Expired
            </div>
            <div className="text-xs leading-relaxed text-foreground/90">
              Your session has expired. Please sign in again to restore access.
            </div>
          </div>
        </div>
      )}

      {controller.activeErrorMessage && (
        <div className="flex items-start gap-2.5 rounded-none border border-destructive/40 bg-destructive/10 p-3 font-mono text-xs text-destructive shadow-none">
          <RiAlertLine className="mt-0.5 size-4 shrink-0" />
          <div className="flex-1 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider">
              <span className="inline-block size-1.5 rounded-full bg-destructive" />
              Authentication Failed
            </div>
            <div className="text-xs leading-relaxed">
              {controller.activeErrorMessage}
            </div>
          </div>
        </div>
      )}
    </div>
  )

  const hasAnyBanner = Boolean(
    controller.interactionParam ||
      (controller.isUnauthorized && !controller.state?.message) ||
      (controller.isExpired && !controller.state?.message) ||
      controller.activeErrorMessage
  )

  const renderBlockContent = (blockId: LoginBlockId): React.ReactNode => {
    switch (blockId) {
      case "org-badge":
        return (
          <div
            className={cn(
              "flex",
              headerAlign === "center" ? "justify-center" : "justify-start"
            )}
          >
            <div className="inline-flex items-center gap-2 rounded-none border border-border/80 bg-muted/45 px-3 py-1 font-mono text-[11px] text-muted-foreground">
              <RiShieldCheckLine className="size-3.5 text-primary" />
              <span className="font-medium text-foreground">
                {organizationName || appName}
              </span>
              <span className="text-border">•</span>
              <span>
                {controller.interactionParam
                  ? "OIDC Consent"
                  : "Identity Gateway"}
              </span>
            </div>
          </div>
        )

      case "brand-header":
        return (
          <div
            className={cn(
              "flex flex-col gap-2",
              headerAlign === "center"
                ? "items-center text-center"
                : "items-start text-left"
            )}
          >
            {!hideLogo && (
              <LoginBrandMark logoUrl={logoUrl} logoSize={logoSize} appName={appName} />
            )}
            <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
              {copy.customHeading || headingTitle || `Welcome to ${appName}`}
            </h1>
            <FieldDescription className="font-mono text-xs leading-relaxed">
              {copy.customSubheading || headingDescription || appDescription}
            </FieldDescription>
          </div>
        )

      case "announcement": {
        const text =
          copy.announcementText ||
          (isEditor
            ? "Announcement banner preview — configure message in Text & Copy."
            : null)
        if (!text) return null

        const tone = copy.announcementTone
        const toneClasses =
          tone === "warning"
            ? "border-amber-500/40 bg-amber-500/10 text-amber-800 dark:text-amber-300"
            : tone === "success"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
              : "border-primary/35 bg-primary/10 text-primary"

        return (
          <div
            className={cn(
              "flex items-start gap-2.5 rounded-none border p-3 font-mono text-xs shadow-none",
              toneClasses
            )}
          >
            {tone === "warning" ? (
              <RiAlertLine className="mt-0.5 size-4 shrink-0" />
            ) : tone === "success" ? (
              <RiCheckDoubleLine className="mt-0.5 size-4 shrink-0" />
            ) : isEditor && !copy.announcementText ? (
              <RiMegaphoneLine className="mt-0.5 size-4 shrink-0" />
            ) : (
              <RiInformationLine className="mt-0.5 size-4 shrink-0" />
            )}
            <div className="flex-1 leading-relaxed text-foreground/90">
              {text}
            </div>
          </div>
        )
      }

      case "credentials-form":
        return (
          <form
            action={
              isEditor || controller.interactionParam
                ? undefined
                : controller.formAction
            }
            onSubmit={
              isEditor
                ? (e) => e.preventDefault()
                : controller.interactionParam
                  ? controller.handleInteractionSubmit
                  : undefined
            }
          >
            <input
              type="hidden"
              name="redirect"
              value={controller.redirectParam}
            />
            <FieldGroup>
              <Field>
                <FieldLabel
                  htmlFor="email"
                  className="font-mono text-xs uppercase tracking-wide text-foreground/90"
                >
                  {surfaceTone === "terminal"
                    ? "Email // Identifier"
                    : "Email address"}
                </FieldLabel>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="admin@angkorgate.local"
                  autoComplete="email"
                  required
                  readOnly={isEditor}
                  tabIndex={isEditor ? -1 : undefined}
                  disabled={controller.activeLoading}
                  className={cn(
                    "font-mono text-sm",
                    inputSurfaceClass,
                    controller.state?.errors?.email &&
                      "border-destructive focus-visible:ring-destructive"
                  )}
                />
                {controller.state?.errors?.email && (
                  <p className="mt-1 font-mono text-xs text-destructive">
                    {controller.state.errors.email[0]}
                  </p>
                )}
              </Field>

              <Field>
                <div className="flex items-center justify-between">
                  <FieldLabel
                    htmlFor="password"
                    className="font-mono text-xs uppercase tracking-wide text-foreground/90"
                  >
                    {surfaceTone === "terminal"
                      ? "Password // Secret"
                      : "Password"}
                  </FieldLabel>
                  {copy.showForgotPassword && (
                    <a
                      href="#"
                      onClick={isEditor ? (e) => e.preventDefault() : undefined}
                      className="font-mono text-xs text-muted-foreground underline underline-offset-4 hover:text-primary"
                    >
                      Forgot password?
                    </a>
                  )}
                </div>
                <div className="relative">
                  <Input
                    id="password"
                    name="password"
                    type={controller.showPassword ? "text" : "password"}
                    placeholder="••••••••••••"
                    autoComplete="current-password"
                    required
                    readOnly={isEditor}
                    tabIndex={isEditor ? -1 : undefined}
                    disabled={controller.activeLoading}
                    className={cn(
                      "pr-9 font-mono text-sm",
                      inputSurfaceClass,
                      controller.state?.errors?.password &&
                        "border-destructive focus-visible:ring-destructive"
                    )}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      !isEditor &&
                      controller.setShowPassword((prev) => !prev)
                    }
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground focus:outline-hidden"
                    aria-label={
                      controller.showPassword
                        ? "Hide password"
                        : "Show password"
                    }
                    tabIndex={-1}
                  >
                    {controller.showPassword ? (
                      <RiEyeOffLine className="size-4" />
                    ) : (
                      <RiEyeLine className="size-4" />
                    )}
                  </button>
                </div>
                {controller.state?.errors?.password && (
                  <p className="mt-1 font-mono text-xs text-destructive">
                    {controller.state.errors.password[0]}
                  </p>
                )}
              </Field>

              <Field>
                <Button
                  type={isEditor ? "button" : "submit"}
                  disabled={controller.activeLoading}
                  variant={
                    style.buttonStyle === "outline" ? "outline" : "default"
                  }
                  className={cn("w-full font-mono", submitButtonStyleClass)}
                >
                  {controller.activeLoading ? (
                    <>
                      <RiLoader4Line className="mr-2 size-4 animate-spin" />
                      Authenticating...
                    </>
                  ) : (
                    copy.submitLabel ||
                    (surfaceTone === "terminal"
                      ? "Authenticate Session"
                      : "Sign In")
                  )}
                </Button>
              </Field>
            </FieldGroup>
          </form>
        )

      case "alternative-auth": {
        if (!hasPasskeyOrPasswordless) {
          if (!isEditor) return null
          return (
            <div className="rounded-none border border-dashed border-border/80 bg-muted/30 p-3 text-center font-mono text-[11px] text-muted-foreground">
              <RiFingerprintLine className="mx-auto mb-1 size-4 text-primary/70" />
              Passkeys &amp; Magic Link (enable Simulate Auth Methods to preview)
            </div>
          )
        }

        const showSeparator =
          hasCredentialsBlock && firstAltBlockId === "alternative-auth"

        return (
          <div className="flex flex-col gap-3">
            {showSeparator && (
              <FieldSeparator className="font-mono text-xs">
                Or continue with
              </FieldSeparator>
            )}

            {authMethods.passkeyEnabled && (
              <Button
                type="button"
                variant="outline"
                onClick={() => !isEditor && controller.handlePasskeySignIn()}
                disabled={controller.activeLoading}
                className={cn(
                  "w-full gap-2 border-primary/30 bg-primary/5 font-mono text-foreground hover:bg-primary/10",
                  surfaceTone === "glass" && "backdrop-blur-sm"
                )}
              >
                {controller.passkeyLoading ? (
                  <>
                    <RiLoader4Line className="size-4 animate-spin text-primary" />
                    <span>Waiting for Touch ID / Face ID...</span>
                  </>
                ) : (
                  <>
                    <RiFingerprintLine className="size-4 text-primary" />
                    <span>Sign In with Passkey / Biometrics</span>
                  </>
                )}
              </Button>
            )}

            {controller.anyPasswordlessEnabled && (
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  !isEditor && controller.setPasswordlessMode(true)
                }
                disabled={controller.activeLoading}
                className={cn(
                  "w-full gap-2 border-border/70 font-mono text-foreground hover:bg-muted/60",
                  secondaryBtnSurfaceClass
                )}
              >
                <RiMagicLine className="size-4 text-primary" />
                <span>Sign In with Magic Link / OTP</span>
              </Button>
            )}
          </div>
        )
      }

      case "oauth-providers": {
        if (!hasOAuth) {
          if (!isEditor) return null
          return (
            <div className="rounded-none border border-dashed border-border/80 bg-muted/30 p-3 text-center font-mono text-[11px] text-muted-foreground">
              <RiGlobalLine className="mx-auto mb-1 size-4 text-primary/70" />
              Federated OAuth Providers (enable Simulate Auth Methods to preview)
            </div>
          )
        }

        const showSeparator =
          hasCredentialsBlock && firstAltBlockId === "oauth-providers"

        return (
          <div className="flex flex-col gap-3">
            {showSeparator && (
              <FieldSeparator className="font-mono text-xs">
                Or continue with
              </FieldSeparator>
            )}
            <OAuthProviders
              providers={oauthProviders}
              coreBaseUrl={oauthBaseUrl}
              defaultWebUrl={oauthWebUrl}
              interaction={controller.interactionParam}
              redirect={controller.redirectParam}
            />
          </div>
        )
      }

      case "security-badges":
        return (
          <div
            className={cn(
              "flex flex-wrap items-center gap-2 font-mono text-[10px] text-muted-foreground",
              headerAlign === "center" ? "justify-center" : "justify-start"
            )}
          >
            <span className="inline-flex items-center gap-1 rounded-none border border-border/80 bg-muted/40 px-2 py-1">
              <RiLock2Line className="size-3 text-primary" />
              TLS 1.3 Encrypted
            </span>
            <span className="inline-flex items-center gap-1 rounded-none border border-border/80 bg-muted/40 px-2 py-1">
              <RiVerifiedBadgeLine className="size-3 text-primary" />
              OIDC PKCE S256
            </span>
            <span className="inline-flex items-center gap-1 rounded-none border border-border/80 bg-muted/40 px-2 py-1">
              <RiShieldCheckLine className="size-3 text-primary" />
              FIDO2 Ready
            </span>
          </div>
        )

      case "legal-footer":
        return (
          <LoginLegalFooter
            footerText={copy.customFooterText || footerText}
            supportEmail={supportEmail}
            align={headerAlign}
          />
        )

      default:
        return null
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {hasAnyBanner && !hasCredentialsBlock && statusBanners}

      {visibleBlocks.map((blockId) => {
        const content = renderBlockContent(blockId)
        if (!content) return null

        return (
          <div key={blockId} className="space-y-3">
            {hasAnyBanner && blockId === "credentials-form" && statusBanners}
            <DraggableLoginBlock
              id={blockId}
              label={BLOCK_LABEL_MAP[blockId]}
              order={visibleBlocks}
              editorMode={editorMode}
            >
              {content}
            </DraggableLoginBlock>
          </div>
        )
      })}
    </div>
  )
}
