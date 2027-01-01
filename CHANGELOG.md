# Changelog

All notable changes to **AngkorGate** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

---

## [0.11.0] - 2027-01-01

### Breaking Changes
- **Removed Legacy HR Webhook Events (`apps/core`, `apps/console`, `packages/sdk`)**:
  - Replaced legacy HR/ERP webhook event types (`employee.*`, `leave.*`, `attendance.*`) with pure IAM webhook events (`user.created`, `user.updated`, `user.deleted`, `role.assigned`, `role.revoked`, `session.revoked`, `webhook.test`).
- **Removed Legacy HR System Roles (`apps/core`, `apps/console`)**:
  - Removed `MANAGER`, `HR`, `ACCOUNTING`, and `RECEPTIONIST` system roles from `SeedRbac`, bootstrap cleanup, and default dashboard/sidebar configurations, leaving `SUPER_ADMIN`, `ADMIN`, `DEVELOPER`, and `GUEST` as default global roles.
  - Added migration `1700000052000-RemoveLegacyHrRoles.ts` to clean up legacy role rows and config entries on upgrade.
- **Strict SDK API Key Validation (`packages/*`)**:
  - Removed HTTP `403` API key bypass behavior and hardened JWT, OIDC, webhook signature, and `authFetch` validation checks.

### Added
- **In-App Users, Roles & Permissions Management (`apps/core`, `apps/console`)**:
  - Added a dedicated `Roles & Permissions` tab (`?tab=rbac`) inside `/apps/[code]` (`AppRbacPanel`) reusing `RolesTable`, `PermissionsTable`, role/permission dialogs, overrides, and JSON import/export locked to the active app (`lockedAppScope`).
  - Upgraded the `Users` tab (`?tab=users`) with app-scoped role badges, inline `Create User` (`lockedAppCode`), and per-user `Roles` dialog (`AppUserRolesDialog`) that preserves roles from other apps.
  - Included `roles` and `appRoles` in `GET /admin/apps/:appCode/users` via chunked batch loading in `UserAppAccessService`.
- **Enterprise Scale & High Availability (`apps/core`)**:
  - Configured PostgreSQL connection pooling/timeouts, added `1700000051000-AddEnterpriseScaleIndexes.ts` (12 indexes), `/health/live` & `/health/ready` probes, Redis-backed throttling, API key rate limits, and graceful shutdown handling.
  - Added Redis Pub/Sub cross-pod configuration sync, async webhook delivery retry worker, and scheduled `MaintenancePurgeService` token/record purge.
  - Added OIDC back-channel logout, `resourceIndicators`, `secondaryClientSecret` rotation grace period, structured JSON access logging, and `/metrics` endpoint.

### Security & Fixes
- **Core, Auth, OIDC & Multi-Tenancy Hardening (`apps/core`)**:
  - Hardened passkey, MFA, passwordless, step-up, email change, login lockout, OAuth verified-email linking/CSRF state binding, OIDC token confusion/reuse detection, and tenant/RBAC/user lifecycle/API key privilege boundaries.
  - Hardened SSRF URL validation, CORS allowlist, PostgreSQL TLS verification, Swagger production gate, error filter, setup mode, Kubernetes secret resolver, maintenance middleware, and dev bootstrap.
- **Console, Webhooks & Infrastructure Hardening (`apps/console`, `docker`)**:
  - Hardened account vault, redirects, trusted origin handling, security headers, passkey actions, webhook SSRF/secret masking, and removed stale HR routes from Nginx with baseline security headers.
- **QA Reliability Fixes (`apps/core`)**:
  - Resolved QA findings for shutdown drain, atomic webhook retry claims, API key usage flush re-queuing, Redis Pub/Sub reconnect/re-subscription, and 5,000-ID chunking in `tenant-scope.service.ts`.

---

## [0.10.0] - 2026-12-27

### Breaking Changes
- **Pure IAM Scope & Extraction to Companion [AngkorHR](https://github.com/whospiko/angkorhr) (`apps/core`, `apps/console`, `packages/*`)**:
  - Removed out-of-scope HR/Workforce modules (`employees`, staff directory, org chart, departments, job titles, schedules, attendance, leaves, public holidays, documents, attribute schemas, and `/employees/me/*`) from Core API, Console routes, Account Portal (`My Workspace`), Command Palette, and API Keys resource catalog (`users`, `roles`, `permissions` only).
  - Removed the unsupported legacy `hr:employee` OIDC scope and `employee:read` / `employee:write` permissions from `SeedRbac` and OIDC client metadata (auto-filtered in `oidc.adapter.ts`).
  - Removed `EmployeesResource`, `client.employees`, HR wrappers, `AngkorGateEmployeeClaim`, and `employee` claim mapping from `@angkorgate/sdk`, `@angkorgate/react`, `@angkorgate/nextjs`, `@angkorgate/express`, and `@angkorgate/nestjs`, as well as `/employees` from `examples/nest-sdk`.
  - **Migration note**: Downstream apps using HR/Employee features should integrate with standalone **[AngkorHR](https://github.com/whospiko/angkorhr)** over OAuth 2.0 / OIDC & Shared Users. Legacy `enableErpHrModules` database column and webhook event names (`employee.*`, `leave.*`, `attendance.*`) remain accepted for DB compatibility only.

### Added
- **Database Cleanup Migration (`apps/core`)**:
  - Added `1700000050000-RemoveEmployeeFeature.ts` (matching `RemoveCustomerFeature1700000033000`) to drop all 14 legacy HR tables, remove `hr:employee` scope and `employee:*` permissions, and set `enable_erp_hr_modules = FALSE`.
  - Expanded `DevBootstrapService.cleanupRemovedModulesSafely()` to auto-clean legacy customer/HR metadata (and stale SQLite HR tables) on boot.
- **AngkorHR OIDC Client Auto-Registration (`apps/core`)**:
  - Automatically registers the `angkorhr` public PKCE OIDC client on dev bootstrap using only supported IAM scopes.

### Fixed
- **SDK & Next.js Default API Key Verification Path (`packages/sdk`, `packages/next`)**:
  - Changed the default `apiKeyVerifyPath` from removed `"/employees/me"` to `"/users?limit=1"` with `"/rbac/roles?limit=1"` fallback on `403`.
- **OIDC Client Metadata Scope Sanitization (`apps/core`)**:
  - Filtered unsupported legacy scopes from OIDC client metadata in `oidc.adapter.ts` and `DevBootstrapService` to prevent `invalid_client_metadata` errors.
- **Pure IAM Console Defaults (`apps/core`, `apps/console`)**:
  - Defaulted `enableErpHrModules` to `false` in `SystemConfig`, `BrandingResponseDto`, and `SetupModeService`, replaced the dead ERP/HR toggle with a **Pure IAM Scope** notice pointing to **AngkorHR**, and removed the dead `/employees/by-user/:id` call in `users-actions.ts`.

---

## [0.9.5] - 2026-12-27

### Fixed
- **Instant Dark / Light Mode Switching (`apps/console`)**:
  - Fixed a regression where toggling Dark/Light mode persisted to the database but reverted in the DOM/`localStorage` until a full page refresh because `next-themes` recreates `setTheme` on every theme change, re-triggering the server-sync `useEffect` in `components/theme-provider.tsx`.
  - Stored `setTheme` in a `useRef` (`setThemeRef`), removed `setTheme` from effect/callback dependency arrays, returned immediate `resolvedTheme` from `appearance.colorMode` for explicit `light`/`dark` modes, guarded out-of-order `lastServerRef` updates, and aligned SSR Sun/Moon icons in `SiteHeader` and `NavUser`.
  - Added a regression test in `lib/ui-themes.test.ts`.

---

## [0.9.4] - 2026-12-26

### Added
- **Cross-Browser Global Theme, Color Mode & Font Synchronization (`apps/core`, `apps/console`)**:
  - Persisted global `uiTheme`, `uiFont`, `uiMonoFont`, and `colorMode` (`light` | `dark` | `system`) on `system_configs` with PostgreSQL migration `1700000049000-AddAppearanceSettingsToSystemConfig`, DTO validation, and unit tests.
  - Updated `apps/console/app/layout.tsx` to load authoritative global appearance settings on SSR with pre-paint preload scripts that overwrite stale `localStorage` values across every browser, sign-in page, and portal.
  - Added `<GlobalAppearanceSync />` and `<GlobalAppearanceAdminFlag />` combining `BroadcastChannel` cross-tab updates with focus/visibility/periodic server sync, restricting backend persistence strictly to authenticated `SUPER_ADMIN` / `ADMIN` sessions.
  - Wired `InterfaceThemeSwitcher`, `InterfaceThemeGallery` (with `System` mode), `SiteHeader`, `NavUser`, `AccountPortalShell`, `CommandPalette`, `D` hotkey, and `ContentManagementForm` (`Synced Globally`) to the unified global appearance store.
- **Typography & Font Switcher (`apps/console`)**:
  - Added curated UI fonts (`google-sans`, `inter`, `geist`, `plus-jakarta`, `ibm-plex`, `kantumruy-pro`) and monospace fonts (`jetbrains-mono`, `geist-mono`, `fira-code`, `ibm-plex-mono`) in `lib/ui-fonts.ts`, `<InterfaceFontGallery />`, `/settings/content`, and Command Palette with SSR and unit tests.
- **App-Scoped RBAC Roles & OIDC Claims (`apps/core`, `apps/console`, `packages/react`, `packages/next`)**:
  - Scoped RBAC role/permission queries per app with wildcard cache invalidation, emitted app-scoped `roles`, `app_roles`, and `permissions` in OIDC claims and JWTs, exposed optional `appRoles` in `@angkorgate/react` and `@angkorgate/nextjs`, and grouped role assignments by app scope with token claim preview in `UserAssignTab`.
- **Developer Access Requests & In-App Notifications (`apps/core`, `apps/console`)**:
  - Added `developer_requests` and `app_notifications` entities, APIs, migration, auto-creation of a starter workspace as `OWNER` on approval, Account Portal request flow, Admin approval queue, dashboard/sidebar integration, and header `<NotificationBell />`.

### Fixed
- **2-Step Verification (MFA) Login Flow (`apps/console`)**:
  - Handled `mfaRequired` challenges with `/auth/login/mfa` server actions and added 2-Step Verification forms across all login templates and OIDC login.

---

## [0.9.3] - 2026-12-24

### Added
- **Multi-Theme Console Interface & Theme Gallery (`apps/console`)**:
  - Added 4 curated Light + Dark interface themes (`linear-midnight`, `tokyo-night`, `catppuccin`, `supabase-emerald`) alongside default `entra-slate` in `lib/ui-themes.ts` and `app/globals.css`.
  - Added `<InterfaceThemeProvider />` with `localStorage` persistence (`angkorgate_ui_theme`), cross-tab sync, and a pre-paint `<script>` in `app/layout.tsx` to eliminate theme flash.
  - Added `<InterfaceThemeSwitcher />` to `SiteHeader` and `AccountPortalShell`, `<InterfaceThemeGallery />` to `/settings/content`, and `switch-ui-theme` actions to the `Cmd/Ctrl+K` Command Palette (`features/command-palette`).

### Changed
- **Sectioned `/settings/content` Settings Blade (`apps/console`)**:
  - Redesigned `/settings/content` (`ContentManagementForm`) into 5 focused sections (`Identity & Logos`, `Interface Themes`, `Login Screen`, `Access & Sign-Up`, and `Modules & Sidebar`) with sticky Save/Discard dirty-state controls, `<ContentLivePreview />`, and `<LogoSizeControl />`.
  - Added unit and SSR rendering tests covering UI themes (`lib/ui-themes.test.ts`) and content management sections (`content-management.test.ts`).

---

## [0.9.2] - 2026-12-24

### Added
- **Type-to-Confirm Delete Verification Across All Delete Actions (`apps/console`)**:
  - Added reusable `<ConfirmDeleteDialog />` (`components/confirm-delete-dialog.tsx`) requiring exact confirmation text (account email, client `appCode`, workspace slug, role/permission/employee/department/job-title code, OAuth provider code, or action keyword such as `DELETE` / `REVOKE` / `REVOKE ALL` / `REMOVE ALL` / `PURGE` / `CLEAR`) before enabling destructive submission.
  - Wired `<ConfirmDeleteDialog />` across all 26 destructive UI locations spanning Users, Account Portal, Client Apps, Workspaces, RBAC, OAuth Providers, API Keys, Webhooks, HR / Employees, System Cache / Dev Outbox, and Command Palette.

### Fixed
- **User Account Deletion (`apps/core`, `apps/console`)**:
  - Fixed `UsersTable` silently swallowing `deleteUserAction` errors and relying on synchronous `window.confirm(...)` inside the dropdown menu, adding inline error reporting and immediate deleted-row removal.
  - Replaced `window.confirm` / `alert` in `UserSecurityTab` with `<ConfirmDeleteDialog />`.
  - Updated `UsersService.remove` to detach `Tenant.ownerUserId`, clean up `TenantMember` and `UserAppAccess` rows, evict RBAC cache keys, record `actorId` in `user.delete` audit logs, filter soft-deleted users in `TenantsService.listMembers`, and include `X-Tenant-Id` / `X-Tenant-Slug` / `X-App-Code` in CORS `allowedHeaders`.
  - Verified with Core (**49 suites / 434 tests**, **168/168 `smoke:sqlite`**), Console (**50 suites / 209 tests**, `tsc --noEmit`, `next build`), and all SDK package builds/tests.

---

## [0.9.1] - 2026-12-23

### Added
- **Global Header Application Switcher (`apps/console`)**:
  - Added `<AppContextSwitcher />` (`All Apps`, `Platform Global`, and workspace applications) directly next to `<TenantSwitcher />` in `SiteHeader`, persisted via the `angkorgate_app` cookie and automatically cleared on workspace switch, account switch, or logout.

### Changed
- **Unified App Scope Across RBAC, Users & HR Views (`apps/console`)**:
  - Updated `/rbac`, `/users`, `/employees`, and `/attendance` server pages to resolve `angkorgate_app` automatically alongside explicit `?app=` overrides.
  - Replaced duplicate per-page `<select>` scope boxes in `RbacTabsView`, `UsersDirectoryView`, and `HrAppScopeBar` with compact active-scope indicators, **Clear scope** controls, and cross-links synced to `AppContextProvider`.
  - Verified with Console ESLint (`0` errors on modified/added files), `tsc --noEmit`, `next build`, and **49 suites / 207 tests** passed.

---

## [0.9.0] - 2026-12-23

### Added
- **Google-Style Multi-Account Switcher & OAuth/OIDC Account Chooser (`apps/core`, `apps/console`)**:
  - Added an `HttpOnly` encrypted multi-account session vault (`angkorgate_accounts`, AES-256-GCM when secret is configured) with server-side token rotation on account switch, **Default** account tracking, **Add another account** flow (`/login?add_account=1`), **Sign out current account**, and **Sign out of all accounts** (`/oidc/session/clear`).
  - Upgraded the avatar popover (`AccountSwitcherMenu`) in both Account Portal (`/account`) and Admin Console sidebar (`NavUser`), and added a Google-style **Choose an account** screen (`OidcAccountChooser`) on `/login?interaction=...` supporting `prompt=select_account` and multi-account OIDC sessions.
- **Workspace Resource Transfer & Isolation Controls (`apps/core`, `apps/console`, `packages/sdk`, `packages/nestjs`)**:
  - Added transfer endpoints, SDK/NestJS helpers, workspace badges/filters, and Console **Transfer Workspace** dialogs for migrating client apps, users, RBAC roles, and permissions between workspaces without breaking workspace isolation.

### Changed
- **IAM-Standard `GUEST` Default Role (`apps/core`, `apps/console`, `packages/sdk`)**:
  - Replaced legacy `CUSTOMER` default seed and registration fallback role with `GUEST` (`Guest` / `guest@angkorgate.local`), including PostgreSQL migration `1700000047000-RenameDefaultCustomerRoleToGuest.ts` and automatic SQLite dev bootstrap migration.
- **Compact Dropdown Scope Selectors (`apps/console`)**:
  - Converted horizontal pill scope/filter bars across RBAC tables, `RolePermissionsDialog`, Users Directory/Table, and HR App Scope Bar into `<select>` dropdowns.

### Fixed
- **OIDC Account Switching Session Continuity (`apps/core`, `apps/console`)**:
  - Scoped `TypeOrmOidcAdapter.revokeByGrantId(grantId)` by `modelName: this.name` so clearing prior session tokens during account switching no longer deletes the active `Interaction` row before `/oidc/auth/:uid` resumes, and normalized proxy redirect origins in `oidc-interaction.ts`.
  - Verified with Core (`nest build`, **49 suites / 434 tests**) and Console (`tsc --noEmit`, `next build`, **48 suites / 204 tests**).

---

## [0.8.8] - 2026-12-23

### Added
- **Optional Multi-Subdomain Enterprise Topology (`auth.`, `signin.`, `id.`, `profile.`) (`apps/core`, `apps/console`, `docker`)**:
  - Added optional `SIGNIN_URL`, `PROFILE_URL`, `PUBLIC_CORE_URL`, and `COOKIE_DOMAIN` support across `OidcService`, `OidcController`, `runtime-env.ts`, `dev-bootstrap.service.ts`, Console middleware/auth cookies, and `docker/entrypoint.sh` while keeping single-subdomain (`--hostname`) and `localhost` setups as the zero-config default.
  - Added host-aware Console routing (`resolveSubdomainRouteDecision`, `resolvePostLoginDestination`), strict cross-subdomain redirect allowlists (`resolveSafePortalRedirect`), cross-subdomain portal links (`Account portal`, `Admin Console`, `My Account & Security`), and `WEBAUTHN_ORIGINS` auto-expansion across configured portal origins.
  - Verified with Core (**49 suites, 423 tests**, `lint`, `nest build`, **168/168 `smoke:sqlite`**), Console (**46 suites, 197 tests**, `tsc --noEmit`, `next build`), and `bash -n docker/entrypoint.sh`.

---

## [0.8.7] - 2026-12-23

### Fixed
- **API-Key-Scoped Rate Limiting & Configurable Global Limit (`apps/core`)**:
  - Updated `AppThrottlerGuard.getTracker()` to key non-sensitive Open API requests carrying `x-api-key` by a 16-char SHA-256 hash prefix (`apikey:<digest>`) instead of sharing a single IP bucket across client integrations, while keeping `/auth/*`, `/oidc/*`, and `/mfa/*` endpoints strictly tracked per client IP.
  - Raised the global `ThrottlerModule` default limit in `AppModule` from `60` to `Math.max(60, Number(process.env.THROTTLE_LIMIT) || 300)` req/min/tracker while preserving stricter `@Throttle` overrides on sensitive auth routes.
  - Verified with Core unit tests (**49 suites, 422 tests**), `oxlint` (`0` errors), and `nest build`.

---

## [0.8.6] - 2026-12-22

### Added
- **RBAC (`roles` & `permissions`) Open API Support (`apps/core`, `apps/console`)**:
  - Exposed `roles` (`/rbac/roles`, 10 endpoints) and `permissions` (`/rbac/permissions`, 10 endpoints across registry, `/rbac/export`, `/rbac/import`, and `/rbac/overrides`) in `EXPOSED_RESOURCE_SCHEMAS`, `ApiKeysService.validateApiKey`, `FieldProjectionInterceptor` (excluding non-entity bundle endpoints such as `/rbac/export` and `/rbac/permissions/bulk`), `RolesController`, and `PermissionsController`.
  - Updated Console API Key Builder (`api-key-policy.ts`, `api-key-form.tsx`, `endpoint-scope-selector.tsx`) with `role:read`/`role:write` and `permission:read`/`permission:write` derivation, sample schema previews, and `@angkorgate/sdk` snippets.
- **RBAC Role & Permission Duplicate and Copy Workflows (`apps/console`)**:
  - Added **Copy / Clone** mode inside `CreatePermissionDialog` to clone permissions from any source **App / Global** scope or **Existing Role** into a target application and prefix, with live collision previews (`Exists (skip)`) and bulk creation.
  - Added one-click **Copy Code** and **Duplicate** row actions in `PermissionsTable` and `RolesTable`, **Copy From Existing Role** template support (with automatic `resource:action` remapping across apps) in `CreateRoleDialog`, and **Merge / Replace from Role** + **Copy Codes** in `RolePermissionsDialog`.
- **Verification**:
  - Added unit and smoke assertions across `api-keys.service.spec.ts`, `api-keys.e2e-spec.ts`, `smoke-test.ts`, `api-keys.schemas.test.ts`, and `rbac-clone.helpers.test.ts`; verified Core (**49 suites, 422 tests**, **168/168 `smoke:sqlite`**, `nest build`) and Console (**45 suites, 190 tests**, `tsc --noEmit`, `next build`).

---

## [0.8.5] - 2026-12-21

### Security
- **Runtime Configuration, Step-Up Sudo & SSRF Hardening (`apps/core`, `apps/console`)**:
  - Enforced 5-minute Step-Up ("Sudo") verification (`StepUpService.assertVerified`) and `@Throttle` rate limiting across `PATCH /system/runtime-config`, `POST /system/kubernetes-secret/test`, `PUT /system/kubernetes-secret`, `POST /system/kubernetes-secret/sync`, `POST /system/cache/purge`, and outbound test endpoints (`test-mail`, `test-sms`, `test-telegram`).
  - Fixed `SystemController` actor attribution (`resolveActorId`) so `actorId` and `updatedBy` record the authenticated user ID instead of `null`, and added sanitized before/after audit diffs (`[REDACTED]` for secrets, `[RESET]` for resets).
  - Hardened `RuntimeConfigService` with fail-closed production encryption key checks, strict hex validation, prototype pollution guards, CRLF/control-character rejection, and strict numeric bounds / format validation across TTLs, ports, WebAuthn origins/RP ID, `APP_WEB_URL`, Twilio, and Telegram settings.
  - Added shared SSRF protections (`url-security.util.ts`) blocking cloud metadata IPs (`169.254.169.254`, `169.254.170.2`, `100.100.100.200`, `metadata.google.internal`, `fe80:*`), DNS rebinding, and redirects in `SmsService.sendViaWebhook`; hardened `k8s-secret-resolver.ts` to prevent in-cluster ServiceAccount token forwarding to custom `apiServerUrl` values and restrict `mounted_dir` to allowlisted directories with symlink-escape and file-size guards.
  - Wired `StepUpVerificationDialog` retry flows into `RuntimeConfigForm`, `CoreHealthView`, `CacheMetricsView`, `KubernetesSecretLinker`, and `SystemSettingsPanel`.
  - Verified with **49 Core test suites (421 tests)**, **44 Console test suites (185 tests)**, and **164-check `smoke:sqlite`** (including 403/200/403 Step-Up verification on `PATCH /system/runtime-config`).

---

## [0.8.4] - 2026-12-21

### Changed
- **Google Account-Style Self-Service `/account` Portal (`apps/console`)**:
  - Refactored `AccountPortalShell` into a two-column Fluent 2 layout (`0px` sharp geometry) with a sticky top bar, `⌘K` interactive account search (`account-navigation.ts`), and a persistent left navigation rail visible from `md:` (`768px+`) with mobile horizontal quick-nav and drawer.
  - Added `AccountHomeView` landing overview (`Home`), clickable grouped setting rows (`AccountSettingGroup` / `AccountSettingRow`) with modal editors for avatar, display name, recovery phone, and primary email change requests (`AccountProfileTab`).
  - Upgraded `AccountSecurityTab` with security posture summary cards, password rotation dialog, and full self-service TOTP 2FA setup/verification/backup-code regeneration/disable alongside WebAuthn `PasskeyManager`.
  - Added `AccountLinkedTab` for connecting and unlinking third-party OAuth identity providers (`/auth/oauth/me/accounts`, `/auth/oauth/providers`, `/auth/oauth/:provider/link/start`).
  - Verified with **185 Console tests across 44 suites**, `tsc --noEmit`, and `next build`.

---

## [0.8.3] - 2026-12-20

### Added
- **Employees Open API Parity (`apps/core`, `@angkorgate/sdk`, `@angkorgate/nestjs`)**:
  - Added `GET /employees/by-code/:code`, `QueryEmployeesDto` (`employmentType`, `appCode`, `fields` sparse projection), `PUT` method support, and `@ApiSecurity('apiKeyAuth')` across all 12 HR & Employee controllers (`/employees`, `/departments`, `/job-titles`, `/attendance-policies`, `/leave-requests`, `/leave-policies`, `/attribute-schemas`).
  - Expanded `ApiKeysService` HR sub-route matching and `TenantScopeService` `appCode`/`tenantId` isolation for scoped API keys, plus updated `employees` resource schema fields (`userId`, `appCode`, `employmentType`, `managerId`, `terminationDate`, leave quotas, `positions`, `schedules`).
  - Added `@angkorgate/sdk` & `@angkorgate/nestjs` Employees convenience helpers (`getEmployeeByCode`, `getEmployeeDirectReports`, `getEmployeeOrgChart`, `exportEmployeesCsv`, `importEmployeesBulk`, departments/job-titles/positions/schedules/attendance-policies/leave-requests wrappers) and `appCode` / `employmentType` / `fields` query support.
- **Granular API Key Endpoint Access Control & Dedicated Builder Pages (`apps/core`, `apps/console`)**:
  - Added nullable `allowed_endpoints` JSON column via PostgreSQL migration `1700000046000-AddApiKeyAllowedEndpoints.ts` (48 migrations total), specificity-ranked `matchExposedResourceEndpoint()`, and `GET /admin/api-keys/resources` returning grouped `endpoints` catalog metadata.
  - Replaced API key create/edit dialogs in Console with dedicated full-page flows (`/api-keys/new` and `/api-keys/[id]/edit`) featuring **All Endpoints** vs **Specific APIs**, 1-click group selection (e.g. **Staff Directory** `/employees*` without `/attendance-policies`), interactive **View APIs** catalog inspection, and `@angkorgate/sdk` snippet integration.
  - Added `allowedEndpoints` and `ResourceEndpointMeta` types to `@angkorgate/sdk` and `@angkorgate/nestjs`.
  - Expanded automated verification to **652 tests across 96 suites** (`47` Core suites / `411` tests, `43` Console suites / `178` tests, `6` SDK suites / `63` tests) plus `162-check` `smoke:sqlite`.

---

## [0.8.2] - 2026-12-20

### Changed
- **Admin Console UX & Workspace Redesign (`apps/console`)**:
  - **Application Detail Blades (`/apps/[code]`)**: Modularized the giant single-file detail view (`client-detail-view.tsx`) into a clean Entra vertical rail (`settings-blade.tsx`, `credentials-panel.tsx`, `scopes-panel.tsx`, `sdk-quickstart-panel.tsx`, `redirect-simulator-panel.tsx`, `keycloak-export-panel.tsx`, `uri-list-editor.tsx`) with URL-synced tab navigation (`client-detail.helpers.ts`).
  - **Organization & Staff Hub (`/employees`)**: Replaced cramped 7-tab navigation and redundant KPI/command rows with a grouped vertical navigation rail (`People`, `Time Off`, `Structure`) + mobile pills, compacted `HrAppScopeBar`, URL `?tab=` synchronization (`employees-nav.helpers.ts`), aligned directory action controls, and cleaned up empty-state copy in `departments-manager.tsx` and filter header alignment in `leave-queue-manager.tsx`.
  - **Users Directory (`/users`)**: Removed redundant header command bar and raw UUID subtitle noise on email/phone rows, surfaced Status + Verification (`Active`/`Inactive` + `Verified`/`Unverified`) in one scannable column, added `Unverified` status filter and **Role** filter dropdown inside a unified table card, and extracted pure filtering/scope helpers (`users-directory.helpers.ts`).
  - **Roles & Permissions (`/rbac`)**: Eliminated the duplicate page header (`<h1>`) and right-edge table clipping by redesigning `/rbac` into a full-width unified workspace with a `Roles | Permissions` segmented switcher, compact Target Scope policy bar, integrated table card, preview permission badges on Roles, and **Action (`ALL`, `DELETE`, `READ`, `WRITE`) + Resource** filters on Permissions (`rbac-view.helpers.ts`).

### Fixed
- Synced `/employees` and `/rbac` active view/scope state cleanly with URL query parameters on client transitions and browser refreshes.
- Verified zero layout overflow or Light/Dark mode contrast drift across `176` Console unit tests, `tsc --noEmit`, and `next build`.

---

## [0.8.1] - 2026-12-20

### Added
- **Multi-Tenant SDK & NestJS Support (`@angkorgate/sdk`, `@angkorgate/nestjs`)**:
  - Added multi-tenant client scoping (`forTenant`), `X-Tenant-*` headers, `TenantsResource`, and `sdk.test.ts` coverage across SDK & NestJS integration packages.

---

## [0.8.0] - 2026-12-20

### Added
- **Multi-Tenant Workspaces & Delegated App Ownership Isolation (`apps/core`, `apps/console`)**:
  - **Tenant Schema & Migration (`apps/core`)**: Added `tenants`, `tenant_members` (`OWNER`, `ADMIN`, `DEVELOPER`, `MEMBER`), and nullable `tenant_id` / `owner_user_id` ownership columns with indexes across applications, RBAC roles/permissions, users (`primary_tenant_id`), API keys, webhooks, audit logs, and HR/ERP entities (`employees`, `departments`, `job_titles`, `public_holidays`, `attendance_policies`) via PostgreSQL migration `1700000045000-AddMultiTenantAndAppOwnership.ts`.
  - **Request Context & Scope Enforcement (`apps/core`)**: Added `TenantContextMiddleware` (`X-Tenant-Id` / `X-Tenant-Slug` header + `angkorgate_tenant` cookie), `@ActorScope()` parameter decorator, `TenantsService`/`TenantsController` (`/tenants`, `/tenants/:idOrSlug`, `/tenants/:idOrSlug/members`), and `TenantScopeService` isolating apps, roles, permissions, users, API keys, webhooks, audit logs, and HR records between workspaces while preserving `SUPER_ADMIN` / `ADMIN` platform-wide visibility.
  - **Tenant User & Collaborator Isolation (`apps/core`)**: Added `TenantScopeService.getVisibleUserIds()` and workspace-scoped membership checks across `UsersService`, `UserInvitationService`, and `TenantsService.listMembers` so tenant owners/developers only see users belonging to their own workspaces and assigned applications, never leaking platform admins or unrelated tenants' users.
  - **Workspace Self-Registration Policy Control (`apps/core`, `apps/console`)**: Updated `AuthService.resolveRegistrationPolicy` and `SystemController.getAuthMethods` (`?app=...`) so workspace `allowSelfRegistration = false` acts as a workspace-level kill switch with clear error reporting (`Self-registration is disabled at workspace level for "<Workspace>"`), while `null` or `true` defers to per-app registration policy.
  - **Workspaces & Tenant Switcher UI (`apps/console`)**: Added `/tenants` (`TenantsManager`) for creating workspaces, managing members/collaborator roles, toggling `Workspace Active` / `Allow App Self-Registration` (with `SIGN-UP OFF` status badge), and switching active tenant context seamlessly via `TenantSwitcher` in the header.
  - **Console Route Guards & Dynamic Role Options (`apps/console`, `apps/core`)**: Added server-side platform-admin guards on `/oauth-providers`, `/settings/*`, and `/system/*`, restricted platform-only sidebar/command-palette entries from delegated workspace users, loaded dynamic DB RBAC roles (including `DEVELOPER`, `HR`, `MANAGER`, and app-scoped roles) inside user creation and invite dialogs, and enforced tenant/platform boundaries in `OAuthAdminController` and `SystemController`.

---

## [0.7.1] - 2026-12-19

### Added
- **Per-App Scoping Across HR & Organization Portal**:
  - **HR Schema & Migration (`apps/core`)**: Added nullable `app_code` (`VARCHAR(50) NULL`) columns and indexes across `employees`, `departments`, `job_titles`, `public_holidays`, and `attendance_policies` via migration `1700000044000-AddAppCodeToHrEntities.ts` (`null` preserves Shared / Platform Global records with zero breaking changes).
  - **Core Filtering, Quota & User-App Sync (`apps/core`)**: Added shared `app-scope.util.ts` helpers (`normalizeHrAppCode`, `isGlobalHrScope`, `filterRowsByAppCode`, `applyHrAppScopeFilter`) and `appCode` support across `EmployeesService`/`Controller` (list, org chart `/employees/org-chart`, CSV export, create/update/link user syncing `UserAppAccessService`), `DepartmentsService`/`Controller` (list, tree, template seeding `?appCode=`), `JobTitlesService`/`Controller`, `PublicHolidaysService`/`Controller` (combining `Global` + app-specific holidays in `getHolidayDateSet`), `LeaveRequestsService`/`Controller`, `SchedulesService`/`RosterController` (team roster, attendance logs, summary, CSV export, monthly timesheet), and `AttendancePoliciesController` (per-app default policy resolution and fallback).
  - **OIDC Claim (`apps/core`)**: Included `appCode` inside the `hr:employee` OIDC `employee` claim.
  - **Console HR Application Scope UI (`apps/console`)**: Added the Entra sharp-flat `HrAppScopeBar` (`Target Application:` switcher for `All Apps`, `Shared / Global`, and registered App Clients with cross-links to `/users`, `/rbac`, and `/apps/[code]`), `HrAppScopeSelect`, and `HrAppScopeBadge` across `/employees`, `/attendance`, `CreateEmployeeDialog`, `EditEmployeeDialog`, `DepartmentsManager`, `JobTitlesManager`, `PublicHolidaysManager`, `AttendanceManager`, and `UserInfoTab` (`Assign as Staff`), plus a `Staff & HR` shortcut in `/apps/[code]`.

---

## [0.7.0] - 2026-12-19

### Added
- **Configurable Self-Registration with Per-App Roles & Auto-Enrollment**:
  - **User & Policy Schema (`apps/core`)**: Added `users.full_name` (`User.fullName`), `app_settings.default_register_roles`, `app_settings.auto_assign_on_register`, and global `system_configs` settings (`allow_self_registration`, `require_email_verification_on_register`, `default_register_roles`) via PostgreSQL migration `1700000043000-AddRegistrationConfigAndUserFullName.ts`.
  - **App-Scoped Registration & Role Assignment (`apps/core`)**: Updated `POST /auth/register` (making `dateOfBirth` optional and adding `appCode` / `X-App-Code` context) to enforce per-app or global registration policy, assign configured role(s) (`app.defaultRegisterRoles` with global fallback to `CUSTOMER`), automatically enroll new users in `user_app_access` when `autoAssignOnRegister` is enabled, and issue tokens immediately when `emailVerificationRequired` is disabled.
  - **OIDC & Federated Sign-Up Flow (`apps/core`)**: Added `GET /oidc/interaction/:uid/public`, `POST /oidc/interaction/:uid/register`, and `screen_hint=signup` / `prompt=create` handling on `GET /oidc/interaction/:uid`; updated social OAuth auto-registration to respect app/global registration policy and enroll users into the requesting application.
  - **Hosted Sign-Up & Email Verification UI (`apps/console`)**: Added `/register` (`RegisterForm`), `/verify-email` (`VerifyEmailCard`), and `"Create an account"` links on `/login` preserving `?interaction=` and `?app=` context, plus resend-verification support.
  - **Admin Configuration UI (`apps/console`)**: Added **Section 4: Self-Registration & Default Role Assignment** in `/apps/[code]` (`registrationEnabled`, `emailVerificationRequired`, `autoAssignOnRegister`, `defaultRegisterRoles` picker across app-scoped and global roles, and copyable `/register?app=<appCode>` URL) and global **Self-Registration & Default Role Policy** controls in `/settings/content`.
  - **SDK Support (`@angkorgate/sdk`, `@angkorgate/react`)**: Updated `RegisterInput` (`dateOfBirth?`, `appCode?`), exported `CoreRegisterResponse`, and added `screenHint` (`"login" | "signup"`) support to `buildAuthorizationUrl`.

---

## [0.6.5] - 2026-12-18

### Changed
- Reorganized repository layout into a standard open-source monorepo: moved `angkorgate-core/` to `apps/core/`, `angkorgate-console/` to `apps/console/`, renamed `Readme.md` to `README.md`, and updated root scripts, `Dockerfile`, `Jenkinsfile`, GitHub Actions workflows, and docs.

### Added
- Added root `.editorconfig`, `LICENSE` (MIT), `SECURITY.md`, `CHANGELOG.md`, and `docker-compose.example.yml`.

---

## [0.6.4] - 2026-12-18

### Added
- **Cute Unique Default Profile Avatars**:
  - Self-hosted, zero-dependency kawaii SVG avatar generator (`apps/core/src/common/utils/cute-avatar.util.ts`) featuring 12 character species, 12 pastel gradient themes, 4 background motifs, 6 eye styles, 6 mouth styles, and 9 accessories.
  - Public `GET /auth/avatars/cute/:seed` endpoint (`AvatarController`) with strict CSP, `nosniff`, and immutable caching headers.
  - `users.avatar_url` column & PostgreSQL migration (`1700000042000-AddUserAvatarUrl.ts`), automatically generating a distinct cute default avatar across user creation, invitations, initial `/setup`, dev bootstrap, and passwordless/OAuth sign-up.
  - Emits standard OIDC `picture` claim under `profile` scope and maps `picture` / `avatarUrl` in `@angkorgate/sdk`, `@angkorgate/react`, and `@angkorgate/nextjs`.
  - Integrated `<UserAvatar />` across Console sidebar, Account Portal, interactive Profile Avatar Picker (`Randomize` & `More Styles`), Users Directory, User Detail banner, and Employees Directory.

---

## [0.6.3] - 2026-12-16

### Added
- **Kubernetes Secret Linking & Live Sync**:
  - Support for linking Kubernetes Secrets in `/setup` and Settings via Kubernetes API (`k8s_api`), mounted Secret volumes (`/etc/secrets`), or Pod `envFrom` (`pod_env`).
  - Post-setup secret rotation sync (`POST /system/kubernetes-secret/sync`) and live startup hydration without exposing raw secret values to browser clients.
- Updated Kubernetes + Cloudflare deployment guide and synced Core, Console, and SDK READMEs.

---

## [0.6.2] - 2026-12-16

### Added
- **Per-App Role Scoping & RBAC Matrix Builder**:
  - Added per-app role scoping (`roles.app_code`) separating Platform Global vs Application-scoped roles.
  - Added Batch Matrix Builder and portable JSON import/export bundle in `/rbac`.
  - Added Global / Unassigned and per-app filtering plus clickable App Access badges on the Users directory.

---

## [0.6.1] - 2026-12-16

### Added
- **Dual-Mode Per-App RBAC (`APP_LOCAL` vs `CENTRALIZED`)**:
  - Configurable per-client RBAC mode in Core, Console, and `@angkorgate/sdk` (`rbacMode` claim, `resolveRbacMode`, and app-scoped RBAC APIs).

---

## [0.6.0] - 2026-12-16

### Added
- **Per-App User Access Assignment & Dedicated `/apps/[code]` Workspace**:
  - Enforced per-application login & silent SSO isolation (`requireAppAssignment` + `user_app_access`, returning `403 APP_ACCESS_DENIED` for unassigned accounts).
  - Replaced app detail sheet in Console with dedicated `/apps/[code]` management tabs.
