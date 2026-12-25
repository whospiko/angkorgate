import test, { describe } from "node:test"
import assert from "node:assert/strict"
import React from "react"
import ReactDOMServer from "react-dom/server"
import {
  AppRouterContext,
  type AppRouterInstance,
} from "next/dist/shared/lib/app-router-context.shared-runtime"
import {
  NotificationBell,
  formatRelativeNotificationTime,
} from "./components/notification-bell"

const mockRouter = {
  back: () => {},
  forward: () => {},
  refresh: () => {},
  push: () => {},
  replace: () => {},
  prefetch: () => {},
} as unknown as AppRouterInstance

function renderWithRouter(node: React.ReactElement): string {
  return ReactDOMServer.renderToString(
    React.createElement(
      AppRouterContext.Provider,
      { value: mockRouter },
      node
    )
  )
}

describe("features/notifications: NotificationBell", () => {
  test("formatRelativeNotificationTime formats recent timestamps cleanly", () => {
    const now = Date.now()
    assert.equal(
      formatRelativeNotificationTime(new Date(now - 10_000).toISOString()),
      "Just now"
    )
    assert.equal(
      formatRelativeNotificationTime(new Date(now - 5 * 60_000).toISOString()),
      "5m ago"
    )
    assert.equal(
      formatRelativeNotificationTime(new Date(now - 3 * 3600_000).toISOString()),
      "3h ago"
    )
    assert.equal(
      formatRelativeNotificationTime(
        new Date(now - 2 * 86400_000).toISOString()
      ),
      "2d ago"
    )
  })

  test("renders unread count badge cleanly on SSR", () => {
    const html = renderWithRouter(
      React.createElement(NotificationBell, {
        initialItems: [
          {
            id: "n-1",
            recipientUserId: "admin-1",
            type: "DEVELOPER_REQUEST_SUBMITTED",
            title: "New Developer Account Request",
            message: "demo2@angkorgate.local requested Developer access.",
            href: "/developer-requests",
            metadata: null,
            isRead: false,
            readAt: null,
            createdAt: new Date().toISOString(),
          },
        ],
        initialUnreadCount: 3,
      })
    )
    assert.ok(html.includes("3"))
    assert.ok(html.includes("Notifications (3 unread)"))
  })

  test("caps unread badge label at 9+", () => {
    const html = renderWithRouter(
      React.createElement(NotificationBell, {
        initialItems: [],
        initialUnreadCount: 15,
      })
    )
    assert.ok(html.includes("9+"))
  })
})
