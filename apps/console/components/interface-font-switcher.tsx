"use client"

import * as React from "react"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useInterfaceFont } from "@/components/theme-provider"
import {
  DEFAULT_UI_FONT,
  DEFAULT_UI_MONO_FONT,
  UI_FONTS,
  UI_MONO_FONTS,
  getUiFontDefinition,
  getUiMonoFontDefinition,
} from "@/lib/ui-fonts"
import {
  RiCheckLine,
  RiCodeSSlashLine,
  RiFontFamily,
  RiRestartLine,
} from "@remixicon/react"

export function InterfaceFontGallery() {
  const { uiFont, setUiFont, uiMonoFont, setUiMonoFont, resetFonts } =
    useInterfaceFont()

  const activeUiFont = getUiFontDefinition(uiFont)
  const activeMonoFont = getUiMonoFontDefinition(uiMonoFont)
  const isCustom =
    uiFont !== DEFAULT_UI_FONT || uiMonoFont !== DEFAULT_UI_MONO_FONT

  return (
    <div className="space-y-6">
      {/* Live Combined Preview */}
      <div className="flex flex-col gap-3 rounded-none border border-border/70 bg-muted/15 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className="rounded-none font-mono text-[10px]"
            >
              LIVE PREVIEW
            </Badge>
            <span className="font-mono text-[11px] text-muted-foreground">
              {activeUiFont.name} · {activeMonoFont.name}
            </span>
          </div>
          <p
            className="text-base font-semibold tracking-tight text-foreground leading-snug sm:text-lg"
            style={{ fontFamily: activeUiFont.cssStack }}
          >
            Identity &amp; Access Gateway — ប្រព័ន្ធគ្រប់គ្រងអត្តសញ្ញាណ
          </p>
          <p
            className="text-xs text-muted-foreground leading-relaxed"
            style={{ fontFamily: activeUiFont.cssStack }}
          >
            Manage directory users, OAuth/OIDC apps, and workspace policies with instant typography switching.{" "}
            <span className="text-foreground">គ្រប់គ្រងអ្នកប្រើប្រាស់ និងសិទ្ធិចូលប្រើប្រាស់។</span>
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <code
              className="inline-flex items-center rounded-none border border-border/70 bg-background px-2 py-0.5 text-[11px] text-primary"
              style={{ fontFamily: activeMonoFont.cssStack }}
            >
              client_id: angkor_web_01 · 0O1lI != =&gt;
            </code>
          </div>
        </div>
        {isCustom && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={resetFonts}
            className="shrink-0 gap-1.5 rounded-none font-mono text-xs"
          >
            <RiRestartLine className="size-3.5" />
            <span>Reset Default</span>
          </Button>
        )}
      </div>

      {/* UI / Sans Font Styles */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <RiFontFamily className="size-4 text-primary" />
          <span className="font-heading text-sm font-semibold text-foreground">
            Interface Font (UI &amp; Headings)
          </span>
          <Badge
            variant="secondary"
            className="rounded-none font-mono text-[10px]"
          >
            {UI_FONTS.length} Fonts
          </Badge>
        </div>

        <div
          role="radiogroup"
          aria-label="Interface Font Styles"
          className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3"
        >
          {UI_FONTS.map((font) => {
            const active = font.id === uiFont
            return (
              <button
                key={font.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setUiFont(font.id)}
                className={cn(
                  "flex cursor-pointer flex-col justify-between gap-3 rounded-none border p-3.5 text-left transition-all",
                  active
                    ? "border-primary bg-primary/5 ring-2 ring-primary/25"
                    : "border-border/70 bg-card hover:border-border hover:bg-muted/20"
                )}
              >
                {/* Live Font Specimen */}
                <div className="flex flex-col gap-1 rounded-none border border-border/60 bg-background/80 px-3 py-2.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <span
                      className="text-xl font-semibold text-foreground leading-snug"
                      style={{ fontFamily: font.cssStack }}
                    >
                      {font.sample}
                    </span>
                    <span
                      className="text-xs text-muted-foreground"
                      style={{ fontFamily: font.cssStack }}
                    >
                      {font.khmerSample}
                    </span>
                  </div>
                  <span
                    className="truncate text-[11px] text-muted-foreground leading-snug"
                    style={{ fontFamily: font.cssStack }}
                  >
                    The quick brown fox · Admin Console
                  </span>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span
                        className="truncate text-sm font-semibold text-foreground"
                        style={{ fontFamily: font.cssStack }}
                      >
                        {font.name}
                      </span>
                      <Badge
                        variant={active ? "default" : "secondary"}
                        className="h-4 px-1.5 py-0 font-mono text-[9px]"
                      >
                        {font.badge}
                      </Badge>
                    </div>
                    {active && (
                      <span className="inline-flex size-4 shrink-0 items-center justify-center rounded-none bg-primary text-primary-foreground">
                        <RiCheckLine className="size-3" />
                      </span>
                    )}
                  </div>
                  <p className="font-sans text-xs text-muted-foreground leading-snug">
                    {font.tagline}
                  </p>
                  <div className="flex items-center justify-between pt-0.5 font-mono text-[10px] text-muted-foreground">
                    <span>{font.inspiration}</span>
                    {font.supportsKhmer ? (
                      <span className="text-primary">KH + EN</span>
                    ) : (
                      <span>EN + KH fallback</span>
                    )}
                  </div>
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Monospace / Code Font Styles */}
      <div className="space-y-3 border-t border-border/60 pt-5">
        <div className="flex items-center gap-2">
          <RiCodeSSlashLine className="size-4 text-primary" />
          <span className="font-heading text-sm font-semibold text-foreground">
            Monospace Font (IDs, Keys &amp; Labels)
          </span>
          <Badge
            variant="secondary"
            className="rounded-none font-mono text-[10px]"
          >
            {UI_MONO_FONTS.length} Fonts
          </Badge>
        </div>

        <div
          role="radiogroup"
          aria-label="Monospace Font Styles"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          {UI_MONO_FONTS.map((mono) => {
            const active = mono.id === uiMonoFont
            return (
              <button
                key={mono.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setUiMonoFont(mono.id)}
                className={cn(
                  "flex cursor-pointer flex-col justify-between gap-2.5 rounded-none border p-3 text-left transition-all",
                  active
                    ? "border-primary bg-primary/5 ring-2 ring-primary/25"
                    : "border-border/70 bg-card hover:border-border hover:bg-muted/20"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span
                      className="truncate text-xs font-semibold text-foreground"
                      style={{ fontFamily: mono.cssStack }}
                    >
                      {mono.name}
                    </span>
                    <Badge
                      variant={active ? "default" : "secondary"}
                      className="h-4 px-1.5 py-0 font-mono text-[9px]"
                    >
                      {mono.badge}
                    </Badge>
                  </div>
                  {active && (
                    <span className="inline-flex size-4 shrink-0 items-center justify-center rounded-none bg-primary text-primary-foreground">
                      <RiCheckLine className="size-3" />
                    </span>
                  )}
                </div>
                <div
                  className="rounded-none border border-border/60 bg-background/80 px-2.5 py-1.5 text-xs text-foreground"
                  style={{ fontFamily: mono.cssStack }}
                >
                  {mono.sample}
                </div>
                <p className="font-sans text-[11px] text-muted-foreground leading-snug">
                  {mono.tagline}
                </p>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
