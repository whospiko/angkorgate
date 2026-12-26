"use client"

import * as React from "react"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  useAppColorMode,
  useInterfaceFont,
  useInterfaceTheme,
} from "@/components/theme-provider"
import {
  RiCheckLine,
  RiComputerLine,
  RiFontFamily,
  RiMoonLine,
  RiPaletteLine,
  RiSunLine,
} from "@remixicon/react"
import { UI_FONTS } from "@/lib/ui-fonts"
import { UI_THEMES, type UiThemeDefinition } from "@/lib/ui-themes"

const emptySubscribe = () => () => {}

function useMountedAndMode() {
  const { colorMode, resolvedTheme, setTheme } = useAppColorMode()
  const mounted = React.useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  )
  const isDark = mounted ? resolvedTheme === "dark" : colorMode !== "light"
  return { mounted, isDark, colorMode, setTheme }
}

function ThemeSwatchDots({
  theme,
  isDark,
}: {
  theme: UiThemeDefinition
  isDark: boolean
}) {
  const palette = isDark ? theme.dark : theme.light
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center gap-1 rounded-none border px-1.5 py-1"
      style={{
        backgroundColor: palette.bg,
        borderColor: palette.border,
      }}
    >
      <span
        className="size-2.5 rounded-none border border-black/15"
        style={{ backgroundColor: palette.sidebar }}
      />
      <span
        className="size-2.5 rounded-none border border-black/15"
        style={{ backgroundColor: palette.card }}
      />
      <span
        className="size-2.5 rounded-none"
        style={{ backgroundColor: palette.primary }}
      />
    </span>
  )
}

export function InterfaceThemeSwitcher({
  align = "end",
}: {
  align?: "start" | "center" | "end"
}) {
  const { uiTheme, setUiTheme, themes } = useInterfaceTheme()
  const { uiFont, setUiFont } = useInterfaceFont()
  const { isDark, setTheme } = useMountedAndMode()
  const activeDef = themes.find((t) => t.id === uiTheme) ?? themes[0]

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-label={`Interface theme: ${activeDef.name}`}
            title={`Theme: ${activeDef.name}`}
            className="h-8 gap-1.5 rounded-none px-2 font-mono text-xs text-muted-foreground hover:text-foreground"
          />
        }
      >
        <RiPaletteLine className="size-4 text-primary" />
        <span className="hidden md:inline">{activeDef.name}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={align}
        className="max-h-[85vh] w-72 overflow-y-auto rounded-none border-border bg-popover p-1.5 shadow-none"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center justify-between px-2 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            <span>Color Mode</span>
            <span>Shortcut: D</span>
          </DropdownMenuLabel>
          <div className="grid grid-cols-2 gap-1 px-1.5 pb-1.5">
            <button
              type="button"
              onClick={() => setTheme("light")}
              className={cn(
                "flex cursor-pointer items-center justify-center gap-1.5 rounded-none border px-2 py-1.5 font-mono text-xs transition-colors",
                !isDark
                  ? "border-primary/50 bg-primary/15 font-semibold text-foreground"
                  : "border-border/60 bg-background/60 text-muted-foreground hover:text-foreground"
              )}
            >
              <RiSunLine className="size-3.5 text-amber-500" />
              <span>Light</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme("dark")}
              className={cn(
                "flex cursor-pointer items-center justify-center gap-1.5 rounded-none border px-2 py-1.5 font-mono text-xs transition-colors",
                isDark
                  ? "border-primary/50 bg-primary/15 font-semibold text-foreground"
                  : "border-border/60 bg-background/60 text-muted-foreground hover:text-foreground"
              )}
            >
              <RiMoonLine className="size-3.5 text-primary" />
              <span>Dark</span>
            </button>
          </div>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuLabel className="px-2 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            Interface Themes
          </DropdownMenuLabel>
          {themes.map((t) => {
            const active = t.id === uiTheme
            return (
              <DropdownMenuItem
                key={t.id}
                onClick={() => setUiTheme(t.id)}
                className={cn(
                  "flex cursor-pointer items-center justify-between gap-2.5 rounded-none px-2 py-2",
                  active && "bg-primary/10"
                )}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <ThemeSwatchDots theme={t} isDark={isDark} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate font-heading text-xs font-semibold text-foreground">
                        {t.name}
                      </span>
                      <Badge
                        variant="outline"
                        className="h-4 px-1 py-0 font-mono text-[9px]"
                      >
                        {t.badge}
                      </Badge>
                    </div>
                    <span className="block truncate font-sans text-[11px] text-muted-foreground">
                      {t.tagline}
                    </span>
                  </div>
                </div>
                {active && (
                  <RiCheckLine className="size-4 shrink-0 text-primary" />
                )}
              </DropdownMenuItem>
            )
          })}
        </DropdownMenuGroup>

        <DropdownMenuSeparator />

        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center gap-1.5 px-2 py-1.5 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            <RiFontFamily className="size-3.5 text-primary" />
            <span>Font Style</span>
          </DropdownMenuLabel>
          <div className="grid grid-cols-2 gap-1 px-1.5 pb-1.5">
            {UI_FONTS.map((font) => {
              const active = font.id === uiFont
              return (
                <button
                  key={font.id}
                  type="button"
                  onClick={() => setUiFont(font.id)}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-1 rounded-none border px-2 py-1.5 text-left transition-colors",
                    active
                      ? "border-primary/50 bg-primary/15 font-semibold text-foreground"
                      : "border-border/60 bg-background/60 text-muted-foreground hover:text-foreground"
                  )}
                >
                  <span
                    className="truncate text-[11px]"
                    style={{ fontFamily: font.cssStack }}
                  >
                    {font.name.replace(" Sans", "")}
                  </span>
                  {active && (
                    <RiCheckLine className="size-3 shrink-0 text-primary" />
                  )}
                </button>
              )
            })}
          </div>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export function InterfaceThemeGallery() {
  const { uiTheme, setUiTheme } = useInterfaceTheme()
  const { isDark, colorMode, setTheme } = useMountedAndMode()

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-none border border-border/60 bg-muted/15 px-3.5 py-2.5">
        <div className="space-y-0.5">
          <span className="block font-mono text-xs font-semibold text-foreground">
            Default Color Mode (All Browsers)
          </span>
          <span className="block font-sans text-[11px] text-muted-foreground">
            Applies globally to every browser, sign-in page, and portal automatically.
          </span>
        </div>
        <div className="inline-flex border border-border/70 bg-background p-0.5">
          <button
            type="button"
            onClick={() => setTheme("light")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 px-3 py-1 font-mono text-xs transition-colors",
              colorMode === "light"
                ? "bg-primary font-semibold text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <RiSunLine className="size-3.5" />
            <span>Light</span>
          </button>
          <button
            type="button"
            onClick={() => setTheme("dark")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 px-3 py-1 font-mono text-xs transition-colors",
              colorMode === "dark"
                ? "bg-primary font-semibold text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <RiMoonLine className="size-3.5" />
            <span>Dark</span>
          </button>
          <button
            type="button"
            onClick={() => setTheme("system")}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 px-3 py-1 font-mono text-xs transition-colors",
              colorMode === "system"
                ? "bg-primary font-semibold text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <RiComputerLine className="size-3.5" />
            <span>System</span>
          </button>
        </div>
      </div>

      <div
        role="radiogroup"
        aria-label="Console Interface Themes"
        className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3"
      >
        {UI_THEMES.map((t) => {
          const active = t.id === uiTheme
          const palette = isDark ? t.dark : t.light
          return (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setUiTheme(t.id)}
              className={cn(
                "flex cursor-pointer flex-col justify-between gap-3 rounded-none border p-3 text-left transition-all",
                active
                  ? "border-primary bg-primary/5 ring-2 ring-primary/25"
                  : "border-border/70 bg-card hover:border-border hover:bg-muted/20"
              )}
            >
              {/* Mini Console UI Wireframe */}
              <div
                aria-hidden="true"
                className="grid h-24 w-full grid-cols-12 overflow-hidden rounded-none border"
                style={{
                  backgroundColor: palette.bg,
                  borderColor: palette.border,
                }}
              >
                <div
                  className="col-span-4 flex flex-col justify-between border-r p-2"
                  style={{
                    backgroundColor: palette.sidebar,
                    borderColor: palette.border,
                  }}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="size-2.5 rounded-none"
                      style={{ backgroundColor: palette.primary }}
                    />
                    <span
                      className="h-1.5 w-10 rounded-none opacity-75"
                      style={{ backgroundColor: palette.fg }}
                    />
                  </div>
                  <div className="space-y-1">
                    <span
                      className="block h-2 w-full rounded-none opacity-90"
                      style={{ backgroundColor: palette.primary }}
                    />
                    <span
                      className="block h-1.5 w-4/5 rounded-none opacity-25"
                      style={{ backgroundColor: palette.fg }}
                    />
                    <span
                      className="block h-1.5 w-3/5 rounded-none opacity-20"
                      style={{ backgroundColor: palette.fg }}
                    />
                  </div>
                </div>

                <div className="col-span-8 flex flex-col justify-between p-2">
                  <div
                    className="flex items-center justify-between border-b pb-1"
                    style={{ borderColor: palette.border }}
                  >
                    <span
                      className="h-1.5 w-14 rounded-none opacity-70"
                      style={{ backgroundColor: palette.fg }}
                    />
                    <span
                      className="h-2.5 w-7 rounded-none"
                      style={{ backgroundColor: palette.primary }}
                    />
                  </div>
                  <div
                    className="space-y-1.5 rounded-none border p-1.5"
                    style={{
                      backgroundColor: palette.card,
                      borderColor: palette.border,
                    }}
                  >
                    <span
                      className="block h-1.5 w-16 rounded-none opacity-75"
                      style={{ backgroundColor: palette.fg }}
                    />
                    <span
                      className="block h-1.5 w-full rounded-none opacity-20"
                      style={{ backgroundColor: palette.fg }}
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate font-heading text-sm font-semibold text-foreground">
                      {t.name}
                    </span>
                    <Badge
                      variant={active ? "default" : "secondary"}
                      className="h-4 px-1.5 py-0 font-mono text-[9px]"
                    >
                      {t.badge}
                    </Badge>
                  </div>
                  {active && (
                    <span className="inline-flex size-4 shrink-0 items-center justify-center rounded-none bg-primary text-primary-foreground">
                      <RiCheckLine className="size-3" />
                    </span>
                  )}
                </div>
                <p className="font-sans text-xs text-muted-foreground leading-snug">
                  {t.tagline}
                </p>
                <div className="flex items-center justify-between pt-0.5 font-mono text-[10px] text-muted-foreground">
                  <span>{t.inspiration}</span>
                  <ThemeSwatchDots theme={t} isDark={isDark} />
                </div>
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}
