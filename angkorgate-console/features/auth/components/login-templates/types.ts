import type { PublicAuthMethods } from "@/features/system"
import type { PublicOAuthProvider } from "@/features/oauth-providers"
import type {
  ExistingOidcSession,
  LoginController,
} from "../../hooks/use-login-controller"
import type { LoginBrandingData } from "../login-auth-surface"

export interface LoginTemplateComponentProps {
  controller: LoginController
  branding?: LoginBrandingData
  oauthProviders: PublicOAuthProvider[]
  oauthBaseUrl?: string | null
  oauthWebUrl?: string | null
  authMethods: PublicAuthMethods
  existingOidcSession?: ExistingOidcSession | null
  className?: string
}
