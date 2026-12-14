---
name: angkorgate-console-design
description: >-
  Use this skill when developing, designing, styling, or adding new UI components and pages in angkorgate-console.
  Enforces consistency with the Microsoft Entra Admin Center (Fluent 2 Neutral Slate + Entra Blue) design system,
  base-luma primitives, Entra Blue primary accents (#0F6CBD light / #4F9DFD dark), neutral slate surfaces,
  angular sharp 0px corners (rounded-none), strict flat elevation (shadow-none) with crisp 1px border-border hairlines,
  Remixicon icons, Google Sans & JetBrains Mono typography, 48px Entra top shell + breadcrumb bar + sidebar with 2px left active accent,
  EntraPageHeader blade headers, and the Feature-Driven Modular Architecture.
---

# AngkorGate Console Design System & Architecture Guide

This skill governs the visual design, component architecture, styling rules, and code organization for `angkorgate-console`.
All UI and feature development in `angkorgate-console` must follow these conventions to maintain **Microsoft Entra Admin Center (Fluent 2 Sharp & Flat)** consistency, architectural clarity, and maintainable code.

---

## 1. Theme Specifications & Design Tokens

The console is configured with the **Microsoft Entra Admin Center (Fluent 2 Neutral Slate + Entra Blue)** palette adapted into an **Angular Sharp + Pure Flat** design system:

| Property | Value | Notes |
| :--- | :--- | :--- |
| **Theme / Accent** | `Entra Blue` (Fluent 2) | Light: `#0F6CBD` (`--primary`) · Dark: `#4F9DFD` (`--primary`) |
| **Surfaces** | Fluent 2 Neutral Slate | Light: `#FAF9F8` bg / `#FFFFFF` card / `#F3F2F1` sidebar · Dark: `#141414` bg / `#1F1F1F` card / `#1B1A19` sidebar |
| **Style Foundation** | `base-luma` (`components.json`) | Base UI primitives adapted to sharp `0px` boxy geometry & flat frames |
| **Border Radius** | `0px` (`--radius: 0px`, `rounded-none`) | Angular sharp corners across all cards, buttons, inputs, dialogs, badges, tabs, avatars, and sidebar controls |
| **Elevation / Shadows** | `none` (`--shadow-*: none`, `shadow-none`) | Strict flat elevation; zero drop shadows or ambient blur blobs |
| **Surface Separation** | `1px solid` (`border-border`) | Crisp 1px architectural hairlines (`#E1DFDD` light / `#323130` dark) + tonal surface contrast (`bg-background` vs `bg-card` vs `bg-muted/40`) |
| **Chart Palette** | Fluent 2 Data Viz | Chart 1-5 definitions in `app/globals.css` |
| **Icon Library** | `@remixicon/react` | Standardized on Remixicon (`Ri...Line`) |
| **Body & UI Font** | `Google Sans` (`--font-sans`) | Loaded in `app/layout.tsx` and applied globally on `html` / `body` |
| **Heading Font** | `Google Sans` (`--font-heading`) | Mapped to `var(--font-sans)` in `app/globals.css` via `font-heading` |
| **Code & Data Font** | `JetBrains Mono` (`--font-mono`) | Applied selectively on code, tokens, IDs, badges, timestamps, and terminal logs |
| **Shell Layout** | Entra Global Shell | `48px` (`h-12`) sticky top shell + collapsible left sidebar with `2px` left active accent + `SiteBreadcrumbBar` + `EntraPageHeader` blade pattern |

For exact hex tokens and CSS variable definitions, see [tokens.md](./references/tokens.md).

---

## 2. Typography Rules

1. **Body & Interface Text**:
   - Default UI font is **Google Sans** (`var(--font-sans)`), applied globally on `html` and `body`.
   - Use **JetBrains Mono** (`font-mono` / `var(--font-mono)`) selectively for technical tokens, client IDs, secret previews, timestamps, badges, and terminal logs.
   - Use standard Tailwind text utilities: `text-xs`, `text-sm`, `text-base`.
   - Prefer `text-sm` for standard data tables, lists, and forms.
   - Use `text-xs text-muted-foreground` for subtitles and `font-mono` for technical metadata values.

2. **Headings & Blade Headers**:
   - Standard dashboard pages use `<EntraPageHeader>` (`components/entra-page-header.tsx`), which renders:
     - `36px` sharp icon container (`bg-primary/10 border border-primary/25 text-primary`)
     - `<h1 className="font-heading text-xl font-semibold tracking-tight text-foreground">`
     - Optional `badge`, `subtitle`, right-aligned `actions`, inline `meta` key-value strip, and horizontal `commandBar` toolbar strip.
   - Section headers inside blades: `font-heading text-sm font-semibold` or `text-base font-semibold`.

---

## 3. Angular Sharp Geometry & Pure Flat Elevation Rules

1. **Angular Sharp Geometry (`0px` / `rounded-none`)**:
   - `--radius` is `0px` across `:root`, `.dark`, and `@theme inline` in `app/globals.css`, so `--radius-sm` through `--radius-4xl` all resolve to `0px`.
   - Explicitly use `rounded-none` on **all** UI chrome and containers: cards, buttons, inputs, textareas, dialogs, sheets, popovers, dropdown menus/items, selects, badges, tabs, switches, checkboxes, avatars, skeletons, and sidebar controls.
   - **Never** use rounded corners (`rounded-sm`, `rounded-md`, `rounded-lg`, `rounded-xl`, `rounded-2xl`, `rounded-3xl`) or pill shapes (`rounded-full`) on buttons, badges, tabs, avatars, or cards.
   - **Permitted Exceptions Only**:
     - Tiny status indicator dots (`size-1.5` or `size-2`, e.g., `<span className="size-1.5 rounded-full bg-emerald-500" />` or `AvatarBadge`).
     - Circular loading spinners (`animate-spin`).

2. **Strict Flat Elevation (`shadow-none`)**:
   - All `--shadow-2xs` through `--shadow-2xl` tokens in `app/globals.css` are set to `none`.
   - **Never** add drop-shadow classes (`shadow-xs`, `shadow-sm`, `shadow`, `shadow-md`, `shadow-lg`, `shadow-xl`, `shadow-2xl`, `drop-shadow-*`) or frosted ambient background blobs on console chrome.
   - Establish hierarchy strictly through **crisp `1px` `border-border` hairlines** and **tonal surface contrast** (`bg-background` vs `bg-card` vs `bg-muted/40`).
   - Elevated overlays (`DialogContent`, `DropdownMenuContent`, `SelectContent`, `PopoverContent`, `TooltipContent`, `SheetContent`) MUST use `shadow-none` paired with an explicit `border border-border`.

3. **Status Badges**:
   - Use crisp rectangular `<Badge variant="outline">` or `<Badge variant="secondary">` (`rounded-none`) with `font-mono text-xs`.
   - For health and state indicators, pair with tiny status dots or Remixicon symbols:
     ```tsx
     <Badge variant="outline" className="rounded-none font-mono text-xs gap-1">
       <span className="size-1.5 rounded-full bg-emerald-500 inline-block" />
       Healthy
     </Badge>
     ```

---

## 4. Icon Usage Guidelines

- **Always** use `@remixicon/react`.
- **Do not** introduce `lucide-react` or `heroicons` unless no alternative exists.
- Preferred icon style is line/outline (`Ri<Name>Line`).
- Common mappings:
  - Terminal / Gateways: `RiTerminalBoxLine`
  - Auth / Keys / PKCE: `RiKey2Line`, `RiShieldCheckLine`
  - Servers / Health: `RiServerLine`, `RiHeartPulseLine`
  - Actions / Lightning: `RiFlashlightLine`
  - Trends: `RiArrowUpLine`, `RiArrowDownLine`
  - Settings: `RiSettings3Line`
  - Search: `RiSearchLine`

---

## 5. Adding New Shadcn Components

Because the workspace path may contain special characters (like spaces or colons), always use the project npm script or direct binary execution:

```bash
cd angkorgate-console
npm run shadcn add <component-name>
# or
./node_modules/.bin/shadcn add <component-name>
```

When new components are added:
1. Verify `components.json` is respected (`style: base-luma`, `iconLibrary: remixicon`).
2. Strip any generated `rounded-*` (except `rounded-full` on `size-1.5`/`size-2` status dots or spinners) and `shadow-*` / `ring-1` elevation classes from the generated `components/ui/*` file, replacing them with `rounded-none`, `shadow-none`, and `border border-border`.
3. Run typecheck and build to confirm:
   ```bash
   npm run typecheck && npm run build
   ```

For a full list of existing components, see [components.md](./references/components.md).

---

## 6. Microsoft Entra Layout & Shell Rules

1. All dashboard subpages live under `app/(dashboard)/...` inside `SidebarProvider` + `SiteHeader` + `AppSidebar` + `SidebarInset`.
2. Header height is `48px` (`h-12`, `--header-height: calc(--spacing(12))`).
3. `SiteHeader` (`components/site-header.tsx`) is sticky at `top-0 z-50` with `h-12 border-b border-border bg-card shadow-none`, containing:
   - Left: `AppLauncherMenu` (waffle launcher), sidebar toggle, `AngkorGate` wordmark, vertical divider.
   - Center: wide `max-w-md` global search trigger (`SearchForm`, `⌘K`).
   - Right: Light/Dark theme toggle (`RiSunLine` / `RiMoonLine`), Core API Health shortcut (`/system/health`), and `CommandPaletteHelpButton`.
4. `SidebarInset` renders `<SiteBreadcrumbBar />` (`bg-card/50 border-b border-border px-6 py-2`, `Home > <Portal> > <Current Page>`) flush at the top, followed by the `p-6` main content container.
5. `AppSidebar`, `NavMain`, and `NavSecondary` highlight active routes with a crisp `2px` left Entra Blue accent: `border-l-2 border-primary bg-primary/10 font-semibold text-foreground`.
6. Every dashboard page blade header uses `<EntraPageHeader>` (`components/entra-page-header.tsx`) rather than ad-hoc headings.
7. Wrap layout trees in `<TooltipProvider>` inside `<ThemeProvider>` in `app/layout.tsx`.

---

## 7. Feature-Driven Modular Architecture (Screaming Architecture)

For complete architectural rules and examples, see [architecture.md](./references/architecture.md).

### Golden Architectural Principles
1. **Domain-first**: Place domain logic inside `features/<feature-name>/` (`auth`, `apps`, `users`, `rbac`, `oauth-providers`, `oidc`, `audit`, `employees`, `api-keys`, `webhooks`, `system`, `command-palette`), NOT inside generic root folders.
2. **Thin Route Layer**: Route files inside `app/**/page.tsx` must remain thin orchestrators (handling params, loading boundaries, `<EntraPageHeader>`, and mounting feature components). Never place heavy business logic in route files.
3. **Strict Public API (Barrel Boundaries)**: Always import feature components via `features/<name>/index.ts` (e.g. `import { LoginForm } from "@/features/auth"`). Never deep-import into internal subfolders.
4. **Server vs. Client Isolation**:
   - Server-only modules MUST start with `import "server-only"`.
   - Client components MUST start with `"use client"` and stay at the leaves of the render tree.
5. **Single Source of Truth Validation**: Back every form and API input with a Zod schema in `features/<name>/types/*.schemas.ts`.
6. **Centralized API Client**: Use `lib/api-client.ts` for all external communication with `angkorgate-core`. Never use raw `fetch()` in UI components.
