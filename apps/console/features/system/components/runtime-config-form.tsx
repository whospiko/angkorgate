"use client"

import * as React from "react"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { TooltipProvider } from "@/components/ui/tooltip"
import {
  RiAlertLine,
  RiCheckDoubleLine,
  RiCloseLine,
  RiFingerprintLine,
  RiKey2Line,
  RiLoader4Line,
  RiMagicLine,
  RiMailSendLine,
  RiSaveLine,
  RiSearchLine,
  RiServerLine,
  RiSmartphoneLine,
  RiTelegramLine,
} from "@remixicon/react"
import type {
  RuntimeSettingCategory,
  RuntimeSettingView,
} from "../types/runtime-config.schemas"
import {
  testMailConfigAction,
  testSmsConfigAction,
  testTelegramConfigAction,
  updateRuntimeConfigAction,
} from "../server/runtime-config-actions"
import { StepUpVerificationDialog } from "@/features/auth/components/step-up-dialog"
import { AuthSettingsPanel } from "./runtime-config/auth-settings-panel"
import { MailSettingsPanel } from "./runtime-config/mail-settings-panel"
import { PasswordlessSettingsPanel } from "./runtime-config/passwordless-settings-panel"
import {
  buildSavePayload,
  filterSettingsByQuery,
  getCategorySummary,
  getDirtyKeys,
  getDirtyKeysByCategory,
} from "./runtime-config/runtime-config.helpers"
import { RuntimeField } from "./runtime-config/runtime-field"
import { SmsSettingsPanel } from "./runtime-config/sms-settings-panel"
import { SystemSettingsPanel } from "./runtime-config/system-settings-panel"
import { TelegramSettingsPanel } from "./runtime-config/telegram-settings-panel"
import { WebauthnSettingsPanel } from "./runtime-config/webauthn-settings-panel"

const CATEGORIES: {
  id: RuntimeSettingCategory
  label: string
}[] = [
  { id: "mail", label: "Email" },
  { id: "sms", label: "SMS" },
  { id: "telegram", label: "Telegram Alerts" },
  { id: "passwordless", label: "Passwordless" },
  { id: "webauthn", label: "Passkeys" },
  { id: "auth", label: "Sessions" },
  { id: "system", label: "System" },
]

function CategoryIcon({
  category,
  active,
}: {
  category: RuntimeSettingCategory
  active?: boolean
}) {
  const cls = cn(
    "size-4 shrink-0",
    active ? "text-primary" : "text-muted-foreground"
  )
  switch (category) {
    case "mail":
      return <RiMailSendLine className={cls} />
    case "sms":
      return <RiSmartphoneLine className={cls} />
    case "telegram":
      return <RiTelegramLine className={cls} />
    case "passwordless":
      return <RiMagicLine className={cls} />
    case "webauthn":
      return <RiFingerprintLine className={cls} />
    case "auth":
      return <RiKey2Line className={cls} />
    case "system":
      return <RiServerLine className={cls} />
  }
}

function buildDraftMap(items: RuntimeSettingView[]): Record<string, string> {
  const map: Record<string, string> = {}
  for (const item of items) {
    map[item.key] = item.value
  }
  return map
}

export function RuntimeConfigForm({
  initialSettings,
}: {
  initialSettings: RuntimeSettingView[]
}) {
  const [settings, setSettings] = React.useState<RuntimeSettingView[]>(
    initialSettings
  )
  const [drafts, setDrafts] = React.useState<Record<string, string>>(() =>
    buildDraftMap(initialSettings)
  )
  const [activeCategory, setActiveCategory] =
    React.useState<RuntimeSettingCategory>("mail")
  const [searchQuery, setSearchQuery] = React.useState("")
  const [saving, setSaving] = React.useState(false)
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error"
    message: string
  } | null>(null)

  const [testEmail, setTestEmail] = React.useState("")
  const [testingMail, setTestingMail] = React.useState(false)
  const [testPhone, setTestPhone] = React.useState("")
  const [testingSms, setTestingSms] = React.useState(false)
  const [testingTelegram, setTestingTelegram] = React.useState<
    "login" | "audit" | null
  >(null)
  const [stepUpOpen, setStepUpOpen] = React.useState(false)
  const [pendingStepUpAction, setPendingStepUpAction] = React.useState<
    { kind: "save" } | { kind: "reset"; key: string } | null
  >(null)

  const dirtyKeys = React.useMemo(
    () => getDirtyKeys(settings, drafts),
    [settings, drafts]
  )
  const dirtyCounts = React.useMemo(
    () => getDirtyKeysByCategory(settings, drafts),
    [settings, drafts]
  )

  const isSearching = searchQuery.trim().length > 0
  const searchResults = React.useMemo(
    () => filterSettingsByQuery(settings, searchQuery),
    [settings, searchQuery]
  )

  const handleDraftChange = React.useCallback((key: string, value: string) => {
    setDrafts((prev) => ({ ...prev, [key]: value }))
    setFeedback(null)
  }, [])

  const handleDiscard = () => {
    setDrafts(buildDraftMap(settings))
    setFeedback(null)
  }

  const handleSaveChanges = async () => {
    const payload = buildSavePayload(settings, drafts)
    if (Object.keys(payload).length === 0) {
      setFeedback({ type: "success", message: "No changes to save." })
      return
    }

    setSaving(true)
    setFeedback(null)
    const res = await updateRuntimeConfigAction(payload)
    setSaving(false)

    if (res.stepUpRequired) {
      setPendingStepUpAction({ kind: "save" })
      setStepUpOpen(true)
      return
    }

    if (!res.success || !res.settings) {
      setFeedback({
        type: "error",
        message: res.message || "Failed to update settings.",
      })
      return
    }

    setSettings(res.settings)
    setDrafts(buildDraftMap(res.settings))
    setFeedback({
      type: "success",
      message: res.message || "Settings applied live.",
    })
  }

  const handleResetKey = async (key: string) => {
    setSaving(true)
    setFeedback(null)
    const res = await updateRuntimeConfigAction({ [key]: null })
    setSaving(false)

    if (res.stepUpRequired) {
      setPendingStepUpAction({ kind: "reset", key })
      setStepUpOpen(true)
      return
    }

    if (!res.success || !res.settings) {
      setFeedback({
        type: "error",
        message: res.message || "Failed to reset setting.",
      })
      return
    }

    setSettings(res.settings)
    setDrafts(buildDraftMap(res.settings))
    setFeedback({
      type: "success",
      message: `${key} reverted to default.`,
    })
  }

  const handleStepUpVerified = () => {
    const action = pendingStepUpAction
    setPendingStepUpAction(null)
    if (!action) return
    if (action.kind === "save") {
      void handleSaveChanges()
    } else {
      void handleResetKey(action.key)
    }
  }

  const handleTestMail = async (e: React.FormEvent) => {
    e.preventDefault()
    setTestingMail(true)
    setFeedback(null)
    const res = await testMailConfigAction(testEmail)
    setTestingMail(false)
    setFeedback({
      type: res.success ? "success" : "error",
      message: res.message,
    })
  }

  const handleTestSms = async (e: React.FormEvent) => {
    e.preventDefault()
    setTestingSms(true)
    setFeedback(null)
    const res = await testSmsConfigAction(testPhone)
    setTestingSms(false)
    setFeedback({
      type: res.success ? "success" : "error",
      message: res.message,
    })
  }

  const handleTestTelegram = async (channel: "login" | "audit") => {
    setTestingTelegram(channel)
    setFeedback(null)
    const res = await testTelegramConfigAction(channel)
    setTestingTelegram(null)
    setFeedback({
      type: res.success ? "success" : "error",
      message: res.message,
    })
  }

  const activeItems = React.useMemo(
    () => settings.filter((s) => s.category === activeCategory),
    [settings, activeCategory]
  )

  return (
    <TooltipProvider>
      <div className="space-y-4 pb-16">
        {/* Top Utility Bar: Search + Global Actions */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <RiSearchLine className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search settings..."
              aria-label="Search settings"
              className="h-9 pl-8 pr-8 font-mono text-xs bg-card"
            />
            {isSearching && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery("")}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <RiCloseLine className="size-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 self-end sm:self-auto">
            {dirtyKeys.length > 0 && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={saving}
                onClick={handleDiscard}
                className="h-9 font-mono text-xs text-muted-foreground"
              >
                Discard
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              disabled={saving || dirtyKeys.length === 0}
              onClick={handleSaveChanges}
              className="h-9 font-mono text-xs gap-1.5"
            >
              {saving ? (
                <RiLoader4Line className="size-3.5 animate-spin" />
              ) : (
                <RiSaveLine className="size-3.5" />
              )}
              <span>Save Changes</span>
              {dirtyKeys.length > 0 && (
                <Badge
                  variant="secondary"
                  className="ml-0.5 h-4 px-1.5 py-0 font-mono text-[10px]"
                >
                  {dirtyKeys.length}
                </Badge>
              )}
            </Button>
          </div>
        </div>

        {/* Feedback Banner */}
        {feedback && (
          <div
            className={
              feedback.type === "success"
                ? "flex items-center gap-2.5 rounded-none border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-xs font-mono text-emerald-700 dark:text-emerald-300"
                : "flex items-center gap-2.5 rounded-none border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs font-mono text-destructive"
            }
          >
            {feedback.type === "success" ? (
              <RiCheckDoubleLine className="size-4 shrink-0" />
            ) : (
              <RiAlertLine className="size-4 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Mobile / Tablet Horizontal Pill Tabs (<lg) */}
        {!isSearching && (
          <div
            role="tablist"
            aria-label="Environment categories"
            className="flex gap-1.5 overflow-x-auto pb-1 lg:hidden"
          >
            {CATEGORIES.map((cat) => {
              const active = activeCategory === cat.id
              const summary = getCategorySummary(cat.id, settings, drafts)
              const hasDirty = dirtyCounts[cat.id] > 0

              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveCategory(cat.id)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1.5 rounded-none border px-3 py-1.5 font-mono text-xs transition-colors cursor-pointer",
                    active
                      ? "border-primary/50 bg-primary/10 text-foreground font-medium"
                      : "border-border/60 bg-card text-muted-foreground hover:text-foreground"
                  )}
                >
                  <CategoryIcon category={cat.id} active={active} />
                  <span>{cat.label}</span>
                  <span className="rounded-none bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                    {summary}
                  </span>
                  {hasDirty && (
                    <span
                      title="Unsaved changes"
                      className="size-1.5 rounded-full bg-amber-500"
                    />
                  )}
                </button>
              )
            })}
          </div>
        )}

        {/* Main Split Layout: Desktop Category Rail + Active Panel */}
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          {/* Desktop Vertical Category Rail (lg+) */}
          {!isSearching && (
            <nav
              aria-label="Environment categories"
              className="hidden lg:flex w-56 xl:w-60 shrink-0 flex-col gap-1"
            >
              {CATEGORIES.map((cat) => {
                const active = activeCategory === cat.id
                const summary = getCategorySummary(cat.id, settings, drafts)
                const hasDirty = dirtyCounts[cat.id] > 0

                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCategory(cat.id)}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-none border px-3 py-2 text-left transition-all cursor-pointer",
                      active
                        ? "border-primary/40 bg-primary/8 text-foreground shadow-none"
                        : "border-transparent bg-transparent text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                    )}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <CategoryIcon category={cat.id} active={active} />
                      <span className="font-mono text-xs font-medium truncate">
                        {cat.label}
                      </span>
                      {hasDirty && (
                        <span
                          title="Unsaved changes"
                          className="size-1.5 shrink-0 rounded-full bg-amber-500"
                        />
                      )}
                    </span>
                    <Badge
                      variant={active ? "outline" : "secondary"}
                      className={cn(
                        "font-mono text-[10px] px-1.5 py-0 h-4 shrink-0",
                        cat.id === "system" &&
                          summary === "Maint." &&
                          "border-amber-500/50 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                      )}
                    >
                      {summary}
                    </Badge>
                  </button>
                )
              })}
            </nav>
          )}

          {/* Active Category Panel or Cross-Category Search Results */}
          <div className="flex-1 min-w-0">
            {isSearching ? (
              <Card className="rounded-none border border-border/80 bg-card shadow-none">
                <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
                  <CardTitle className="font-heading text-base font-semibold">
                    Search Results
                  </CardTitle>
                  <Badge variant="outline" className="font-mono text-[10px]">
                    {searchResults.length} match
                    {searchResults.length === 1 ? "" : "es"}
                  </Badge>
                </CardHeader>
                <CardContent>
                  {searchResults.length === 0 ? (
                    <p className="py-6 text-center font-mono text-xs text-muted-foreground">
                      No settings match &ldquo;{searchQuery.trim()}&rdquo;.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {searchResults.map((item) => (
                        <div
                          key={item.key}
                          className="rounded-none border border-border/60 bg-muted/15 p-3 space-y-2"
                        >
                          <div className="flex items-center justify-between">
                            <Badge
                              variant="secondary"
                              className="font-mono text-[9px] uppercase"
                            >
                              {CATEGORIES.find((c) => c.id === item.category)
                                ?.label ?? item.category}
                            </Badge>
                          </div>
                          <RuntimeField
                            item={item}
                            value={drafts[item.key] ?? ""}
                            onChange={(v) => handleDraftChange(item.key, v)}
                            onResetKey={handleResetKey}
                            saving={saving}
                            showDurationSuffix={item.category === "auth"}
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            ) : (
              <>
                {activeCategory === "mail" && (
                  <MailSettingsPanel
                    items={activeItems}
                    drafts={drafts}
                    onDraftChange={handleDraftChange}
                    onResetKey={handleResetKey}
                    saving={saving}
                    testEmail={testEmail}
                    onTestEmailChange={setTestEmail}
                    testingMail={testingMail}
                    onTestMail={handleTestMail}
                  />
                )}
                {activeCategory === "sms" && (
                  <SmsSettingsPanel
                    items={activeItems}
                    drafts={drafts}
                    onDraftChange={handleDraftChange}
                    onResetKey={handleResetKey}
                    saving={saving}
                    testPhone={testPhone}
                    onTestPhoneChange={setTestPhone}
                    testingSms={testingSms}
                    onTestSms={handleTestSms}
                  />
                )}
                {activeCategory === "telegram" && (
                  <TelegramSettingsPanel
                    items={activeItems}
                    drafts={drafts}
                    onDraftChange={handleDraftChange}
                    onResetKey={handleResetKey}
                    saving={saving}
                    testingChannel={testingTelegram}
                    onTestChannel={handleTestTelegram}
                  />
                )}
                {activeCategory === "passwordless" && (
                  <PasswordlessSettingsPanel
                    items={activeItems}
                    drafts={drafts}
                    onDraftChange={handleDraftChange}
                    onResetKey={handleResetKey}
                    saving={saving}
                  />
                )}
                {activeCategory === "webauthn" && (
                  <WebauthnSettingsPanel
                    items={activeItems}
                    drafts={drafts}
                    onDraftChange={handleDraftChange}
                    onResetKey={handleResetKey}
                    saving={saving}
                  />
                )}
                {activeCategory === "auth" && (
                  <AuthSettingsPanel
                    items={activeItems}
                    drafts={drafts}
                    onDraftChange={handleDraftChange}
                    onResetKey={handleResetKey}
                    saving={saving}
                  />
                )}
                {activeCategory === "system" && (
                  <SystemSettingsPanel
                    items={activeItems}
                    drafts={drafts}
                    onDraftChange={handleDraftChange}
                    onResetKey={handleResetKey}
                    saving={saving}
                  />
                )}
              </>
            )}
          </div>
        </div>

        {/* Sticky Bottom Save Bar */}
        {dirtyKeys.length > 0 && (
          <div className="sticky bottom-4 z-10 flex items-center justify-between gap-3 rounded-none border border-primary/40 bg-card px-4 py-2.5 shadow-none">
            <div className="flex items-center gap-2 font-mono text-xs">
              <span className="size-2 rounded-full bg-amber-500" />
              <span className="font-medium text-foreground">
                {dirtyKeys.length} unsaved change
                {dirtyKeys.length === 1 ? "" : "s"}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={saving}
                onClick={handleDiscard}
                className="h-8 font-mono text-xs"
              >
                Discard
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={saving}
                onClick={handleSaveChanges}
                className="h-8 font-mono text-xs gap-1.5"
              >
                {saving ? (
                  <RiLoader4Line className="size-3.5 animate-spin" />
                ) : (
                  <RiSaveLine className="size-3.5" />
                )}
                <span>Save Changes</span>
              </Button>
            </div>
          </div>
        )}
      </div>
      <StepUpVerificationDialog
        open={stepUpOpen}
        onOpenChange={(open) => {
          setStepUpOpen(open)
          if (!open) setPendingStepUpAction(null)
        }}
        onVerified={handleStepUpVerified}
        title="Verify Identity to Update Runtime Config"
        description="Re-authenticate to apply or reset live environment settings. Sudo verification stays active for 5 minutes."
      />
    </TooltipProvider>
  )
}
