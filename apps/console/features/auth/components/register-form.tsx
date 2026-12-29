"use client"

import { useActionState, useMemo, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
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
import { getPublicCoreUrl, resolveSafePortalRedirect } from "@/lib/env"
import type { PublicAuthMethods } from "@/features/system"
import type { PublicOAuthProvider } from "@/features/oauth-providers"
import {
  RiAlertLine,
  RiApps2Line,
  RiArrowLeftLine,
  RiCheckDoubleLine,
  RiEyeLine,
  RiEyeOffLine,
  RiLoader4Line,
  RiLock2Line,
  RiMailCheckLine,
  RiRefreshLine,
  RiShieldCheckLine,
  RiUserAddLine,
  RiVerifiedBadgeLine,
} from "@remixicon/react"
import { registerAction } from "../server/auth-actions"
import { RegisterSchema, type RegisterActionResult } from "../types/auth.schemas"
import { resolveEffectiveCustomization } from "../types/login-customization"
import { resolveLoginTemplate } from "../types/login-templates"
import {
  LoginBrandMark,
  LoginLegalFooter,
  resolveLoginCopy,
  type LoginBrandingData,
} from "./login-auth-surface"
import {
  LoginBackgroundBackdrop,
  buildCardSurfaceStyle,
  buildLoginThemeStyle,
  getButtonStyleClass,
  getCardBlurClass,
  getCardRadiusClass,
  getCardShadowClass,
  getCardWidthClass,
} from "./login-templates/style-utils"
import { OAuthProviders } from "./oauth-providers"

export interface RegisterFormProps {
  branding?: LoginBrandingData
  authMethods?: PublicAuthMethods
  oauthProviders?: PublicOAuthProvider[]
  oauthBaseUrl?: string | null
  oauthWebUrl?: string | null
}

interface RegisterVerificationState {
  email: string
  message: string
  appCode?: string | null
  assignedRoles?: string[]
}

export function RegisterForm({
  branding,
  authMethods,
  oauthProviders = [],
  oauthBaseUrl,
  oauthWebUrl,
}: RegisterFormProps) {
  const searchParams = useSearchParams()
  const interactionParam = searchParams.get("interaction")
  const rawAppParam = searchParams.get("app")
  const redirectParam = searchParams.get("redirect") || "/account"

  const activeApp = authMethods?.app ?? null
  const appCode = rawAppParam?.trim() || activeApp?.appCode || null
  const registrationEnabled =
    activeApp !== null
      ? activeApp.registrationEnabled
      : (authMethods?.registrationEnabled ?? true)

  const [serverState, formAction, isActionPending] = useActionState(
    registerAction,
    null
  )

  const [interactionPending, setInteractionPending] = useState(false)
  const [interactionError, setInteractionError] = useState<string | null>(null)
  const [interactionFieldErrors, setInteractionFieldErrors] = useState<
    RegisterActionResult["errors"]
  >(undefined)
  const [interactionSuccess, setInteractionSuccess] =
    useState<RegisterVerificationState | null>(null)

  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [draftEmail, setDraftEmail] = useState("")
  const [resending, setResending] = useState(false)
  const [resendMessage, setResendMessage] = useState<string | null>(null)

  const resolvedTemplate = resolveLoginTemplate({
    searchParamTemplate: searchParams.get("template"),
    brandingTemplate: branding?.loginTemplate,
    envTemplate: process.env.NEXT_PUBLIC_LOGIN_TEMPLATE,
  })
  const customization = useMemo(
    () =>
      resolveEffectiveCustomization(
        resolvedTemplate,
        branding?.loginCustomization
      ),
    [resolvedTemplate, branding?.loginCustomization]
  )

  const { style, copy } = customization
  const themeStyle = buildLoginThemeStyle(style)
  const cardSurfaceStyle = buildCardSurfaceStyle(style)
  const hasCustomBgColor = Boolean(
    style.backgroundColor || style.backgroundSecondaryColor
  )
  const submitButtonStyleClass = getButtonStyleClass(style.buttonStyle)

  const {
    appName,
    logoUrl,
    logoSize,
    organizationName,
    supportEmail,
    footerText,
  } = resolveLoginCopy(branding)

  const loginSearch = new URLSearchParams()
  if (interactionParam) loginSearch.set("interaction", interactionParam)
  if (appCode) loginSearch.set("app", appCode)
  if (searchParams.get("redirect")) {
    loginSearch.set("redirect", searchParams.get("redirect")!)
  }
  const loginHref = loginSearch.toString()
    ? `/login?${loginSearch.toString()}`
    : "/login"

  const verificationView: RegisterVerificationState | null =
    interactionSuccess ??
    (serverState?.success && serverState.verificationRequired
      ? {
          email: draftEmail,
          message:
            serverState.message ||
            "Registration successful. Please check your email to verify your account.",
          appCode: serverState.appCode,
          assignedRoles: serverState.assignedRoles,
        }
      : null)

  const activeError =
    interactionError ||
    (!serverState?.success && serverState?.message ? serverState.message : null)
  const fieldErrors = interactionParam
    ? interactionFieldErrors
    : serverState?.errors
  const isSubmitting = interactionParam ? interactionPending : isActionPending

  const handleInteractionSubmit = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    if (!interactionParam) return
    e.preventDefault()

    const formData = new FormData(e.currentTarget)
    const fullName = String(formData.get("fullName") || "").trim()
    const email = String(formData.get("email") || "").trim()
    const password = String(formData.get("password") || "")
    const confirmPassword = String(formData.get("confirmPassword") || "")

    setDraftEmail(email)
    setInteractionError(null)
    setInteractionFieldErrors(undefined)

    const parsed = RegisterSchema.safeParse({
      fullName,
      email,
      password,
      confirmPassword,
      appCode: appCode || undefined,
    })

    if (!parsed.success) {
      const flattened = parsed.error.flatten()
      setInteractionFieldErrors({
        fullName: flattened.fieldErrors.fullName,
        email: flattened.fieldErrors.email,
        password: flattened.fieldErrors.password,
        confirmPassword: flattened.fieldErrors.confirmPassword,
      })
      setInteractionError("Please correct the highlighted fields.")
      return
    }

    setInteractionPending(true)
    try {
      const coreUrl = getPublicCoreUrl()
      const res = await fetch(
        `${coreUrl}/oidc/interaction/${encodeURIComponent(interactionParam)}/register`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          credentials: "include",
          body: JSON.stringify({
            fullName: parsed.data.fullName,
            email: parsed.data.email,
            password: parsed.data.password,
          }),
        }
      )

      const raw = (await res.json().catch(() => ({}))) as {
        data?: Record<string, unknown>
        message?: string | string[]
        error?: string
        verificationRequired?: boolean
        redirectTo?: string
        appCode?: string | null
        assignedRoles?: string[]
      }
      const payload = (raw?.data && typeof raw.data === "object" ? raw.data : raw) as typeof raw

      if (!res.ok) {
        const msg = Array.isArray(payload?.message)
          ? payload.message.join(", ")
          : payload?.message || payload?.error || "Registration failed."
        setInteractionError(msg)
        setInteractionPending(false)
        return
      }

      if (payload?.verificationRequired === false && payload?.redirectTo) {
        const rawTarget = String(payload.redirectTo)
        const candidate = rawTarget.startsWith("http")
          ? rawTarget
          : `${coreUrl}${rawTarget.startsWith("/") ? rawTarget : `/${rawTarget}`}`
        window.location.href = resolveSafePortalRedirect(candidate, "/dashboard", [coreUrl])
        return
      }

      setInteractionSuccess({
        email: parsed.data.email,
        message:
          (typeof payload?.message === "string" && payload.message) ||
          "Account created! Please check your email to verify your address.",
        appCode: (payload?.appCode as string | null | undefined) ?? appCode,
        assignedRoles: Array.isArray(payload?.assignedRoles)
          ? (payload.assignedRoles as string[])
          : undefined,
      })
      setInteractionPending(false)
    } catch (err: unknown) {
      setInteractionError(
        err instanceof Error
          ? err.message
          : "Failed to connect to authentication server."
      )
      setInteractionPending(false)
    }
  }

  const handleResendVerification = async () => {
    const email = verificationView?.email || draftEmail
    if (!email) return
    setResending(true)
    setResendMessage(null)
    try {
      const coreUrl = getPublicCoreUrl()
      const res = await fetch(`${coreUrl}/auth/resend-verification`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ email }),
      })
      const json = (await res.json().catch(() => ({}))) as {
        data?: { message?: string }
        message?: string
      }
      setResendMessage(
        json?.data?.message ||
          json?.message ||
          "Verification link sent if your account is still unverified."
      )
    } catch {
      setResendMessage("Could not resend verification email right now.")
    } finally {
      setResending(false)
    }
  }

  return (
    <div
      data-login-template={resolvedTemplate}
      style={themeStyle}
      className="relative flex min-h-svh w-full flex-col overflow-hidden bg-background"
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

      <main className="relative z-10 flex w-full flex-1 items-center justify-center px-4 py-10 sm:px-6">
        <div className={cn("w-full", getCardWidthClass(style.cardWidth))}>
          <div
            style={cardSurfaceStyle}
            className={cn(
              "w-full border border-border/85 bg-card p-6 sm:p-8",
              style.cardBlur !== "none" && "bg-card/85",
              getCardRadiusClass(style.cardRadius),
              getCardShadowClass(style.cardShadow),
              getCardBlurClass(style.cardBlur)
            )}
          >
            <div className="flex flex-col gap-5">
              {/* Organization / Application Badge */}
              <div className="flex justify-center">
                <div className="inline-flex items-center gap-2 rounded-none border border-border/80 bg-muted/45 px-3 py-1 font-mono text-[11px] text-muted-foreground">
                  {activeApp ? (
                    <RiApps2Line className="size-3.5 text-primary" />
                  ) : (
                    <RiShieldCheckLine className="size-3.5 text-primary" />
                  )}
                  <span className="font-medium text-foreground">
                    {activeApp?.name || organizationName || appName}
                  </span>
                  <span className="text-border">•</span>
                  <span>
                    {activeApp ? activeApp.appCode : "Create Account"}
                  </span>
                </div>
              </div>

              {/* Brand Header */}
              <div className="flex flex-col items-center gap-2 text-center">
                <LoginBrandMark
                  logoUrl={logoUrl}
                  logoSize={logoSize}
                  appName={appName}
                />
                <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
                  {verificationView
                    ? "Verify Your Email"
                    : activeApp
                      ? `Join ${activeApp.name}`
                      : `Create ${appName} Account`}
                </h1>
                <FieldDescription className="font-mono text-xs leading-relaxed">
                  {verificationView
                    ? "Complete verification to activate your account and sign in."
                    : activeApp
                      ? `Register once to enroll in ${activeApp.name} with automatic access and role assignment.`
                      : "Register a new self-service identity account."}
                </FieldDescription>
              </div>

              {/* Application Enrollment Context Banner */}
              {activeApp && !verificationView && (
                <div className="flex items-start gap-2.5 rounded-none border border-primary/35 bg-primary/10 p-3 font-mono text-xs text-primary">
                  <RiApps2Line className="mt-0.5 size-4 shrink-0" />
                  <div className="flex-1 space-y-0.5">
                    <div className="text-[11px] font-semibold uppercase tracking-wider">
                      Application Enrollment
                    </div>
                    <p className="text-xs leading-relaxed text-foreground/90">
                      Signing up here creates your account directly inside{" "}
                      <span className="font-semibold text-foreground">
                        {activeApp.name}
                      </span>{" "}
                      ({activeApp.appCode}).
                    </p>
                  </div>
                </div>
              )}

              {/* Registration Disabled Notice */}
              {!registrationEnabled && !verificationView ? (
                <div className="space-y-4">
                  <div className="flex items-start gap-2.5 rounded-none border border-amber-500/40 bg-amber-500/10 p-3.5 font-mono text-xs text-amber-800 dark:text-amber-300">
                    <RiAlertLine className="mt-0.5 size-4 shrink-0" />
                    <div className="flex-1 space-y-1">
                      <div className="text-[11px] font-semibold uppercase tracking-wider">
                        Registration Closed
                      </div>
                      <p className="leading-relaxed text-foreground/90">
                        {activeApp
                          ? `Self-registration is disabled for ${activeApp.name}. Contact an administrator for an invitation or sign in with an existing account.`
                          : "Self-registration is currently disabled. Contact an administrator for an invitation."}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    className="w-full gap-2 font-mono"
                    render={<Link href={loginHref} />}
                  >
                    <RiArrowLeftLine className="size-4" />
                    Back to Sign In
                  </Button>
                </div>
              ) : verificationView ? (
                /* Email Verification Confirmation View */
                <div className="space-y-4">
                  <div className="flex items-start gap-3 rounded-none border border-emerald-500/40 bg-emerald-500/10 p-4 font-mono text-xs text-emerald-800 dark:text-emerald-300">
                    <RiMailCheckLine className="mt-0.5 size-5 shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <div className="text-[11px] font-semibold uppercase tracking-wider">
                        Account Provisioned
                      </div>
                      <p className="leading-relaxed text-foreground/90">
                        {verificationView.message}
                      </p>
                      {verificationView.email && (
                        <p className="text-[11px] text-muted-foreground">
                          Sent to{" "}
                          <span className="font-semibold text-foreground">
                            {verificationView.email}
                          </span>
                        </p>
                      )}
                      {verificationView.appCode && (
                        <p className="text-[11px] text-muted-foreground">
                          Application:{" "}
                          <span className="font-semibold text-foreground">
                            {verificationView.appCode}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>

                  {resendMessage && (
                    <div className="flex items-center gap-2 rounded-none border border-border/80 bg-muted/40 p-3 font-mono text-xs text-foreground">
                      <RiCheckDoubleLine className="size-4 shrink-0 text-primary" />
                      <span>{resendMessage}</span>
                    </div>
                  )}

                  <div className="flex flex-col gap-2">
                    {verificationView.email && (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={resending}
                        onClick={handleResendVerification}
                        className="w-full gap-2 font-mono text-xs"
                      >
                        {resending ? (
                          <RiLoader4Line className="size-4 animate-spin" />
                        ) : (
                          <RiRefreshLine className="size-4" />
                        )}
                        Resend Verification Email
                      </Button>
                    )}

                    <Button
                      variant="default"
                      className={cn("w-full gap-2 font-mono", submitButtonStyleClass)}
                      render={<Link href={loginHref} />}
                    >
                      <RiArrowLeftLine className="size-4" />
                      Continue to Sign In
                    </Button>
                  </div>
                </div>
              ) : (
                /* Registration Form */
                <>
                  {activeError && (
                    <div className="flex items-start gap-2.5 rounded-none border border-destructive/40 bg-destructive/10 p-3 font-mono text-xs text-destructive">
                      <RiAlertLine className="mt-0.5 size-4 shrink-0" />
                      <div className="flex-1 space-y-1">
                        <div className="text-[11px] font-semibold uppercase tracking-wider">
                          Registration Error
                        </div>
                        <div className="text-xs leading-relaxed">
                          {activeError}
                        </div>
                      </div>
                    </div>
                  )}

                  <form
                    action={interactionParam ? undefined : formAction}
                    onSubmit={
                      interactionParam ? handleInteractionSubmit : undefined
                    }
                  >
                    <input type="hidden" name="redirect" value={redirectParam} />
                    {appCode && (
                      <input type="hidden" name="appCode" value={appCode} />
                    )}

                    <FieldGroup>
                      <Field>
                        <FieldLabel
                          htmlFor="fullName"
                          className="font-mono text-xs uppercase tracking-wide text-foreground/90"
                        >
                          Full Name
                        </FieldLabel>
                        <Input
                          id="fullName"
                          name="fullName"
                          type="text"
                          placeholder="Sokha Chan"
                          autoComplete="name"
                          required
                          disabled={isSubmitting}
                          className={cn(
                            "font-mono text-sm",
                            fieldErrors?.fullName &&
                              "border-destructive focus-visible:ring-destructive"
                          )}
                        />
                        {fieldErrors?.fullName && (
                          <p className="mt-1 font-mono text-xs text-destructive">
                            {fieldErrors.fullName[0]}
                          </p>
                        )}
                      </Field>

                      <Field>
                        <FieldLabel
                          htmlFor="email"
                          className="font-mono text-xs uppercase tracking-wide text-foreground/90"
                        >
                          Email Address
                        </FieldLabel>
                        <Input
                          id="email"
                          name="email"
                          type="email"
                          placeholder="you@example.com"
                          autoComplete="email"
                          required
                          value={draftEmail}
                          onChange={(e) => setDraftEmail(e.target.value)}
                          disabled={isSubmitting}
                          className={cn(
                            "font-mono text-sm",
                            fieldErrors?.email &&
                              "border-destructive focus-visible:ring-destructive"
                          )}
                        />
                        {fieldErrors?.email && (
                          <p className="mt-1 font-mono text-xs text-destructive">
                            {fieldErrors.email[0]}
                          </p>
                        )}
                      </Field>

                      <Field>
                        <FieldLabel
                          htmlFor="password"
                          className="font-mono text-xs uppercase tracking-wide text-foreground/90"
                        >
                          Password
                        </FieldLabel>
                        <div className="relative">
                          <Input
                            id="password"
                            name="password"
                            type={showPassword ? "text" : "password"}
                            placeholder="At least 10 chars (Aa1!)"
                            autoComplete="new-password"
                            required
                            disabled={isSubmitting}
                            className={cn(
                              "pr-9 font-mono text-sm",
                              fieldErrors?.password &&
                                "border-destructive focus-visible:ring-destructive"
                            )}
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((p) => !p)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground focus:outline-hidden"
                            aria-label={
                              showPassword ? "Hide password" : "Show password"
                            }
                            tabIndex={-1}
                          >
                            {showPassword ? (
                              <RiEyeOffLine className="size-4" />
                            ) : (
                              <RiEyeLine className="size-4" />
                            )}
                          </button>
                        </div>
                        <p className="mt-1 font-mono text-[10px] text-muted-foreground">
                          Min 10 chars with uppercase, lowercase, number, and symbol.
                        </p>
                        {fieldErrors?.password && (
                          <p className="mt-1 font-mono text-xs text-destructive">
                            {fieldErrors.password[0]}
                          </p>
                        )}
                      </Field>

                      <Field>
                        <FieldLabel
                          htmlFor="confirmPassword"
                          className="font-mono text-xs uppercase tracking-wide text-foreground/90"
                        >
                          Confirm Password
                        </FieldLabel>
                        <div className="relative">
                          <Input
                            id="confirmPassword"
                            name="confirmPassword"
                            type={showConfirmPassword ? "text" : "password"}
                            placeholder="Repeat password"
                            autoComplete="new-password"
                            required
                            disabled={isSubmitting}
                            className={cn(
                              "pr-9 font-mono text-sm",
                              fieldErrors?.confirmPassword &&
                                "border-destructive focus-visible:ring-destructive"
                            )}
                          />
                          <button
                            type="button"
                            onClick={() => setShowConfirmPassword((p) => !p)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground focus:outline-hidden"
                            aria-label={
                              showConfirmPassword
                                ? "Hide password confirmation"
                                : "Show password confirmation"
                            }
                            tabIndex={-1}
                          >
                            {showConfirmPassword ? (
                              <RiEyeOffLine className="size-4" />
                            ) : (
                              <RiEyeLine className="size-4" />
                            )}
                          </button>
                        </div>
                        {fieldErrors?.confirmPassword && (
                          <p className="mt-1 font-mono text-xs text-destructive">
                            {fieldErrors.confirmPassword[0]}
                          </p>
                        )}
                      </Field>

                      <Field>
                        <Button
                          type="submit"
                          disabled={isSubmitting}
                          variant={
                            style.buttonStyle === "outline" ? "outline" : "default"
                          }
                          className={cn("w-full gap-2 font-mono", submitButtonStyleClass)}
                        >
                          {isSubmitting ? (
                            <>
                              <RiLoader4Line className="size-4 animate-spin" />
                              Creating account...
                            </>
                          ) : (
                            <>
                              <RiUserAddLine className="size-4" />
                              Create Account
                            </>
                          )}
                        </Button>
                        <p className="pt-2 text-center font-mono text-xs text-muted-foreground">
                          Already have an account?{" "}
                          <Link
                            href={loginHref}
                            className="font-semibold text-primary underline-offset-4 hover:underline"
                          >
                            Sign In
                          </Link>
                        </p>
                      </Field>
                    </FieldGroup>
                  </form>

                  {oauthProviders.length > 0 && (
                    <div className="flex flex-col gap-3">
                      <FieldSeparator className="font-mono text-xs">
                        Or continue with
                      </FieldSeparator>
                      <OAuthProviders
                        providers={oauthProviders}
                        coreBaseUrl={oauthBaseUrl}
                        defaultWebUrl={oauthWebUrl}
                        interaction={interactionParam}
                        redirect={redirectParam}
                      />
                    </div>
                  )}
                </>
              )}

              {/* Security Badges */}
              <div className="flex flex-wrap items-center justify-center gap-2 font-mono text-[10px] text-muted-foreground">
                <span className="inline-flex items-center gap-1 rounded-none border border-border/80 bg-muted/40 px-2 py-1">
                  <RiLock2Line className="size-3 text-primary" />
                  TLS 1.3 Encrypted
                </span>
                <span className="inline-flex items-center gap-1 rounded-none border border-border/80 bg-muted/40 px-2 py-1">
                  <RiVerifiedBadgeLine className="size-3 text-primary" />
                  OIDC PKCE S256
                </span>
              </div>

              <LoginLegalFooter
                footerText={copy.customFooterText || footerText}
                supportEmail={supportEmail}
                align="center"
              />
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
