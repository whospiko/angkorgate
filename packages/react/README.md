# `@angkorgate/react`

Drop-in React SDK for **AngkorGate** OIDC/SSO (PKCE), RBAC permissions, authenticated fetch, and user UI components.

## Installation

```bash
npm install @angkorgate/react
```

## Quick Start

```tsx
import {
  AngkorGateProvider,
  AuthLoading,
  Protect,
  SignInButton,
  SignedIn,
  SignedOut,
  UserButton,
  UserProfile,
} from "@angkorgate/react";

export function App() {
  return (
    <AngkorGateProvider
      clientId="my-app" // Registered in Console /apps (demo-app requires SEED_DEMO_APPS=true)
      baseUrl="http://localhost:8080"
      consoleUrl="http://localhost:4000"
    >
      <AuthLoading>
        <p>Checking session...</p>
      </AuthLoading>

      <SignedOut>
        <SignInButton />
      </SignedOut>

      <SignedIn>
        <UserButton showRoles />
        <UserProfile showRoles showPermissions />
        <Protect
          allRoles={["DOCTOR"]}
          allPermissions={["patients:read", "patients:write"]}
          fallback={<p>Insufficient permissions</p>}
        >
          <PatientDashboard />
        </Protect>
      </SignedIn>
    </AngkorGateProvider>
  );
}
```

## Callback & Protected Routes

Mount `<OidcCallback />` on your redirect route (defaults to `/callback`, or configure `redirectUri` / `callbackPath` on `<AngkorGateProvider>`):

```tsx
import { OidcCallback } from "@angkorgate/react";

export function CallbackPage() {
  return (
    <OidcCallback
      loadingFallback={<p>Completing AngkorGate sign-in...</p>}
      errorFallback={(err) => <p role="alert">Auth failed: {err}</p>}
    />
  );
}
```

`<AngkorGateProvider>` only intercepts `?code=` / `?error=` when the current pathname matches the configured callback path (or an active OIDC transaction's `redirectUri`), validates the `id_token` (`nonce`, `iss`, `aud`, `exp`), consumes the PKCE transaction only after token exchange succeeds, and sanitizes `redirectTo` to relative paths (`startsWith("/") && !startsWith("//")`).

For routes that require authentication:

```tsx
import { RedirectToSignIn, useRequireAuth } from "@angkorgate/react";

// Component form:
export function PrivateRoute() {
  return (
    <>
      <SignedOut>
        <RedirectToSignIn redirectTo="/dashboard" />
      </SignedOut>
      <SignedIn>
        <Dashboard />
      </SignedIn>
    </>
  );
}

// Hook form (supports silent SSO or forced re-auth):
export function SettingsPage() {
  const { isLoaded, isSignedIn } = useRequireAuth({
    prompt: "login",
    loginHint: "doctor@clinic.com",
  });
  if (!isLoaded || !isSignedIn) return null;
  return <Settings />;
}
```

## Provider Configuration (`AngkorGateConfig`)

| Prop | Default | Description |
| --- | --- | --- |
| `clientId` | required | AngkorGate OIDC client ID |
| `baseUrl` | required | AngkorGate Core API base URL (e.g. `http://localhost:8080`) |
| `consoleUrl` | `"http://localhost:4000"` | AngkorGate Console URL for account portal links |
| `issuer` | `${baseUrl}/oidc` | Expected `id_token` `iss` claim |
| `redirectUri` | `${origin}/callback` | OIDC redirect URI |
| `callbackPath` | derived from `redirectUri` or `"/callback"` | Pathname where `?code=`/`?error=` is intercepted |
| `postLogoutRedirectUri` | `window.location.origin` | Post-logout redirect URI |
| `scope` | `"openid profile email roles permissions offline_access"` | OIDC scopes requested during authorization |
| `persistCookie` | `true` | Sync tokens to cookies (for SSR/middleware integration) |
| `storagePrefix` | `"angkorgate"` | Prefix for `localStorage`/`sessionStorage` keys |
| `cookiePrefix` | `"angkorgate_oidc"` | Prefix for OIDC cookies (`_token`, `_refresh_token`, `_id_token`) |
| `revokeTokensOnSignOut` | `false` | Revoke access & refresh tokens via `/oidc/revoke` on sign-out |
| `tokenRefreshLeewaySeconds` | `30` | Refresh tokens via `getToken()` when within this window of expiry |
| `onNavigate` | `undefined` | Router navigation callback after OIDC callback succeeds |

## Hooks

- **`useAngkorGate()`**: Full context (`isLoaded`, `isSignedIn`, `isSigningOut`, `user`, `accessToken`, `idToken`, `error`, `accountPortalUrl`, `signIn`, `signOut`, `refreshSession`, `refreshUser`, `getToken`, `hasRole`, `hasAnyRole`, `hasAllRoles`, `hasPermission`, `hasAnyPermission`, `hasAllPermissions`).
- **`useAuth()`**: Auth state & RBAC helpers (`isLoaded`, `isSignedIn`, `isSigningOut`, `userId`, `accessToken`, `signIn`, `signOut`, `getToken`, `hasRole`, `hasAnyRole`, `hasAllRoles`, `hasPermission`, `hasAnyPermission`, `hasAllPermissions`).
- **`useUser()`**: `{ isLoaded, isSignedIn, user, refreshUser }`. `AngkorGateUser` includes `id`, `sub`, `email`, `name`, `preferredUsername`, `emailVerified`, `phone`, `phoneVerified`, `employee`, `roles`, `permissions`, and `claims`.
- **`useSession()`**: `{ isLoaded, isSignedIn, isSigningOut, user, accessToken, idToken, error, refreshSession, refreshUser, getToken, signOut }`.
- **`useRequireAuth(options?)`**: Automatically calls `signIn(options)` when loaded and unauthenticated (skipping during `isSigningOut` or existing OIDC errors).
- **`useAuthFetch(options?)`** / **`createAuthFetch(options)`**: Returns a `fetch`-compatible helper that injects `Authorization: Bearer <token>` via `getToken()` and automatically refreshes & retries once on `401`.

```tsx
const authFetch = useAuthFetch({ baseUrl: "http://localhost:4001" });
const res = await authFetch("/api/patients");
```

## Components

- `<AuthLoading>`: Renders children while `isLoaded === false`.
- `<SignedIn>` / `<SignedOut>`: Conditional rendering (suppressed while `isSigningOut === true` to prevent flicker during logout).
- `<Protect role permission anyRole allRoles anyPermission allPermissions condition fallback loadingFallback>`: Fine-grained RBAC & custom-predicate guard.
- `<SignInButton redirectTo prompt loginHint maxAge acrValues scope />` & `<SignOutButton postLogoutRedirectUri revokeTokens />`.
- `<RedirectToSignIn />` & `<OidcCallback />`.
- `<UserButton showAccountLink showRoles afterSignOutUrl />`: Avatar/initials trigger with an accessible dropdown menu (`role="menu"`, Escape & outside-click dismissal).
- `<UserProfile showRoles showPermissions showAccountLink />`: Full account summary card.
