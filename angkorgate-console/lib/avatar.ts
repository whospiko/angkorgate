const SAME_ORIGIN_SENTINEL = "__SAME_ORIGIN__"

function getClientCoreAvatarBase(): string {
  const configured = process.env.NEXT_PUBLIC_CORE_API_URL?.trim()
  if (configured === SAME_ORIGIN_SENTINEL) {
    return ""
  }
  if (configured) {
    return configured.replace(/\/+$/, "")
  }
  return "http://localhost:8080"
}

export function buildCuteAvatarPath(seed: string): string {
  const normalized = seed.trim().replace(/\.svg$/i, "")
  return `/auth/avatars/cute/${encodeURIComponent(normalized)}.svg`
}

export function createRandomCuteAvatarSeed(): string {
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    const bytes = new Uint8Array(8)
    crypto.getRandomValues(bytes)
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")
    return `cute-${hex}`
  }
  return `cute-${Math.random().toString(16).slice(2, 10)}${Date.now().toString(16)}`
}

export function resolveUserAvatarUrl(
  avatarUrl?: string | null,
  fallbackSeed?: string | null
): string | undefined {
  const base = getClientCoreAvatarBase()
  const raw = avatarUrl?.trim()

  if (raw) {
    if (raw.startsWith("/auth/avatars/")) {
      return `${base}${raw}`
    }
    if (base === "") {
      try {
        const parsed = new URL(raw)
        if (
          (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") &&
          parsed.pathname.startsWith("/auth/avatars/")
        ) {
          return `${parsed.pathname}${parsed.search}`
        }
      } catch {
        // Keep raw URL
      }
    }
    return raw
  }

  if (fallbackSeed && fallbackSeed.trim()) {
    return `${base}${buildCuteAvatarPath(fallbackSeed.trim())}`
  }

  return undefined
}

export function getUserInitials(name?: string | null, email?: string | null): string {
  const source = (name || email || "AG").trim()
  if (!source) return "AG"
  const parts = source.split(/[\s@._-]+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}
