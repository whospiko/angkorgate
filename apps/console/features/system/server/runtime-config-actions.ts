"use server"

import { apiClient, ApiError } from "@/lib/api-client"
import {
  TestMailSchema,
  TestSmsSchema,
  TestTelegramSchema,
  UpdateRuntimeConfigSchema,
  type PublicAuthMethods,
  type RuntimeSettingView,
} from "../types/runtime-config.schemas"
import type {
  KubernetesEnvironmentHint,
  KubernetesSecretConfigInput,
  KubernetesSecretLinkView,
  KubernetesSecretSafePreview,
} from "../types/branding.types"

export interface KubernetesSecretLinkResponse {
  dataDir: string
  environment: KubernetesEnvironmentHint
  link: KubernetesSecretLinkView
}

function isStepUpRequiredError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.statusCode === 403 &&
    /step-up/i.test(error.message)
  )
}

export async function getPublicAuthMethods(
  appCode?: string | null,
  interactionUid?: string | null
): Promise<PublicAuthMethods> {
  try {
    let resolvedAppCode = appCode?.trim() || null
    let interactionApp: PublicAuthMethods["app"] = null

    if (interactionUid?.trim()) {
      try {
        const ctx = await apiClient.get<{
          clientId?: string | null
          app?: PublicAuthMethods["app"]
        }>(`/oidc/interaction/${encodeURIComponent(interactionUid.trim())}/public`)
        if (ctx?.clientId) resolvedAppCode = ctx.clientId
        if (ctx?.app) interactionApp = ctx.app
      } catch {
        // Interaction may be expired or mocked
      }
    }

    const query = resolvedAppCode
      ? `?app=${encodeURIComponent(resolvedAppCode)}`
      : ""
    const res = await apiClient.get<PublicAuthMethods>(
      `/system/auth-methods${query}`
    )
    if (!res.app && interactionApp) {
      return { ...res, app: interactionApp }
    }
    return res
  } catch {
    return {
      passkeyEnabled: false,
      magicLinkEnabled: false,
      emailOtpEnabled: false,
      smsOtpEnabled: false,
      registrationEnabled: true,
      emailVerificationRequired: true,
      app: null,
    }
  }
}

export async function getKubernetesSecretLinkAction(): Promise<{
  success: boolean
  data?: KubernetesSecretLinkResponse
  message?: string
}> {
  try {
    const data = await apiClient.get<KubernetesSecretLinkResponse>(
      "/system/kubernetes-secret"
    )
    return { success: true, data }
  } catch (error) {
    return {
      success: false,
      message:
        error instanceof ApiError
          ? error.message
          : "Failed to load Kubernetes Secret link status.",
    }
  }
}

export async function testKubernetesSecretLinkAction(
  payload: KubernetesSecretConfigInput
): Promise<{
  success: boolean
  preview?: KubernetesSecretSafePreview
  stepUpRequired?: boolean
  message: string
}> {
  try {
    const preview = await apiClient.post<KubernetesSecretSafePreview>(
      "/system/kubernetes-secret/test",
      payload
    )
    return { success: true, preview, message: preview.message }
  } catch (error) {
    if (isStepUpRequiredError(error)) {
      return {
        success: false,
        stepUpRequired: true,
        message: (error as ApiError).message,
      }
    }
    return {
      success: false,
      message:
        error instanceof ApiError
          ? error.message
          : "Kubernetes Secret test failed.",
    }
  }
}

export async function saveKubernetesSecretLinkAction(
  payload: KubernetesSecretConfigInput
): Promise<{
  success: boolean
  data?: KubernetesSecretLinkResponse
  preview?: KubernetesSecretSafePreview
  stepUpRequired?: boolean
  message: string
}> {
  try {
    const res = await apiClient.put<
      KubernetesSecretLinkResponse & {
        saved: boolean
        preview?: KubernetesSecretSafePreview
      }
    >("/system/kubernetes-secret", payload)
    return {
      success: true,
      data: {
        dataDir: res.dataDir,
        environment: res.environment,
        link: res.link,
      },
      preview: res.preview,
      message: res.preview?.message || "Kubernetes Secret link settings saved.",
    }
  } catch (error) {
    if (isStepUpRequiredError(error)) {
      return {
        success: false,
        stepUpRequired: true,
        message: (error as ApiError).message,
      }
    }
    return {
      success: false,
      message:
        error instanceof ApiError
          ? error.message
          : "Failed to save Kubernetes Secret link.",
    }
  }
}

export async function syncKubernetesSecretLinkAction(): Promise<{
  success: boolean
  data?: KubernetesSecretLinkResponse
  preview?: KubernetesSecretSafePreview
  stepUpRequired?: boolean
  message: string
}> {
  try {
    const res = await apiClient.post<
      KubernetesSecretLinkResponse & {
        synced: boolean
        preview: KubernetesSecretSafePreview
      }
    >("/system/kubernetes-secret/sync", {})
    return {
      success: true,
      data: {
        dataDir: res.dataDir,
        environment: res.environment,
        link: res.link,
      },
      preview: res.preview,
      message: `Synced ${res.preview.mappedTargets.length} key(s) from ${res.preview.secretName}.`,
    }
  } catch (error) {
    if (isStepUpRequiredError(error)) {
      return {
        success: false,
        stepUpRequired: true,
        message: (error as ApiError).message,
      }
    }
    return {
      success: false,
      message:
        error instanceof ApiError
          ? error.message
          : "Failed to sync Kubernetes Secret.",
    }
  }
}

export async function getRuntimeConfigAction(): Promise<{
  success: boolean
  settings?: RuntimeSettingView[]
  message?: string
}> {
  try {
    const settings = await apiClient.get<RuntimeSettingView[]>(
      "/system/runtime-config"
    )
    return { success: true, settings }
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.message
        : "Failed to load runtime environment settings."
    return { success: false, message }
  }
}

export async function updateRuntimeConfigAction(
  settings: Record<string, string | number | boolean | null>
): Promise<{
  success: boolean
  settings?: RuntimeSettingView[]
  stepUpRequired?: boolean
  message?: string
}> {
  const parsed = UpdateRuntimeConfigSchema.safeParse({ settings })
  if (!parsed.success) {
    return { success: false, message: "Invalid settings payload." }
  }

  try {
    const updated = await apiClient.patch<RuntimeSettingView[]>(
      "/system/runtime-config",
      parsed.data
    )
    return {
      success: true,
      settings: updated,
      message: "Environment settings saved and applied live.",
    }
  } catch (error) {
    if (isStepUpRequiredError(error)) {
      return {
        success: false,
        stepUpRequired: true,
        message: (error as ApiError).message,
      }
    }
    const message =
      error instanceof ApiError
        ? error.message
        : "Failed to save runtime environment settings."
    return { success: false, message }
  }
}

export async function testMailConfigAction(to: string): Promise<{
  success: boolean
  message: string
}> {
  const parsed = TestMailSchema.safeParse({ to })
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message || "Invalid email address.",
    }
  }

  try {
    const res = await apiClient.post<{ message: string }>(
      "/system/runtime-config/test-mail",
      parsed.data
    )
    return { success: true, message: res.message }
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.message
        : "Test email dispatch failed. Verify your SMTP settings."
    return { success: false, message }
  }
}

export async function testSmsConfigAction(to: string): Promise<{
  success: boolean
  message: string
}> {
  const parsed = TestSmsSchema.safeParse({ to })
  if (!parsed.success) {
    return {
      success: false,
      message: parsed.error.issues[0]?.message || "Invalid phone number.",
    }
  }

  try {
    const res = await apiClient.post<{ message: string }>(
      "/system/runtime-config/test-sms",
      parsed.data
    )
    return { success: true, message: res.message }
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.message
        : "Test SMS dispatch failed. Verify your SMS gateway settings."
    return { success: false, message }
  }
}

export async function testTelegramConfigAction(
  channel: "login" | "audit"
): Promise<{
  success: boolean
  message: string
}> {
  const parsed = TestTelegramSchema.safeParse({ channel })
  if (!parsed.success) {
    return {
      success: false,
      message: "Invalid Telegram alert channel.",
    }
  }

  try {
    const res = await apiClient.post<{ message: string }>(
      "/system/runtime-config/test-telegram",
      parsed.data
    )
    return { success: true, message: res.message }
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.message
        : "Test Telegram alert failed. Verify your Bot Token and Chat ID."
    return { success: false, message }
  }
}

export async function getMaintenanceModeAction(): Promise<{
  maintenanceMode: boolean
}> {
  try {
    return await apiClient.get<{ maintenanceMode: boolean }>(
      "/system/maintenance"
    )
  } catch {
    return { maintenanceMode: false }
  }
}

export async function toggleMaintenanceModeAction(
  enabled: boolean
): Promise<{
  success: boolean
  maintenanceMode: boolean
  stepUpRequired?: boolean
  message: string
}> {
  try {
    await apiClient.patch<RuntimeSettingView[]>("/system/runtime-config", {
      settings: { MAINTENANCE_MODE: enabled },
    })
    return {
      success: true,
      maintenanceMode: enabled,
      message: enabled
        ? "Maintenance mode enabled. Public registration and OAuth/OIDC flows are paused."
        : "Maintenance mode disabled. All public authentication flows are active.",
    }
  } catch (error) {
    if (isStepUpRequiredError(error)) {
      return {
        success: false,
        maintenanceMode: !enabled,
        stepUpRequired: true,
        message: (error as ApiError).message,
      }
    }
    const message =
      error instanceof ApiError
        ? error.message
        : "Failed to toggle maintenance mode."
    return {
      success: false,
      maintenanceMode: !enabled,
      message,
    }
  }
}

export async function purgeCacheAction(): Promise<{
  success: boolean
  provider?: string
  stepUpRequired?: boolean
  message: string
}> {
  try {
    const res = await apiClient.post<{ purged: boolean; provider: string }>(
      "/system/cache/purge"
    )
    return {
      success: true,
      provider: res.provider,
      message: `Purged ${res.provider} cache successfully.`,
    }
  } catch (error) {
    if (isStepUpRequiredError(error)) {
      return {
        success: false,
        stepUpRequired: true,
        message: (error as ApiError).message,
      }
    }
    const message =
      error instanceof ApiError ? error.message : "Failed to purge cache."
    return {
      success: false,
      message,
    }
  }
}

export async function revealRuntimeSecretAction(key: string): Promise<{
  success: boolean
  value?: string
  stepUpRequired?: boolean
  message?: string
}> {
  try {
    const res = await apiClient.get<{ key: string; value: string }>(
      `/system/runtime-config/${encodeURIComponent(key)}/reveal`
    )
    return { success: true, value: res.value }
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 403) {
      return { success: false, stepUpRequired: true, message: error.message }
    }
    return {
      success: false,
      message: error instanceof Error ? error.message : "Failed to reveal secret.",
    }
  }
}
