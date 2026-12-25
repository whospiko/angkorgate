"use server"

import { apiClient } from "@/lib/api-client"
import type {
  AppNotificationItem,
  NotificationsResponse,
} from "../types/notifications.types"

export async function getNotificationsAction(options?: {
  limit?: number
  unreadOnly?: boolean
}): Promise<NotificationsResponse> {
  try {
    const params = new URLSearchParams()
    if (options?.limit) params.set("limit", String(options.limit))
    if (options?.unreadOnly) params.set("unreadOnly", "true")
    const qs = params.toString()
    const res = await apiClient.get<NotificationsResponse>(
      `/notifications${qs ? `?${qs}` : ""}`
    )
    return {
      items: Array.isArray(res?.items) ? res.items : [],
      unreadCount: typeof res?.unreadCount === "number" ? res.unreadCount : 0,
    }
  } catch {
    return { items: [], unreadCount: 0 }
  }
}

export async function markNotificationReadAction(
  id: string
): Promise<{ success: boolean; data?: AppNotificationItem }> {
  try {
    const data = await apiClient.patch<AppNotificationItem>(
      `/notifications/${encodeURIComponent(id)}/read`,
      {}
    )
    return { success: true, data }
  } catch {
    return { success: false }
  }
}

export async function markAllNotificationsReadAction(): Promise<{
  success: boolean
  updated?: number
}> {
  try {
    const data = await apiClient.post<{ updated: number }>(
      "/notifications/read-all",
      {}
    )
    return { success: true, updated: data?.updated ?? 0 }
  } catch {
    return { success: false }
  }
}
