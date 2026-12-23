"use client"

import * as React from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  RiAlertLine,
  RiDeleteBinLine,
  RiLoader4Line,
} from "@remixicon/react"

export type ConfirmDeleteResult =
  | void
  | {
      success?: boolean
      message?: string
      error?: string
    }

export interface ConfirmDeleteDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: React.ReactNode
  /** Exact word or identifier the user must type to enable deletion. */
  confirmText: string
  /** Optional description of the expected text (e.g. "account email", "app code"). */
  confirmLabel?: string
  /** Optional bullet list of irreversible consequences displayed in a warning box. */
  consequences?: string[]
  /** Destructive CTA button text (defaults to "Delete"). */
  confirmButtonLabel?: string
  /** Called only when typed verification matches `confirmText`. */
  onConfirm: () => Promise<ConfirmDeleteResult> | ConfirmDeleteResult
  /** Optional extra form controls (e.g. audit reason input) rendered above verification. */
  children?: React.ReactNode
}

/**
 * Pure verification helper: checks exact trimmed match against the required
 * confirmation word/identifier (matching GitHub/AWS/Vercel type-to-confirm semantics).
 */
export function matchesDeleteVerification(
  typedValue: string,
  expectedText: string
): boolean {
  const expected = expectedText.trim()
  if (!expected) return false
  return typedValue.trim() === expected
}

export function ConfirmDeleteDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmText,
  confirmLabel,
  consequences,
  confirmButtonLabel = "Delete",
  onConfirm,
  children,
}: ConfirmDeleteDialogProps) {
  const [typedValue, setTypedValue] = React.useState("")
  const [submitting, setSubmitting] = React.useState(false)
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null)
  const inputId = React.useId()

  const normalizedExpected = confirmText.trim() || "DELETE"
  const isVerified = matchesDeleteVerification(typedValue, normalizedExpected)

  const [prevKey, setPrevKey] = React.useState(() => `${open}:${normalizedExpected}`)
  const currentKey = `${open}:${normalizedExpected}`
  if (currentKey !== prevKey) {
    setPrevKey(currentKey)
    if (!open || typedValue !== "" || errorMsg !== null) {
      setTypedValue("")
      setErrorMsg(null)
      setSubmitting(false)
    }
  }

  const handleOpenChange = (nextOpen: boolean) => {
    if (submitting && !nextOpen) return
    if (!nextOpen) {
      setTypedValue("")
      setErrorMsg(null)
    }
    onOpenChange(nextOpen)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isVerified || submitting) return

    setSubmitting(true)
    setErrorMsg(null)
    try {
      const result = await onConfirm()
      if (result && typeof result === "object" && result.success === false) {
        setErrorMsg(
          result.message || result.error || "Action failed. Please try again."
        )
        return
      }
      onOpenChange(false)
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : "An unexpected error occurred."
      setErrorMsg(msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md rounded-none border-destructive/40">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-heading text-base font-semibold text-destructive">
              <RiAlertLine className="size-5 shrink-0" />
              <span>{title}</span>
            </DialogTitle>
            <DialogDescription className="font-sans text-xs leading-relaxed text-muted-foreground">
              {description}
            </DialogDescription>
          </DialogHeader>

          {consequences && consequences.length > 0 && (
            <div className="rounded-none border border-destructive/30 bg-destructive/5 p-3 dark:bg-destructive/10">
              <ul className="space-y-1 font-mono text-[11px] text-destructive">
                {consequences.map((item) => (
                  <li key={item} className="flex items-start gap-1.5">
                    <span aria-hidden="true">•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {children}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-none border border-destructive/40 bg-destructive/10 px-3 py-2 font-mono text-xs text-destructive"
            >
              {errorMsg}
            </div>
          )}

          <div className="space-y-2 rounded-none border border-border/70 bg-muted/20 p-3">
            <Label
              htmlFor={inputId}
              className="block font-sans text-xs leading-relaxed text-muted-foreground"
            >
              Type{" "}
              <code className="select-all rounded-none border border-border bg-background px-1.5 py-0.5 font-mono text-[11px] font-semibold text-foreground">
                {normalizedExpected}
              </code>{" "}
              {confirmLabel ? `(${confirmLabel}) ` : ""}to confirm:
            </Label>
            <Input
              id={inputId}
              type="text"
              autoComplete="off"
              autoFocus
              spellCheck={false}
              disabled={submitting}
              placeholder={normalizedExpected}
              value={typedValue}
              onChange={(e) => {
                setTypedValue(e.target.value)
                if (errorMsg) setErrorMsg(null)
              }}
              aria-invalid={Boolean(typedValue && !isVerified)}
              className="h-9 font-mono text-xs"
            />
          </div>

          <DialogFooter className="gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => handleOpenChange(false)}
              className="font-mono text-xs"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="destructive"
              disabled={!isVerified || submitting}
              className="gap-1.5 font-mono text-xs"
            >
              {submitting ? (
                <RiLoader4Line className="size-3.5 animate-spin" />
              ) : (
                <RiDeleteBinLine className="size-3.5" />
              )}
              <span>{submitting ? "Processing..." : confirmButtonLabel}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
