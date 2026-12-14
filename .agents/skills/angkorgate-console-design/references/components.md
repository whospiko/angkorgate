# Component Inventory & Expansion Guide

## Installed UI Primitives (`components/ui/`)

All UI primitives in `components/ui/` enforce **angular sharp geometry (`rounded-none` / `0px`)** and **pure flat elevation (`shadow-none` + `1px` `border-border`)**:

| Component | Path | Geometry & Elevation Notes |
| :--- | :--- | :--- |
| **Sidebar** | `components/ui/sidebar.tsx`, `components/app-sidebar.tsx` | `rounded-none` nav items, `shadow-none`, `border-sidebar-border` / `border-border`, `2px` left active accent (`border-l-2 border-primary bg-primary/10`) |
| **SiteHeader & SiteBreadcrumbBar** | `components/site-header.tsx` | `48px` (`h-12`) sticky Entra top shell (`border-b border-border bg-card`), waffle launcher, wordmark, centered `max-w-md` search bar, theme toggle, health shortcut, and `SiteBreadcrumbBar` (`bg-card/50 border-b border-border px-6 py-2`) |
| **EntraPageHeader** | `components/entra-page-header.tsx` | Classic Microsoft Entra blade header: `border-b border-border pb-4`, 36px sharp `bg-primary/10 border-primary/25 text-primary` icon box, `text-xl font-semibold tracking-tight` H1, `badge`, `subtitle`, `actions`, inline `meta` strip, and `commandBar` toolbar |
| **Breadcrumb** | `components/ui/breadcrumb.tsx` | Hierarchical navigation paths (`Home > <Portal> > <Page>`) |
| **Button** | `components/ui/button.tsx` | `rounded-none` across all variants (`default`, `outline`, `secondary`, `ghost`, `destructive`, `link`) |
| **Badge** | `components/ui/badge.tsx` | `rounded-none` crisp rectangular status and category tags |
| **Card** | `components/ui/card.tsx` | `rounded-none border border-border bg-card shadow-none` |
| **Table** | `components/ui/table.tsx` | Flat data tables with `border-b` row hairlines |
| **Dialog** | `components/ui/dialog.tsx` | `rounded-none border border-border bg-popover shadow-none` |
| **Tabs** | `components/ui/tabs.tsx` | `rounded-none` tab list (`border border-border bg-muted`) and rectangular triggers |
| **Select** | `components/ui/select.tsx` | `rounded-none` trigger, `border border-border shadow-none` popup, `rounded-none` items |
| **Switch** | `components/ui/switch.tsx` | Crisp square `rounded-none` track and `rounded-none shadow-none` thumb |
| **Checkbox** | `components/ui/checkbox.tsx` | `rounded-none border border-input` |
| **Input** | `components/ui/input.tsx` | `rounded-none border border-input/60` |
| **Textarea** | `components/ui/textarea.tsx` | `rounded-none border border-input/60 font-mono` |
| **Label** | `components/ui/label.tsx` | Accessible field labels |
| **DropdownMenu** | `components/ui/dropdown-menu.tsx` | `rounded-none border border-border shadow-none` popup and `rounded-none` items |
| **Avatar** | `components/ui/avatar.tsx` | `rounded-none` avatar frame/image/fallback; `AvatarBadge` uses `rounded-full` for tiny status dot only |
| **Collapsible** | `components/ui/collapsible.tsx` | Expandable sidebar groups |
| **Separator** | `components/ui/separator.tsx` | 1px divider lines (`bg-border`) |
| **Skeleton** | `components/ui/skeleton.tsx` | `rounded-none animate-pulse bg-muted` |
| **Sheet** | `components/ui/sheet.tsx` | `rounded-none shadow-none` off-canvas drawers with edge `border-*` |
| **Tooltip** | `components/ui/tooltip.tsx` | `rounded-none border border-border` hover tips |
| **Field** | `components/ui/field.tsx` | Accessible form field groups with `rounded-none` container borders |

## Shared Shell & Utility Components (`components/`)

| Component | Path | Purpose |
| :--- | :--- | :--- |
| **EntraPageHeader** | `components/entra-page-header.tsx` | Standard Entra blade header with `icon`, `title`, `subtitle`, `badge`, `actions`, `meta`, and `commandBar` |
| **PortalContext & AppLauncherMenu** | `components/portal-context.tsx` | Portal switcher & flat `rounded-none shadow-none` waffle app launcher menu |
| **PortalHubCards** | `components/portal-hub-cards.tsx` | Flat `rounded-none shadow-none border-border` Entra blade tiles for portals and connected apps |
| **LegalDocumentLayout** | `components/legal-document-layout.tsx` | Terms & Privacy page shell (`rounded-none`, `shadow-none`, `border-border/60`) |
| **SecretDisplayField / SecretInputField** | `components/secret-field.tsx` | `rounded-none` masked secret viewer and step-up reveal controls |
| **SearchForm** | `components/search-form.tsx` | Centered `max-w-md` `rounded-none shadow-none` command palette trigger with `⌘K` badge |
| **NavMain / NavSecondary / NavUser** | `components/nav-*.tsx` | Sidebar navigation groups with `border-l-2 border-primary bg-primary/10` active indicator and `rounded-none` user menu |

## Integrated Feature Modules (`features/`)

| Domain Module | Path | Linked OpenAPI Endpoints |
| :--- | :--- | :--- |
| **System** | `features/system` | `GET /`, `GET /cache/status` |
| **Auth** | `features/auth` | `POST /auth/login`, sessions, tokens |
| **Apps** | `features/apps` | `GET /admin/apps`, `POST /admin/apps`, `PATCH /admin/apps/{code}/toggle`, `POST /admin/apps/{code}/regenerate-secret`, `DELETE /admin/apps/{code}` |
| **Users** | `features/users` | `GET /users`, `POST /users`, `GET /users/{id}`, `PATCH /users/{id}/activate`, `/deactivate`, `/unlock`, `DELETE /users/{id}` |
| **RBAC** | `features/rbac` | `GET /rbac/roles`, `POST /rbac/roles`, `DELETE /rbac/roles/{id}`, `GET /rbac/permissions`, `PUT /rbac/roles/{id}/permissions` |
| **OAuth Providers** | `features/oauth-providers` | `GET /admin/oauth/providers`, `POST /admin/oauth/providers`, `PATCH /admin/oauth/providers/{code}/toggle`, `DELETE /admin/oauth/providers/{code}` |
| **Audit Logs** | `features/audit` | `GET /audit-logs`, `GET /audit-logs/actions`, `GET /audit-logs/entity/{entity}/{entityId}` |
| **Organization & HR** | `features/employees` | `GET /departments`, `GET /job-titles`, `GET /employees`, attendance & leave requests |
| **OIDC Engine** | `features/oidc` | `GET /oidc/.well-known/openid-configuration`, `GET /oidc/jwks` |
| **API Keys & Webhooks** | `features/api-keys`, `features/webhooks` | API keys and HMAC webhook endpoints |
| **Command Palette** | `features/command-palette` | `⌘K` global search and quick admin actions |

## Adding Future Components

To add any other shadcn component:

```bash
cd angkorgate-console
npm run shadcn add <component-name>
```

After adding a component:
1. Verify it respects `components.json` (`style: base-luma`, `iconLibrary: remixicon`).
2. Enforce **Sharp Boxy Corners (`rounded-none`, `--radius: 0px`)** and **Pure Flat Elevation (`shadow-none`, `border border-border`)**—remove any generated `rounded-*` (except `size-1.5`/`size-2` status dots or spinners) and `shadow-*` / `ring-1` elevation utilities.
3. Run `npm run typecheck` and `npm run build` to validate.
