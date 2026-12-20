import * as React from "react"
import { RiArrowRightSLine } from "@remixicon/react"
import { cn } from "@/lib/utils"

interface AccountSettingGroupProps {
  title: string
  description?: string
  action?: React.ReactNode
  children: React.ReactNode
  className?: string
}

/**
 * Sharp Fluent 2 grouped settings container inspired by Google Account list cards.
 */
export function AccountSettingGroup({
  title,
  description,
  action,
  children,
  className,
}: AccountSettingGroupProps) {
  return (
    <section
      className={cn(
        "rounded-none border border-border bg-card shadow-none",
        className
      )}
    >
      <div className="flex flex-col gap-2 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-0.5">
          <h2 className="font-heading text-base font-semibold tracking-tight text-foreground">
            {title}
          </h2>
          {description ? (
            <p className="text-xs text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      <div className="divide-y divide-border">{children}</div>
    </section>
  )
}

interface AccountSettingRowProps {
  icon?: React.ReactNode
  label: string
  value?: React.ReactNode
  helper?: React.ReactNode
  trailing?: React.ReactNode
  onClick?: () => void
  className?: string
}

/**
 * Single row inside an AccountSettingGroup. Renders as a full-width interactive
 * button when `onClick` is provided, matching Google Account's clickable rows
 * while preserving AngkorGate's sharp 0px Fluent 2 surface styling.
 */
export function AccountSettingRow({
  icon,
  label,
  value,
  helper,
  trailing,
  onClick,
  className,
}: AccountSettingRowProps) {
  const inner = (
    <>
      <div className="flex min-w-0 items-center gap-3 sm:w-56 sm:shrink-0">
        {icon ? (
          <span className="flex size-8 shrink-0 items-center justify-center rounded-none border border-border/70 bg-muted/40 text-muted-foreground [&_svg]:size-4">
            {icon}
          </span>
        ) : null}
        <span className="font-mono text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
      </div>

      <div className="min-w-0 flex-1 space-y-0.5">
        {value !== undefined ? (
          <div className="text-sm font-medium text-foreground break-words">
            {value}
          </div>
        ) : null}
        {helper ? (
          <div className="text-xs text-muted-foreground">{helper}</div>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-2 self-end sm:self-center">
        {trailing}
        {onClick ? (
          <RiArrowRightSLine className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-foreground" />
        ) : null}
      </div>
    </>
  )

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "group flex w-full cursor-pointer flex-col gap-2 px-5 py-4 text-left transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:flex-row sm:items-center sm:gap-4",
          className
        )}
      >
        {inner}
      </button>
    )
  }

  return (
    <div
      className={cn(
        "flex w-full flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:gap-4",
        className
      )}
    >
      {inner}
    </div>
  )
}
