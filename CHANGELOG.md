# Changelog

All notable changes to **AngkorGate** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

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
