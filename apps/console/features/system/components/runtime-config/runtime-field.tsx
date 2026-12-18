"use client"

import * as React from "react"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"
import { SecretInputField } from "@/components/secret-field"
import { RiQuestionLine, RiRestartLine } from "@remixicon/react"
import type { RuntimeSettingView } from "../../types/runtime-config.schemas"
import { revealRuntimeSecretAction } from "../../server/runtime-config-actions"
import {
  formatDurationSeconds,
  getShortFieldLabel,
  isSettingDirty,
} from "./runtime-config.helpers"

export interface RuntimeFieldProps {
  item: RuntimeSettingView
  value: string
  onChange: (value: string) => void
  onResetKey: (key: string) => void
  saving?: boolean
  showDurationSuffix?: boolean
  className?: string
}

export function RuntimeFieldHeader({
  item,
  value,
  onResetKey,
  saving,
  labelOverride,
}: {
  item: RuntimeSettingView
  value: string
  onResetKey: (key: string) => void
  saving?: boolean
  labelOverride?: string
}) {
  const dirty = isSettingDirty(item, value)
  const labelText = labelOverride ?? getShortFieldLabel(item)

  return (
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5 min-w-0">
        <Label
          htmlFor={item.key}
          className="font-mono text-xs font-medium text-foreground truncate"
        >
          {labelText}
        </Label>
        {dirty && (
          <span
            title="Unsaved change"
            className="size-1.5 shrink-0 rounded-full bg-amber-500"
          />
        )}
        <Tooltip>
          <TooltipTrigger
            type="button"
            aria-label={`About ${labelText}`}
            className="inline-flex size-4 shrink-0 items-center justify-center rounded-none text-muted-foreground/75 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <RiQuestionLine className="size-3.5" />
          </TooltipTrigger>
          <TooltipContent side="top" className="max-w-xs space-y-1 py-2">
            <div className="space-y-1">
              <p className="font-sans text-xs leading-snug">
                {item.description}
              </p>
              <code className="block font-mono text-[10px] opacity-75">
                {item.key}
              </code>
            </div>
          </TooltipContent>
        </Tooltip>
      </div>

      {item.source === "database" && (
        <div className="flex items-center gap-1 shrink-0">
          <Badge
            variant="outline"
            className="h-4 border-primary/35 bg-primary/8 px-1.5 py-0 font-mono text-[9px] text-primary"
          >
            DB
          </Badge>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={saving}
            title={`Reset ${item.key} to default`}
            aria-label={`Reset ${labelText}`}
            onClick={() => onResetKey(item.key)}
            className="size-5 text-muted-foreground hover:text-foreground"
          >
            <RiRestartLine className="size-3" />
          </Button>
        </div>
      )}
    </div>
  )
}

export function RuntimeField({
  item,
  value,
  onChange,
  onResetKey,
  saving,
  showDurationSuffix = false,
  className,
}: RuntimeFieldProps) {
  const durationLabel =
    showDurationSuffix && item.inputType === "number"
      ? formatDurationSeconds(value)
      : ""

  if (item.inputType === "boolean") {
    return (
      <div
        className={cn(
          "flex items-center justify-between gap-3 rounded-none border border-border/60 bg-muted/15 px-3 py-2.5",
          className
        )}
      >
        <RuntimeFieldHeader
          item={item}
          value={value}
          onResetKey={onResetKey}
          saving={saving}
        />
        <Switch
          id={item.key}
          checked={value === "true"}
          onCheckedChange={(checked) => onChange(checked ? "true" : "false")}
        />
      </div>
    )
  }

  return (
    <div className={cn("space-y-1.5", className)}>
      <RuntimeFieldHeader
        item={item}
        value={value}
        onResetKey={onResetKey}
        saving={saving}
      />

      {item.inputType === "select" && item.options ? (
        <select
          id={item.key}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-9 w-full rounded-none border border-input bg-background px-3 py-1 font-mono text-xs shadow-none focus-visible:outline-hidden focus-visible:ring-1 focus-visible:ring-ring"
        >
          {item.options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      ) : item.isSecret || item.inputType === "password" ? (
        <SecretInputField
          id={item.key}
          value={value}
          onChange={onChange}
          hasStoredSecret={item.hasSecret}
          onRevealStored={() => revealRuntimeSecretAction(item.key)}
          placeholder={
            item.isSecret && item.hasSecret
              ? "•••••••• (unchanged)"
              : item.placeholder || item.defaultValue
          }
        />
      ) : (
        <div className="relative flex items-center">
          <Input
            id={item.key}
            type={item.inputType === "number" ? "number" : "text"}
            value={value}
            placeholder={item.placeholder || item.defaultValue}
            onChange={(e) => onChange(e.target.value)}
            className={cn(
              "font-mono text-xs",
              durationLabel && "pr-16"
            )}
          />
          {durationLabel && (
            <span className="pointer-events-none absolute right-2 rounded-none bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              = {durationLabel}
            </span>
          )}
        </div>
      )}
    </div>
  )
}
