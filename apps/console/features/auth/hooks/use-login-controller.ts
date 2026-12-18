"use client"

import { useActionState, useEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import {
  browserSupportsWebAuthn,
  startAuthentication,
} from "@simplewebauthn/browser"
import type { PublicAppAuthContext, PublicAuthMethods } from "@/features/system"
import type { PublicOAuthProvider } from "@/features/oauth-providers"
import { getPublicCoreUrl } from "@/lib/env"
import { loginAction } from "../server/auth-actions"
import {
  getPasskeyAuthOptionsAction,
  verifyPasskeyAuthAction,
} from "../server/passkey-actions"
import {
  completeOidcInteractionWithToken,
  formatOidcInteractionError,
  isAppAccessDeniedError,
  resolveOidcUrlError,
  type OidcErrorPayload,
} from "../lib/oidc-interaction"
import type { AuthActionResult } from "../types/auth.schemas"

export interface ExistingOidcSession {
  email: string | null
  roles: string[]
  accessToken: string
}

export interface UseLoginControllerOptions {
  oauthProviders?: PublicOAuthProvider[]
  authMethods?: PublicAuthMethods
  existingOidcSession?: ExistingOidcSession | null
}

export interface LoginController {
  state: AuthActionResult | null
  formAction: (payload: FormData) => void
  showPassword: boolean
  setShowPassword: React.Dispatch<React.SetStateAction<boolean>>
  passkeyLoading: boolean
  passwordlessMode: boolean
  setPasswordlessMode: React.Dispatch<React.SetStateAction<boolean>>
  useDifferentAccount: boolean
  setUseDifferentAccount: React.Dispatch<React.SetStateAction<boolean>>
  ssoResuming: boolean
  isResumingSsoView: boolean
  redirectParam: string
  interactionParam: string | null
  appParam: string | null
  activeApp: PublicAppAuthContext | null
  registrationEnabled: boolean
  registerHref: string
  isUnauthorized: boolean
  isExpired: boolean
  activeLoading: boolean
  activeErrorMessage: string | null
  isAppAccessDenied: boolean
  deniedAccountEmail: string | null
  anyPasswordlessEnabled: boolean
  anyAltAuthEnabled: boolean
  handlePasskeySignIn: () => Promise<void>
  handleInteractionSubmit: (e: React.FormEvent<HTMLFormElement>) => Promise<void>
  handleSwitchAccount: () => void
}

export const DEFAULT_AUTH_METHODS: PublicAuthMethods = {
  passkeyEnabled: false,
  magicLinkEnabled: false,
  emailOtpEnabled: false,
  smsOtpEnabled: false,
}

export function useLoginController({
  oauthProviders = [],
  authMethods = DEFAULT_AUTH_METHODS,
  existingOidcSession = null,
}: UseLoginControllerOptions): LoginController {
  const [state, formAction, isPending] = useActionState(loginAction, null)
  const [showPassword, setShowPassword] = useState(false)
  const searchParams = useSearchParams()
  const redirectParam = searchParams.get("redirect") || "/dashboard"
  const interactionParam = searchParams.get("interaction")
  const rawAppParam = searchParams.get("app")
  const activeApp = authMethods.app ?? null
  const appParam = rawAppParam?.trim() || activeApp?.appCode || null
  const registrationEnabled =
    activeApp !== null
      ? activeApp.registrationEnabled
      : (authMethods.registrationEnabled ?? true)
  const registerSearch = new URLSearchParams()
  if (interactionParam) registerSearch.set("interaction", interactionParam)
  if (appParam) registerSearch.set("app", appParam)
  if (searchParams.get("redirect")) {
    registerSearch.set("redirect", searchParams.get("redirect")!)
  }
  const registerHref = registerSearch.toString()
    ? `/register?${registerSearch.toString()}`
    : "/register"
  const errorParam = searchParams.get("error")
  const errorDescriptionParam = searchParams.get("error_description")
  const switchParam = searchParams.get("switch") === "1"

  const [interactionPending, setInteractionPending] = useState(false)
  const [interactionError, setInteractionError] = useState<string | null>(null)
  const [appAccessDenied, setAppAccessDenied] = useState(false)
  const [deniedAccountEmail, setDeniedAccountEmail] = useState<string | null>(null)
  const [dismissedUrlError, setDismissedUrlError] = useState(false)
  const [passkeyLoading, setPasskeyLoading] = useState(false)
  const [passkeyError, setPasskeyError] = useState<string | null>(null)
  const [passwordlessMode, setPasswordlessMode] = useState(false)
  const [useDifferentAccount, setUseDifferentAccount] = useState(switchParam)
  const [ssoResuming, setSsoResuming] = useState(false)
  const ssoResumeStartedRef = useRef(false)

  const urlOidcError = resolveOidcUrlError(errorParam, errorDescriptionParam)
  const activeUrlError = dismissedUrlError ? null : urlOidcError

  const isUnauthorized =
    !interactionParam &&
    !activeUrlError &&
    (searchParams.get("unauthorized") === "1" ||
      (Boolean(searchParams.get("redirect")) &&
        searchParams.get("redirect") !== "/" &&
        searchParams.get("redirect") !== "/dashboard"))
  const isExpired = searchParams.get("expired") === "1"

  useEffect(() => {
    if (
      !interactionParam ||
      !existingOidcSession ||
      useDifferentAccount ||
      switchParam ||
      urlOidcError
    ) {
      return
    }
    if (ssoResumeStartedRef.current) return
    ssoResumeStartedRef.current = true
    setSsoResuming(true)
    setInteractionError(null)
    setAppAccessDenied(false)
    setDeniedAccountEmail(null)

    completeOidcInteractionWithToken(
      interactionParam,
      existingOidcSession.accessToken
    )
      .then((nextUrl) => {
        window.location.href = nextUrl
      })
      .catch((err) => {
        setSsoResuming(false)
        setUseDifferentAccount(true)
        const denied = isAppAccessDeniedError(err)
        setAppAccessDenied(denied)
        setDeniedAccountEmail(denied ? existingOidcSession.email : null)
        setInteractionError(
          err instanceof Error
            ? err.message
            : "Existing session could not complete authorization. Please sign in again."
        )
      })
  }, [
    existingOidcSession,
    interactionParam,
    useDifferentAccount,
    switchParam,
    urlOidcError,
  ])

  const handlePasskeySignIn = async () => {
    setPasskeyLoading(true)
    setPasskeyError(null)

    try {
      if (!browserSupportsWebAuthn()) {
        setPasskeyError(
          "Your browser or device does not support WebAuthn / Passkeys."
        )
        setPasskeyLoading(false)
        return
      }

      const emailInput = document.getElementById("email") as HTMLInputElement | null
      const email = emailInput?.value?.trim() || undefined

      const optRes = await getPasskeyAuthOptionsAction(email)
      if (!optRes.success || !optRes.options) {
        setPasskeyError(
          optRes.message || "Failed to generate passkey authentication options."
        )
        setPasskeyLoading(false)
        return
      }

      let assertionResponse: Parameters<typeof verifyPasskeyAuthAction>[1]
      try {
        assertionResponse = await startAuthentication({
          optionsJSON: optRes.options,
        })
      } catch (clientErr: unknown) {
        const errObj = clientErr as { name?: string; message?: string }
        if (errObj?.name === "NotAllowedError") {
          setPasskeyError("Passkey prompt was cancelled or timed out.")
        } else {
          setPasskeyError(
            errObj?.message || "Biometric authentication was not completed."
          )
        }
        setPasskeyLoading(false)
        return
      }

      const verifyRes = await verifyPasskeyAuthAction(
        optRes.options.challengeId,
        assertionResponse,
        redirectParam,
        Boolean(interactionParam)
      )

      if (verifyRes.success) {
        if (interactionParam && verifyRes.oidcAccessToken) {
          const nextUrl = await completeOidcInteractionWithToken(
            interactionParam,
            verifyRes.oidcAccessToken
          )
          window.location.href = nextUrl
          return
        }
        window.location.href =
          verifyRes.redirectUrl || redirectParam || "/dashboard"
      } else {
        setPasskeyError(verifyRes.message || "Passkey verification failed.")
        setPasskeyLoading(false)
      }
    } catch (err: unknown) {
      const denied = isAppAccessDeniedError(err)
      setAppAccessDenied(denied)
      setDeniedAccountEmail(null)
      setPasskeyError(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred during passkey sign in."
      )
      setPasskeyLoading(false)
    }
  }

  const handleInteractionSubmit = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    if (!interactionParam) return

    e.preventDefault()
    setInteractionPending(true)
    setInteractionError(null)
    setAppAccessDenied(false)
    setDeniedAccountEmail(null)

    const formData = new FormData(e.currentTarget)
    const email = (formData.get("email") as string)?.trim()
    const password = formData.get("password") as string

    try {
      const coreUrl = getPublicCoreUrl()
      const res = await fetch(
        `${coreUrl}/oidc/interaction/${interactionParam}/login`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          credentials: "include",
          body: JSON.stringify({ email, password }),
        }
      )

      const data = (await res.json().catch(() => ({}))) as OidcErrorPayload & {
        redirectTo?: string
      }
      if (!res.ok || data.error) {
        const formatted = formatOidcInteractionError(res.status, data)
        setAppAccessDenied(formatted.isAccessDenied)
        setDeniedAccountEmail(formatted.isAccessDenied ? email || null : null)
        setInteractionError(formatted.message)
        setInteractionPending(false)
        return
      }

      if (data.redirectTo) {
        window.location.href = data.redirectTo.startsWith("http")
          ? data.redirectTo
          : `${coreUrl}${data.redirectTo}`
      } else {
        window.location.href = `${coreUrl}/oidc/auth/${interactionParam}`
      }
    } catch (err: unknown) {
      setInteractionError(
        err instanceof Error
          ? err.message
          : "Failed to connect to authentication server."
      )
      setInteractionPending(false)
    }
  }

  const handleSwitchAccount = () => {
    setUseDifferentAccount(true)
    setPasswordlessMode(false)
    setInteractionError(null)
    setPasskeyError(null)
    setAppAccessDenied(false)
    setDeniedAccountEmail(null)
    setDismissedUrlError(true)
    if (typeof document !== "undefined") {
      const emailInput = document.getElementById("email") as HTMLInputElement | null
      const passwordInput = document.getElementById("password") as HTMLInputElement | null
      if (emailInput) {
        emailInput.value = ""
        emailInput.focus()
      }
      if (passwordInput) {
        passwordInput.value = ""
      }
    }
  }

  const activeLoading =
    (interactionParam ? interactionPending : isPending) || passkeyLoading
  const isAppAccessDenied = Boolean(
    appAccessDenied || (!interactionError && !passkeyError && activeUrlError?.isAccessDenied)
  )
  const activeErrorMessage =
    passkeyError ||
    interactionError ||
    activeUrlError?.message ||
    (state?.message && !state?.success ? state.message : null)

  const anyPasswordlessEnabled =
    authMethods.magicLinkEnabled ||
    authMethods.emailOtpEnabled ||
    authMethods.smsOtpEnabled
  const anyAltAuthEnabled =
    authMethods.passkeyEnabled ||
    anyPasswordlessEnabled ||
    oauthProviders.length > 0

  const isResumingSsoView = Boolean(
    interactionParam &&
      existingOidcSession &&
      !useDifferentAccount &&
      !switchParam &&
      !urlOidcError &&
      ssoResuming
  )

  return {
    state,
    formAction,
    showPassword,
    setShowPassword,
    passkeyLoading,
    passwordlessMode,
    setPasswordlessMode,
    useDifferentAccount,
    setUseDifferentAccount,
    ssoResuming,
    isResumingSsoView,
    redirectParam,
    interactionParam,
    appParam,
    activeApp,
    registrationEnabled,
    registerHref,
    isUnauthorized,
    isExpired,
    activeLoading,
    activeErrorMessage,
    isAppAccessDenied,
    deniedAccountEmail,
    anyPasswordlessEnabled,
    anyAltAuthEnabled,
    handlePasskeySignIn,
    handleInteractionSubmit,
    handleSwitchAccount,
  }
}
