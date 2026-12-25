export type AppNotificationType =
  | "DEVELOPER_REQUEST_SUBMITTED"
  | "DEVELOPER_REQUEST_APPROVED"
  | "DEVELOPER_REQUEST_REJECTED"
  | "SYSTEM_ALERT"
  | string

export interface AppNotificationItem {
  id: string
  recipientUserId: string
  type: AppNotificationType
  title: string
  message: string
  href: string | null
  metadata: Record<string, unknown> | null
  isRead: boolean
  readAt: string | null
  createdAt: string
}

export interface NotificationsResponse {
  items: AppNotificationItem[]
  unreadCount: number
}
