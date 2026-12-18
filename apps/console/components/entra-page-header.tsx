import * as React from "react"
import { cn } from "@/lib/utils"

export interface EntraPageHeaderProps {
  title: string
  subtitle?: string
  icon?: React.ReactNode
  badge?: React.ReactNode
  actions?: React.ReactNode
  commandBar?: React.ReactNode
  meta?: Array<{ label: string; value: string; mono?: boolean }>
  className?: string
}

export function EntraPageHeader({
  title,
  subtitle,
  icon,
  badge,
  actions,
  commandBar,
  meta,
  className,
}: EntraPageHeaderProps) {
  return (
    <header
      className={cn(
        "rounded-none border-b border-border pb-4 shadow-none",
        className
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          {icon ? (
            <div className="flex size-9 shrink-0 items-center justify-center rounded-none border border-primary/25 bg-primary/10 text-primary shadow-none [&_svg]:size-4.5">
              {icon}
            </div>
          ) : null}
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-xl font-semibold tracking-tight text-foreground">
                {title}
              </h1>
              {badge ? <div className="flex items-center gap-1.5">{badge}</div> : null}
            </div>
            {subtitle ? (
              <p className="text-xs leading-relaxed text-muted-foreground">
                {subtitle}
              </p>
            ) : null}
          </div>
        </div>

        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {actions}
          </div>
        ) : null}
      </div>

      {meta && meta.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {meta.map((item) => (
            <div
              key={item.label}
              className="inline-flex items-center gap-1.5 rounded-none border border-border bg-muted/40 px-2.5 py-1 text-xs shadow-none"
            >
              <span className="text-muted-foreground">{item.label}:</span>
              <span
                className={cn(
                  "font-medium text-foreground",
                  item.mono && "font-mono"
                )}
              >
                {item.value}
              </span>
            </div>
          ))}
        </div>
      ) : null}

      {commandBar ? (
        <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border/80 pt-2.5">
          {commandBar}
        </div>
      ) : null}
    </header>
  )
}
