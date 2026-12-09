# `@angkorgate/nextjs`

Drop-in Next.js App Router SDK for **AngkorGate** OIDC/SSO, middleware route protection, local RS256 JWKS verification, Server Component auth helpers, Route Handler wrappers, and RBAC UI components.

## Installation

```bash
npm install @angkorgate/nextjs
```

## Environment Variables

```env
NEXT_PUBLIC_ANGKORGATE_URL=https://auth.example.com
NEXT_PUBLIC_ANGKORGATE_CLIENT_ID=my-next-app
# Optional server-only override (e.g. internal Docker/VPC URL):
# ANGKORGATE_URL=http://angkorgate-core:8080
```

## 1. Wrap your Root Layout

```tsx
// app/layout.tsx
import { AngkorGateProvider } from "@angkorgate/nextjs";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AngkorGateProvider
          clientId={process.env.NEXT_PUBLIC_ANGKORGATE_CLIENT_ID!}
          baseUrl={process.env.NEXT_PUBLIC_ANGKORGATE_URL!}
        >
          {children}
        </AngkorGateProvider>
      </body>
    </html>
  );
}
```

Handle the OIDC callback route cleanly with `<OidcCallback />`:

```tsx
// app/callback/page.tsx
"use client";
import { OidcCallback } from "@angkorgate/nextjs";

export default function CallbackPage() {
  return <OidcCallback fallbackRedirect="/dashboard" />;
}
```

## 2. Protect Routes in `middleware.ts`

`angkorgateMiddleware` verifies JWT access tokens locally via `/oidc/jwks` (WebCrypto RS256 with key caching), validates opaque tokens via `/oidc/introspect` or `/oidc/me` (with short-lived caching), refreshes expired sessions via `/oidc/token`, syncs `updated_at` cookie freshness with `@angkorgate/react`'s token store, auto-exempts `loginPath` and `callbackPath`, returns `401` JSON for `/api/*` routes, and propagates upstream `5xx` errors cleanly without wiping user cookies.

```ts
// middleware.ts
import { NextResponse } from "next/server";
import { angkorgateMiddleware } from "@angkorgate/nextjs/server";

export default angkorgateMiddleware({
  protectedRoutes: ["/*"],
  publicRoutes: ["/", "/pricing"],
  loginPath: "/login",
  callbackPath: "/callback",
  afterSignInPath: "/dashboard",
  afterAuth(auth, request) {
    if (
      auth.isAuthenticated &&
      request.nextUrl.pathname.startsWith("/admin") &&
      !auth.hasRole("ADMIN")
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  },
});

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
```

## 3. Server Components & Server Actions (`auth`, `currentUser`, `requireAuth`)

```tsx
// app/dashboard/page.tsx
import { auth, currentUser, requireAuth } from "@angkorgate/nextjs/server";

export default async function DashboardPage() {
  const { user, userId, hasRole, hasAnyPermission } = await auth();
  // Or enforce authentication + RBAC:
  // const session = await requireAuth({ loginPath: "/login", anyRole: ["ADMIN", "DOCTOR"] });
  // Or fetch just the user:
  // const me = await currentUser();

  if (!user) return <p>Please sign in</p>;

  return (
    <div>
      <h1>Welcome {user.name ?? user.email} ({userId})</h1>
      {hasRole("ADMIN") && <p>Admin panel</p>}
      {hasAnyPermission(["billing:read", "billing:write"]) && <p>Billing</p>}
    </div>
  );
}
```

## 4. Protect API Route Handlers (`withAngkorGateAuth`, `verifyAngkorGateRequest`)

```ts
// app/api/patients/[id]/route.ts
import { NextResponse } from "next/server";
import { withAngkorGateAuth } from "@angkorgate/nextjs/server";

export const GET = withAngkorGateAuth<{ id: string }>(
  async (_request, { userId, params, hasPermission }) => {
    return NextResponse.json({
      patientId: params.id,
      requestedBy: userId,
      canEdit: hasPermission("patients:write"),
    });
  },
  {
    roles: ["DOCTOR", "NURSE"],
    permission: "patients:read",
  }
);
```

Or verify manually with `verifyAngkorGateRequest` / `verifyAngkorGateToken`:

```ts
import { NextResponse, type NextRequest } from "next/server";
import { verifyAngkorGateRequest } from "@angkorgate/nextjs/server";

export async function GET(request: NextRequest) {
  // Supports Bearer JWTs, session cookies, and x-api-key / ag_live_ API keys
  const user = await verifyAngkorGateRequest(request);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  return NextResponse.json({ user });
}
```

## 5. Client Hooks & RBAC Components

`@angkorgate/nextjs` re-exports all hooks, components, helpers, and types from `@angkorgate/react`:

- **Hooks:** `useAngkorGate`, `useAuth`, `useUser`, `useSession`, `useRequireAuth`, `useAuthFetch`
- **Components:** `AngkorGateProvider`, `AuthLoading`, `SignedIn`, `SignedOut`, `RedirectToSignIn`, `OidcCallback`, `Protect`, `SignInButton`, `SignOutButton`, `UserProfile`, `UserButton`

```tsx
"use client";
import {
  AuthLoading,
  Protect,
  RedirectToSignIn,
  SignedIn,
  SignedOut,
  UserButton,
  useAuthFetch,
} from "@angkorgate/nextjs";

export function BillingPanel() {
  const authFetch = useAuthFetch();
  return (
    <>
      <AuthLoading>Loading session...</AuthLoading>
      <SignedOut>
        <RedirectToSignIn />
      </SignedOut>
      <SignedIn>
        <UserButton />
        <Protect
          anyPermission={["billing:read", "billing:write"]}
          fallback={<p>Upgrade to view</p>}
        >
          <button onClick={() => authFetch("/api/billing")}>Load Billing</button>
        </Protect>
      </SignedIn>
    </>
  );
}
```
