"use client"

import * as React from "react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RiCheckLine, RiCloseLine } from "@remixicon/react"
import type {
  LoginBackgroundMode,
  LoginButtonStyle,
  LoginCardBlur,
  LoginCardRadius,
  LoginCardShadow,
  LoginCardWidth,
  LoginTemplateStyleConfig,
} from "../../types/branding.types"

const ACCENT_PRESETS = [
  { name: "Blurple", hex: "#5865F2" },
  { name: "Emerald", hex: "#10B981" },
  { name: "Cyan", hex: "#06B6D4" },
  { name: "Rose", hex: "#F43F5E" },
  { name: "Amber", hex: "#F59E0B" },
  { name: "Violet", hex: "#8B5CF6" },
] as const

const BACKGROUND_MODES: Array<{ value: LoginBackgroundMode; label: string }> = [
  { value: "default", label: "Default" },
  { value: "aurora", label: "Aurora" },
  { value: "grid", label: "Grid" },
  { value: "dots", label: "Dots" },
  { value: "gradient", label: "Gradient" },
  { value: "solid", label: "Solid" },
]

const CARD_RADII: Array<{ value: LoginCardRadius; label: string }> = [
  { value: "sharp", label: "Sharp" },
  { value: "rounded", label: "Rounded" },
  { value: "pill", label: "Pill" },
]

const CARD_SHADOWS: Array<{ value: LoginCardShadow; label: string }> = [
  { value: "flat", label: "Flat" },
  { value: "soft", label: "Soft" },
  { value: "elevated", label: "Elevated" },
  { value: "glow", label: "Glow" },
]

const CARD_WIDTHS: Array<{ value: LoginCardWidth; label: string }> = [
  { value: "compact", label: "Compact" },
  { value: "default", label: "Default" },
  { value: "wide", label: "Wide" },
]

const CARD_BLURS: Array<{ value: LoginCardBlur; label: string }> = [
  { value: "none", label: "None" },
  { value: "subtle", label: "Subtle" },
  { value: "frosted", label: "Frosted" },
]

const BUTTON_STYLES: Array<{ value: LoginButtonStyle; label: string }> = [
  { value: "solid", label: "Solid" },
  { value: "gradient", label: "Gradient" },
  { value: "outline", label: "Outline" },
]

const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/

function OptionSegmentedGroup<T extends string>({
  label,
  value,
  options,
  onChange,
  columns = 3,
}: {
  label: string
  value: T
  options: Array<{ value: T; label: string }>
  onChange: (next: T) => void
  columns?: 2 | 3 | 4
}) {
  return (
    <div className="space-y-1.5">
      <Label className="font-mono text-[11px] text-muted-foreground">
        {label}
      </Label>
      <div
        className={cn(
          "grid gap-1.5",
          columns === 2 && "grid-cols-2",
          columns === 3 && "grid-cols-3",
          columns === 4 && "grid-cols-2 sm:grid-cols-4"
        )}
      >
        {options.map((opt) => {
          const active = opt.value === value
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange(opt.value)}
              className={cn(
                "rounded-md border px-2 py-1.5 font-mono text-[11px] transition-colors cursor-pointer",
                active
                  ? "border-primary bg-primary/12 text-primary font-semibold"
                  : "border-border/60 bg-card text-muted-foreground hover:text-foreground hover:border-border"
              )}
            >
              {opt.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export interface CustomizerStyleTabProps {
  style: Required<LoginTemplateStyleConfig>
  onChange: (patch: Partial<LoginTemplateStyleConfig>) => void
}

export function CustomizerStyleTab({
  style,
  onChange,
}: CustomizerStyleTabProps) {
  const [accentDraft, setAccentDraft] = React.useState<string | null>(null)
  const [bgDraft, setBgDraft] = React.useState<string | null>(null)

  const displayedAccent = accentDraft ?? style.accentColor ?? ""
  const displayedBg = bgDraft ?? style.backgroundColor ?? ""

  const handleAccentInput = (raw: string) => {
    const trimmed = raw.trim()
    if (!trimmed) {
      setAccentDraft(null)
      onChange({ accentColor: null })
    } else if (HEX_COLOR_PATTERN.test(trimmed)) {
      setAccentDraft(null)
      onChange({ accentColor: trimmed.toUpperCase() })
    } else {
      setAccentDraft(raw)
    }
  }

  const handleBgInput = (raw: string) => {
    const trimmed = raw.trim()
    if (!trimmed) {
      setBgDraft(null)
      onChange({ backgroundColor: null })
    } else if (HEX_COLOR_PATTERN.test(trimmed)) {
      setBgDraft(null)
      onChange({ backgroundColor: trimmed.toUpperCase() })
    } else {
      setBgDraft(raw)
    }
  }

  return (
    <div className="space-y-5">
      {/* Accent Color */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label className="font-mono text-xs font-semibold text-foreground">
            Accent Color
          </Label>
          {style.accentColor && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-6 px-1.5 font-mono text-[10px] text-muted-foreground"
              onClick={() => {
                setAccentDraft(null)
                onChange({ accentColor: null })
              }}
            >
              <RiCloseLine className="size-3 mr-0.5" />
              Reset
            </Button>
          )}
        </div>

        <div className="grid grid-cols-6 gap-1.5">
          {ACCENT_PRESETS.map((preset) => {
            const active =
              style.accentColor?.toUpperCase() === preset.hex.toUpperCase()
            return (
              <button
                key={preset.hex}
                type="button"
                title={preset.name}
                aria-label={`Accent color ${preset.name}`}
                onClick={() => {
                  setAccentDraft(null)
                  onChange({ accentColor: preset.hex })
                }}
                className={cn(
                  "flex h-8 items-center justify-center rounded-md border transition-transform cursor-pointer hover:scale-105",
                  active
                    ? "border-foreground ring-2 ring-ring/40"
                    : "border-border/60"
                )}
                style={{ backgroundColor: preset.hex }}
              >
                {active && <RiCheckLine className="size-4 text-white" />}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="color"
            aria-label="Custom accent color picker"
            value={
              style.accentColor && HEX_COLOR_PATTERN.test(style.accentColor)
                ? style.accentColor
                : "#5865F2"
            }
            onChange={(e) => {
              setAccentDraft(null)
              onChange({ accentColor: e.target.value.toUpperCase() })
            }}
            className="h-9 w-11 shrink-0 cursor-pointer rounded-md border border-border/60 bg-transparent p-1"
          />
          <Input
            type="text"
            value={displayedAccent}
            onChange={(e) => handleAccentInput(e.target.value)}
            placeholder="Theme default (#5865F2)"
            maxLength={7}
            className="font-mono text-xs uppercase"
          />
        </div>
        {displayedAccent.trim() !== "" && !HEX_COLOR_PATTERN.test(displayedAccent.trim()) && (
          <p className="font-mono text-[10px] text-destructive">
            Enter a 6-digit hex color like #5865F2.
          </p>
        )}
      </div>

      {/* Background Mode & Color */}
      <div className="space-y-3 border-t border-border/50 pt-4">
        <OptionSegmentedGroup
          label="Background Mode"
          value={style.backgroundMode}
          options={BACKGROUND_MODES}
          onChange={(backgroundMode) => onChange({ backgroundMode })}
          columns={3}
        />

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <Label className="font-mono text-[11px] text-muted-foreground">
              Custom Background Color
            </Label>
            {style.backgroundColor && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-5 px-1.5 font-mono text-[10px] text-muted-foreground"
                onClick={() => {
                  setBgDraft(null)
                  onChange({ backgroundColor: null })
                }}
              >
                Clear
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="color"
              aria-label="Custom background color picker"
              value={
                style.backgroundColor &&
                HEX_COLOR_PATTERN.test(style.backgroundColor)
                  ? style.backgroundColor
                  : "#0F172A"
              }
              onChange={(e) => {
                setBgDraft(null)
                onChange({ backgroundColor: e.target.value.toUpperCase() })
              }}
              className="h-9 w-11 shrink-0 cursor-pointer rounded-md border border-border/60 bg-transparent p-1"
            />
            <Input
              type="text"
              value={displayedBg}
              onChange={(e) => handleBgInput(e.target.value)}
              placeholder="Auto surface (#0F172A)"
              maxLength={7}
              className="font-mono text-xs uppercase"
            />
          </div>
        </div>
      </div>

      {/* Card Surface & Button Controls */}
      <div className="space-y-3 border-t border-border/50 pt-4">
        <OptionSegmentedGroup
          label="Card Radius"
          value={style.cardRadius}
          options={CARD_RADII}
          onChange={(cardRadius) => onChange({ cardRadius })}
          columns={3}
        />
        <OptionSegmentedGroup
          label="Card Shadow"
          value={style.cardShadow}
          options={CARD_SHADOWS}
          onChange={(cardShadow) => onChange({ cardShadow })}
          columns={4}
        />
        <OptionSegmentedGroup
          label="Card Width"
          value={style.cardWidth}
          options={CARD_WIDTHS}
          onChange={(cardWidth) => onChange({ cardWidth })}
          columns={3}
        />
        <OptionSegmentedGroup
          label="Card Backdrop Blur"
          value={style.cardBlur}
          options={CARD_BLURS}
          onChange={(cardBlur) => onChange({ cardBlur })}
          columns={3}
        />
        <OptionSegmentedGroup
          label="Primary Button Style"
          value={style.buttonStyle}
          options={BUTTON_STYLES}
          onChange={(buttonStyle) => onChange({ buttonStyle })}
          columns={3}
        />
      </div>
    </div>
  )
}
