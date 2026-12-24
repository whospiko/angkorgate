"use client"

import * as React from "react"
import Link from "next/link"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import {
  RiCheckLine,
  RiDragMove2Line,
  RiExternalLinkLine,
  RiLayoutMasonryLine,
} from "@remixicon/react"
import {
  LOGIN_TEMPLATE_OPTIONS,
  type LoginCustomizationMap,
  type LoginTemplateId,
} from "../types/branding.types"

export interface LoginTemplateWireframeProps {
  templateId: LoginTemplateId
  active?: boolean
}

export function LoginTemplateWireframe({
  templateId,
  active = false,
}: LoginTemplateWireframeProps) {
  switch (templateId) {
    case "minimal":
      return (
        <div
          aria-hidden="true"
          className="relative flex h-24 w-full items-center justify-center overflow-hidden rounded-none border border-border/60 bg-background bg-[radial-gradient(circle_at_50%_40%,oklch(0.5774_0.2091_273.8504/0.16),transparent_68%)] p-2"
        >
          <div
            className={cn(
              "flex w-24 flex-col gap-1 rounded-none border bg-card p-1.5 shadow-none transition-colors",
              active ? "border-primary/60" : "border-border/80"
            )}
          >
            <div className="flex items-center gap-1">
              <span className="size-2.5 rounded-none bg-primary" />
              <span className="h-1.5 w-10 rounded-none bg-foreground/75" />
            </div>
            <span className="h-2 w-full rounded-none bg-muted" />
            <span className="h-2 w-full rounded-none bg-muted" />
            <span className="mt-0.5 h-2.5 w-full rounded-none bg-primary" />
          </div>
          <span className="absolute bottom-1.5 h-1 w-12 rounded-none bg-muted-foreground/25" />
        </div>
      )

    case "split-editorial":
      return (
        <div
          aria-hidden="true"
          className="grid h-24 w-full grid-cols-2 overflow-hidden rounded-none border border-border/60 bg-card"
        >
          <div className="flex flex-col justify-between border-r border-border/60 bg-primary/12 p-2">
            <div className="flex items-center gap-1">
              <span className="size-2.5 rounded-none bg-primary" />
              <span className="h-1.5 w-8 rounded-none bg-foreground/75" />
            </div>
            <div className="space-y-1">
              <span className="block h-1.5 w-12 rounded-none bg-foreground/70" />
              <span className="block h-1 w-9 rounded-none bg-muted-foreground/45" />
            </div>
            <div className="flex gap-1">
              <span className="h-1.5 w-5 rounded-none bg-primary/40" />
              <span className="h-1.5 w-5 rounded-none bg-primary/25" />
            </div>
          </div>
          <div className="flex flex-col justify-center gap-1 p-2">
            <span className="h-1.5 w-9 rounded-none bg-foreground/70" />
            <span className="h-2 w-full rounded-none bg-muted" />
            <span className="h-2 w-full rounded-none bg-muted" />
            <span className="mt-0.5 h-2.5 w-full rounded-none bg-primary" />
          </div>
        </div>
      )

    case "glass-aurora":
      return (
        <div
          aria-hidden="true"
          className="relative flex h-24 w-full items-center justify-center overflow-hidden rounded-none border border-border/60 bg-gradient-to-br from-primary/25 via-indigo-500/15 to-cyan-500/20 p-2"
        >
          <span className="absolute -left-2 -top-2 size-12 rounded-full bg-primary/35 blur-md" />
          <span className="absolute -bottom-3 -right-2 size-14 rounded-full bg-cyan-400/25 blur-md" />
          <div className="relative flex w-24 flex-col gap-1 rounded-none border border-white/40 bg-background/75 p-1.5 shadow-none dark:border-white/15">
            <div className="flex items-center justify-center gap-1">
              <span className="size-2.5 rounded-none bg-primary shadow-none" />
              <span className="h-1.5 w-9 rounded-none bg-foreground/75" />
            </div>
            <span className="h-2 w-full rounded-none bg-muted/80" />
            <span className="h-2 w-full rounded-none bg-muted/80" />
            <span className="mt-0.5 h-2.5 w-full rounded-none bg-primary/90" />
          </div>
        </div>
      )

    case "enterprise-bento":
      return (
        <div
          aria-hidden="true"
          className="grid h-24 w-full grid-cols-5 gap-1.5 overflow-hidden rounded-none border border-border/60 bg-muted/35 p-1.5"
        >
          <div className="col-span-3 flex flex-col justify-center gap-1 rounded-none border border-border/70 bg-card p-1.5">
            <div className="flex items-center gap-1">
              <span className="size-2 rounded-none bg-primary" />
              <span className="h-1.5 w-8 rounded-none bg-foreground/75" />
            </div>
            <span className="h-2 w-full rounded-none bg-muted" />
            <span className="h-2 w-full rounded-none bg-muted" />
            <span className="h-2.5 w-full rounded-none bg-primary" />
          </div>
          <div className="col-span-2 flex flex-col gap-1.5">
            <div className="flex flex-1 flex-col justify-center gap-1 rounded-none border border-border/70 bg-card p-1.5">
              <div className="flex items-center gap-1">
                <span className="size-1.5 rounded-full bg-emerald-500" />
                <span className="h-1 w-7 rounded-none bg-foreground/65" />
              </div>
              <span className="h-1 w-full rounded-none bg-muted" />
            </div>
            <div className="flex flex-1 flex-col justify-center gap-1 rounded-none border border-primary/35 bg-primary/10 p-1.5">
              <span className="h-1.5 w-6 rounded-none bg-primary/70" />
              <span className="h-1 w-full rounded-none bg-primary/30" />
            </div>
          </div>
        </div>
      )

    case "terminal-cyber":
      return (
        <div
          aria-hidden="true"
          className="relative flex h-24 w-full flex-col items-center justify-center overflow-hidden rounded-none border border-zinc-800 bg-zinc-950 bg-[linear-gradient(to_right,rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.06)_1px,transparent_1px)] bg-[size:10px_10px] p-2 text-zinc-100"
        >
          <span className="absolute left-1.5 top-1 font-mono text-[8px] leading-none text-primary/80">
            +
          </span>
          <span className="absolute right-1.5 top-1 font-mono text-[8px] leading-none text-primary/80">
            +
          </span>
          <span className="absolute bottom-1 left-1.5 font-mono text-[8px] leading-none text-primary/80">
            +
          </span>
          <span className="absolute bottom-1 right-1.5 font-mono text-[8px] leading-none text-primary/80">
            +
          </span>
          <span className="mb-1 font-mono text-[7px] tracking-widest text-zinc-400">
            OIDC // GATE
          </span>
          <div className="flex w-24 flex-col gap-1 rounded-none border border-primary/55 bg-zinc-900/95 p-1.5">
            <span className="h-2 w-full rounded-none border border-zinc-700 bg-zinc-950" />
            <span className="h-2 w-full rounded-none border border-zinc-700 bg-zinc-950" />
            <span className="h-2.5 w-full rounded-none bg-primary" />
          </div>
        </div>
      )
  }
}

export interface LoginTemplatePickerProps {
  value: LoginTemplateId
  onChange: (templateId: LoginTemplateId) => void
  loginCustomization?: LoginCustomizationMap | null
  error?: string
  className?: string
}

function hasTemplateCustomization(
  map: LoginCustomizationMap | null | undefined,
  templateId: LoginTemplateId
): boolean {
  const entry = map?.[templateId]
  if (!entry) return false
  return Boolean(
    (entry.blockOrder && entry.blockOrder.length > 0) ||
      (entry.hiddenBlocks && entry.hiddenBlocks.length > 0) ||
      (entry.showcaseOrder && entry.showcaseOrder.length > 0) ||
      (entry.hiddenShowcaseBlocks && entry.hiddenShowcaseBlocks.length > 0) ||
      entry.splitDirection ||
      (entry.style && Object.keys(entry.style).length > 0) ||
      (entry.copy && Object.keys(entry.copy).length > 0)
  )
}

export function LoginTemplatePicker({
  value,
  onChange,
  loginCustomization,
  error,
  className,
}: LoginTemplatePickerProps) {
  const selectedOption =
    LOGIN_TEMPLATE_OPTIONS.find((item) => item.id === value) ??
    LOGIN_TEMPLATE_OPTIONS[0]

  return (
    <div className={cn("pt-4 border-t border-border/50 space-y-3", className)}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <div className="font-heading text-sm font-semibold flex items-center gap-2 text-foreground">
            <RiLayoutMasonryLine className="size-4 text-primary" />
            <span>Login Page Template</span>
          </div>
          <p className="font-mono text-xs text-muted-foreground">
            Select the visual experience rendered on <code className="text-foreground">/login</code> or open the Drag &amp; Drop studio to customize blocks, styles, and copy.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
          <Badge variant="outline" className="font-mono text-xs">
            Active: {selectedOption.name}
          </Badge>
          <Link
            href={`/settings/content/customizer?template=${value}`}
            className="inline-flex items-center gap-1.5 rounded-none bg-primary px-2.5 py-1 font-mono text-xs font-medium text-primary-foreground shadow-none hover:bg-primary/90 transition-colors"
          >
            <RiDragMove2Line className="size-3.5" />
            <span>Customize Active Template</span>
          </Link>
        </div>
      </div>

      <div
        role="radiogroup"
        aria-label="Login Page Template"
        className="grid grid-cols-1 sm:grid-cols-2 gap-3"
      >
        {LOGIN_TEMPLATE_OPTIONS.map((option) => {
          const isSelected = option.id === value
          const isCustomized = hasTemplateCustomization(loginCustomization, option.id)
          return (
            <div
              key={option.id}
              className={cn(
                "flex flex-col justify-between rounded-none border transition-all overflow-hidden",
                isSelected
                  ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                  : "border-border/60 bg-card hover:border-border hover:bg-muted/20"
              )}
            >
              <button
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => onChange(option.id)}
                className="flex flex-1 flex-col gap-2.5 p-3 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
              >
                <LoginTemplateWireframe
                  templateId={option.id}
                  active={isSelected}
                />

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                      <span className="font-heading text-xs font-semibold text-foreground truncate">
                        {option.name}
                      </span>
                      <Badge
                        variant={isSelected ? "default" : "secondary"}
                        className="font-mono text-[9px] px-1.5 py-0 h-4 shrink-0"
                      >
                        {option.badge}
                      </Badge>
                      {isCustomized && (
                        <Badge
                          variant="outline"
                          className="font-mono text-[9px] px-1.5 py-0 h-4 shrink-0 border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        >
                          Customized
                        </Badge>
                      )}
                    </div>
                    {isSelected && (
                      <span className="inline-flex size-4 shrink-0 items-center justify-center rounded-none bg-primary text-primary-foreground">
                        <RiCheckLine className="size-3" />
                      </span>
                    )}
                  </div>
                  <p className="font-mono text-[11px] leading-relaxed text-muted-foreground">
                    {option.description}
                  </p>
                </div>
              </button>

              <div
                className={cn(
                  "flex flex-wrap items-center justify-between gap-2 border-t px-3 py-2 font-mono text-[11px]",
                  isSelected
                    ? "border-primary/20 bg-primary/5"
                    : "border-border/40 bg-muted/20"
                )}
              >
                <Link
                  href={`/settings/content/customizer?template=${option.id}`}
                  className="inline-flex items-center gap-1 rounded-none border border-border/70 bg-background px-2 py-0.5 text-[11px] font-medium text-foreground hover:border-primary/50 hover:text-primary transition-colors"
                >
                  <RiDragMove2Line className="size-3 text-primary" />
                  <span>Customize (Drag &amp; Drop)</span>
                </Link>
                <a
                  href={`/login?template=${option.id}&preview=1`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-primary hover:underline font-medium"
                >
                  <span>Live Preview</span>
                  <RiExternalLinkLine className="size-3" />
                </a>
              </div>
            </div>
          )
        })}
      </div>

      {error && (
        <p className="font-mono text-xs text-destructive">{error}</p>
      )}
    </div>
  )
}
