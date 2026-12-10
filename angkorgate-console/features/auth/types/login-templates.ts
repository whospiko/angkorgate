export const LOGIN_TEMPLATE_IDS = [
  "minimal",
  "split-editorial",
  "glass-aurora",
  "enterprise-bento",
  "terminal-cyber",
] as const

export type LoginTemplateId = (typeof LOGIN_TEMPLATE_IDS)[number]

export interface LoginTemplateMeta {
  id: LoginTemplateId
  name: string
  description: string
  tags: readonly string[]
}

export const LOGIN_TEMPLATES: readonly LoginTemplateMeta[] = [
  {
    id: "minimal",
    name: "Minimal Centered",
    description:
      "Clean centered authentication card with subtle ambient radial glow, crisp border framing, and streamlined footer.",
    tags: ["clean", "centered", "default"],
  },
  {
    id: "split-editorial",
    name: "Split Showcase",
    description:
      "Asymmetric 50/50 architectural desktop split pairing an identity showcase panel with a focused sign-in column.",
    tags: ["split", "editorial", "oidc"],
  },
  {
    id: "glass-aurora",
    name: "Aurora Glass",
    description:
      "Full-bleed adaptive mesh aurora backdrop with frosted glassmorphism card and luminous Blurple accents.",
    tags: ["glassmorphism", "aurora", "modern"],
  },
  {
    id: "enterprise-bento",
    name: "Enterprise Bento",
    description:
      "Structured bento console pairing the sign-in module with live auth method status, protocol tiles, and trust signals.",
    tags: ["bento", "enterprise", "dashboard"],
  },
  {
    id: "terminal-cyber",
    name: "Command Dev Gate",
    description:
      "High-contrast developer gateway aesthetic with 1px architectural grid, monospace telemetry headers, and corner crosshairs.",
    tags: ["developer", "terminal", "precision"],
  },
] as const

export function isLoginTemplateId(value: unknown): value is LoginTemplateId {
  return (
    typeof value === "string" &&
    (LOGIN_TEMPLATE_IDS as readonly string[]).includes(value)
  )
}

function parseTemplateCandidate(value?: string | null): LoginTemplateId | null {
  if (typeof value !== "string") return null
  const trimmed = value.trim()
  return isLoginTemplateId(trimmed) ? trimmed : null
}

export interface ResolveLoginTemplateOptions {
  propTemplate?: string | null
  searchParamTemplate?: string | null
  brandingTemplate?: string | null
  envTemplate?: string | null
}

/**
 * Resolves the active login template using strict precedence:
 * 1) Explicit `template` prop (if valid)
 * 2) URL `?template=<id>` query parameter
 * 3) Persisted `branding.loginTemplate`
 * 4) `NEXT_PUBLIC_LOGIN_TEMPLATE` environment variable
 * 5) Fallback `"minimal"`
 */
export function resolveLoginTemplate({
  propTemplate,
  searchParamTemplate,
  brandingTemplate,
  envTemplate,
}: ResolveLoginTemplateOptions): LoginTemplateId {
  return (
    parseTemplateCandidate(propTemplate) ??
    parseTemplateCandidate(searchParamTemplate) ??
    parseTemplateCandidate(brandingTemplate) ??
    parseTemplateCandidate(envTemplate) ??
    "minimal"
  )
}
