# Design Tokens & Palette Reference (Discord Slate · Sharp Flat)

Source of truth: `angkorgate-console/app/globals.css` and `angkorgate-console/app/layout.tsx`.
Base Theme Registry Item: `https://tweakcn.com/r/themes/cmn4wp9hz000104lbgtucaj5m` (adapted to `0px` sharp geometry and `none` flat shadows).

## Color System (OKLCH - Discord Slate Palette)

### Light Mode (`:root`)
- **`--primary`**: `oklch(0.5774 0.2091 273.8504)` (Discord Blurple)
- **`--primary-foreground`**: `oklch(1.0000 0 0)`
- **`--background`**: `oklch(0.9881 0 0)`
- **`--foreground`**: `oklch(0.2789 0.0091 285.7942)`
- **`--card`**: `oklch(1.0000 0 0)`
- **`--card-foreground`**: `oklch(0.2789 0.0091 285.7942)`
- **`--popover`**: `oklch(1.0000 0 0)`
- **`--popover-foreground`**: `oklch(0.2789 0.0091 285.7942)`
- **`--secondary`**: `oklch(0.9614 0.0013 286.3750)`
- **`--secondary-foreground`**: `oklch(0.2789 0.0091 285.7942)`
- **`--muted`**: `oklch(0.9731 0 0)`
- **`--muted-foreground`**: `oklch(0.5370 0.0140 280.8555)`
- **`--accent`**: `oklch(0.9497 0.0027 286.3490)`
- **`--accent-foreground`**: `oklch(0.2789 0.0091 285.7942)`
- **`--destructive`**: `oklch(0.5156 0.1810 22.5393)`
- **`--destructive-foreground`**: `oklch(1.0000 0 0)`
- **`--border`**: `oklch(0.8650 0.0060 286.3457)` (crisp 1px hairline border)
- **`--input`**: `oklch(0.8500 0.0050 286.3750)`
- **`--ring`**: `oklch(0.5774 0.2091 273.8504)`
- **`--radius`**: `0px`

### Dark Mode (`.dark`)
- **`--primary`**: `oklch(0.5774 0.2091 273.8504)` (Discord Blurple)
- **`--primary-foreground`**: `oklch(1.0000 0 0)`
- **`--background`**: `oklch(0.3225 0.0107 278.2517)` (Discord Dark Slate)
- **`--foreground`**: `oklch(1.0000 0 0)`
- **`--card`**: `oklch(0.3502 0.0122 279.2835)`
- **`--card-foreground`**: `oklch(1.0000 0 0)`
- **`--popover`**: `oklch(0.3502 0.0122 279.2835)`
- **`--popover-foreground`**: `oklch(1.0000 0 0)`
- **`--secondary`**: `oklch(0.3779 0.0118 285.8207)`
- **`--secondary-foreground`**: `oklch(1.0000 0 0)`
- **`--muted`**: `oklch(0.3066 0.0108 278.2166)`
- **`--muted-foreground`**: `oklch(0.7230 0.0087 278.5820)`
- **`--accent`**: `oklch(0.4074 0.0134 280.1154)`
- **`--accent-foreground`**: `oklch(1.0000 0 0)`
- **`--destructive`**: `oklch(0.8004 0.1141 23.1850)`
- **`--destructive-foreground`**: `oklch(1.0000 0 0)`
- **`--border`**: `oklch(0.4350 0.0130 278.3345)` (crisp 1px hairline border)
- **`--input`**: `oklch(0.4600 0.0140 278.2166)`
- **`--ring`**: `oklch(0.5774 0.2091 273.8504)`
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
- **`--chart-1`**: `oklch(0.8092 0.1122 345.1956)`
- **`--chart-2`**: `oklch(0.8757 0.0979 83.6546)`
- **`--chart-3`**: `oklch(0.9075 0.0946 165.0540)`
- **`--chart-4`**: `oklch(0.8406 0.0699 242.1914)`
- **`--chart-5`**: `oklch(0.7865 0.1232 309.4396)`

### Sidebar Variables
- **`--sidebar`**: light `oklch(0.9644 0.0013 286.3751)` / dark `oklch(0.2981 0.0091 276.8201)`
- **`--sidebar-foreground`**: light `oklch(0.5160 0.0141 280.8326)` / dark `oklch(0.6876 0.0102 279.6082)`
- **`--sidebar-primary`**: light `oklch(0.8984 0.0041 286.3179)` / dark `oklch(0.3804 0.0102 278.3511)`
- **`--sidebar-primary-foreground`**: light `oklch(0.2789 0.0091 285.7942)` / dark `oklch(1.0000 0 0)`
- **`--sidebar-accent`**: light `oklch(0.9285 0.0027 286.3475)` / dark `oklch(0.3309 0.0087 285.9137)`
- **`--sidebar-accent-foreground`**: light `oklch(0.2789 0.0091 285.7942)` / dark `oklch(1.0000 0 0)`
- **`--sidebar-border`**: light `oklch(0.8650 0.0050 286.3164)` / dark `oklch(0.3950 0.0110 276.9030)`
- **`--sidebar-ring`**: `oklch(0.7151 0.1523 235.2888)`

### Typography Variables (`app/layout.tsx` & `app/globals.css`)
- **`--font-sans`**: `Google_Sans` (default global UI & body font)
- **`--font-heading`**: `var(--font-sans)` (`Google_Sans`, headings and titles)
- **`--font-mono`**: `JetBrains_Mono` (code, secrets, IDs, timestamps, terminal logs)
