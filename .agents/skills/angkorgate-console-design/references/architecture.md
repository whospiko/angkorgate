# Next.js Feature-Driven Modular Architecture (Screaming Architecture)

## 1. Core Philosophy

When building scalable Next.js applications, organizing files by technical type (`components/`, `hooks/`, `utils/`, `types/`) leads to fragmentation as the project grows. Instead, this codebase enforces **Feature-Driven Modular Architecture** (also known as Screaming Architecture or FSD-Lite), presented through a **Microsoft Entra Admin Center (Fluent 2 Sharp & Flat)** global shell.

- **Domain-first**: Code is grouped around business features (`features/apps`, `features/users`, `features/rbac`, `features/auth`, `features/system`).
- **Thin Route Layer**: The Next.js `app/` folder contains only minimal routing wireup, layouts, `<EntraPageHeader>` blade headers, metadata, and suspense boundaries.
- **Strict Public API**: Each feature exposes its public components, hooks, actions, and types strictly through its `index.ts`.
- **Dumb Atomic UI**: `components/ui/` contains only domain-agnostic primitive components (shadcn/ui `base-luma` primitives adapted to sharp `0px` corners and flat `shadow-none` elevation).

```mermaid
graph TD
    subgraph "App Route Layer (Thin Wireup)"
        R1["app/(dashboard)/apps/page.tsx"]
        R2["app/(dashboard)/users/page.tsx"]
        R3["app/login/page.tsx"]
    end

    subgraph "Features Layer (Domain Modules)"
        F1["features/apps"]
        F2["features/users"]
        F3["features/auth"]
    end

    subgraph "Shared Foundation (Entra Shell + Primitives)"
        C1["components/ui (shadcn sharp/flat)"]
        C2["components/ (SiteHeader, SiteBreadcrumbBar, AppSidebar, EntraPageHeader)"]
        L1["lib/ (API Client, Portals, Utils, Auth)"]
    end

    R1 -->|"imports from"| F1
    R2 -->|"imports from"| F2
    R3 -->|"imports from"| F3
    F1 & F2 & F3 --> C1
    F1 & F2 & F3 --> C2
    F1 & F2 & F3 --> L1
```

---

## 2. Microsoft Entra Shell & Blade Layout Blueprint

```text
┌──────────────────────────────────────────────────────────────────────────┐
│ SiteHeader (h-12 / 48px, bg-card, border-b border-border)                │
│ [Waffle] [Toggle] AngkorGate | [   Search users, apps, roles... ⌘K   ]   │
│                                                  [Theme] [Health] [Help] │
├─────────────────┬────────────────────────────────────────────────────────┤
│ AppSidebar      │ SiteBreadcrumbBar (bg-card/50 border-b px-6 py-2)      │
│ (bg-sidebar)    │ Home > Identity Portal > App registrations             │
│                 ├────────────────────────────────────────────────────────┤
│ ▌Active Route   │ Main Blade Container (p-6)                             │
│  (border-l-2    │ ┌────────────────────────────────────────────────────┐ │
│   border-primary│ │ EntraPageHeader (icon + H1 + badge + actions)      │ │
│   bg-primary/10)│ │ [meta strip] · [commandBar]                        │ │
│                 │ └────────────────────────────────────────────────────┘ │
│                 │ Feature Blade Content (cards / tables, shadow-none)    │
└─────────────────┴────────────────────────────────────────────────────────┘
```

### Directory Structure

```text
angkorgate-console/
├── app/                        # THIN ROUTE LAYER
│   ├── (auth)/
│   │   └── login/page.tsx      # Mounts <LoginForm /> from @/features/auth
│   ├── (dashboard)/
│   │   ├── layout.tsx          # Entra shell: 48px SiteHeader + AppSidebar + SiteBreadcrumbBar + p-6 Inset
│   │   ├── dashboard/page.tsx  # Tenant Overview blade
│   │   ├── apps/page.tsx       # App registrations blade
│   │   └── users/page.tsx      # All users blade
│   ├── api/                    # Route handlers (webhooks, healthz)
│   ├── layout.tsx              # Root HTML, ThemeProvider, TooltipProvider, Fonts
│   └── globals.css             # Microsoft Entra Fluent 2 Slate + Blue tokens (0px radius, shadow-none)
│
├── features/                   # FEATURE MODULES (Domain Logic)
│   ├── auth/                   # Authentication & Session
│   │   ├── components/         # Feature UI (LoginForm.tsx, OAuthButtons.tsx)
│   │   ├── server/             # auth-actions.ts, session.ts ("server-only")
│   │   ├── types/              # auth.schemas.ts (Zod)
│   │   └── index.ts            # Public barrel export
│   ├── apps/                   # App registrations & OIDC clients
│   ├── users/                  # User accounts & profile management
│   ├── rbac/                   # Roles & admins
│   └── system/                 # Branding, runtime config, health, cache
│
├── components/                 # SHARED PRESENTATIONAL LAYER
│   ├── ui/                     # Pure shadcn primitives (button, card, dialog, badge)
│   ├── entra-page-header.tsx   # Standard Microsoft Entra blade header component
│   ├── site-header.tsx         # 48px SiteHeader + SiteBreadcrumbBar
│   ├── search-form.tsx         # Centered ⌘K global search trigger
│   ├── app-sidebar.tsx         # Left blade navigation with Entra labels
│   ├── nav-main.tsx            # Active route highlighting (2px left primary border)
│   ├── nav-secondary.tsx       # Secondary system/account links
│   ├── portal-context.tsx      # Portal switcher & waffle AppLauncherMenu
│   └── portal-hub-cards.tsx    # Sharp flat Entra hub & connected-app tiles
│
├── lib/                        # SHARED INFRASTRUCTURE
│   ├── api-client.ts           # Type-safe fetch client for angkorgate-core
│   ├── portals.ts              # Portal definitions & route mapping
│   ├── sidebar-visibility.ts   # Role & permission filtering for sidebar groups
│   ├── env.ts                  # Validated environment variables (Zod)
│   └── utils.ts                # cn helper, formatters, date helpers
│
└── types/                      # GLOBAL SHARED CONTRACTS
    └── index.ts                # Pagination, ApiResponse<T>, FilterParams
```

---

## 3. Mandatory Rules for Agents

### Rule 1: The Thin Route Principle & `EntraPageHeader`
Pages in `app/**/page.tsx` must NOT contain large JSX blocks, form definitions, or business logic.
A dashboard route page should only:
1. Handle searchParams / params and RBAC guards.
2. Fetch data (Server Component) or delegate to a feature component.
3. Render `<EntraPageHeader>` for the page blade header (`icon`, `title`, `subtitle`, `badge`, `actions`, `meta`, `commandBar`).
4. Wrap interactive feature components in a `<Suspense>` boundary where appropriate.

**Example (`app/(dashboard)/apps/page.tsx`):**
```tsx
import { Suspense } from "react"
import { RiApps2Line } from "@remixicon/react"
import { EntraPageHeader } from "@/components/entra-page-header"
import { AppsTable, getApps } from "@/features/apps"

export default async function AppsPage() {
  const apps = await getApps()
  return (
    <div className="space-y-6">
      <EntraPageHeader
        icon={<RiApps2Line />}
        title="App registrations"
        subtitle="Manage OIDC client applications, redirect URIs, and client secrets."
      />
      <Suspense fallback={null}>
        <AppsTable initialApps={apps} />
      </Suspense>
    </div>
  )
}
```

### Rule 2: The Barrel Boundary (`features/<name>/index.ts`)
- Everything inside a feature is private by default.
- Only components, actions, hooks, and types explicitly exported in `features/<name>/index.ts` can be imported by other parts of the application.
- **Never** do deep imports such as `import { Form } from "@/features/auth/components/LoginForm"`.
- Always import via: `import { LoginForm } from "@/features/auth"`.

### Rule 3: Strict Server vs. Client Isolation
- Server actions and data-fetching modules MUST include `import "server-only"` at the very top.
- Client components MUST include `"use client"` at the very top and should remain at the leaves of the component tree.
- Do NOT make an entire page `"use client"` unless the entire route is purely interactive state. Prefer server components for data-fetching and pass data to client interactive elements as props.

### Rule 4: Single Source of Truth Validation (Zod Schemas)
Every form submission or API input must be backed by a Zod schema in `features/<name>/types/*.schemas.ts`.

### Rule 5: Centralized API Client (`lib/api-client.ts`)
Never use raw `fetch("http://localhost:3000/...")` directly inside UI components. Always use the centralized `apiClient` instance in `lib/api-client.ts` to ensure automatic base URL resolution, authentication headers, error wrapping, and revalidation.

---

## 4. How to Add a New Feature (Step-by-Step)

When instructed to add a new domain capability (e.g. `audit-logs`):
1. **Create the module directory**:
   ```bash
   mkdir -p angkorgate-console/features/audit-logs/{components,server,types}
   ```
2. **Define data contracts & schemas**:
   `features/audit-logs/types/audit-log.schemas.ts`
3. **Implement server actions / queries**:
   `features/audit-logs/server/audit-log-queries.ts` (with `import "server-only"`)
4. **Build the feature components**:
   `features/audit-logs/components/AuditLogTable.tsx`
5. **Expose the public interface**:
   `features/audit-logs/index.ts`
6. **Mount in the route with `<EntraPageHeader>`**:
   `app/(dashboard)/audit-logs/page.tsx`
7. **Verify**:
   `npm run typecheck && npm run build`
