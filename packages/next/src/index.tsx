import { useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  AngkorGateProvider as ReactAngkorGateProvider,
  type AngkorGateProviderProps,
} from "@angkorgate/react";

export function AngkorGateProvider({
  children,
  persistCookie = true,
  onNavigate,
  ...rest
}: AngkorGateProviderProps) {
  const router = useRouter();

  const defaultNavigate = useCallback(
    (path: string) => {
      router.replace(path);
      router.refresh();
    },
    [router]
  );

  return (
    <ReactAngkorGateProvider
      persistCookie={persistCookie}
      onNavigate={onNavigate ?? defaultNavigate}
      {...rest}
    >
      {children}
    </ReactAngkorGateProvider>
  );
}

export {
  useAngkorGate,
  useAuth,
  useUser,
  useSession,
  useRequireAuth,
  useAuthFetch,
  SignInButton,
  SignOutButton,
  SignedIn,
  SignedOut,
  AuthLoading,
  RedirectToSignIn,
  OidcCallback,
  Protect,
  UserProfile,
  UserButton,
  buildAuthorizationUrl,
  claimsToAngkorGateUser,
  computeTokenExpiresAt,
  createAuthFetch,
  createPkceChallenge,
  createTokenStore,
  decodeJwtPayload,
  exchangeAuthorizationCode,
  fetchOidcUser,
  isJwtUnexpired,
  normalizePathname,
  normalizeStringArray,
  parseUserFromJwt,
  refreshAccessToken,
  resolveOidcCookieNames,
  revokeOidcToken,
  sanitizeRedirectTo,
  validateIdTokenClaims,
  DEFAULT_ACCESS_COOKIE,
  DEFAULT_ID_COOKIE,
  DEFAULT_OIDC_SCOPE,
  DEFAULT_REFRESH_COOKIE,
  type AngkorGateProviderProps,
  type SignInButtonProps,
  type SignOutButtonProps,
  type RedirectToSignInProps,
  type OidcCallbackProps,
  type ProtectProps,
  type UserProfileProps,
  type UserButtonProps,
  type OidcTransaction,
  type ValidateIdTokenOptions,
  type AngkorGateConfig,
  type AngkorGateContextValue,
  type AngkorGateCustomerClaim,
  type AngkorGateEmployeeClaim,
  type AngkorGateUser,
  type AuthFetchFn,
  type AuthFetchOptions,
  type OidcPrompt,
  type OidcTokenSet,
  type SignInOptions,
  type SignOutOptions,
  type UseAuthResult,
  type UseRequireAuthOptions,
  type UseRequireAuthResult,
  type UseSessionResult,
  type UseUserResult,
} from "@angkorgate/react";
