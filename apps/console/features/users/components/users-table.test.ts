import test, { describe } from "node:test"
import assert from "node:assert/strict"
import React from "react"
import ReactDOMServer from "react-dom/server"
import { UsersTable } from "./users-table"
import { UsersDirectoryView } from "./users-directory-view"
import { pickDefaultUserRole, resolveUserRoleOptions } from "../lib/role-options"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { User } from "../types/users.types"

describe("features/users: UsersTable & DropdownMenu rendering", () => {
  const mockUsers: User[] = [
    {
      id: "usr-001",
      email: "admin@angkorgate.local",
      isActive: true,
      isEmailVerified: true,
      roles: ["ADMIN"],
      createdAt: "2026-11-22T00:00:00Z",
      updatedAt: "2026-11-22T00:00:00Z",
    },
    {
      id: "usr-002",
      email: null,
      fullName: "Heng Kakada",
      oauthProviders: ["telegram"],
      isActive: true,
      isEmailVerified: false,
      roles: ["CUSTOMER"],
      createdAt: "2026-11-22T00:00:00Z",
      updatedAt: "2026-11-22T00:00:00Z",
    },
  ]

  test("renders UsersTable without MenuGroupContext errors", () => {
    const html = ReactDOMServer.renderToString(
      React.createElement(UsersTable, { users: mockUsers })
    )
    assert.ok(html.includes("admin@angkorgate.local"))
    assert.ok(html.includes("Heng Kakada"))
    assert.ok(html.includes("telegram"))
    assert.ok(html.includes("Password"))
    assert.ok(html.includes("/auth/avatars/cute/"))
    assert.ok(html.includes("User Actions") === false) // Dropdown content is not open by default
  })

  test("renders DropdownMenuContent with DropdownMenuLabel inside or outside group safely", () => {
    const htmlWithGroup = ReactDOMServer.renderToString(
      React.createElement(
        DropdownMenu,
        { open: true },
        React.createElement(DropdownMenuTrigger, {
          render: React.createElement("button", null, "Trigger"),
        }),
        React.createElement(
          DropdownMenuContent,
          null,
          React.createElement(
            DropdownMenuGroup,
            null,
            React.createElement(DropdownMenuLabel, null, "User Actions"),
            React.createElement(DropdownMenuSeparator, null),
            React.createElement(DropdownMenuItem, null, "Deactivate User")
          )
        )
      )
    )
    assert.ok(htmlWithGroup.length > 0)

    const htmlWithoutGroup = ReactDOMServer.renderToString(
      React.createElement(
        DropdownMenu,
        { open: true },
        React.createElement(DropdownMenuTrigger, {
          render: React.createElement("button", null, "Trigger"),
        }),
        React.createElement(
          DropdownMenuContent,
          null,
          React.createElement(DropdownMenuLabel, null, "Standalone Action Header"),
          React.createElement(DropdownMenuItem, null, "Click Me")
        )
      )
    )
    assert.ok(htmlWithoutGroup.length > 0)
  })

  test("renders app access badges and scoped UsersDirectoryView cleanly", () => {
    const scopedUsers: User[] = [
      ...mockUsers,
      {
        id: "usr-003",
        email: "doctor@clinic.local",
        fullName: "Dr. Sokha",
        isActive: true,
        isEmailVerified: true,
        roles: ["CLINIC_DOCTOR"],
        appCodes: ["clinic-app"],
        createdAt: "2026-11-22T00:00:00Z",
        updatedAt: "2026-11-22T00:00:00Z",
      },
    ]

    const html = ReactDOMServer.renderToString(
      React.createElement(UsersDirectoryView, {
        users: scopedUsers,
        totalUsers: 3,
        initialAppFilter: "clinic-app",
        apps: [
          {
            appCode: "clinic-app",
            name: "AngkorSmile Clinic",
            validRedirectUris: [],
            validPostLogoutRedirectUris: [],
            webOrigins: [],
            standardFlowEnabled: true,
            implicitFlowEnabled: false,
            directAccessGrantsEnabled: false,
            serviceAccountsEnabled: false,
            requirePkce: true,
            isPublicClient: false,
            requireAppAssignment: true,
            oauthEnabled: false,
            enabledProviders: [],
            passwordLoginEnabled: true,
            registrationEnabled: false,
            emailVerificationRequired: false,
            allowedRedirectUrls: [],
          },
        ],
      })
    )

    assert.ok(html.includes("doctor@clinic.local"))
    assert.ok(html.includes("clinic-app"))
    assert.ok(!html.includes("admin@angkorgate.local"))
    assert.ok(html.includes("Assigned Only"))
  })

  test("resolveUserRoleOptions surfaces all live RBAC roles including DEVELOPER, HR, MANAGER, and app roles", () => {
    const options = resolveUserRoleOptions(
      [
        { id: "1", code: "DEVELOPER", name: "Developer", appCode: null, isSystem: true },
        { id: "2", code: "HR", name: "Human Resources", appCode: null, isSystem: true },
        { id: "3", code: "CLINIC_DOCTOR", name: "Clinic Doctor", appCode: "clinic-app", isSystem: false },
        { id: "4", code: "HOTEL_RECEPTION", name: "Hotel Reception", appCode: "hotel-app", isSystem: false },
      ],
      ["clinic-app"]
    )

    assert.deepEqual(
      options.map((o) => o.code),
      ["DEVELOPER", "HR", "CLINIC_DOCTOR"]
    )
    assert.equal(pickDefaultUserRole(options), "DEVELOPER")
  })
})
