"use client"

import { cn } from "cn"
import { Button } from "@/components/ui/button"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import {
  RiArrowLeftLine,
  RiLoader4Line,
  RiShieldCheckLine,
} from "@remixicon/react"

export interface MfaVerificationFormProps {
  email?: string | null
  backupCodesRemaining?: number
  code: string
  onCodeChange: (value: string) => void
  loading: boolean
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void | Promise<void>
  onCancel: () => void
  surfaceTone?: "default" | "terminal"
  inputSurfaceClass?: string
  buttonVariant?: "default" | "outline"
  submitButtonStyleClass?: string
}

export function MfaVerificationForm({
  email,
  backupCodesRemaining,
  code,
  onCodeChange,
  loading,
  onSubmit,
  onCancel,
  surfaceTone = "default",
  inputSurfaceClass,
  buttonVariant = "default",
  submitButtonStyleClass,
}: MfaVerificationFormProps) {
  return (
    <form onSubmit={onSubmit}>
      <FieldGroup>
        <div className="flex items-start gap-2.5 rounded-none border border-primary/35 bg-primary/10 p-3 font-mono text-xs text-primary">
          <RiShieldCheckLine className="mt-0.5 size-4 shrink-0" />
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider">
              2-Step Verification Required
            </div>
            <p className="text-xs leading-relaxed text-foreground/90">
              Enter the 6-digit code from your authenticator app
              {email ? (
                <>
                  {" "}for{" "}
                  <span className="font-semibold text-foreground">{email}</span>
                </>
              ) : null}
              , or use an emergency backup code.
            </p>
          </div>
        </div>

        <Field>
          <FieldLabel
            htmlFor="mfa-code"
            className="font-mono text-xs uppercase tracking-wide text-foreground/90"
          >
            {surfaceTone === "terminal"
              ? "TOTP // Verification Code"
              : "Authenticator or Backup Code"}
          </FieldLabel>
          <Input
            id="mfa-code"
            name="mfaCode"
            type="text"
            inputMode="text"
            autoComplete="one-time-code"
            placeholder="123456 or ABCD-EFGH"
            value={code}
            onChange={(e) => onCodeChange(e.target.value)}
            disabled={loading}
            autoFocus
            required
            className={cn(
              "text-center font-mono text-lg tracking-[0.2em]",
              inputSurfaceClass
            )}
          />
          {typeof backupCodesRemaining === "number" && (
            <p className="mt-1 font-mono text-[11px] text-muted-foreground">
              {backupCodesRemaining} emergency backup code(s) remaining
            </p>
          )}
        </Field>

        <Field>
          <Button
            type="submit"
            disabled={loading || code.trim().length < 6}
            variant={buttonVariant}
            className={cn("w-full font-mono", submitButtonStyleClass)}
          >
            {loading ? (
              <>
                <RiLoader4Line className="mr-2 size-4 animate-spin" />
                Verifying...
              </>
            ) : (
              "Verify & Sign In"
            )}
          </Button>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="mt-2 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 font-mono text-xs text-muted-foreground hover:text-foreground"
          >
            <RiArrowLeftLine className="size-3.5" />
            <span>Back to sign in</span>
          </button>
        </Field>
      </FieldGroup>
    </form>
  )
}
