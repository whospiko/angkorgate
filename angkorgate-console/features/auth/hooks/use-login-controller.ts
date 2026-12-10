"use client"

import { useActionState, useEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import {
  browserSupportsWebAuthn,
  startAuthentication,
} from "@simplewebauthn/browser"
import type { PublicAuthMethods } from "@/features/system"
import type { PublicOAuthProvider } from "@/features/oauth-providers"
import { getPublicCoreUrl } from "@/lib/env"
import { loginAction } from "../server/auth-actions"
import {
  getPasskeyAuthOptionsAction,
  verifyPasskeyAuthAction,
} from "../server/passkey-actions"
import { completeOidcInteractionWithToken } from "../lib/oidc-interaction"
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
  isUnauthorized: boolean
  isExpired: boolean
  activeLoading: boolean
  activeErrorMessage: string | null
  anyPasswordlessEnabled: boolean
  anyAltAuthEnabled: boolean
  handlePasskeySignIn: () => Promise<void>
  handleInteractionSubmit: (e: React.FormEvent<HTMLFormElement>) => Promise<void>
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
  const [interactionPending, setInteractionPending] = useState(false)
  const [interactionError, setInteractionError] = useState<string | null>(null)
  const [passkeyLoading, setPasskeyLoading] = useState(false)
  const [passkeyError, setPasskeyError] = useState<string | null>(null)
  const [passwordlessMode, setPasswordlessMode] = useState(false)
  const [useDifferentAccount, setUseDifferentAccount] = useState(false)
  const [ssoResuming, setSsoResuming] = useState(false)
  const ssoResumeStartedRef = useRef(false)

  const searchParams = useSearchParams()
  const redirectParam = searchParams.get("redirect") || "/dashboard"
  const interactionParam = searchParams.get("interaction")
  const isUnauthorized =
    !interactionParam &&
    (searchParams.get("unauthorized") === "1" ||
      (Boolean(searchParams.get("redirect")) &&
        searchParams.get("redirect") !== "/" &&
        searchParams.get("redirect") !== "/dashboard"))
  const isExpired = searchParams.get("expired") === "1"

  useEffect(() => {
    if (!interactionParam || !existingOidcSession || useDifferentAccount) return
    if (ssoResumeStartedRef.current) return
    ssoResumeStartedRef.current = true
    setSsoResuming(true)
    setInteractionError(null)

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
        setInteractionError(
          err instanceof Error
            ? err.message
            : "Existing session could not complete authorization. Please sign in again."
        )
      })
  }, [existingOidcSession, interactionParam, useDifferentAccount])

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

      const data = await res.json()
      if (!res.ok || data.error) {
        setInteractionError(
          data.message ||
            data.error ||
            "Authentication failed. Please check credentials."
        )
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

  const activeLoading =
    (interactionParam ? interactionPending : isPending) || passkeyLoading
  const activeErrorMessage =
    passkeyError ||
    interactionError ||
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
    interactionParam && existingOidcSession && !useDifferentAccount && ssoResuming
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
    isUnauthorized,
    isExpired,
    activeLoading,
    activeErrorMessage,
    anyPasswordlessEnabled,
    anyAltAuthEnabled,
    handlePasskeySignIn,
    handleInteractionSubmit,
  }
}
