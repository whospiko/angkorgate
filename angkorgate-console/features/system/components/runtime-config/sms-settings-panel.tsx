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
import { Input } from "@/components/ui/input"
import {
  RiLoader4Line,
  RiSendPlaneLine,
  RiSmartphoneLine,
  RiTerminalBoxLine,
  RiWebhookLine,
} from "@remixicon/react"
import type { RuntimeSettingView } from "../../types/runtime-config.schemas"
import { RuntimeField, RuntimeFieldHeader } from "./runtime-field"

const KNOWN_SMS_KEYS = new Set([
  "SMS_PROVIDER",
  "TWILIO_ACCOUNT_SID",
  "TWILIO_AUTH_TOKEN",
  "TWILIO_FROM_NUMBER",
  "SMS_WEBHOOK_URL",
  "SMS_WEBHOOK_SECRET",
])

export interface SmsSettingsPanelProps {
  items: RuntimeSettingView[]
  drafts: Record<string, string>
  onDraftChange: (key: string, value: string) => void
  onResetKey: (key: string) => void
  saving: boolean
  testPhone: string
  onTestPhoneChange: (phone: string) => void
  testingSms: boolean
  onTestSms: (e: React.FormEvent) => void
}

export function SmsSettingsPanel({
  items,
  drafts,
  onDraftChange,
  onResetKey,
  saving,
  testPhone,
  onTestPhoneChange,
  testingSms,
  onTestSms,
}: SmsSettingsPanelProps) {
  const byKey = new Map(items.map((item) => [item.key, item]))
  const providerItem = byKey.get("SMS_PROVIDER")
  const providerVal = (drafts.SMS_PROVIDER ?? providerItem?.value ?? "console") as
    | "console"
    | "twilio"
    | "webhook"

  const twilioSid = byKey.get("TWILIO_ACCOUNT_SID")
  const twilioToken = byKey.get("TWILIO_AUTH_TOKEN")
  const twilioFrom = byKey.get("TWILIO_FROM_NUMBER")
  const webhookUrl = byKey.get("SMS_WEBHOOK_URL")
  const webhookSecret = byKey.get("SMS_WEBHOOK_SECRET")
  const extraItems = items.filter((item) => !KNOWN_SMS_KEYS.has(item.key))

  const providers: Array<{
    id: "console" | "twilio" | "webhook"
    title: string
    subtitle: string
    icon: React.ReactNode
  }> = [
    {
      id: "console",
      title: "Console",
      subtitle: "Stdout dev logs",
      icon: <RiTerminalBoxLine className="size-4" />,
    },
    {
      id: "twilio",
      title: "Twilio",
      subtitle: "Twilio SMS API",
      icon: <RiSmartphoneLine className="size-4" />,
    },
    {
      id: "webhook",
      title: "Webhook",
      subtitle: "Custom HTTP POST",
      icon: <RiWebhookLine className="size-4" />,
    },
  ]

  return (
    <Card className="rounded-none border border-border/80 bg-card shadow-none">
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="font-heading text-base font-semibold">
            SMS Gateway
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
        {/* 3-Card Visual Provider Selector */}
        <div
          role="radiogroup"
          aria-label="SMS Provider"
          className="grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          {providers.map((p) => {
            const active = providerVal === p.id
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onDraftChange("SMS_PROVIDER", p.id)}
                className={cn(
                  "flex items-start gap-2.5 rounded-none border p-3 text-left transition-all cursor-pointer",
                  active
                    ? "border-primary bg-primary/6 ring-1 ring-primary/30"
                    : "border-border/60 bg-background/50 hover:border-border"
                )}
              >
                <div
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-none border",
                    active
                      ? "border-primary/40 bg-primary/15 text-primary"
                      : "border-border/60 bg-muted/40 text-muted-foreground"
                  )}
                >
                  {p.icon}
                </div>
                <div className="min-w-0">
                  <div className="font-mono text-xs font-semibold text-foreground">
                    {p.title}
                  </div>
                  <p className="font-mono text-[10px] text-muted-foreground truncate">
                    {p.subtitle}
                  </p>
                </div>
              </button>
            )
          })}
        </div>

        {/* Provider-Specific Fields */}
        {providerVal === "console" && (
          <div className="rounded-none border border-border/60 bg-muted/25 px-3 py-2.5 font-mono text-xs text-muted-foreground">
            SMS OTP codes log to server stdout &amp; Dev Inbox. Select{" "}
            <span className="text-foreground font-medium">Twilio</span> or{" "}
            <span className="text-foreground font-medium">Webhook</span> for
            live dispatch.
          </div>
        )}

        {providerVal === "twilio" && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {twilioSid && (
              <RuntimeField
                item={twilioSid}
                value={drafts[twilioSid.key] ?? ""}
                onChange={(v) => onDraftChange(twilioSid.key, v)}
                onResetKey={onResetKey}
                saving={saving}
              />
            )}
            {twilioFrom && (
              <RuntimeField
                item={twilioFrom}
                value={drafts[twilioFrom.key] ?? ""}
                onChange={(v) => onDraftChange(twilioFrom.key, v)}
                onResetKey={onResetKey}
                saving={saving}
              />
            )}
            {twilioToken && (
              <RuntimeField
                item={twilioToken}
                value={drafts[twilioToken.key] ?? ""}
                onChange={(v) => onDraftChange(twilioToken.key, v)}
                onResetKey={onResetKey}
                saving={saving}
                className="sm:col-span-2"
              />
            )}
          </div>
        )}

        {providerVal === "webhook" && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {webhookUrl && (
              <RuntimeField
                item={webhookUrl}
                value={drafts[webhookUrl.key] ?? ""}
                onChange={(v) => onDraftChange(webhookUrl.key, v)}
                onResetKey={onResetKey}
                saving={saving}
              />
            )}
            {webhookSecret && (
              <RuntimeField
                item={webhookSecret}
                value={drafts[webhookSecret.key] ?? ""}
                onChange={(v) => onDraftChange(webhookSecret.key, v)}
                onResetKey={onResetKey}
                saving={saving}
              />
            )}
          </div>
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

      {/* Compact Footer Test SMS Bar */}
      <CardFooter className="border-t border-border/50 bg-muted/15 px-6 py-3">
        <form
          onSubmit={onTestSms}
          className="flex w-full flex-col gap-2 sm:flex-row sm:items-center"
        >
          <span className="font-mono text-[11px] text-muted-foreground shrink-0">
            Test SMS
          </span>
          <Input
            type="tel"
            required
            placeholder="+85512345678"
            value={testPhone}
            onChange={(e) => onTestPhoneChange(e.target.value)}
            className="h-8 font-mono text-xs flex-1 bg-background"
          />
          <Button
            type="submit"
            variant="outline"
            size="sm"
            disabled={testingSms}
            className="h-8 font-mono text-xs gap-1.5 shrink-0"
          >
            {testingSms ? (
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
