# `@angkorgate/sdk`

Framework-agnostic TypeScript / JavaScript SDK for **AngkorGate IAM**—supporting Node.js, Express, Fastify, Hono, Bun, Deno, and browsers.

- **Zero runtime dependencies** (uses standard Web `fetch`, `FormData`, and Web Crypto `crypto.subtle`)
- **Dual ESM + CJS builds** with full TypeScript declarations (`.d.ts`)
- **Covers**: OIDC/SSO Authorization Code + PKCE, Local JWKS (`RS256/RS384/RS512`, `PS256/PS384/PS512`, `ES256/ES384/ES512`) & Remote Token/API Key Verification, M2M Client Credentials, RFC 7662 Introspection, RFC 7009 Revocation, Direct & MFA Login, Sessions, Passkeys, Passwordless, Step-Up, CRM Customers/Contacts/Attributes, HR Employees/Schedules/Attendance/Leaves/Holidays/Documents, Users, RBAC, Webhooks, Audit Logs, API Keys, Apps, Scopes, and System Health.

---

## Installation

```bash
npm install @angkorgate/sdk
```

*(For local monorepo development: `"@angkorgate/sdk": "file:../../packages/sdk"`)*

---

## API Reference

### 1. `AngkorGateClient`

Main client for server-side token & API key verification, OIDC/M2M flows, authentication, and Core IAM/CRM/HR APIs.

```ts
import { AngkorGateClient, AngkorGateError, isMfaChallenge } from "@angkorgate/sdk";

const angkorgate = new AngkorGateClient({
  baseUrl: "http://localhost:8080",
  clientId: "my-service",       // optional (required for M2M / introspect)
  clientSecret: "my-secret",    // optional (required for M2M / introspect)
  tokenCacheTtlMs: 30_000,      // optional SHA-256 TTL cache (default 30s; 0 disables)
  tokenCacheMaxEntries: 1000,   // optional max cached tokens (default 1000)
  useJwks: true,                // optional local RS*/PS*/ES* JWT verification via /oidc/jwks
  jwksCacheTtlMs: 300_000,      // optional JWKS cache TTL (default 5m)
  issuer: "http://localhost:8080/oidc", // optional expected `iss` claim(s)
  audience: "my-api",                   // optional expected `aud` claim(s)
  introspectOpaqueTokens: true, // optional RFC 7662 fallback when clientId+clientSecret are set
  tenantId: "5b581bff-...",     // optional workspace UUID forwarded as X-Tenant-Id
  tenantSlug: "sokha-labs",     // optional workspace slug forwarded as X-Tenant-Slug
  fetchImpl: fetch,             // optional custom fetch implementation
});

// Or derive a workspace-scoped client dynamically (accepts UUID or slug):
const workspaceClient = angkorgate.forTenant("sokha-labs");
```

#### Token Verification & OIDC Core Methods

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `verifyToken(token, options?)` | `/oidc/jwks`, `GET /oidc/me` → `GET /auth/me`, `/oidc/introspect`, or `x-api-key` | Validates JWTs, opaque tokens (with optional `/oidc/introspect` fallback), and `ag_live_`/`ag_test_` API keys. Throws `AngkorGateError` on 5xx upstream failures. |
| `clearTokenCache()` / `clearJwksCache()` | — | Clears in-memory token verification or JWKS caches. |
| `getDiscovery()` | `GET /oidc/.well-known/openid-configuration` | Fetches the OIDC Discovery configuration document (`OidcDiscoveryDocument`). |
| `getClientCredentialsToken(options?)` | `POST /oidc/token` | Performs M2M `grant_type=client_credentials` exchange using HTTP Basic auth. |
| `introspectToken(token, options?)` | `POST /oidc/introspect` | RFC 7662 token introspection (`IntrospectionResult`). |
| `revokeToken(token, options?)` | `POST /oidc/revoke` | RFC 7009 token revocation. |
| `getOpenApiSpec(path?)` | `GET /api-json` | Fetches AngkorGate's live OpenAPI 3.0 JSON specification. |

#### Direct Auth, MFA & Session Methods

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `login({ email?, phone?, password })` | `POST /auth/login` | Returns `CoreAuthResponse \| MfaChallengeDto` (use `isMfaChallenge(res)` to narrow). |
| `loginMfa(mfaToken, code)` | `POST /auth/login/mfa` | Completes an MFA login challenge using the `mfaToken` Bearer header + TOTP/backup code. |
| `register(input)` | `POST /auth/register` | Registers a new customer account. |
| `refresh(refreshToken)` | `POST /auth/refresh` | Rotates a refresh token pair (`CoreAuthResponse`). |
| `logout(refreshToken)` / `logoutAll(accessToken)` | `POST /auth/logout`, `POST /auth/logout-all` | Revokes a single refresh session or all sessions for the user. |
| `getMe(accessToken)` / `updateMe(accessToken, input)` / `getMyPermissions(accessToken)` | `GET/PATCH /auth/me`, `GET /auth/me/permissions` | Self-service profile and effective permissions. |
| `changePassword` / `verifyEmail` / `forgotPassword` / `resetPassword` / `acceptInvite` | `/auth/*` | Account password, email verification, and onboarding flows. |
| `listSessions` / `revokeSession` / `revokeOtherSessions` | `/auth/sessions*` | Inspects enriched active sessions (OS/browser/IP) and revokes sessions. |

#### Resource Namespaces & Convenience Methods

`AngkorGateClient` exposes modular resource namespaces covering all Core modules, plus top-level convenience methods for Users Open API and HR operations:

- `client.auth`: Full `/auth/*` flows (MFA setup/verify/disable/backup codes, email change, passkeys/WebAuthn, magic links & email/SMS OTP, step-up verification, OAuth federation & linked accounts).
- `client.oidc`: `/oidc/sso-session`, `/oidc/interaction/:uid*`, `/admin/oidc/settings`, and `getClientRbacMode(appCode?)` (`GET /oidc/clients/:code/rbac-mode`).
- `client.oauthProviders`: `/admin/oauth/providers*` CRUD, toggle, secret reveal, global OAuth settings, and user linked social account management.
- `client.employees` (also flat helpers `listEmployees`, `getEmployee`, `getEmployeeByUser`, `getEmployeeByCode`, `getEmployeeDirectReports`, `getEmployeeOrgChart`, `exportEmployeesCsv`, `importEmployeesBulk`, `createEmployee`, `updateEmployee`, `deleteEmployee`, `linkEmployeeUser`, `setEmployeeStatus`, `getEmployeeAvailability`, `listEmployeePositions`/`assignEmployeePosition`/`updateEmployeePosition`/`removeEmployeePosition` + attributes, `listEmployeeSchedules`/`createEmployeeSchedule`/`updateEmployeeSchedule`/`deleteEmployeeSchedule` + overrides, `listDepartments`/`getDepartmentTree`/`getDepartment`/`createDepartment`/`updateDepartment`/`deleteDepartment`/`seedDepartments`, `listJobTitles`/`getJobTitle`/`createJobTitle`/`updateJobTitle`/`deleteJobTitle`, `getTeamRoster`, `listAttendanceLogs`, `getAttendanceSummary`, `getMonthlyTimesheet`, `exportAttendanceCsv`, `updateAttendanceLog`, `softDeleteAttendanceLog`, `restoreAttendanceLog`, `clockIn`, `clockOut`, `listAttendancePolicies`/`createAttendancePolicy`/`updateAttendancePolicy`/`deleteAttendancePolicy`, `getEmployeeLeaveBalance`, `createLeaveRequest`, `listEmployeeLeaveRequests`, `listLeaveRequests`, `reviewLeaveRequest`, `cancelLeaveRequest`, `listLeavePolicies`, `updateLeavePolicy`, `listPublicHolidays`, `createPublicHoliday`, `deletePublicHoliday`, `getExpiringDocuments`, `listEmployeeDocuments`, `uploadEmployeeDocument`, `downloadEmployeeDocument`, `deleteEmployeeDocument`, `listAttributeSchemas`, `upsertAttributeSchema`, `seedAttributeSchemas`, `deleteAttributeSchema`): Full `/employees*` Open API with `x-api-key` or Bearer auth, `appCode` filtering (`_global` or specific app), `employmentType` filtering, `?fields=` projection on `list`/`get`/`getByUserId`/`getByCode`/`getDirectReports`, `/employees/me/*` self-service, positions, schedules, overrides, attendance logs/timesheets/policies, departments tree/seed, job titles, and position `/attribute-schemas*`.
- `client.users` (also flat helpers `listUsers`, `getUser`, `createUser`, `inviteUser`, `updateUser`, `deleteUser`, `getUserRoles`, `unlockUser`, `resetUserPassword`, `activateUser`, `deactivateUser`, `listUserSessions`, `revokeOtherUserSessions`, `revokeAllUserSessions`, `revokeUserSession`, `listUserApps`, `setUserApps`): Full `/users*` Open API with `x-api-key` or Bearer auth, `appCode` filtering (`_global` or specific app), hydrated `appCodes`, `?fields=` projection on `list`/`get`, `/users/invite`, unlock, activate/deactivate, admin password reset, `/users/:id/sessions*`, and per-app user access assignment (`/users/:id/apps`).
- `client.rbac`: `/rbac/roles*` (optional `appCode` scoping via `listRoles(token, appCode?)`), `/rbac/permissions*` (`appCode` filter, `createPermissionsBulk()`, `deletePermission()`), portable JSON sync (`exportBundle(token, appCode?)`, `importBundle(token, input)`), role/user assignments, and `/rbac/overrides*`.
- `client.webhooks`: `/webhooks*` endpoint management, deliveries, test ping, and retry.
- `client.audit`: `/audit-logs*` query, entity history, actions, and lookup.
- `client.apiKeys`: `/admin/api-keys*` resources, CRUD, and revocation.
- `client.apps`: `/admin/apps*` CRUD (`rbacMode`, `requireAppAssignment`), secret reveal/rotation, scopes, feature toggles, and per-app user access assignment (`listUsers`, `setUsers`, `assignUser`, `removeUser`).
- `client.scopes`: `/admin/scopes*` CRUD.
- `client.tenants`: `/tenants*` multi-tenant workspace CRUD and member delegation (`list`, `get`, `create`, `update`, `delete`, `listMembers`, `addMember`, `updateMemberRole`, `removeMember`).
- `client.system`: `/` health, `/cache/status`, `/system/*` setup, branding, auth methods (`getAuthMethods(appCode?)`), runtime config, dev outbox, maintenance mode, and cache purge.

All HTTP errors throw `AngkorGateError` (`message`, `status`, `details`).

---

### 2. RBAC & Webhook Helpers

Case-insensitive role checks and exact permission checks for `AngkorGateUser`:

| Function | Signature | Behavior |
| :--- | :--- | :--- |
| `resolveRbacMode(user, fallback?)` | `(user, AppRbacMode?) => AppRbacMode` | Resolves `'APP_LOCAL' \| 'CENTRALIZED'` from `user.rbacMode` or OIDC `rbac_mode` claims. |
| `hasRole(user, role)` | `(user, string) => boolean` | Case-insensitive check against `user.roles`. |
| `hasAnyRole(user, roles)` | `(user, string[]) => boolean` | Returns `true` if the user has at least one matching role. |
| `hasAllRoles(user, roles)` | `(user, string[]) => boolean` | Returns `true` if the user holds every specified role. |
| `hasPermission(user, permission)` | `(user, string) => boolean` | Matches exact permission or wildcards (`*`, `prefix:*`, e.g. `clinic:*`) against `user.permissions`. |
| `hasAnyPermission(user, permissions)` | `(user, string[]) => boolean` | Returns `true` if the user has at least one matching permission. |
| `hasAllPermissions(user, permissions)` | `(user, string[]) => boolean` | Returns `true` if the user holds every specified permission. |
| `normalizeStringArray(val)` | `(unknown) => string[]` | Filters unknown values into `string[]`. |
| `verifyWebhookSignature(rawBody, header, secret)` | `(string \| Uint8Array, string \| null \| undefined, string) => Promise<boolean>` | Verifies `X-AngkorGate-Signature` (`sha256=<hex>`) using constant-time Web Crypto HMAC-SHA256. |

---

### 3. OIDC / PKCE & JWT Helpers

Low-level helpers for building OIDC Authorization Code + PKCE flows in browsers, SPAs, CLIs, or custom frameworks:

| Function | Description |
| :--- | :--- |
| `randomBase64Url(byteLength = 32)` | Generates cryptographically random base64url strings (`state`, `nonce`, `code_verifier`). |
| `createPkceChallenge(verifier)` | Computes the `S256` PKCE `code_challenge` via `crypto.subtle.digest("SHA-256", ...)`. |
| `buildAuthorizationUrl({ baseUrl, clientId, redirectUri, scope?, redirectTo?, prompt?, resource?, login_hint?, ui_locales?, acr_values?, extraParams? })` | Builds the `/oidc/auth` URL with `S256` PKCE and returns `{ url, transaction }`. |
| `exchangeAuthorizationCode({ baseUrl, clientId, clientSecret?, code, redirectUri, codeVerifier, fetchImpl? })` | Exchanges an authorization `code` + `codeVerifier` at `POST /oidc/token` (supports `Basic` auth when `clientSecret` is provided). Throws `AngkorGateError` on failure. |
| `refreshAccessToken({ baseUrl, clientId, clientSecret?, refreshToken, fetchImpl? })` | Exchanges a `refresh_token` at `POST /oidc/token` (supports `Basic` auth when `clientSecret` is provided). Throws `AngkorGateError` on failure. |
| `buildEndSessionUrl({ baseUrl, postLogoutRedirectUri?, idTokenHint?, state?, clientId? })` | Builds the `/oidc/session/end` RP-Initiated Logout URL. |
| `decodeJwtPayload<T>(token)` | Decodes the base64url payload of a 3-part JWT without verifying signature (`T \| null`). |
| `isJwtUnexpired(token)` | Returns `true` if `token` is a valid 3-part JWT and `exp` is in the future (or omitted). |

---

### 4. Example: PKCE & Webhook Verification

```ts
import {
  buildAuthorizationUrl,
  exchangeAuthorizationCode,
  buildEndSessionUrl,
  verifyWebhookSignature,
} from "@angkorgate/sdk";

// 1. Start SSO login
const { url, transaction } = await buildAuthorizationUrl({
  baseUrl: "http://localhost:8080",
  clientId: "demo-app",
  redirectUri: "http://localhost:3001/callback",
  scope: "openid profile email roles offline_access",
  login_hint: "user@clinic.local",
});

// 2. On /callback?code=...&state=...
const tokens = await exchangeAuthorizationCode({
  baseUrl: "http://localhost:8080",
  clientId: "demo-app",
  code,
  redirectUri: transaction.redirectUri,
  codeVerifier: transaction.codeVerifier,
});

// 3. RP-Initiated SSO Logout
const logoutUrl = buildEndSessionUrl({
  baseUrl: "http://localhost:8080",
  postLogoutRedirectUri: "http://localhost:3001",
  idTokenHint: tokens.id_token,
  clientId: "demo-app",
});

// 4. Verify incoming webhook
const isValid = await verifyWebhookSignature(
  rawBody,
  req.headers["x-angkorgate-signature"],
  process.env.ANGKORGATE_WEBHOOK_SECRET!
);
```

---

## Development

```bash
npm install
npm run typecheck   # tsc --noEmit
npm test            # tsx --test "src/**/*.test.ts"
npm run build       # tsup (ESM + CJS + DTS -> dist/)
```
