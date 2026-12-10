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
  RiEyeLine,
  RiEyeOffLine,
  RiFingerprintLine,
  RiLoader4Line,
  RiMagicLine,
  RiShieldKeyholeLine,
  RiTimerLine,
} from "@remixicon/react"
import type {
  ExistingOidcSession,
  LoginController,
} from "../hooks/use-login-controller"
import { OAuthProviders } from "./oauth-providers"
import { PasswordlessLogin } from "./passwordless-login"

export interface LoginBrandingData {
  appName: string
  appDescription?: string | null
  logoUrl?: string | null
  faviconUrl?: string | null
  organizationName?: string | null
  supportEmail?: string | null
  footerText?: string | null
  loginTemplate?: string | null
}

export interface LoginAuthSurfaceProps {
  controller: LoginController
  branding?: LoginBrandingData
  oauthProviders?: PublicOAuthProvider[]
  oauthBaseUrl?: string | null
  oauthWebUrl?: string | null
  authMethods: PublicAuthMethods
  existingOidcSession?: ExistingOidcSession | null
  headerAlign?: "center" | "left"
  hideLogo?: boolean
  hideHeader?: boolean
  hideFooter?: boolean
  surfaceTone?: "default" | "glass" | "terminal"
  headingTitle?: string
  headingDescription?: string
}

export function resolveLoginCopy(branding?: LoginBrandingData) {
  return {
    appName: branding?.appName || "AngkorGate",
    logoUrl: branding?.logoUrl,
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
  appName,
  size = "md",
  className,
}: {
  logoUrl?: string | null
  appName: string
  size?: "sm" | "md" | "lg"
  className?: string
}) {
  const boxSize =
    size === "sm"
      ? "size-8 rounded-md"
      : size === "lg"
        ? "size-11 rounded-xl"
        : "size-10 rounded-lg"
  const imgSize =
    size === "sm"
      ? "size-5 object-contain"
      : size === "lg"
        ? "size-7 object-contain"
        : "size-6 object-contain"

  return (
    <Link href="/" className={cn("inline-flex items-center gap-2 font-medium", className)}>
      <div
        className={cn(
          "flex items-center justify-center bg-primary text-primary-foreground shadow-sm overflow-hidden shrink-0",
          boxSize
        )}
      >
        <BrandLogo
          logoUrl={logoUrl}
          alt={appName}
          customClassName={imgSize}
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
  branding,
  oauthProviders = [],
  oauthBaseUrl,
  oauthWebUrl,
  authMethods,
  existingOidcSession = null,
  headerAlign = "center",
  hideLogo = false,
  hideHeader = false,
  hideFooter = false,
  surfaceTone = "default",
  headingTitle,
  headingDescription,
}: LoginAuthSurfaceProps) {
  const { appName, logoUrl, appDescription, footerText, supportEmail } =
    resolveLoginCopy(branding)

  const inputSurfaceClass =
    surfaceTone === "glass"
      ? "bg-background/70 backdrop-blur-sm border-border/75 focus-visible:bg-background/90"
      : surfaceTone === "terminal"
        ? "rounded-md bg-background/90 border-border/90"
        : ""

  const secondaryBtnSurfaceClass =
    surfaceTone === "glass"
      ? "bg-background/60 hover:bg-background/85 backdrop-blur-sm"
      : ""

  if (controller.isResumingSsoView && existingOidcSession) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-border/80 bg-muted/20 p-6 text-center">
        <LoginBrandMark logoUrl={logoUrl} appName={appName} />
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

  if (controller.passwordlessMode && controller.anyPasswordlessEnabled) {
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
          {!hideHeader && !hideLogo && <LoginBrandMark logoUrl={logoUrl} appName={appName} />}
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

  return (
    <div className="flex flex-col gap-6">
      <form
        action={controller.interactionParam ? undefined : controller.formAction}
        onSubmit={
          controller.interactionParam
            ? controller.handleInteractionSubmit
            : undefined
        }
      >
        <input type="hidden" name="redirect" value={controller.redirectParam} />
        <FieldGroup>
          {!hideHeader && (
            <div
              className={cn(
                "flex flex-col gap-2",
                headerAlign === "center"
                  ? "items-center text-center"
                  : "items-start text-left"
              )}
            >
              {!hideLogo && <LoginBrandMark logoUrl={logoUrl} appName={appName} />}
              <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
                {headingTitle || `Welcome to ${appName}`}
              </h1>
              <FieldDescription className="font-mono text-xs leading-relaxed">
                {headingDescription || appDescription}
              </FieldDescription>
            </div>
          )}

          {/* OIDC Interactive Sign-in Notice Banner */}
          {controller.interactionParam && (
            <div className="flex items-start gap-2.5 rounded-lg border border-primary/40 bg-primary/10 p-3 font-mono text-xs text-primary shadow-xs">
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

          {/* 401 Unauthorized Notice Banner */}
          {controller.isUnauthorized && !controller.state?.message && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 font-mono text-xs text-amber-900 shadow-xs dark:text-amber-300">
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

          {/* Session Expired Notice Banner */}
          {controller.isExpired && !controller.state?.message && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 font-mono text-xs text-amber-900 shadow-xs dark:text-amber-300">
              <RiTimerLine className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="flex-1 space-y-1">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  Session Expired
                </div>
                <div className="text-xs leading-relaxed text-foreground/90">
                  Your session has expired. Please sign in again to restore
                  access.
                </div>
              </div>
            </div>
          )}

          {/* Authentication Failed / Invalid Credentials Error Banner */}
          {controller.activeErrorMessage && (
            <div className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 p-3 font-mono text-xs text-destructive shadow-xs">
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

          <Field>
            <FieldLabel
              htmlFor="email"
              className="font-mono text-xs uppercase tracking-wide text-foreground/90"
            >
              {surfaceTone === "terminal" ? "Email // Identifier" : "Email address"}
            </FieldLabel>
            <Input
              id="email"
              name="email"
              type="email"
              placeholder="admin@angkorgate.local"
              autoComplete="email"
              required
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
                {surfaceTone === "terminal" ? "Password // Secret" : "Password"}
              </FieldLabel>
              <a
                href="#"
                className="font-mono text-xs text-muted-foreground underline underline-offset-4 hover:text-primary"
              >
                Forgot password?
              </a>
            </div>
            <div className="relative">
              <Input
                id="password"
                name="password"
                type={controller.showPassword ? "text" : "password"}
                placeholder="••••••••••••"
                autoComplete="current-password"
                required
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
                onClick={() => controller.setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground focus:outline-hidden"
                aria-label={
                  controller.showPassword ? "Hide password" : "Show password"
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
              type="submit"
              disabled={controller.activeLoading}
              className="w-full font-mono"
            >
              {controller.activeLoading ? (
                <>
                  <RiLoader4Line className="mr-2 size-4 animate-spin" />
                  Authenticating...
                </>
              ) : surfaceTone === "terminal" ? (
                "Authenticate Session"
              ) : (
                "Sign In"
              )}
            </Button>
          </Field>

          {controller.anyAltAuthEnabled && (
            <FieldSeparator className="font-mono text-xs">
              Or continue with
            </FieldSeparator>
          )}

          {authMethods.passkeyEnabled && (
            <Button
              type="button"
              variant="outline"
              onClick={controller.handlePasskeySignIn}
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
              onClick={() => controller.setPasswordlessMode(true)}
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

          <OAuthProviders
            providers={oauthProviders}
            coreBaseUrl={oauthBaseUrl}
            defaultWebUrl={oauthWebUrl}
            interaction={controller.interactionParam}
            redirect={controller.redirectParam}
          />
        </FieldGroup>
      </form>

      {!hideFooter && (
        <LoginLegalFooter
          footerText={footerText}
          supportEmail={supportEmail}
          align={headerAlign}
        />
      )}
    </div>
  )
}
