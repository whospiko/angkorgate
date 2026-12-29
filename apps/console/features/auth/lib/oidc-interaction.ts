import { getPublicCoreUrl, resolveSafePortalRedirect } from "@/lib/env"

export interface OidcErrorPayload {
  error?: string
  message?: string | string[]
}

export interface FormattedOidcInteractionError {
  message: string
  errorCode?: string
  isAccessDenied: boolean
}

export class OidcInteractionError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly errorCode?: string,
    public readonly isAccessDenied: boolean = false
  ) {
    super(message)
    this.name = "OidcInteractionError"
  }
}

export function isAppAccessDeniedError(err: unknown): boolean {
  if (err instanceof OidcInteractionError) {
    return err.isAccessDenied
  }
  if (err instanceof Error) {
    return /APP_ACCESS_DENIED|not assigned to this application|access_denied/i.test(
      err.message
    )
  }
  return false
}

export function formatOidcInteractionError(
  statusCode: number,
  data?: OidcErrorPayload | null,
  fallbackMessage = "Authentication failed. Please check credentials."
): FormattedOidcInteractionError {
  const rawMessage = Array.isArray(data?.message)
    ? data.message.join(", ")
    : data?.message
  const errorCode = data?.error

  const combinedText = `${rawMessage || ""} ${errorCode || ""}`
  const isAccountRestriction = /(account disabled|account locked|locked until)/i.test(
    combinedText
  )

  const isAccessDenied =
    errorCode === "APP_ACCESS_DENIED" ||
    errorCode === "access_denied" ||
    (statusCode === 403 &&
      !isAccountRestriction &&
      (!combinedText.trim() ||
        /(not assigned|access denied|forbidden|not authorized|app_access_denied)/i.test(
          combinedText
        )))

  if (isAccessDenied) {
    return {
      message:
        rawMessage ||
        "Your account is not assigned to this application. Contact an administrator or switch to an authorized account.",
      errorCode: errorCode || "APP_ACCESS_DENIED",
      isAccessDenied: true,
    }
  }

  return {
    message: rawMessage || errorCode || fallbackMessage,
    errorCode,
    isAccessDenied: false,
  }
}

export function resolveOidcUrlError(
  errorParam: string | null,
  errorDescriptionParam: string | null
): { message: string; isAccessDenied: boolean } | null {
  if (!errorParam) return null
  const normalized = errorParam.trim().toLowerCase()
  const desc = errorDescriptionParam?.trim() || null

  if (normalized === "access_denied" || normalized === "app_access_denied") {
    return {
      message:
        desc ||
        "Access denied. Your account is not assigned or authorized to sign in to this application.",
      isAccessDenied: true,
    }
  }

  const friendlyByCode: Record<string, string> = {
    oauth_failed: "Federated sign-in failed. Please try again.",
    invalid_ticket: "Your sign-in ticket is invalid or expired. Please sign in again.",
    missing_ticket: "Missing sign-in ticket. Please sign in again.",
    login_required: "Please sign in to continue.",
    consent_required: "Application authorization is required.",
  }

  return {
    message:
      desc ||
      friendlyByCode[normalized] ||
      `Authorization error (${errorParam}).`,
    isAccessDenied: false,
  }
}

export async function completeOidcInteractionWithToken(
  interactionUid: string,
  accessToken: string
): Promise<string> {
  const coreUrl = getPublicCoreUrl()

  const res = await fetch(
    `${coreUrl}/oidc/interaction/${encodeURIComponent(interactionUid)}/token-login`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      credentials: "include",
    }
  )

  const data = (await res.json().catch(() => ({}))) as OidcErrorPayload & {
    redirectTo?: string
  }

  if (!res.ok) {
    const formatted = formatOidcInteractionError(
      res.status,
      data,
      "Failed to complete OIDC interaction."
    )
    throw new OidcInteractionError(
      formatted.message,
      res.status,
      formatted.errorCode,
      formatted.isAccessDenied
    )
  }

  const fallbackUrl = `${coreUrl}/oidc/auth/${encodeURIComponent(interactionUid)}`

  if (data.redirectTo) {
    let candidate = data.redirectTo
    if (candidate.startsWith("http")) {
      try {
        const redirectParsed = new URL(candidate)
        const coreParsed = new URL(coreUrl)
        if (
          redirectParsed.hostname === coreParsed.hostname &&
          redirectParsed.origin !== coreParsed.origin
        ) {
          candidate = `${coreParsed.origin}${redirectParsed.pathname}${redirectParsed.search}${redirectParsed.hash}`
        }
      } catch {
        return fallbackUrl
      }
    } else {
      candidate = `${coreUrl}${candidate.startsWith("/") ? candidate : `/${candidate}`}`
    }
    return resolveSafePortalRedirect(candidate, fallbackUrl, [coreUrl])
  }

  return fallbackUrl
}
