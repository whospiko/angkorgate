import type { PublicAuthMethods } from "@/features/system"
import type { PublicOAuthProvider } from "@/features/oauth-providers"
import type {
  ExistingOidcSession,
  LoginController,
} from "../../hooks/use-login-controller"
import type { ResolvedLoginTemplateCustomization } from "../../types/login-customization"
import type { LoginBrandingData } from "../login-auth-surface"
import type { LoginEditorModeProps } from "./editor-block-wrapper"

export interface LoginTemplateComponentProps {
  controller: LoginController
  customization: ResolvedLoginTemplateCustomization
  editorMode?: LoginEditorModeProps
  branding?: LoginBrandingData
  oauthProviders: PublicOAuthProvider[]
  oauthBaseUrl?: string | null
  oauthWebUrl?: string | null
  authMethods: PublicAuthMethods
  existingOidcSession?: ExistingOidcSession | null
  className?: string
}
