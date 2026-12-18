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

const BACKGROUND_PRESETS = [
  { name: "Obsidian", hex: "#09090B" },
  { name: "Midnight Slate", hex: "#0F172A" },
  { name: "Deep Indigo", hex: "#13112C" },
  { name: "Forest Night", hex: "#06281E" },
  { name: "Abyssal Teal", hex: "#071E26" },
  { name: "Burgundy Dusk", hex: "#260D1A" },
  { name: "Pure White", hex: "#FFFFFF" },
  { name: "Soft Slate", hex: "#F8FAFC" },
  { name: "Ice Blue", hex: "#EFF6FF" },
  { name: "Mint", hex: "#ECFDF5" },
  { name: "Warm Cream", hex: "#FEFCE8" },
  { name: "Lavender", hex: "#F5F3FF" },
] as const

const GRADIENT_PRESETS = [
  { name: "Midnight Aurora", from: "#0F172A", to: "#1E1B4B" },
  { name: "Deep Ocean", from: "#082F49", to: "#0F172A" },
  { name: "Emerald Night", from: "#064E3B", to: "#0F172A" },
  { name: "Soft Sky", from: "#EFF6FF", to: "#E0E7FF" },
] as const

const CARD_BG_PRESETS = [
  { name: "White", hex: "#FFFFFF" },
  { name: "Porcelain", hex: "#F8FAFC" },
  { name: "Slate 900", hex: "#0F172A" },
  { name: "Zinc 900", hex: "#18181B" },
  { name: "Gray 900", hex: "#111827" },
  { name: "Indigo Ink", hex: "#17153B" },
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

const POSITION_SNAP_POINTS = [
  { label: "Top-Left", x: 0, y: 0 },
  { label: "Top", x: 50, y: 0 },
  { label: "Top-Right", x: 100, y: 0 },
  { label: "Left", x: 0, y: 50 },
  { label: "Center", x: 50, y: 50 },
  { label: "Right", x: 100, y: 50 },
  { label: "Bottom-Left", x: 0, y: 100 },
  { label: "Bottom", x: 50, y: 100 },
  { label: "Bottom-Right", x: 100, y: 100 },
] as const

const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/

function isBrightSwatch(hex: string): boolean {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return (r * 299 + g * 587 + b * 114) / 1000 > 155
}

function HexColorControl({
  label,
  value,
  defaultPickerHex,
  placeholder,
  pickerAriaLabel,
  presets,
  resetLabel = "Clear",
  onChange,
}: {
  label: string
  value: string | null | undefined
  defaultPickerHex: string
  placeholder: string
  pickerAriaLabel: string
  presets?: ReadonlyArray<{ name: string; hex: string }>
  resetLabel?: string
  onChange: (nextHex: string | null) => void
}) {
  const [draft, setDraft] = React.useState<string | null>(null)
  const displayed = draft ?? value ?? ""

  const handleTextChange = (raw: string) => {
    const trimmed = raw.trim()
    if (!trimmed) {
      setDraft(null)
      onChange(null)
    } else if (HEX_COLOR_PATTERN.test(trimmed)) {
      setDraft(null)
      onChange(trimmed.toUpperCase())
    } else {
      setDraft(raw)
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <Label className="font-mono text-[11px] font-medium text-muted-foreground">
          {label}
        </Label>
        {value && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-5 px-1.5 font-mono text-[10px] text-muted-foreground"
            onClick={() => {
              setDraft(null)
              onChange(null)
            }}
          >
            <RiCloseLine className="size-3 mr-0.5" />
            {resetLabel}
          </Button>
        )}
      </div>

      {presets && presets.length > 0 && (
        <div className="grid grid-cols-6 gap-1.5">
          {presets.map((preset) => {
            const active = value?.toUpperCase() === preset.hex.toUpperCase()
            const light = isBrightSwatch(preset.hex)
            return (
              <button
                key={preset.hex}
                type="button"
                title={`${preset.name} (${preset.hex})`}
                aria-label={`${label}: ${preset.name}`}
                aria-pressed={active}
                onClick={() => {
                  setDraft(null)
                  onChange(preset.hex)
                }}
                className={cn(
                  "flex h-7 items-center justify-center rounded-none border transition-transform cursor-pointer hover:scale-105",
                  active
                    ? "border-primary ring-2 ring-ring/40"
                    : "border-border/70"
                )}
                style={{ backgroundColor: preset.hex }}
              >
                {active && (
                  <RiCheckLine
                    className={cn(
                      "size-3.5",
                      light ? "text-slate-900" : "text-white"
                    )}
                  />
                )}
              </button>
            )
          })}
        </div>
      )}

      <div className="flex items-center gap-2">
        <input
          type="color"
          aria-label={pickerAriaLabel}
          value={
            value && HEX_COLOR_PATTERN.test(value) ? value : defaultPickerHex
          }
          onChange={(e) => {
            setDraft(null)
            onChange(e.target.value.toUpperCase())
          }}
          className="h-9 w-11 shrink-0 cursor-pointer rounded-none border border-border/60 bg-transparent p-1"
        />
        <Input
          type="text"
          value={displayed}
          onChange={(e) => handleTextChange(e.target.value)}
          placeholder={placeholder}
          maxLength={7}
          className="font-mono text-xs uppercase"
        />
      </div>

      {displayed.trim() !== "" &&
        !HEX_COLOR_PATTERN.test(displayed.trim()) && (
          <p className="font-mono text-[10px] text-destructive">
            Enter a 6-digit hex color like {defaultPickerHex}.
          </p>
        )}
    </div>
  )
}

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
                "rounded-none border px-2 py-1.5 font-mono text-[11px] transition-colors cursor-pointer",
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
  const cardX =
    typeof style.cardX === "number" && Number.isFinite(style.cardX)
      ? Math.min(100, Math.max(0, Math.round(style.cardX)))
      : 50
  const cardY =
    typeof style.cardY === "number" && Number.isFinite(style.cardY)
      ? Math.min(100, Math.max(0, Math.round(style.cardY)))
      : 50
  const isCentered = cardX === 50 && cardY === 50

  return (
    <div className="space-y-5">
      {/* Accent Color */}
      <HexColorControl
        label="Accent Color"
        value={style.accentColor}
        defaultPickerHex="#5865F2"
        placeholder="Theme default (#5865F2)"
        pickerAriaLabel="Custom accent color picker"
        presets={ACCENT_PRESETS}
        resetLabel="Reset"
        onChange={(accentColor) => onChange({ accentColor })}
      />

      {/* Background Mode, Colors & Gradients */}
      <div className="space-y-3.5 border-t border-border/50 pt-4">
        <OptionSegmentedGroup
          label="Background Mode"
          value={style.backgroundMode}
          options={BACKGROUND_MODES}
          onChange={(backgroundMode) => onChange({ backgroundMode })}
          columns={3}
        />

        <HexColorControl
          label="Page Background Color"
          value={style.backgroundColor}
          defaultPickerHex="#0F172A"
          placeholder="Auto surface (#0F172A)"
          pickerAriaLabel="Custom background color picker"
          presets={BACKGROUND_PRESETS}
          onChange={(backgroundColor) => onChange({ backgroundColor })}
        />

        <div className="space-y-2 rounded-none border border-border/50 bg-muted/20 p-2.5">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              Gradient Blend (Optional)
            </span>
            {(style.backgroundColor || style.backgroundSecondaryColor) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-5 px-1.5 font-mono text-[10px] text-muted-foreground"
                onClick={() =>
                  onChange({
                    backgroundColor: null,
                    backgroundSecondaryColor: null,
                  })
                }
              >
                Reset BG
              </Button>
            )}
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {GRADIENT_PRESETS.map((preset) => {
              const active =
                style.backgroundColor?.toUpperCase() ===
                  preset.from.toUpperCase() &&
                style.backgroundSecondaryColor?.toUpperCase() ===
                  preset.to.toUpperCase()
              return (
                <button
                  key={preset.name}
                  type="button"
                  title={`${preset.name} (${preset.from} -> ${preset.to})`}
                  aria-label={`Gradient preset ${preset.name}`}
                  aria-pressed={active}
                  onClick={() =>
                    onChange({
                      backgroundMode:
                        style.backgroundMode === "solid"
                          ? "gradient"
                          : style.backgroundMode,
                      backgroundColor: preset.from,
                      backgroundSecondaryColor: preset.to,
                    })
                  }
                  className={cn(
                    "flex h-7 items-center justify-center rounded-none border transition-transform cursor-pointer hover:scale-105",
                    active
                      ? "border-primary ring-2 ring-ring/40"
                      : "border-border/70"
                  )}
                  style={{
                    backgroundImage: `linear-gradient(135deg, ${preset.from}, ${preset.to})`,
                  }}
                >
                  {active && (
                    <RiCheckLine
                      className={cn(
                        "size-3.5",
                        isBrightSwatch(preset.from)
                          ? "text-slate-900"
                          : "text-white"
                      )}
                    />
                  )}
                </button>
              )
            })}
          </div>

          <HexColorControl
            label="Gradient End Color"
            value={style.backgroundSecondaryColor}
            defaultPickerHex="#1E1B4B"
            placeholder="Optional 2nd color (#1E1B4B)"
            pickerAriaLabel="Gradient secondary background color picker"
            onChange={(backgroundSecondaryColor) =>
              onChange({
                backgroundSecondaryColor,
                ...(backgroundSecondaryColor && style.backgroundMode === "solid"
                  ? { backgroundMode: "gradient" as const }
                  : {}),
              })
            }
          />
        </div>
      </div>

      {/* Card Surface & Button Controls */}
      <div className="space-y-3 border-t border-border/50 pt-4">
        <HexColorControl
          label="Card Surface Color"
          value={style.cardBackgroundColor}
          defaultPickerHex="#111827"
          placeholder="Auto contrast surface"
          pickerAriaLabel="Card background color picker"
          presets={CARD_BG_PRESETS}
          onChange={(cardBackgroundColor) => onChange({ cardBackgroundColor })}
        />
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

      {/* Card Position */}
      <div className="space-y-3 border-t border-border/50 pt-4">
        <div className="flex items-center justify-between">
          <Label className="font-mono text-xs font-semibold text-foreground">
            Card Position
          </Label>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isCentered}
            className="h-6 px-2 font-mono text-[10px] text-muted-foreground"
            onClick={() => onChange({ cardX: 50, cardY: 50 })}
          >
            Center
          </Button>
        </div>

        <div className="flex items-center gap-3">
          {/* 3x3 Visual Position Snap Grid */}
          <div
            role="group"
            aria-label="Card position snap presets"
            className="grid shrink-0 grid-cols-3 gap-1 rounded-none border border-border/60 bg-background/60 p-1.5"
          >
            {POSITION_SNAP_POINTS.map((point) => {
              const active = cardX === point.x && cardY === point.y
              return (
                <button
                  key={point.label}
                  type="button"
                  title={`${point.label} (${point.x}%, ${point.y}%)`}
                  aria-label={`Snap card to ${point.label}`}
                  aria-pressed={active}
                  onClick={() => onChange({ cardX: point.x, cardY: point.y })}
                  className={cn(
                    "group flex size-6 items-center justify-center rounded-none border transition-colors cursor-pointer",
                    active
                      ? "border-primary bg-primary/15"
                      : "border-border/50 bg-card hover:border-border"
                  )}
                >
                  <span
                    className={cn(
                      "size-2 rounded-full transition-transform",
                      active
                        ? "bg-primary scale-110 ring-2 ring-primary/30"
                        : "bg-muted-foreground/40 group-hover:bg-foreground/70"
                    )}
                  />
                </button>
              )
            })}
          </div>

          {/* X / Y Range Sliders */}
          <div className="flex-1 space-y-2.5 min-w-0">
            <div className="space-y-1">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <label
                  htmlFor="customizer-card-x"
                  className="text-muted-foreground"
                >
                  Horizontal X
                </label>
                <span className="tabular-nums text-foreground font-medium">
                  {cardX}%
                </span>
              </div>
              <input
                id="customizer-card-x"
                type="range"
                min={0}
                max={100}
                step={1}
                value={cardX}
                onChange={(e) => onChange({ cardX: Number(e.target.value) })}
                className="h-1.5 w-full cursor-pointer accent-primary"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between font-mono text-[11px]">
                <label
                  htmlFor="customizer-card-y"
                  className="text-muted-foreground"
                >
                  Vertical Y
                </label>
                <span className="tabular-nums text-foreground font-medium">
                  {cardY}%
                </span>
              </div>
              <input
                id="customizer-card-y"
                type="range"
                min={0}
                max={100}
                step={1}
                value={cardY}
                onChange={(e) => onChange({ cardY: Number(e.target.value) })}
                className="h-1.5 w-full cursor-pointer accent-primary"
              />
            </div>
          </div>
        </div>

        <p className="font-mono text-[10px] text-muted-foreground">
          Drag the card handle on canvas or pick a position.
        </p>
      </div>
    </div>
  )
}
