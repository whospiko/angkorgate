export interface AngkorGateCustomerClaim {
  id: string;
  customerCode?: string;
  type?: string;
  status?: string;
  fullName?: string;
  [key: string]: unknown;
}

export interface AngkorGateEmployeeClaim {
  id: string;
  employeeCode?: string;
  employmentStatus?: string;
  employmentType?: string;
  fullName?: string;
  departmentCode?: string | null;
  jobTitleCode?: string | null;
  [key: string]: unknown;
}

export interface AngkorGateUser {
  id: string;
  sub: string;
  email: string | null;
  name: string | null;
  preferredUsername?: string | null;
  emailVerified?: boolean;
  phone?: string | null;
  phoneVerified?: boolean;
  customer?: AngkorGateCustomerClaim | null;
  employee?: AngkorGateEmployeeClaim | null;
  roles: string[];
  permissions: string[];
  claims: Record<string, unknown>;
}

export interface OidcTokenSet {
  access_token: string;
  refresh_token?: string;
  id_token?: string;
  expires_in?: number;
  token_type?: string;
  scope?: string;
}

export type OidcPrompt = "none" | "login" | "consent" | "select_account";

export interface SignInOptions {
  redirectTo?: string;
  prompt?: OidcPrompt | (string & {});
  loginHint?: string;
  maxAge?: number;
  acrValues?: string;
  scope?: string;
  extraParams?: Record<string, string>;
}

export interface SignOutOptions {
  postLogoutRedirectUri?: string;
  revokeTokens?: boolean;
}

export interface AngkorGateConfig {
  clientId: string;
  baseUrl: string;
  consoleUrl?: string;
  issuer?: string;
  redirectUri?: string;
  callbackPath?: string;
  postLogoutRedirectUri?: string;
  scope?: string;
  persistCookie?: boolean;
  storagePrefix?: string;
  cookiePrefix?: string;
  revokeTokensOnSignOut?: boolean;
  tokenRefreshLeewaySeconds?: number;
}

export interface AngkorGateContextValue {
  isLoaded: boolean;
  isSignedIn: boolean;
  isSigningOut: boolean;
  user: AngkorGateUser | null;
  accessToken: string | null;
  idToken: string | null;
  error: string | null;
  accountPortalUrl: string;
  signIn: (redirectToOrOptions?: string | SignInOptions) => Promise<void>;
  signOut: (postLogoutRedirectUriOrOptions?: string | SignOutOptions) => Promise<void>;
  refreshSession: () => Promise<OidcTokenSet | null>;
  refreshUser: () => Promise<AngkorGateUser | null>;
  getToken: () => Promise<string | null>;
  hasRole: (role: string) => boolean;
  hasAnyRole: (roles: string[]) => boolean;
  hasAllRoles: (roles: string[]) => boolean;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (permissions: string[]) => boolean;
  hasAllPermissions: (permissions: string[]) => boolean;
}

export interface UseAuthResult {
  isLoaded: boolean;
  isSignedIn: boolean;
  isSigningOut: boolean;
  userId: string | null;
  accessToken: string | null;
  signIn: AngkorGateContextValue["signIn"];
  signOut: AngkorGateContextValue["signOut"];
  getToken: AngkorGateContextValue["getToken"];
  hasRole: AngkorGateContextValue["hasRole"];
  hasAnyRole: AngkorGateContextValue["hasAnyRole"];
  hasAllRoles: AngkorGateContextValue["hasAllRoles"];
  hasPermission: AngkorGateContextValue["hasPermission"];
  hasAnyPermission: AngkorGateContextValue["hasAnyPermission"];
  hasAllPermissions: AngkorGateContextValue["hasAllPermissions"];
}

export interface UseUserResult {
  isLoaded: boolean;
  isSignedIn: boolean;
  user: AngkorGateUser | null;
  refreshUser: AngkorGateContextValue["refreshUser"];
}

export interface UseSessionResult {
  isLoaded: boolean;
  isSignedIn: boolean;
  isSigningOut: boolean;
  user: AngkorGateUser | null;
  accessToken: string | null;
  idToken: string | null;
  error: string | null;
  refreshSession: AngkorGateContextValue["refreshSession"];
  refreshUser: AngkorGateContextValue["refreshUser"];
  getToken: AngkorGateContextValue["getToken"];
  signOut: AngkorGateContextValue["signOut"];
}

export interface UseRequireAuthOptions extends SignInOptions {
  enabled?: boolean;
  redirectOnError?: boolean;
  onUnauthenticated?: () => void;
}

export interface UseRequireAuthResult {
  isLoaded: boolean;
  isSignedIn: boolean;
  isSigningOut: boolean;
  user: AngkorGateUser | null;
  error: string | null;
}

export interface AuthFetchOptions {
  baseUrl?: string;
  getToken: () => Promise<string | null>;
  refreshSession?: () => Promise<OidcTokenSet | null>;
  fetchImpl?: typeof fetch;
  onUnauthorized?: () => void;
}

export type AuthFetchFn = (
  input: RequestInfo | URL,
  init?: RequestInit
) => Promise<Response>;
