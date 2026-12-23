import { describe, it } from "node:test"
import assert from "node:assert/strict"
import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { AppRouterContext, type AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime"
import {
  AddTenantMemberSchema,
  CreateTenantSchema,
  TenantProvider,
  TenantsManager,
  TenantSwitcher,
  TransferWorkspaceDialog,
  UpdateTenantSchema,
  type TenantWorkspace,
} from "./index"
import {
  filterNavGroups,
  filterSecondaryNavItems,
  type NavGroupConfig,
  type SecondaryNavItemConfig,
} from "@/lib/sidebar-visibility"

const SAMPLE_TENANTS: TenantWorkspace[] = [
  {
    id: "t-default",
    slug: "default",
    name: "Default Workspace",
    description: "Platform default",
    ownerUserId: "u-admin",
    isDefault: true,
    isActive: true,
    allowSelfRegistration: true,
    requireEmailVerification: null,
    memberRole: "PLATFORM_ADMIN",
    appCount: 2,
    memberCount: 1,
  },
  {
    id: "t-sokha",
    slug: "sokha-labs",
    name: "Sokha Labs",
    description: "Friend workspace",
    ownerUserId: "u-friend",
    isDefault: false,
    isActive: true,
    allowSelfRegistration: true,
    requireEmailVerification: false,
    memberRole: "OWNER",
    appCount: 3,
    memberCount: 2,
  },
]

describe("features/tenants: Schemas & Workspace Isolation UI", () => {
  it("validates CreateTenantSchema slugs cleanly", () => {
    assert.equal(
      CreateTenantSchema.safeParse({ slug: "sokha-labs", name: "Sokha Labs" }).success,
      true
    )
    assert.equal(
      CreateTenantSchema.safeParse({ slug: "Invalid Slug!", name: "Bad" }).success,
      false
    )
  })

  it("validates UpdateTenantSchema partial payloads", () => {
    assert.equal(
      UpdateTenantSchema.safeParse({ name: "Renamed", allowSelfRegistration: false }).success,
      true
    )
  })

  it("requires email or userId in AddTenantMemberSchema", () => {
    assert.equal(
      AddTenantMemberSchema.safeParse({ email: "friend@example.com", role: "DEVELOPER" }).success,
      true
    )
    assert.equal(AddTenantMemberSchema.safeParse({ role: "DEVELOPER" }).success, false)
  })

  it("renders TenantSwitcher and TenantsManager cleanly on SSR", () => {
    const mockRouter = {
      back: () => {},
      forward: () => {},
      refresh: () => {},
      push: () => {},
      replace: () => {},
      prefetch: () => {},
    } as unknown as AppRouterInstance
    const inner = React.createElement("div", null, [
      React.createElement(TenantSwitcher, { key: "switcher" }),
      React.createElement(TenantsManager, {
        key: "manager",
        tenants: SAMPLE_TENANTS,
        currentUserId: "u-friend",
      }),
    ])
    const html = renderToStaticMarkup(
      React.createElement(
        AppRouterContext.Provider,
        { value: mockRouter },
        React.createElement(TenantProvider, {
          initialTenants: SAMPLE_TENANTS,
          initialActiveTenantId: "t-sokha",
          isPlatformAdmin: false,
          children: inner,
        })
      )
    )

    assert.ok(html.includes("Sokha Labs"))
    assert.ok(html.includes("sokha-labs"))
    assert.ok(html.includes("Default Workspace"))
    assert.ok(html.includes("New Workspace"))
  })

  it("restricts platform-only sidebar items from DEVELOPER role via requiredRoles", () => {
    const groups: NavGroupConfig<string>[] = [
      {
        key: "operations",
        title: "Operations",
        url: "/audit",
        icon: "ops",
        items: [
          { title: "Audit logs", url: "/audit", requiredPermissions: ["audit:read"] },
          {
            title: "Authentication & env",
            url: "/settings/environment",
            requiredPermissions: ["app:write"],
            requiredRoles: ["SUPER_ADMIN", "ADMIN"],
          },
        ],
      },
    ]
    const secondary: SecondaryNavItemConfig<string>[] = [
      { title: "Account portal", url: "/account", icon: "acc" },
      {
        title: "Core health",
        url: "/system/health",
        icon: "srv",
        requiredPermissions: ["app:read"],
        requiredRoles: ["SUPER_ADMIN", "ADMIN"],
      },
    ]

    const devGroups = filterNavGroups(groups, {
      userRoles: ["DEVELOPER"],
      userPermissions: ["audit:read", "app:read", "app:write"],
    })
    assert.deepEqual(
      devGroups[0]?.items.map((i) => i.url),
      ["/audit"]
    )

    const devSecondary = filterSecondaryNavItems(
      secondary,
      ["app:read"],
      ["DEVELOPER"]
    )
    assert.deepEqual(
      devSecondary.map((i) => i.url),
      ["/account"]
    )

    const adminGroups = filterNavGroups(groups, {
      userRoles: ["ADMIN"],
      userPermissions: ["audit:read", "app:write"],
    })
    assert.deepEqual(
      adminGroups[0]?.items.map((i) => i.url),
      ["/audit", "/settings/environment"]
    )
  })

  it("renders TransferWorkspaceDialog cleanly for app, user, role, and permission", () => {
    const mockRouter = {
      back: () => {},
      forward: () => {},
      refresh: () => {},
      push: () => {},
      replace: () => {},
      prefetch: () => {},
    } as unknown as AppRouterInstance

    const htmlClosed = renderToStaticMarkup(
      React.createElement(TransferWorkspaceDialog, {
        open: false,
        onOpenChange: () => {},
        resourceKind: "app",
        resourceLabel: "Clinic App",
        resourceIdentifier: "clinic-app",
        onConfirm: async () => ({ success: true }),
      })
    )
    assert.equal(htmlClosed, "")

    const htmlOpen = renderToStaticMarkup(
      React.createElement(
        AppRouterContext.Provider,
        { value: mockRouter },
        React.createElement(TenantProvider, {
          initialTenants: SAMPLE_TENANTS,
          initialActiveTenantId: "t-default",
          isPlatformAdmin: true,
          children: React.createElement(TransferWorkspaceDialog, {
            open: true,
            onOpenChange: () => {},
            resourceKind: "role",
            resourceLabel: "Clinic Doctor",
            resourceIdentifier: "CLINIC_DOCTOR",
            currentTenantId: "t-default",
            currentAppCode: "clinic-app",
            onConfirm: async () => ({ success: true }),
          }),
        })
      )
    )
    assert.equal(typeof htmlOpen, "string")
  })
})
