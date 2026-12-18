"use client"

import * as React from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  RiInformationLine,
  RiLoader4Line,
  RiRobot2Line,
  RiSendPlaneLine,
  RiShieldCheckLine,
  RiTelegramLine,
} from "@remixicon/react"
import type { RuntimeSettingView } from "../../types/runtime-config.schemas"
import { isSettingDirty } from "./runtime-config.helpers"
import { RuntimeField } from "./runtime-field"

const KNOWN_TELEGRAM_KEYS = new Set([
  "TELEGRAM_LOGIN_BOT_ENABLED",
  "TELEGRAM_LOGIN_BOT_TOKEN",
  "TELEGRAM_LOGIN_CHAT_ID",
  "TELEGRAM_LOGIN_THREAD_ID",
  "TELEGRAM_LOGIN_ALERT_SUCCESS",
  "TELEGRAM_LOGIN_ALERT_FAILURE",
  "TELEGRAM_AUDIT_BOT_ENABLED",
  "TELEGRAM_AUDIT_BOT_TOKEN",
  "TELEGRAM_AUDIT_CHAT_ID",
  "TELEGRAM_AUDIT_THREAD_ID",
  "TELEGRAM_AUDIT_INCLUDE_DELETE",
])

const LOGIN_BOT_KEYS = [
  "TELEGRAM_LOGIN_BOT_ENABLED",
  "TELEGRAM_LOGIN_BOT_TOKEN",
  "TELEGRAM_LOGIN_CHAT_ID",
  "TELEGRAM_LOGIN_THREAD_ID",
  "TELEGRAM_LOGIN_ALERT_SUCCESS",
  "TELEGRAM_LOGIN_ALERT_FAILURE",
] as const

const AUDIT_BOT_KEYS = [
  "TELEGRAM_AUDIT_BOT_ENABLED",
  "TELEGRAM_AUDIT_BOT_TOKEN",
  "TELEGRAM_AUDIT_CHAT_ID",
  "TELEGRAM_AUDIT_THREAD_ID",
  "TELEGRAM_AUDIT_INCLUDE_DELETE",
] as const

export interface TelegramSettingsPanelProps {
  items: RuntimeSettingView[]
  drafts: Record<string, string>
  onDraftChange: (key: string, value: string) => void
  onResetKey: (key: string) => void
  saving: boolean
  testingChannel: "login" | "audit" | null
  onTestChannel: (channel: "login" | "audit") => void
}

function BotChannelCard({
  channel,
  title,
  description,
  icon,
  fieldKeys,
  byKey,
  drafts,
  onDraftChange,
  onResetKey,
  saving,
  testingChannel,
  onTestChannel,
  enabledKey,
  tokenKey,
}: {
  channel: "login" | "audit"
  title: string
  description: string
  icon: React.ReactNode
  fieldKeys: readonly string[]
  byKey: Map<string, RuntimeSettingView>
  drafts: Record<string, string>
  onDraftChange: (key: string, value: string) => void
  onResetKey: (key: string) => void
  saving: boolean
  testingChannel: "login" | "audit" | null
  onTestChannel: (channel: "login" | "audit") => void
  enabledKey: string
  tokenKey: string
}) {
  const fields = fieldKeys
    .map((key) => byKey.get(key))
    .filter((item): item is RuntimeSettingView => Boolean(item))

  const isEnabled = (drafts[enabledKey] ?? byKey.get(enabledKey)?.value) === "true"
  const tokenItem = byKey.get(tokenKey)
  const hasDirty = fields.some((item) => isSettingDirty(item, drafts[item.key]))
  const hasSavedToken = Boolean(tokenItem?.hasSecret)
  const isTestingThis = testingChannel === channel

  return (
    <Card className="rounded-none border border-border/80 bg-card shadow-none">
      <CardHeader className="border-b border-border/60 pb-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-2.5">
            <div className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-none border border-border/80 bg-muted/40 text-primary">
              {icon}
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle className="font-heading text-base font-semibold">
                  {title}
                </CardTitle>
                <Badge
                  variant={isEnabled ? "default" : "secondary"}
                  className="font-mono text-[10px] px-1.5 py-0 h-4"
                >
                  {isEnabled ? "Active" : "Disabled"}
                </Badge>
                {hasSavedToken && (
                  <Badge
                    variant="outline"
                    className="font-mono text-[10px] px-1.5 py-0 h-4 text-muted-foreground"
                  >
                    Token Saved
                  </Badge>
                )}
              </div>
              <CardDescription className="text-xs text-muted-foreground">
                {description}
              </CardDescription>
            </div>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={saving || testingChannel !== null}
            onClick={() => onTestChannel(channel)}
            className="h-8 shrink-0 rounded-none font-mono text-xs gap-1.5"
          >
            {isTestingThis ? (
              <RiLoader4Line className="size-3.5 animate-spin" />
            ) : (
              <RiSendPlaneLine className="size-3.5" />
            )}
            <span>Send Test Alert</span>
          </Button>
        </div>
      </CardHeader>

      <CardContent className="space-y-4 pt-4">
        {hasDirty && (
          <div className="flex items-center gap-2 rounded-none border border-amber-500/40 bg-amber-500/10 px-3 py-2 font-mono text-xs text-amber-700 dark:text-amber-300">
            <RiInformationLine className="size-3.5 shrink-0" />
            <span>
              Unsaved edits detected — click Save Changes before sending a test alert.
            </span>
          </div>
        )}

        <div className="flex flex-col space-y-4">
          {fields.map((item) => (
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
      </CardContent>
    </Card>
  )
}

export function TelegramSettingsPanel({
  items,
  drafts,
  onDraftChange,
  onResetKey,
  saving,
  testingChannel,
  onTestChannel,
}: TelegramSettingsPanelProps) {
  const byKey = new Map(items.map((item) => [item.key, item]))
  const extraItems = items.filter((item) => !KNOWN_TELEGRAM_KEYS.has(item.key))

  return (
    <div className="space-y-5">
      {/* Live-Configurable Dual-Bot Notice */}
      <div className="flex items-start gap-2.5 rounded-none border border-border/80 bg-muted/20 px-3.5 py-3 text-xs text-muted-foreground">
        <RiTelegramLine className="mt-0.5 size-4 shrink-0 text-primary" />
        <p className="leading-relaxed">
          Configure two separate Telegram bots live with zero server restarts. Bot
          tokens are encrypted with AES-256-GCM at rest in PostgreSQL and apply
          immediately after clicking <span className="font-mono font-medium text-foreground">Save Changes</span>.
        </p>
      </div>

      {/* Bot 1: Login & Security Alerts */}
      <BotChannelCard
        channel="login"
        title="Login & Security Alert Bot"
        description="Streams every sign-in attempt (success and failure) across Password, MFA, Passkey, Magic Link, OTP, and OAuth."
        icon={<RiShieldCheckLine className="size-4" />}
        fieldKeys={LOGIN_BOT_KEYS}
        byKey={byKey}
        drafts={drafts}
        onDraftChange={onDraftChange}
        onResetKey={onResetKey}
        saving={saving}
        testingChannel={testingChannel}
        onTestChannel={onTestChannel}
        enabledKey="TELEGRAM_LOGIN_BOT_ENABLED"
        tokenKey="TELEGRAM_LOGIN_BOT_TOKEN"
      />

      {/* Bot 2: System Changes (Create / Update) */}
      <BotChannelCard
        channel="audit"
        title="System Changes Bot (Create / Update)"
        description="Notifies whenever administrators or services create or update users, apps, roles, API keys, OAuth providers, or live settings."
        icon={<RiRobot2Line className="size-4" />}
        fieldKeys={AUDIT_BOT_KEYS}
        byKey={byKey}
        drafts={drafts}
        onDraftChange={onDraftChange}
        onResetKey={onResetKey}
        saving={saving}
        testingChannel={testingChannel}
        onTestChannel={onTestChannel}
        enabledKey="TELEGRAM_AUDIT_BOT_ENABLED"
        tokenKey="TELEGRAM_AUDIT_BOT_TOKEN"
      />

      {extraItems.length > 0 && (
        <Card className="rounded-none border border-border/80 bg-card shadow-none">
          <CardHeader className="border-b border-border/60 pb-3">
            <CardTitle className="font-heading text-sm font-semibold">
              Additional Telegram Settings
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col space-y-4 pt-4">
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
          </CardContent>
        </Card>
      )}

      {/* Setup Hint Footer */}
      <Card className="rounded-none border border-border/80 bg-muted/15 shadow-none">
        <CardFooter className="flex flex-col items-start gap-1.5 py-3 text-xs text-muted-foreground">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-foreground">
            Bot Setup Reference
          </span>
          <p className="leading-relaxed">
            1. Create bots with <span className="font-mono text-foreground">@BotFather</span> (<span className="font-mono">/newbot</span>) and paste each bot token above.{" "}
            2. Add the bot to your Telegram group or DM it once, then copy the numeric Chat ID (supergroups usually start with <span className="font-mono">-100</span>).{" "}
            3. Optional: set a forum <span className="font-mono">Topic Thread ID</span> to route alerts into a specific thread.
          </p>
        </CardFooter>
      </Card>
    </div>
  )
}
