"use client"

import * as React from "react"
import { cn } from "cn"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible"
import { Input } from "@/components/ui/input"
import {
  RiArrowDownSLine,
  RiLoader4Line,
  RiMailSendLine,
  RiSendPlaneLine,
  RiTerminalBoxLine,
} from "@remixicon/react"
import type { RuntimeSettingView } from "../../types/runtime-config.schemas"
import { RuntimeField, RuntimeFieldHeader } from "./runtime-field"

const KNOWN_MAIL_KEYS = new Set([
  "MAIL_PROVIDER",
  "MAIL_FROM",
  "MAIL_HOST",
  "MAIL_PORT",
  "MAIL_SECURE",
  "MAIL_USER",
  "MAIL_PASS",
])

export interface MailSettingsPanelProps {
  items: RuntimeSettingView[]
  drafts: Record<string, string>
  onDraftChange: (key: string, value: string) => void
  onResetKey: (key: string) => void
  saving: boolean
  testEmail: string
  onTestEmailChange: (email: string) => void
  testingMail: boolean
  onTestMail: (e: React.FormEvent) => void
}

export function MailSettingsPanel({
  items,
  drafts,
  onDraftChange,
  onResetKey,
  saving,
  testEmail,
  onTestEmailChange,
  testingMail,
  onTestMail,
}: MailSettingsPanelProps) {
  const [smtpOpen, setSmtpOpen] = React.useState(false)
  const byKey = new Map(items.map((item) => [item.key, item]))

  const providerItem = byKey.get("MAIL_PROVIDER")
  const providerVal = (drafts.MAIL_PROVIDER ?? providerItem?.value ?? "console") as
    | "console"
    | "smtp"

  const fromItem = byKey.get("MAIL_FROM")
  const hostItem = byKey.get("MAIL_HOST")
  const portItem = byKey.get("MAIL_PORT")
  const userItem = byKey.get("MAIL_USER")
  const passItem = byKey.get("MAIL_PASS")
  const secureItem = byKey.get("MAIL_SECURE")
  const extraItems = items.filter((item) => !KNOWN_MAIL_KEYS.has(item.key))

  const renderSmtpFields = () => (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-6">
      {hostItem && (
        <RuntimeField
          item={hostItem}
          value={drafts[hostItem.key] ?? ""}
          onChange={(v) => onDraftChange(hostItem.key, v)}
          onResetKey={onResetKey}
          saving={saving}
          className="sm:col-span-4"
        />
      )}
      {portItem && (
        <RuntimeField
          item={portItem}
          value={drafts[portItem.key] ?? ""}
          onChange={(v) => onDraftChange(portItem.key, v)}
          onResetKey={onResetKey}
          saving={saving}
          className="sm:col-span-2"
        />
      )}
      {userItem && (
        <RuntimeField
          item={userItem}
          value={drafts[userItem.key] ?? ""}
          onChange={(v) => onDraftChange(userItem.key, v)}
          onResetKey={onResetKey}
          saving={saving}
          className="sm:col-span-3"
        />
      )}
      {passItem && (
        <RuntimeField
          item={passItem}
          value={drafts[passItem.key] ?? ""}
          onChange={(v) => onDraftChange(passItem.key, v)}
          onResetKey={onResetKey}
          saving={saving}
          className="sm:col-span-3"
        />
      )}
      {secureItem && (
        <RuntimeField
          item={secureItem}
          value={drafts[secureItem.key] ?? ""}
          onChange={(v) => onDraftChange(secureItem.key, v)}
          onResetKey={onResetKey}
          saving={saving}
          className="sm:col-span-6"
        />
      )}
    </div>
  )

  return (
    <Card className="rounded-none border border-border/80 bg-card shadow-none">
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="font-heading text-base font-semibold">
            Email Delivery
          </CardTitle>
          {providerItem && (
            <RuntimeFieldHeader
              item={providerItem}
              value={providerVal}
              onResetKey={onResetKey}
              saving={saving}
              labelOverride="Provider"
            />
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-5">
        {/* 2-Card Visual Provider Selector */}
        <div
          role="radiogroup"
          aria-label="Email Provider"
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          <button
            type="button"
            role="radio"
            aria-checked={providerVal === "console"}
            onClick={() => onDraftChange("MAIL_PROVIDER", "console")}
            className={cn(
              "flex items-start gap-3 rounded-none border p-3.5 text-left transition-all cursor-pointer",
              providerVal === "console"
                ? "border-primary bg-primary/6 ring-1 ring-primary/30"
                : "border-border/60 bg-background/50 hover:border-border"
            )}
          >
            <div
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-none border",
                providerVal === "console"
                  ? "border-primary/40 bg-primary/15 text-primary"
                  : "border-border/60 bg-muted/40 text-muted-foreground"
              )}
            >
              <RiTerminalBoxLine className="size-4" />
            </div>
            <div>
              <div className="font-mono text-xs font-semibold text-foreground">
                Console Log
              </div>
              <p className="font-mono text-[11px] text-muted-foreground mt-0.5">
                Prints links &amp; OTPs to stdout.
              </p>
            </div>
          </button>

          <button
            type="button"
            role="radio"
            aria-checked={providerVal === "smtp"}
            onClick={() => onDraftChange("MAIL_PROVIDER", "smtp")}
            className={cn(
              "flex items-start gap-3 rounded-none border p-3.5 text-left transition-all cursor-pointer",
              providerVal === "smtp"
                ? "border-primary bg-primary/6 ring-1 ring-primary/30"
                : "border-border/60 bg-background/50 hover:border-border"
            )}
          >
            <div
              className={cn(
                "flex size-8 shrink-0 items-center justify-center rounded-none border",
                providerVal === "smtp"
                  ? "border-primary/40 bg-primary/15 text-primary"
                  : "border-border/60 bg-muted/40 text-muted-foreground"
              )}
            >
              <RiMailSendLine className="size-4" />
            </div>
            <div>
              <div className="font-mono text-xs font-semibold text-foreground">
                SMTP Server
              </div>
              <p className="font-mono text-[11px] text-muted-foreground mt-0.5">
                Live delivery via Resend, SES, or SMTP.
              </p>
            </div>
          </button>
        </div>

        {/* Sender Address */}
        {fromItem && (
          <RuntimeField
            item={fromItem}
            value={drafts[fromItem.key] ?? ""}
            onChange={(v) => onDraftChange(fromItem.key, v)}
            onResetKey={onResetKey}
            saving={saving}
          />
        )}

        {/* Mode-Specific Body */}
        {providerVal === "console" ? (
          <div className="space-y-3">
            <div className="rounded-none border border-border/60 bg-muted/25 px-3 py-2.5 font-mono text-xs text-muted-foreground">
              Emails log to server stdout &amp; Dev Inbox. Switch to{" "}
              <span className="text-foreground font-medium">SMTP Server</span>{" "}
              for live delivery.
            </div>

            <Collapsible open={smtpOpen} onOpenChange={setSmtpOpen}>
              <CollapsibleTrigger className="flex items-center gap-1.5 font-mono text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
                <RiArrowDownSLine
                  className={cn(
                    "size-4 transition-transform",
                    smtpOpen && "rotate-180"
                  )}
                />
                <span>Pre-configure SMTP credentials</span>
              </CollapsibleTrigger>
              <CollapsibleContent className="pt-3">
                {renderSmtpFields()}
              </CollapsibleContent>
            </Collapsible>
          </div>
        ) : (
          renderSmtpFields()
        )}

        {extraItems.length > 0 && (
          <div className="grid grid-cols-1 gap-4 border-t border-border/40 pt-4 sm:grid-cols-2">
            {extraItems.map((item) => (
              <RuntimeField
                key={item.key}
                item={item}
                value={drafts[item.key] ?? ""}
                onChange={(v) => onDraftChange(item.key, v)}
                onResetKey={onResetKey}
                saving={saving}
              />
            ))}
          </div>
        )}
      </CardContent>

      {/* Compact Footer Test Email Bar */}
      <CardFooter className="border-t border-border/50 bg-muted/15 px-6 py-3">
        <form
          onSubmit={onTestMail}
          className="flex w-full flex-col gap-2 sm:flex-row sm:items-center"
        >
          <span className="font-mono text-[11px] text-muted-foreground shrink-0">
            Test Email
          </span>
          <Input
            type="email"
            required
            placeholder="you@yourdomain.com"
            value={testEmail}
            onChange={(e) => onTestEmailChange(e.target.value)}
            className="h-8 font-mono text-xs flex-1 bg-background"
          />
          <Button
            type="submit"
            variant="outline"
            size="sm"
            disabled={testingMail}
            className="h-8 font-mono text-xs gap-1.5 shrink-0"
          >
            {testingMail ? (
              <RiLoader4Line className="size-3.5 animate-spin" />
            ) : (
              <RiSendPlaneLine className="size-3.5" />
            )}
            Send Test
          </Button>
        </form>
      </CardFooter>
    </Card>
  )
}
