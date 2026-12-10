"use client"

import { useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import type { PublicAuthMethods } from "@/features/system"
import type { PublicOAuthProvider } from "@/features/oauth-providers"
import {
  DEFAULT_AUTH_METHODS,
  useLoginController,
  type ExistingOidcSession,
} from "../hooks/use-login-controller"
import {
  resolveLoginTemplate,
  type LoginTemplateId,
} from "../types/login-templates"
import type { LoginBrandingData } from "./login-auth-surface"
import { EnterpriseBentoTemplate } from "./login-templates/enterprise-bento-template"
import { GlassAuroraTemplate } from "./login-templates/glass-aurora-template"
import { LoginTemplatePreviewPill } from "./login-templates/login-template-preview-pill"
import { MinimalTemplate } from "./login-templates/minimal-template"
import { SplitEditorialTemplate } from "./login-templates/split-editorial-template"
import { TerminalCyberTemplate } from "./login-templates/terminal-cyber-template"
import type { LoginTemplateComponentProps } from "./login-templates/types"

export type { ExistingOidcSession }
export type LoginBrandingProps = LoginBrandingData

export interface LoginFormProps extends React.ComponentProps<"div"> {
  template?: LoginTemplateId | string | null
  oauthProviders?: PublicOAuthProvider[]
  oauthBaseUrl?: string | null
  oauthWebUrl?: string | null
  authMethods?: PublicAuthMethods
  existingOidcSession?: ExistingOidcSession | null
  branding?: LoginBrandingProps
}

const TEMPLATE_COMPONENTS: Record<
  LoginTemplateId,
  React.ComponentType<LoginTemplateComponentProps>
> = {
  minimal: MinimalTemplate,
  "split-editorial": SplitEditorialTemplate,
  "glass-aurora": GlassAuroraTemplate,
  "enterprise-bento": EnterpriseBentoTemplate,
  "terminal-cyber": TerminalCyberTemplate,
}

export function LoginForm({
  className,
  template,
  branding,
  oauthProviders = [],
  oauthBaseUrl,
  oauthWebUrl,
  authMethods = DEFAULT_AUTH_METHODS,
  existingOidcSession = null,
  ...props
}: LoginFormProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const searchParamTemplate = searchParams.get("template")
  const hasPreviewMode =
    searchParams.get("preview") === "1" || searchParams.has("template")

  const [optimisticSelection, setOptimisticSelection] = useState<{
    template: LoginTemplateId
    forParam: string | null
  } | null>(null)
  const [previewDismissed, setPreviewDismissed] = useState(false)

  const resolvedTemplate = resolveLoginTemplate({
    propTemplate: template,
    searchParamTemplate,
    brandingTemplate: branding?.loginTemplate,
    envTemplate: process.env.NEXT_PUBLIC_LOGIN_TEMPLATE,
  })

  const activeTemplate =
    optimisticSelection && optimisticSelection.forParam === searchParamTemplate
      ? optimisticSelection.template
      : resolvedTemplate

  const controller = useLoginController({
    oauthProviders,
    authMethods,
    existingOidcSession,
  })

  const handleSelectPreviewTemplate = (nextTemplate: LoginTemplateId) => {
    setOptimisticSelection({
      template: nextTemplate,
      forParam: searchParamTemplate,
    })
    const nextParams = new URLSearchParams(searchParams.toString())
    nextParams.set("template", nextTemplate)
    if (!nextParams.has("preview")) {
      nextParams.set("preview", "1")
    }
    router.replace(`${pathname}?${nextParams.toString()}`, { scroll: false })
  }

  const TemplateComponent = TEMPLATE_COMPONENTS[activeTemplate]

  return (
    <div className={className} {...props}>
      <TemplateComponent
        controller={controller}
        branding={branding}
        oauthProviders={oauthProviders}
        oauthBaseUrl={oauthBaseUrl}
        oauthWebUrl={oauthWebUrl}
        authMethods={authMethods}
        existingOidcSession={existingOidcSession}
      />

      {hasPreviewMode && !previewDismissed && (
        <LoginTemplatePreviewPill
          activeTemplate={activeTemplate}
          onSelectTemplate={handleSelectPreviewTemplate}
          onDismiss={() => setPreviewDismissed(true)}
        />
      )}
    </div>
  )
}
