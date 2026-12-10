"use client"

import { useSyncExternalStore } from "react"
import { cn } from "cn"
import { useTheme } from "next-themes"
import {
  RiCheckLine,
  RiCloseLine,
  RiMoonLine,
  RiPaletteLine,
  RiSunLine,
} from "@remixicon/react"
import {
  LOGIN_TEMPLATES,
  type LoginTemplateId,
} from "../../types/login-templates"

const emptySubscribe = () => () => {}

function useIsMounted() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  )
}

interface LoginTemplatePreviewPillProps {
  activeTemplate: LoginTemplateId
  onSelectTemplate: (templateId: LoginTemplateId) => void
  onDismiss: () => void
}

export function LoginTemplatePreviewPill({
  activeTemplate,
  onSelectTemplate,
  onDismiss,
}: LoginTemplatePreviewPillProps) {
  const { resolvedTheme, setTheme } = useTheme()
  const mounted = useIsMounted()

  return (
    <div
      role="region"
      aria-label="Login template preview switcher"
      className="fixed bottom-4 left-1/2 z-50 flex w-max max-w-[calc(100vw-1.5rem)] -translate-x-1/2 items-center gap-1.5 overflow-x-auto rounded-full border border-border/90 bg-card/90 px-2.5 py-1.5 font-mono text-[11px] shadow-xl backdrop-blur-md"
    >
      <span className="hidden shrink-0 items-center gap-1 pl-1 pr-1 text-muted-foreground sm:inline-flex">
        <RiPaletteLine className="size-3.5 text-primary" />
        <span className="font-semibold text-foreground">Preview</span>
      </span>

      <div className="flex shrink-0 items-center gap-1">
        {LOGIN_TEMPLATES.map((tpl) => {
          const isActive = tpl.id === activeTemplate
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onSelectTemplate(tpl.id)}
              title={tpl.description}
              className={cn(
                "inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 transition-colors",
                isActive
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              {isActive && <RiCheckLine className="size-3" />}
              <span>{tpl.name}</span>
            </button>
          )
        })}
      </div>

      <span className="mx-0.5 h-4 w-px shrink-0 bg-border" />

      <button
        type="button"
        onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        aria-label="Toggle light or dark preview theme"
        title="Toggle light / dark theme"
        className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        {!mounted ? (
          <span aria-hidden="true" className="size-3.5" />
        ) : resolvedTheme === "dark" ? (
          <RiSunLine className="size-3.5" />
        ) : (
          <RiMoonLine className="size-3.5" />
        )}
      </button>

      <button
        type="button"
        onClick={onDismiss}
        aria-label="Hide template preview switcher"
        title="Dismiss preview bar"
        className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <RiCloseLine className="size-3.5" />
      </button>
    </div>
  )
}
