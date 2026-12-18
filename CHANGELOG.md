# Changelog

All notable changes to **AngkorGate** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [Unreleased]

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
