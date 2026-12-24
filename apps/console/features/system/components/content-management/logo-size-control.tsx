"use client"

import * as React from "react"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RiRestartLine } from "@remixicon/react"

export interface LogoSizeControlProps {
  idPrefix: string
  label: string
  description: string
  value: number | null
  inputValue: string
  min: number
  max: number
  defaultSize: number
  presets: readonly number[]
  errorMessage?: string
  onChangeValue: (next: number | null) => void
  onChangeInput: (raw: string) => void
}

export function LogoSizeControl({
  idPrefix,
  label,
  description,
  value,
  inputValue,
  min,
  max,
  defaultSize,
  presets,
  errorMessage,
  onChangeValue,
  onChangeInput,
}: LogoSizeControlProps) {
  const sliderValue = value ?? defaultSize

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value
    onChangeInput(raw)
    if (raw.trim() === "") {
      onChangeValue(null)
      return
    }
    const parsed = Number(raw)
    if (Number.isInteger(parsed) && parsed >= min && parsed <= max) {
      onChangeValue(parsed)
    }
  }

  const handleInputBlur = () => {
    const trimmed = inputValue.trim()
    if (trimmed === "") {
      onChangeValue(null)
      onChangeInput("")
      return
    }
    const parsed = Number(trimmed)
    if (!Number.isFinite(parsed)) {
      onChangeInput(value !== null ? String(value) : "")
      return
    }
    const clamped = Math.min(max, Math.max(min, Math.round(parsed)))
    onChangeValue(clamped)
    onChangeInput(String(clamped))
  }

  return (
    <div className="space-y-2.5 rounded-none border border-border/60 bg-muted/15 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Label
            htmlFor={`${idPrefix}-input`}
            className="font-mono text-xs font-semibold"
          >
            {label}
          </Label>
          <Badge
            variant="outline"
            className="rounded-none font-mono text-[10px] tabular-nums"
          >
            {value !== null ? `${value}px` : `Auto (${defaultSize}px)`}
          </Badge>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={value === null}
          onClick={() => {
            onChangeValue(null)
            onChangeInput("")
          }}
          className="h-6 rounded-none px-2 font-mono text-[11px] gap-1"
        >
          <RiRestartLine className="size-3" />
          Reset
        </Button>
      </div>

      <div className="flex items-center gap-3">
        <input
          id={`${idPrefix}-slider`}
          type="range"
          aria-label={`${label} slider`}
          min={min}
          max={max}
          step={1}
          value={sliderValue}
          onChange={(e) => {
            const next = Number(e.target.value)
            onChangeValue(next)
            onChangeInput(String(next))
          }}
          className="h-1.5 flex-1 cursor-pointer appearance-none rounded-none border border-border/60 bg-muted accent-primary"
        />
        <div className="flex items-center gap-1 shrink-0">
          <Input
            id={`${idPrefix}-input`}
            type="number"
            aria-label={`${label} in pixels`}
            min={min}
            max={max}
            step={1}
            placeholder={String(defaultSize)}
            value={inputValue}
            onChange={handleInputChange}
            onBlur={handleInputBlur}
            className="h-8 w-20 rounded-none font-mono text-xs tabular-nums"
          />
          <span className="font-mono text-xs text-muted-foreground">px</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-mono text-[10px] text-muted-foreground mr-1">
          Presets:
        </span>
        {presets.map((preset) => {
          const isActive = value === preset
          return (
            <button
              key={preset}
              type="button"
              onClick={() => {
                onChangeValue(preset)
                onChangeInput(String(preset))
              }}
              className={cn(
                "cursor-pointer rounded-none border px-2 py-0.5 font-mono text-[11px] tabular-nums transition-colors",
                isActive
                  ? "border-primary bg-primary/15 text-primary font-semibold"
                  : "border-border/60 bg-background text-muted-foreground hover:border-border hover:text-foreground"
              )}
            >
              {preset}px
            </button>
          )
        })}
      </div>

      <p className="font-mono text-[11px] text-muted-foreground leading-relaxed">
        {description}
      </p>
      {errorMessage && (
        <p className="font-mono text-xs text-destructive">{errorMessage}</p>
      )}
    </div>
  )
}
