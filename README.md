<div align="center">

<img src="apps/console/public/logo.jpeg" alt="AngkorGate Logo" width="128" style="border-radius: 16px;" />

# 🇰🇭 AngkorGate

**One Gateway. Every Identity.**

An open-source, self-hostable Identity & Access Management (IAM) platform inspired by Cambodia — engineered to make authentication, OAuth 2.0 / OIDC, Passkeys, and RBAC effortless for modern applications.

[![Next.js](https://img.shields.io/badge/Console-Next.js%2016-000000?style=flat-square&logo=next.js)](apps/console/package.json)
[![NestJS](https://img.shields.io/badge/Core-NestJS%2012-E0234E?style=flat-square&logo=nestjs)](apps/core/package.json)
[![PostgreSQL](https://img.shields.io/badge/Database-PostgreSQL%20%2F%20SQLite-4169E1?style=flat-square&logo=postgresql&logoColor=white)](apps/core/package.json)
[![Redis](https://img.shields.io/badge/Cache-Redis-DC382D?style=flat-square&logo=redis&logoColor=white)](apps/core/package.json)
[![Contributions](https://img.shields.io/badge/Contributions-Closed-DC2626?style=flat-square)](#-contributing)
[![License](https://img.shields.io/badge/License-MIT-blue?style=flat-square)](LICENSE)

[Features](#-features) • [Architecture](#️-architecture) • [Quick Start](#-quick-start) • [Configuration](#️-environment-configuration) • [Contributing](#-contributing) • [Origin](#-origin)

</div>

---

## ✨ Why AngkorGate?

AngkorGate gives developers and organizations a clean, self-hosted alternative to heavy enterprise IAM suites. It pairs a high-security **NestJS Core Engine** with a **Next.js Admin Console & Self-Service Account Portal**, complete with white-label CMS branding and pluggable social identity providers.

## 🚀 Features

| Category | Capabilities |
| :--- | :--- |
| **Authentication & SSO** | Email/password auth, RS256 JWT access & refresh tokens, **Refresh Token Rotation & Reuse Detection** (family revocation), first-time Setup Wizard (`/setup`) with optional **Kubernetes Secret Link** (`k8s_api`, `/etc/secrets`, `envFrom`), OAuth 2.0 / OpenID Connect (OIDC Discovery & JWKS), and **Per-App User Access Assignment** (`requireAppAssignment` + `user_app_access`) enforcing client-level login & silent SSO isolation (`403 APP_ACCESS_DENIED`). |
| **Passkeys, Passwordless & MFA** | Passwordless WebAuthn / FIDO2 Passkeys (Touch ID, Face ID, Security Keys), Magic Links, Email/SMS OTP, and Time-based One-Time Passwords (MFA / TOTP). |
| **Step-Up Auth & Masked Secrets** | All client secrets, API keys, OAuth secrets, and runtime credentials are masked (`••••••••`) by default and gated behind a **5-minute Step-Up ("Sudo") window** supporting **Passkey**, **Password**, **TOTP**, or **Email OTP** (for OAuth-only accounts). |
| **Google-Aligned Token Lifetimes** | Live-configurable JWT & OIDC token TTLs in **Settings → Environment** (`/settings/environment`), defaulting to **1 hour (`3600s`)** access/ID tokens and **180 days (`15552000s`)** refresh tokens. |
| **Pluggable Social Identity Hub** | Dynamic, DB-managed OAuth & social login supporting **Google**, **GitHub**, **Discord**, **Microsoft Entra ID**, **Telegram**, and **Apple** with per-provider credentials and global callback/redirect settings. |
| **Self-Service Account Portal** | Hosted `/account` portal for end users (`CUSTOMER` / non-admin roles) to manage their profile, registered passkeys, and active sessions (parsed OS/browser, IP, last active, and **Revoke All Other Sessions**). |
| **Official SDK & Adapters** | `@angkorgate/sdk` core client (incl. Users & Employees Open API helpers, granular `allowedEndpoints`, and multi-tenant scoping) plus React hooks, Next.js middleware/session helpers, Express middleware, and NestJS integration (`packages/*`) with full-stack examples (`examples/*`). |
| **RBAC & Governance** | Granular `resource:action` and app-scoped `app:resource:action` permissions, **Dual-Mode Per-App RBAC** (`APP_LOCAL` roles vs `CENTRALIZED` permissions toggleable per client by `SUPER_ADMIN` / `DEVELOPER`), 8 default system roles (`SUPER_ADMIN`, `ADMIN`, `DEVELOPER`, `MANAGER`, `HR`, `ACCOUNTING`, `RECEPTIONIST`, `CUSTOMER`), **App Preset Seed** templates, per-user `GRANT`/`REVOKE` overrides, configurable console access roles, **role & permission-driven sidebar visibility** (`sidebarGroupRoles`), and server-side route guards. |
| **Pure-IAM vs ERP & HR Toggle** | Built-in **Enable ERP & HR Modules** toggle in **Settings → Content Management** (`/settings/content`) so pure SSO/OIDC deployments can hide **Directory** and **HR & Workforce** menus while ERP/HR deployments get the full suite. |
| **Organization, HR & Attendance** | **Employees Open API parity** (`GET /employees`, `GET /employees/by-code/:code`, `GET /employees/by-user/:userId`, `GET /employees/:id/direct-reports`, `?appCode=`, `?employmentType=`, `?fields=` projection, and `@ApiSecurity('apiKeyAuth')` across all 12 HR controllers), **Per-App Client Scoping (`appCode`)** across Staff Directory, Departments, Job Titles, Public Holidays, Leave Queue, Team Roster, Org Chart, and Attendance Policies (`Shared / Global` vs app-specific, `?appCode=...` API filtering, `user_app_access` sync, `Staff & HR` shortcut in `/apps/[code]`, and `appCode` on `hr:employee` OIDC claims), plus one-click **Assign as Staff** onboarding, Resign/Termination (`terminationDate` + auto-deactivate linked auth account), Work Schedules & Overrides, multi-session Wi-Fi/GPS Attendance Policies, **Attendance Log Correction**, and **Monthly Timesheet & Overtime Summary** (with CSV export). |
| **API Keys, Webhooks & Audit Logs** | Developer API Keys gateway with dedicated `/api-keys/new` & `/api-keys/[id]/edit` builders, per-resource HTTP method policies, **Granular Endpoint Access Control (`allowedEndpoints`)** & live `GET /admin/api-keys/resources` catalog explorer (**View APIs**), field-level PII redaction, HMAC-signed lifecycle webhooks (`employee.onboarded`, `employee.updated`, `employee.terminated`, `leave.requested`, `leave.approved`, `leave.rejected`, `leave.cancelled`, `attendance.clocked_in`, `attendance.clocked_out`, `customer.created`), and tamper-evident audit logging. |
| **Global Command Palette (`Cmd + K`)** | Unified keyboard launcher across the Console to search users by email or ID, jump directly to client apps, audit logs, or settings, and run quick actions (**Create API Key**, **Toggle Maintenance Mode**, **Purge Redis Cache**). |
| **White-Label CMS & Legal Pages** | Built-in Content Management (`/settings/content`) for app name, custom logo, support email, and CMS-aware `/terms` and `/privacy` pages. |
| **Multi-Tenant Workspaces & App Isolation** | **Isolated Tenant Workspaces** (`/tenants`, `TenantSwitcher`) letting independent teams or friend projects manage their own apps, RBAC roles/permissions, users, API keys, webhooks, audit logs, and HR/ERP records without seeing platform admins or other tenants — with workspace-level `Allow App Self-Registration` policy, `OWNER`/`ADMIN`/`DEVELOPER`/`MEMBER` collaborator roles, and `X-Tenant-Id` / `angkorgate_tenant` context switching. |

---

## 🏗️ Architecture

```text
angkorgate/
├── package.json           # Root orchestrator (setup, dev, build, test, lint, migration:fresh)
├── apps/
│   ├── core/              # NestJS 12 IAM Engine (Auth, Step-Up, OIDC Provider, WebAuthn, RBAC, Audit, HR/ERP)
│   └── console/           # Next.js 16 Admin Console, Account Portal (/account), Docs & Legal Pages
├── packages/              # Official SDK & framework integrations (sdk, react, next, express, nestjs)
├── examples/              # End-to-end sample apps (next-js-fetch, next-sdk, nest-sdk)
├── docker/                # Nginx gateway config & single-container CLI entrypoint
├── docs/                  # Architecture, deployment & release documentation
├── scripts/               # Version bump & npm publish automation
└── Dockerfile             # Single-container gateway (Core + Console + Nginx)
```

### 🛠️ Tech Stack

- **Frontend Console:** Next.js 16, React 19, TypeScript, Tailwind CSS v4, shadcn / Base UI, Remixicon, Zod
- **Backend Core:** NestJS 12, TypeORM, `oidc-provider`, `@simplewebauthn/server`, Passport.js
- **Database:** PostgreSQL (production) / SQLite (zero-config local dev)
- **Cache & Sessions:** Redis (`ioredis`)

---

## ⚡ Quick Start

### 🐳 Option A: Single-Command Docker (Keycloak-Style)

Run AngkorGate (Core API + Admin Console + SQLite + internal reverse proxy) in a single container on `http://127.0.0.1:8080` directly from GitHub Container Registry (no clone or build needed):

```bash
# Pull & start in zero-config dev mode (auto-generates secrets, seeds SQLite & dev accounts)
docker run --rm --pull always -p 127.0.0.1:8080:8080 ghcr.io/whospiko/angkorgate:latest start-dev

# Optional: build from source instead of pulling GHCR
# docker build -t angkorgate:latest .
```

Persist SQLite & OIDC signing keys across restarts, or customize the bootstrap admin / public URL:

```bash
docker run -d --name angkorgate \
  --pull always \
  -p 127.0.0.1:8080:8080 \
  -v angkorgate_data:/data \
  -e AG_BOOTSTRAP_ADMIN_EMAIL=admin@example.com \
  -e AG_BOOTSTRAP_ADMIN_PASSWORD=SuperSecretPassword123 \
  ghcr.io/whospiko/angkorgate:latest start-dev
```

All endpoints are served cleanly from `http://127.0.0.1:8080`:
- **Console & Login:** `http://127.0.0.1:8080/login`
- **Admin Dashboard:** `http://127.0.0.1:8080/dashboard`
- **Account Portal:** `http://127.0.0.1:8080/account`
- **OIDC Discovery:** `http://127.0.0.1:8080/.well-known/openid-configuration` (and `/oidc/.well-known/openid-configuration`)
- **Swagger API:** `http://127.0.0.1:8080/api`

For production (`start`), you can launch AngkorGate with **zero environment variables** and complete setup in the browser at `http://127.0.0.1:8080/setup` (Database: PostgreSQL or SQLite with connection testing, Cache: In-Memory or Redis, Server URL, Admin account, and optional **Kubernetes Secret Link** for `k8s_api`, mounted volume `/etc/secrets`, or Pod `envFrom` — manageable & re-syncable anytime under **Settings → Environment → System**). Secrets and encrypted configuration are automatically persisted in `/data`:

```bash
docker run -d --name angkorgate \
  --pull always \
  --network angkorgate-net \
  --restart unless-stopped \
  -p 127.0.0.1:8080:8080 \
  -v angkorgate_data:/data \
  ghcr.io/whospiko/angkorgate:latest start
```

> [!TIP]
> `--pull always` ensures Docker always checks GHCR for the newest `:latest` image instead of reusing a stale local cache (for pinned production deployments, use an explicit version tag like `ghcr.io/whospiko/angkorgate:0.2.1`, or `pull_policy: always` in Docker Compose). You can also omit `-v angkorgate_data:/data` for quick ephemeral tests (`docker run -d --name angkorgate --pull always --network angkorgate-net --restart unless-stopped -p 127.0.0.1:8080:8080 ghcr.io/whospiko/angkorgate:latest start`), or mount `/data` in production so `.angkorgate-secrets.env`, `config.json`, OIDC keys, and SQLite databases survive container upgrades.

For production (`start`), deploy via single-container Docker (`nginx` + `/setup`), **UAT on SQLite**, or **Kubernetes + Cloudflare Full (Strict)** (`docs/kubernetes-cloudflare.md`). Explicit environment-variable overrides (e.g. for pre-provisioned multi-replica HA deployments) and `start-dev` remain fully supported:

```bash
docker run -d --name angkorgate \
  --pull always \
  --network angkorgate-net \
  --restart unless-stopped \
  -p 127.0.0.1:8080:8080 \
  -v angkorgate_data:/data \
  -e DB_TYPE=postgres -e DB_HOST=<pg-host> -e DB_PORT=5432 \
  -e DB_USERNAME=<db-user> -e DB_PASSWORD=<db-pass> -e DB_NAME=angkorgate \
  -e REDIS_ENABLED=true -e REDIS_HOST=<redis-host> -e REDIS_PORT=6379 \
  -e JWT_ACCESS_SECRET=<openssl-rand-hex-32> \
  -e JWT_REFRESH_SECRET=<openssl-rand-hex-32> \
  -e MFA_ENCRYPTION_KEY=<openssl-rand-hex-32> \
  ghcr.io/whospiko/angkorgate:latest start --hostname=https://auth.example.com
```

---

### 💻 Option B: Local Source Development

#### Prerequisites
- **Node.js** 20+ and **npm**
- **PostgreSQL** & **Redis** (optional for local dev — `angkorgate-core` supports SQLite out of the box)

#### 1. One-Command Setup & Start (from `angkorgate/` root)

```bash
# Copies .env.example files, auto-generates 64-char hex JWT/MFA secrets, and installs all dependencies
npm run setup

# Start Core (http://localhost:8080) + Console (http://localhost:4000) together (SQLite dev mode)
npm run dev

# Or run against PostgreSQL
npm run dev:postgres

# Reset local dev database cleanly (dev mode only)
npm run migrate:fresh
```

### 2. Default Dev Accounts (SQLite Dev Mode)

On first SQLite boot, all 8 system roles are seeded with a verified dev account (default password: **`admin1234`**):

| Role | Email |
| :--- | :--- |
| `SUPER_ADMIN` | `super-admin@angkorgate.local` |
| `ADMIN` | `admin@angkorgate.local` |
| `DEVELOPER` | `developer@angkorgate.local` |
| `MANAGER` | `manager@angkorgate.local` |
| `HR` | `hr@angkorgate.local` |
| `ACCOUNTING` | `accounting@angkorgate.local` |
| `RECEPTIONIST` | `receptionist@angkorgate.local` |
| `CUSTOMER` | `customer@angkorgate.local` |

The Console runs on `http://localhost:4000`:
- **Login:** `http://localhost:4000/login`
- **Admin Dashboard:** `http://localhost:4000/dashboard`
- **User Self-Service Portal:** `http://localhost:4000/account`
- **Swagger API Explorer:** `http://localhost:4000/api-explorer`
- **Documentation:** `https://angkorgate-site-doc.vercel.app`

---

## ⚙️ Environment Configuration

`apps/console/.env.example`:

```env
CORE_API_URL=http://localhost:8080
NEXT_PUBLIC_CORE_API_URL=http://localhost:8080
NEXT_PUBLIC_CONSOLE_URL=http://localhost:4000
```

- `CORE_API_URL`: Server-side endpoint used by Next.js Server Actions and Route Handlers to reach `angkorgate-core`.
- `NEXT_PUBLIC_CORE_API_URL`: Browser-facing Core API URL for OAuth initiation and public redirects.
- `NEXT_PUBLIC_CONSOLE_URL`: Public URL of `angkorgate-console` used for post-auth redirects (ideal for local ports, reverse proxies, or ngrok/Cloudflare tunnels).

---

## 🧪 Verification & Testing

From the `angkorgate/` root directory:

```bash
# Run unit tests across Core, Console, and SDK packages
npm test

# Run Core SQLite full-system smoke test
npm run smoke:sqlite

# Typecheck, lint, and production build across the workspace
npm run typecheck
npm run lint
npm run build
```

For releasing new versions to npm and GHCR, see [`docs/release.md`](docs/release.md).

---

## 🤝 Contributing

> [!IMPORTANT]
> **Contributions are currently closed.**
> This repository is not accepting external pull requests or community code contributions at this time. You are welcome to explore, self-host, or fork the project for your own use.

## 🔭 Vision

To provide developers with a simple, secure, and extensible open-source identity platform for managing authentication and access across modern applications.

## 🇰🇭 Origin

Inspired by **Angkor** — a timeless symbol of Cambodian heritage, strength, and architectural precision.

**Built with passion in Cambodia.**

## 📄 License

Licensed under the [MIT License](LICENSE).
