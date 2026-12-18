import { describe, it } from "node:test"
import assert from "node:assert/strict"
import React from "react"
import ReactDOMServer from "react-dom/server"
import type { RuntimeSettingView } from "../../types/runtime-config.schemas"
import { RuntimeConfigForm } from "../runtime-config-form"
import {
  buildSavePayload,
  filterSettingsByQuery,
  formatDurationSeconds,
  getCategorySummary,
  getDirtyKeys,
  getDirtyKeysByCategory,
} from "./runtime-config.helpers"

function makeSetting(
  overrides: Partial<RuntimeSettingView> & { key: string }
): RuntimeSettingView {
  return {
    category: "mail",
    label: overrides.key,
    description: "Setting description",
    inputType: "text",
    isSecret: false,
    hasSecret: false,
    value: "",
    defaultValue: "",
    source: "default",
    ...overrides,
  }
}

describe("runtime-config helpers", () => {
  it("formats TTL seconds into compact human-readable durations", () => {
    assert.equal(formatDurationSeconds("3600"), "1h")
    assert.equal(formatDurationSeconds("1800"), "30m")
    assert.equal(formatDurationSeconds("15552000"), "180d")
    assert.equal(formatDurationSeconds("5400"), "1h 30m")
    assert.equal(formatDurationSeconds("45"), "45s")
    assert.equal(formatDurationSeconds(""), "")
    assert.equal(formatDurationSeconds("0"), "")
    assert.equal(formatDurationSeconds("abc"), "")
  })

  it("tracks dirty keys accurately and skips masked/empty stored secrets", () => {
    const settings: RuntimeSettingView[] = [
      makeSetting({ key: "MAIL_PROVIDER", category: "mail", value: "console" }),
      makeSetting({
        key: "MAIL_PASS",
        category: "mail",
        inputType: "password",
        isSecret: true,
        hasSecret: true,
        value: "",
      }),
      makeSetting({
        key: "JWT_ACCESS_TTL",
        category: "auth",
        inputType: "number",
        value: "3600",
      }),
    ]

    const drafts = {
      MAIL_PROVIDER: "smtp",
      MAIL_PASS: "••••••••",
      JWT_ACCESS_TTL: "3600",
    }

    assert.deepEqual(getDirtyKeys(settings, drafts), ["MAIL_PROVIDER"])
    assert.deepEqual(getDirtyKeysByCategory(settings, drafts), {
      mail: 1,
      sms: 0,
      telegram: 0,
      passwordless: 0,
      webauthn: 0,
      auth: 0,
      system: 0,
    })
    assert.deepEqual(buildSavePayload(settings, drafts), {
      MAIL_PROVIDER: "smtp",
    })
  })

  it("computes concise category summaries from drafts", () => {
    const settings: RuntimeSettingView[] = [
      makeSetting({ key: "MAIL_PROVIDER", category: "mail", value: "console" }),
      makeSetting({ key: "SMS_PROVIDER", category: "sms", value: "twilio" }),
      makeSetting({
        key: "PASSWORDLESS_MAGIC_LINK_ENABLED",
        category: "passwordless",
        inputType: "boolean",
        value: "true",
      }),
      makeSetting({
        key: "PASSWORDLESS_EMAIL_OTP_ENABLED",
        category: "passwordless",
        inputType: "boolean",
        value: "false",
      }),
      makeSetting({
        key: "PASSWORDLESS_SMS_OTP_ENABLED",
        category: "passwordless",
        inputType: "boolean",
        value: "true",
      }),
      makeSetting({
        key: "WEBAUTHN_ENABLED",
        category: "webauthn",
        inputType: "boolean",
        value: "false",
      }),
      makeSetting({
        key: "JWT_ACCESS_TTL",
        category: "auth",
        inputType: "number",
        value: "3600",
      }),
      makeSetting({
        key: "JWT_REFRESH_TTL",
        category: "auth",
        inputType: "number",
        value: "15552000",
      }),
      makeSetting({
        key: "MAINTENANCE_MODE",
        category: "system",
        inputType: "boolean",
        value: "false",
      }),
      makeSetting({
        key: "TELEGRAM_LOGIN_BOT_ENABLED",
        category: "telegram",
        inputType: "boolean",
        value: "true",
      }),
      makeSetting({
        key: "TELEGRAM_AUDIT_BOT_ENABLED",
        category: "telegram",
        inputType: "boolean",
        value: "false",
      }),
    ]

    const drafts = Object.fromEntries(settings.map((s) => [s.key, s.value]))
    drafts.MAIL_PROVIDER = "smtp"

    assert.equal(getCategorySummary("mail", settings, drafts), "SMTP")
    assert.equal(getCategorySummary("sms", settings, drafts), "Twilio")
    assert.equal(getCategorySummary("telegram", settings, drafts), "1/2 on")
    assert.equal(getCategorySummary("passwordless", settings, drafts), "2/3 on")
    assert.equal(getCategorySummary("webauthn", settings, drafts), "Off")
    assert.equal(getCategorySummary("auth", settings, drafts), "1h / 180d")
    assert.equal(getCategorySummary("system", settings, drafts), "Normal")
  })

  it("filters settings across keys, short labels, and descriptions", () => {
    const settings: RuntimeSettingView[] = [
      makeSetting({
        key: "MAIL_HOST",
        category: "mail",
        label: "SMTP Host",
        description: "Hostname of your SMTP server",
      }),
      makeSetting({
        key: "TWILIO_FROM_NUMBER",
        category: "sms",
        label: "Twilio From Number",
        description: "Sender phone number",
      }),
    ]

    assert.equal(filterSettingsByQuery(settings, "smtp").length, 1)
    assert.equal(filterSettingsByQuery(settings, "twilio").length, 1)
    assert.equal(filterSettingsByQuery(settings, "   ").length, 0)
  })

  it("renders RuntimeConfigForm cleanly on SSR without loud Default badges", () => {
    const settings: RuntimeSettingView[] = [
      makeSetting({
        key: "MAIL_PROVIDER",
        category: "mail",
        label: "Mail Provider",
        inputType: "select",
        options: ["console", "smtp"],
        value: "console",
      }),
      makeSetting({
        key: "MAIL_FROM",
        category: "mail",
        label: "From Address",
        value: "no-reply@localhost",
        source: "database",
      }),
      makeSetting({
        key: "SMS_PROVIDER",
        category: "sms",
        label: "SMS Provider",
        inputType: "select",
        options: ["console", "twilio", "webhook"],
        value: "console",
      }),
      makeSetting({
        key: "JWT_ACCESS_TTL",
        category: "auth",
        inputType: "number",
        value: "3600",
      }),
      makeSetting({
        key: "JWT_REFRESH_TTL",
        category: "auth",
        inputType: "number",
        value: "15552000",
      }),
      makeSetting({
        key: "MAINTENANCE_MODE",
        category: "system",
        inputType: "boolean",
        value: "false",
      }),
    ]

    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(RuntimeConfigForm, { initialSettings: settings })
    )

    assert.ok(html.includes("Search settings..."))
    assert.ok(html.includes("Telegram Alerts"))
    assert.ok(html.includes("Console Log"))
    assert.ok(html.includes("SMTP Server"))
    assert.ok(html.includes("1h / 180d"))
    assert.ok(html.includes(">DB<"))
    assert.ok(!html.includes(">Default<"))
  })
})
