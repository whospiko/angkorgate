"use client"

import { useActionState, useEffect, useRef, useState } from "react"
import { useSearchParams } from "next/navigation"
import {
  browserSupportsWebAuthn,
  startAuthentication,
} from "@simplewebauthn/browser"
import type { PublicAppAuthContext, PublicAuthMethods } from "@/features/system"
import type { PublicOAuthProvider } from "@/features/oauth-providers"
import { getPublicCoreUrl, resolveSafePortalRedirect } from "@/lib/env"
import {
  loginAndSaveAccountForOidcAction,
  prepareOidcAccountAction,
  verifyMfaAndSaveAccountForOidcAction,
} from "../server/account-switcher-actions"
import { loginAction, verifyMfaLoginAction } from "../server/auth-actions"
import type { SignedInAccountSummary } from "../lib/account-vault"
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
  signedInAccounts?: SignedInAccountSummary[]
}

export interface MfaChallengeState {
  mfaToken: string
  backupCodesRemaining?: number
  email: string | null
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
  isChoosingAccountView: boolean
  signedInAccounts: SignedInAccountSummary[]
  selectedOidcAccountId: string | null
  addAccountMode: boolean
  loginHintEmail: string | null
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
  mfaChallenge: MfaChallengeState | null
  mfaCode: string
  setMfaCode: React.Dispatch<React.SetStateAction<string>>
  mfaLoading: boolean
  handleMfaSubmit: (e: React.FormEvent<HTMLFormElement>) => Promise<void>
  handleCancelMfa: () => void
  handlePasskeySignIn: () => Promise<void>
  handleInteractionSubmit: (e: React.FormEvent<HTMLFormElement>) => Promise<void>
  handleSelectOidcAccount: (accountId: string) => Promise<void>
  handleBackToAccountChooser: () => void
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
  signedInAccounts = [],
}: UseLoginControllerOptions): LoginController {
  const [state, formAction, isPending] = useActionState(loginAction, null)
  const [showPassword, setShowPassword] = useState(false)
  const [dismissedMfaToken, setDismissedMfaToken] = useState<string | null>(null)
  const [oidcMfaChallenge, setOidcMfaChallenge] =
    useState<MfaChallengeState | null>(null)
  const [mfaCode, setMfaCode] = useState("")
  const [mfaLoading, setMfaLoading] = useState(false)
  const [mfaError, setMfaError] = useState<string | null>(null)
  const searchParams = useSearchParams()
  const redirectParam = resolveSafePortalRedirect(
    searchParams.get("redirect"),
    "/dashboard"
  )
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
  const promptParam = (searchParams.get("prompt") || "").trim().toLowerCase()
  const isSelectAccountPrompt = promptParam === "select_account"
  const addAccountMode = searchParams.get("add_account") === "1"
  const loginHintEmail = searchParams.get("login_hint")?.trim() || null

  const [interactionPending, setInteractionPending] = useState(false)
  const [selectedOidcAccountId, setSelectedOidcAccountId] = useState<string | null>(null)
  const [interactionError, setInteractionError] = useState<string | null>(null)
  const [appAccessDenied, setAppAccessDenied] = useState(false)
  const [deniedAccountEmail, setDeniedAccountEmail] = useState<string | null>(null)
  const [dismissedUrlError, setDismissedUrlError] = useState(false)
  const [passkeyLoading, setPasskeyLoading] = useState(false)
  const [passkeyError, setPasskeyError] = useState<string | null>(null)
  const [passwordlessMode, setPasswordlessMode] = useState(false)
  const [useDifferentAccount, setUseDifferentAccount] = useState(
    switchParam && signedInAccounts.length <= 1
  )
  const [ssoResuming, setSsoResuming] = useState(false)
  const ssoResumeStartedRef = useRef(false)

  const urlOidcError = resolveOidcUrlError(errorParam, errorDescriptionParam)
  const activeUrlError = dismissedUrlError ? null : urlOidcError

  const isUnauthorized =
    !interactionParam &&
    !addAccountMode &&
    !activeUrlError &&
    (searchParams.get("unauthorized") === "1" ||
      (Boolean(searchParams.get("redirect")) &&
        searchParams.get("redirect") !== "/" &&
        searchParams.get("redirect") !== "/dashboard"))
  const isExpired = searchParams.get("expired") === "1"

  const shouldShowAccountChooser = Boolean(
    interactionParam &&
      !useDifferentAccount &&
      signedInAccounts.length > 0 &&
      (signedInAccounts.length >= 2 ||
        isSelectAccountPrompt ||
        switchParam ||
        appAccessDenied ||
        Boolean(urlOidcError))
  )

  useEffect(() => {
    if (
      !interactionParam ||
      !existingOidcSession ||
      shouldShowAccountChooser ||
      useDifferentAccount ||
      switchParam ||
      isSelectAccountPrompt ||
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
        const denied = isAppAccessDeniedError(err)
        if (signedInAccounts.length === 0) {
          setUseDifferentAccount(true)
        }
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
    shouldShowAccountChooser,
    signedInAccounts.length,
    useDifferentAccount,
    switchParam,
    isSelectAccountPrompt,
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
        window.location.href = resolveSafePortalRedirect(
          verifyRes.redirectUrl || redirectParam,
          "/dashboard"
        )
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

      // First authenticate via Console server action so the account is persisted into
      // the Google-style Multi-Account Vault, then complete OIDC via token-login.
      const vaultLogin = await loginAndSaveAccountForOidcAction(email, password)
      if (vaultLogin.success && vaultLogin.accessToken) {
        const nextUrl = await completeOidcInteractionWithToken(
          interactionParam,
          vaultLogin.accessToken
        )
        window.location.href = nextUrl
        return
      }

      if (vaultLogin.mfaRequired && vaultLogin.mfaToken) {
        setOidcMfaChallenge({
          mfaToken: vaultLogin.mfaToken,
          backupCodesRemaining: vaultLogin.backupCodesRemaining,
          email: vaultLogin.email ?? email ?? null,
        })
        setMfaCode("")
        setMfaError(null)
        setInteractionPending(false)
        return
      }

      if (!vaultLogin.mfaRequired) {
        setInteractionError(
          vaultLogin.message || "Authentication failed. Please check credentials."
        )
        setInteractionPending(false)
        return
      }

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

      const fallbackOidcUrl = `${coreUrl}/oidc/auth/${encodeURIComponent(interactionParam)}`
      const candidateTarget = data.redirectTo
        ? data.redirectTo.startsWith("http")
          ? data.redirectTo
          : `${coreUrl}${data.redirectTo.startsWith("/") ? data.redirectTo : `/${data.redirectTo}`}`
        : fallbackOidcUrl
      const safeTarget = resolveSafePortalRedirect(candidateTarget, fallbackOidcUrl, [coreUrl])
      window.location.assign(new URL(safeTarget, window.location.origin).toString())
    } catch (err: unknown) {
      const denied = isAppAccessDeniedError(err)
      setAppAccessDenied(denied)
      setDeniedAccountEmail(denied ? email || null : null)
      setInteractionError(
        err instanceof Error
          ? err.message
          : "Failed to connect to authentication server."
      )
      setInteractionPending(false)
    }
  }

  const handleSelectOidcAccount = async (accountId: string) => {
    if (!interactionParam) return
    setSelectedOidcAccountId(accountId)
    setInteractionPending(true)
    setInteractionError(null)
    setAppAccessDenied(false)
    setDeniedAccountEmail(null)
    setDismissedUrlError(true)

    try {
      const prep = await prepareOidcAccountAction(accountId)
      if (!prep.success || !prep.accessToken) {
        setSelectedOidcAccountId(null)
        setInteractionPending(false)
        if (prep.requiresReauth) {
          setUseDifferentAccount(true)
        }
        setInteractionError(
          prep.message || "Session expired. Please sign in again."
        )
        return
      }

      const nextUrl = await completeOidcInteractionWithToken(
        interactionParam,
        prep.accessToken
      )
      window.location.assign(nextUrl)
    } catch (err: unknown) {
      setSelectedOidcAccountId(null)
      setInteractionPending(false)
      const denied = isAppAccessDeniedError(err)
      const chosenAcc = signedInAccounts.find((a) => a.id === accountId)
      setAppAccessDenied(denied)
      setDeniedAccountEmail(denied ? chosenAcc?.email ?? null : null)
      setInteractionError(
        err instanceof Error
          ? err.message
          : "Failed to authorize with selected account."
      )
    }
  }

  const handleBackToAccountChooser = () => {
    setUseDifferentAccount(false)
    setPasswordlessMode(false)
    setInteractionError(null)
    setPasskeyError(null)
    setAppAccessDenied(false)
    setDeniedAccountEmail(null)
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
  const serverMfaChallenge: MfaChallengeState | null =
    state?.mfaRequired &&
    state.mfaToken &&
    state.mfaToken !== dismissedMfaToken
      ? {
          mfaToken: state.mfaToken,
          backupCodesRemaining: state.backupCodesRemaining,
          email: state.email ?? null,
        }
      : null

  const mfaChallenge = oidcMfaChallenge ?? serverMfaChallenge

  const handleMfaSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!mfaChallenge) return
    setMfaLoading(true)
    setMfaError(null)

    try {
      if (interactionParam) {
        const res = await verifyMfaAndSaveAccountForOidcAction(
          mfaChallenge.mfaToken,
          mfaCode
        )
        if (res.success && res.accessToken) {
          const nextUrl = await completeOidcInteractionWithToken(
            interactionParam,
            res.accessToken
          )
          window.location.href = nextUrl
          return
        }
        setMfaError(
          res.message || "Invalid verification code. Please try again."
        )
        setMfaLoading(false)
        return
      }

      const res = await verifyMfaLoginAction(
        mfaChallenge.mfaToken,
        mfaCode,
        redirectParam
      )
      if (!res.success) {
        setMfaError(
          res.message || "Invalid verification code. Please try again."
        )
        setMfaLoading(false)
      }
    } catch (err: unknown) {
      // Rethrow Next.js redirect sentinel so successful server-action redirects complete
      if (
        err &&
        typeof err === "object" &&
        "digest" in err &&
        typeof (err as { digest?: unknown }).digest === "string" &&
        (err as { digest: string }).digest.startsWith("NEXT_REDIRECT")
      ) {
        throw err
      }
      setMfaError(
        err instanceof Error
          ? err.message
          : "Unable to verify two-factor code."
      )
      setMfaLoading(false)
    }
  }

  const handleCancelMfa = () => {
    if (serverMfaChallenge) {
      setDismissedMfaToken(serverMfaChallenge.mfaToken)
    }
    setOidcMfaChallenge(null)
    setMfaCode("")
    setMfaError(null)
    setMfaLoading(false)
  }

  const activeErrorMessage =
    mfaError ||
    passkeyError ||
    interactionError ||
    activeUrlError?.message ||
    (state?.message && !state?.success && !state?.mfaRequired
      ? state.message
      : null)

  const anyPasswordlessEnabled =
    authMethods.magicLinkEnabled ||
    authMethods.emailOtpEnabled ||
    authMethods.smsOtpEnabled
  const anyAltAuthEnabled =
    authMethods.passkeyEnabled ||
    anyPasswordlessEnabled ||
    oauthProviders.length > 0

  const isChoosingAccountView = Boolean(
    interactionParam &&
      !useDifferentAccount &&
      signedInAccounts.length > 0 &&
      (signedInAccounts.length >= 2 ||
        isSelectAccountPrompt ||
        switchParam ||
        isAppAccessDenied)
  )

  const isResumingSsoView = Boolean(
    interactionParam &&
      existingOidcSession &&
      !isChoosingAccountView &&
      !useDifferentAccount &&
      !switchParam &&
      !isSelectAccountPrompt &&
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
    isChoosingAccountView,
    signedInAccounts,
    selectedOidcAccountId,
    addAccountMode,
    loginHintEmail,
    redirectParam,
    interactionParam,
    appParam,
    activeApp,
    registrationEnabled,
    registerHref,
    isUnauthorized,
    isExpired,
    activeLoading: activeLoading || mfaLoading,
    activeErrorMessage,
    isAppAccessDenied,
    deniedAccountEmail,
    anyPasswordlessEnabled,
    anyAltAuthEnabled,
    mfaChallenge,
    mfaCode,
    setMfaCode,
    mfaLoading,
    handleMfaSubmit,
    handleCancelMfa,
    handlePasskeySignIn,
    handleInteractionSubmit,
    handleSelectOidcAccount,
    handleBackToAccountChooser,
    handleSwitchAccount,
  }
}
