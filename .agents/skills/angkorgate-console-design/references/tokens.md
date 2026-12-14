# Design Tokens & Palette Reference (Microsoft Entra · Fluent 2 Sharp & Flat)

Source of truth: `angkorgate-console/app/globals.css` and `angkorgate-console/app/layout.tsx`.
Visual system: **Microsoft Entra Admin Center (Fluent 2 Neutral Slate + Entra Blue)** adapted to `0px` sharp geometry (`rounded-none`) and `none` flat shadows (`shadow-none`).

## Color System (Fluent 2 Neutral Slate + Entra Blue)

### Light Mode (`:root`)
- **`--primary`**: `#0F6CBD` (Entra Blue)
- **`--primary-foreground`**: `#FFFFFF`
- **`--background`**: `#FAF9F8` (Fluent 2 warm neutral canvas)
- **`--foreground`**: `#201F1E`
- **`--card`**: `#FFFFFF`
- **`--card-foreground`**: `#201F1E`
- **`--popover`**: `#FFFFFF`
- **`--popover-foreground`**: `#201F1E`
- **`--secondary`**: `#F3F2F1`
- **`--secondary-foreground`**: `#201F1E`
- **`--muted`**: `#F3F2F1`
- **`--muted-foreground`**: `#605E5C`
- **`--accent`**: `#EDEBE9`
- **`--accent-foreground`**: `#201F1E`
- **`--destructive`**: `#C50F1F`
- **`--destructive-foreground`**: `#FFFFFF`
- **`--border`**: `#E1DFDD` (crisp 1px hairline border)
- **`--input`**: `#D2D0CE`
- **`--ring`**: `#0F6CBD`
- **`--radius`**: `0px`

### Dark Mode (`.dark`)
- **`--primary`**: `#4F9DFD` (Entra Azure Blue for dark contrast)
- **`--primary-foreground`**: `#0B1117`
- **`--background`**: `#141414`
- **`--foreground`**: `#F3F2F1`
- **`--card`**: `#1F1F1F`
- **`--card-foreground`**: `#F3F2F1`
- **`--popover`**: `#242424`
- **`--popover-foreground`**: `#F3F2F1`
- **`--secondary`**: `#292827`
- **`--secondary-foreground`**: `#F3F2F1`
- **`--muted`**: `#292827`
- **`--muted-foreground`**: `#A19F9D`
- **`--accent`**: `#2D2C2B`
- **`--accent-foreground`**: `#F3F2F1`
- **`--destructive`**: `#E37D80`
- **`--destructive-foreground`**: `#0B1117`
- **`--border`**: `#323130` (crisp 1px hairline border)
- **`--input`**: `#3B3A39`
- **`--ring`**: `#4F9DFD`
- **`--radius`**: `0px`

### Geometry & Flat Elevation Tokens (`:root`, `.dark`, `@theme inline`)
- **`--radius`**: `0px` (`--radius-sm` through `--radius-4xl` derive from `--radius`, resolving to `0px`)
- **`--shadow-opacity`**: `0`
- **`--shadow-blur`**: `0px`
- **`--shadow-spread`**: `0px`
- **`--shadow-offset-x`**: `0`
- **`--shadow-offset-y`**: `0`
- **`--shadow-2xs`**: `none`
- **`--shadow-xs`**: `none`
- **`--shadow-sm`**: `none`
- **`--shadow`**: `none`
- **`--shadow-md`**: `none`
- **`--shadow-lg`**: `none`
- **`--shadow-xl`**: `none`
- **`--shadow-2xl`**: `none`

### Chart Palette
- **`--chart-1`**: `#0F6CBD` (light) / `#4F9DFD` (dark)
- **`--chart-2`**: `#00B7C3` (light) / `#33C6D0` (dark)
- **`--chart-3`**: `#8764B8` (light) / `#A685D8` (dark)
- **`--chart-4`**: `#CA5010` (light) / `#E87A3F` (dark)
- **`--chart-5`**: `#107C10` (light) / `#49B649` (dark)

### Sidebar Variables
- **`--sidebar`**: `#F3F2F1` (light) / `#1B1A19` (dark)
- **`--sidebar-foreground`**: `#323130` (light) / `#D2D0CE` (dark)
- **`--sidebar-primary`**: `#0F6CBD` (light) / `#4F9DFD` (dark)
- **`--sidebar-primary-foreground`**: `#FFFFFF` (light) / `#0B1117` (dark)
- **`--sidebar-accent`**: `#E1DFDD` (light) / `#292827` (dark)
- **`--sidebar-accent-foreground`**: `#201F1E` (light) / `#F3F2F1` (dark)
- **`--sidebar-border`**: `#E1DFDD` (light) / `#292827` (dark)
- **`--sidebar-ring`**: `#0F6CBD` (light) / `#4F9DFD` (dark)

### Typography Variables (`app/layout.tsx` & `app/globals.css`)
- **`--font-sans`**: `Google_Sans` (default global UI & body font)
- **`--font-heading`**: `var(--font-sans)` (`Google_Sans`, headings and titles)
- **`--font-mono`**: `JetBrains_Mono` (code, secrets, IDs, timestamps, terminal logs)
