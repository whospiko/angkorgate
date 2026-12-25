import test, { describe } from "node:test"
import assert from "node:assert/strict"
import React from "react"
import ReactDOMServer from "react-dom/server"
import {
  AppRouterContext,
  type AppRouterInstance,
} from "next/dist/shared/lib/app-router-context.shared-runtime"
import { SubmitDeveloperRequestSchema } from "./types/developer-requests.types"
import { AccountDeveloperRequestCard } from "./components/account-developer-request-card"
import { DashboardDeveloperRequestsCard } from "./components/dashboard-developer-requests-card"
import { DeveloperRequestsAdminView } from "./components/developer-requests-admin-view"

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

describe("features/developer-requests", () => {
  const sampleItem = {
    id: "req-1",
    userId: "u-demo2",
    userEmail: "demo2@angkorgate.local",
    userFullName: "demo2",
    userAvatarUrl: null,
    userRoles: ["GUEST"],
    status: "PENDING" as const,
    reason: "Building OIDC login and API keys for clinic-app integration.",
    organizationName: "KrongDevs",
    intendedApp: "clinic-app",
    reviewedByUserId: null,
    reviewedByEmail: null,
    reviewedAt: null,
    reviewNote: null,
    createdAt: "2026-12-25T05:00:00Z",
    updatedAt: "2026-12-25T05:00:00Z",
  }

  test("SubmitDeveloperRequestSchema validates minimum reason length", () => {
    assert.equal(
      SubmitDeveloperRequestSchema.safeParse({ reason: "short" }).success,
      false
    )
    assert.equal(
      SubmitDeveloperRequestSchema.safeParse({
        reason: "Building OIDC integration for clinic-app",
        organizationName: "KrongDevs",
        intendedApp: "clinic-app",
      }).success,
      true
    )
  })

  test("AccountDeveloperRequestCard renders request form, pending state, and approved state", () => {
    const formHtml = renderWithRouter(
      React.createElement(AccountDeveloperRequestCard, {
        initialStatus: {
          isDeveloper: false,
          hasPendingRequest: false,
          latestRequest: null,
          requests: [],
        },
        userRoles: ["GUEST"],
      })
    )
    assert.ok(formHtml.includes("Request Developer Account"))
    assert.ok(formHtml.includes("Your Workspaces"))
    assert.ok(formHtml.includes("Your Applications"))
    assert.ok(formHtml.includes("Starter Workspace Name"))

    const pendingHtml = renderWithRouter(
      React.createElement(AccountDeveloperRequestCard, {
        initialStatus: {
          isDeveloper: false,
          hasPendingRequest: true,
          latestRequest: sampleItem,
          requests: [sampleItem],
        },
        userRoles: ["GUEST"],
      })
    )
    assert.ok(pendingHtml.includes("Developer Request Pending Review"))
    assert.ok(pendingHtml.includes("PENDING"))

    const approvedHtml = renderWithRouter(
      React.createElement(AccountDeveloperRequestCard, {
        initialStatus: {
          isDeveloper: true,
          hasPendingRequest: false,
          latestRequest: null,
          requests: [],
        },
        userRoles: ["DEVELOPER"],
      })
    )
    assert.ok(approvedHtml.includes("Developer Access Active"))
    assert.ok(approvedHtml.includes("Create Workspace"))
    assert.ok(approvedHtml.includes("Create App"))
  })

  test("DashboardDeveloperRequestsCard and AdminView render approval actions cleanly on SSR", () => {
    const dashHtml = renderWithRouter(
      React.createElement(DashboardDeveloperRequestsCard, {
        initialItems: [sampleItem],
      })
    )
    assert.ok(dashHtml.includes("Pending Developer Account Requests"))
    assert.ok(dashHtml.includes("demo2@angkorgate.local"))
    assert.ok(dashHtml.includes("Approve"))
    assert.ok(dashHtml.includes("Reject"))

    const adminHtml = renderWithRouter(
      React.createElement(DeveloperRequestsAdminView, {
        initialItems: [sampleItem],
      })
    )
    assert.ok(adminHtml.includes("Pending Review"))
    assert.ok(adminHtml.includes("KrongDevs"))
    assert.ok(adminHtml.includes("clinic-app"))
  })
})
