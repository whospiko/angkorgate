import { describe, it } from "node:test"
import assert from "node:assert/strict"
import {
  BrandingSchema,
  InitialSetupSchema,
  LoginCustomizationMapSchema,
  LoginTemplateSchema,
  LogoSizeSchema,
  SidebarLogoSizeSchema,
  SetupCacheSchema,
  SetupConnectionTestSchema,
  SetupDatabaseSchema,
  UpdateBrandingSchema,
  UpdateLoginCustomizationSchema,
} from "./branding.schemas"
import {
  LOGIN_TEMPLATE_IDS,
  isLoginTemplateId,
  resolveLoginTemplateId,
} from "./branding.types"

describe("InitialSetupSchema validation", () => {
  it("validates valid initial setup data", () => {
    const validData = {
      adminEmail: "admin@angkorgate.local",
      adminPassword: "Password123!",
      confirmPassword: "Password123!",
      adminName: "Super Admin",
      appName: "AngkorGate Custom",
      logoUrl: "https://example.com/logo.png",
      organizationName: "OpenSource Team",
    }

    const result = InitialSetupSchema.safeParse(validData)
    assert.equal(result.success, true)
    if (result.success) {
      assert.equal(result.data.appName, "AngkorGate Custom")
      assert.equal(result.data.adminEmail, "admin@angkorgate.local")
    }
  })

  it("fails when password and confirmPassword do not match", () => {
    const invalidData = {
      adminEmail: "admin@angkorgate.local",
      adminPassword: "Password123!",
      confirmPassword: "DifferentPassword456!",
      appName: "AngkorGate",
    }

    const result = InitialSetupSchema.safeParse(invalidData)
    assert.equal(result.success, false)
    if (!result.success) {
      const fieldErrors = result.error.flatten().fieldErrors
      assert.ok(fieldErrors.confirmPassword)
      assert.match(fieldErrors.confirmPassword[0], /Passwords do not match/)
    }
  })

  it("fails when password is too short", () => {
    const shortPassword = {
      adminEmail: "admin@angkorgate.local",
      adminPassword: "short",
      confirmPassword: "short",
      appName: "AngkorGate",
    }

    const result = InitialSetupSchema.safeParse(shortPassword)
    assert.equal(result.success, false)
    if (!result.success) {
      const fieldErrors = result.error.flatten().fieldErrors
      assert.ok(fieldErrors.adminPassword)
    }
  })

  it("fails when appName is empty or too short", () => {
    const shortApp = {
      adminEmail: "admin@angkorgate.local",
      adminPassword: "Password123!",
      confirmPassword: "Password123!",
      appName: "A",
    }

    const result = InitialSetupSchema.safeParse(shortApp)
    assert.equal(result.success, false)
    if (!result.success) {
      const fieldErrors = result.error.flatten().fieldErrors
      assert.ok(fieldErrors.appName)
    }
  })

  it("validates InitialSetupSchema with PostgreSQL, Redis, and serverUrl", () => {
    const result = InitialSetupSchema.safeParse({
      adminEmail: "admin@angkorgate.local",
      adminPassword: "Password123!",
      confirmPassword: "Password123!",
      appName: "AngkorGate",
      serverUrl: "https://auth.example.com",
      database: {
        type: "postgres",
        host: "angkorgate-db",
        port: "5432",
        username: "angkorgate",
        password: "secret",
        name: "angkorgate",
        ssl: true,
      },
      cache: {
        provider: "redis",
        host: "angkorgate-redis",
        port: "6379",
        db: "0",
        keyPrefix: "angkorgate:",
      },
    })

    assert.equal(result.success, true)
    if (result.success) {
      assert.equal(result.data.serverUrl, "https://auth.example.com")
      assert.equal(result.data.database?.port, 5432)
      assert.equal(result.data.database?.ssl, true)
      assert.equal(result.data.cache?.port, 6379)
      assert.equal(result.data.cache?.db, 0)
    }
  })

  it("validates InitialSetupSchema with SQLite and in-memory cache", () => {
    const result = InitialSetupSchema.safeParse({
      adminEmail: "admin@angkorgate.local",
      adminPassword: "Password123!",
      confirmPassword: "Password123!",
      appName: "AngkorGate",
      serverUrl: "http://localhost:8080",
      database: {
        type: "sqlite",
        sqlitePath: "/data/angkorgate.sqlite",
      },
      cache: {
        provider: "memory",
      },
    })

    assert.equal(result.success, true)
  })

  it("rejects non-http(s) serverUrl", () => {
    const result = InitialSetupSchema.safeParse({
      adminEmail: "admin@angkorgate.local",
      adminPassword: "Password123!",
      confirmPassword: "Password123!",
      appName: "AngkorGate",
      serverUrl: "ftp://auth.example.com",
    })

    assert.equal(result.success, false)
  })
})

describe("Setup infrastructure schemas", () => {
  it("requires host, username, and name for PostgreSQL", () => {
    const result = SetupDatabaseSchema.safeParse({
      type: "postgres",
      host: "",
      username: "",
      name: "",
    })

    assert.equal(result.success, false)
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join("."))
      assert.ok(paths.includes("host"))
      assert.ok(paths.includes("username"))
      assert.ok(paths.includes("name"))
    }
  })

  it("requires sqlitePath for SQLite", () => {
    const result = SetupDatabaseSchema.safeParse({
      type: "sqlite",
      sqlitePath: "",
    })

    assert.equal(result.success, false)
  })

  it("requires host when Redis cache provider is selected", () => {
    const result = SetupCacheSchema.safeParse({
      provider: "redis",
      host: "",
      port: 6379,
    })

    assert.equal(result.success, false)
  })

  it("validates SetupConnectionTestSchema for database and redis targets", () => {
    const dbTest = SetupConnectionTestSchema.safeParse({
      target: "database",
      database: {
        type: "postgres",
        host: "127.0.0.1",
        port: 5432,
        username: "angkorgate",
        name: "angkorgate",
      },
    })
    assert.equal(dbTest.success, true)

    const redisTest = SetupConnectionTestSchema.safeParse({
      target: "redis",
      redis: {
        host: "127.0.0.1",
        port: 6379,
        db: 0,
      },
    })
    assert.equal(redisTest.success, true)

    const missingTargetPayload = SetupConnectionTestSchema.safeParse({
      target: "redis",
    })
    assert.equal(missingTargetPayload.success, false)
  })
})

describe("UpdateBrandingSchema validation", () => {
  it("validates valid branding update", () => {
    const result = UpdateBrandingSchema.safeParse({
      appName: "Acme Identity",
      appDescription: "Fast IAM Gateway",
      logoUrl: "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
      supportEmail: "support@acme.com",
    })

    assert.equal(result.success, true)
  })

  it("accepts empty optional email", () => {
    const result = UpdateBrandingSchema.safeParse({
      appName: "Acme Identity",
      supportEmail: "",
    })

    assert.equal(result.success, true)
  })

  it("rejects invalid support email format", () => {
    const result = UpdateBrandingSchema.safeParse({
      appName: "Acme Identity",
      supportEmail: "not-an-email",
    })

    assert.equal(result.success, false)
  })

  it("validates and accepts allowedDashboardRoles with multi-role support", () => {
    const result = UpdateBrandingSchema.safeParse({
      appName: "Acme Identity",
      allowedDashboardRoles: ["ADMIN", "MANAGER", "AUDITOR"],
    })

    assert.equal(result.success, true)
    if (result.success) {
      assert.deepEqual(result.data.allowedDashboardRoles, ["ADMIN", "MANAGER", "AUDITOR"])
    }
  })

  it("evaluates multi-role access against configured allowedDashboardRoles accurately", () => {
    const checkAccess = (userRoles: string[], allowedRoles: string[] = ["ADMIN"]) => {
      return userRoles.some((r) =>
        allowedRoles.some((allowed) => allowed.toUpperCase() === r.toUpperCase())
      )
    }

    // Default configuration (ADMIN only)
    assert.equal(checkAccess(["CUSTOMER"]), false)
    assert.equal(checkAccess(["CUSTOMER", "ADMIN"]), true)
    assert.equal(checkAccess(["ADMIN"]), true)

    // Configured multi-role (ADMIN and MANAGER)
    const configuredRoles = ["ADMIN", "MANAGER"]
    assert.equal(checkAccess(["CUSTOMER"], configuredRoles), false)
    assert.equal(checkAccess(["MANAGER"], configuredRoles), true)
    assert.equal(checkAccess(["AUDITOR", "MANAGER"], configuredRoles), true)

    // Admin adds CUSTOMER to allowed roles in the future
    const expandedRoles = ["ADMIN", "CUSTOMER"]
    assert.equal(checkAccess(["CUSTOMER"], expandedRoles), true)
  })

  it("validates enableErpHrModules boolean toggle", () => {
    const disabled = UpdateBrandingSchema.safeParse({
      appName: "Acme Identity",
      enableErpHrModules: false,
    })
    assert.equal(disabled.success, true)
    if (disabled.success) {
      assert.equal(disabled.data.enableErpHrModules, false)
    }

    const enabled = UpdateBrandingSchema.safeParse({
      appName: "Acme Identity",
      enableErpHrModules: true,
    })
    assert.equal(enabled.success, true)
    if (enabled.success) {
      assert.equal(enabled.data.enableErpHrModules, true)
    }
  })

  it("validates all supported loginTemplate values", () => {
    for (const template of LOGIN_TEMPLATE_IDS) {
      const schemaResult = LoginTemplateSchema.safeParse(template)
      assert.equal(schemaResult.success, true, `Expected ${template} to pass LoginTemplateSchema`)

      const updateResult = UpdateBrandingSchema.safeParse({
        appName: "Acme Identity",
        loginTemplate: template,
      })
      assert.equal(updateResult.success, true, `Expected ${template} to pass UpdateBrandingSchema`)
      if (updateResult.success) {
        assert.equal(updateResult.data.loginTemplate, template)
      }

      const brandingResult = BrandingSchema.safeParse({
        appName: "Acme Identity",
        loginTemplate: template,
      })
      assert.equal(brandingResult.success, true, `Expected ${template} to pass BrandingSchema`)
      if (brandingResult.success) {
        assert.equal(brandingResult.data.loginTemplate, template)
      }
    }
  })

  it("defaults BrandingSchema.loginTemplate to minimal and accepts null/omitted", () => {
    const omitted = BrandingSchema.safeParse({
      appName: "Acme Identity",
    })
    assert.equal(omitted.success, true)
    if (omitted.success) {
      assert.equal(omitted.data.loginTemplate, "minimal")
    }

    const nullableUpdate = UpdateBrandingSchema.safeParse({
      appName: "Acme Identity",
      loginTemplate: null,
    })
    assert.equal(nullableUpdate.success, true)
    if (nullableUpdate.success) {
      assert.equal(nullableUpdate.data.loginTemplate, null)
    }
  })

  it("rejects invalid loginTemplate values", () => {
    const invalidValues = ["classic", "cyberpunk", "", "minimal ", 123]

    for (const invalid of invalidValues) {
      const updateResult = UpdateBrandingSchema.safeParse({
        appName: "Acme Identity",
        loginTemplate: invalid,
      })
      assert.equal(updateResult.success, false, `Expected ${String(invalid)} to fail UpdateBrandingSchema`)

      const brandingResult = BrandingSchema.safeParse({
        appName: "Acme Identity",
        loginTemplate: invalid,
      })
      assert.equal(brandingResult.success, false, `Expected ${String(invalid)} to fail BrandingSchema`)
    }
  })

  it("provides safe type guard and fallback resolution for loginTemplate", () => {
    assert.equal(isLoginTemplateId("terminal-cyber"), true)
    assert.equal(isLoginTemplateId("unknown-template"), false)
    assert.equal(isLoginTemplateId(null), false)
    assert.equal(resolveLoginTemplateId("glass-aurora"), "glass-aurora")
    assert.equal(resolveLoginTemplateId("invalid"), "minimal")
    assert.equal(resolveLoginTemplateId(undefined, "split-editorial"), "split-editorial")
  })

  it("validates valid per-template loginCustomization payloads", () => {
    const validCustomization = {
      minimal: {
        blockOrder: [
          "announcement",
          "org-badge",
          "brand-header",
          "credentials-form",
          "alternative-auth",
          "oauth-providers",
          "security-badges",
          "legal-footer",
        ],
        hiddenBlocks: ["org-badge"],
        style: {
          accentColor: "#5865F2",
          backgroundMode: "aurora",
          backgroundColor: "#0F172A",
          backgroundSecondaryColor: "#1E1B4B",
          cardBackgroundColor: "#111827",
          cardRadius: "rounded",
          cardShadow: "glow",
          cardWidth: "default",
          cardBlur: "frosted",
          buttonStyle: "gradient",
          cardX: 85,
          cardY: 20,
        },
        copy: {
          customHeading: "Sign in to Acme SSO",
          customSubheading: "Enterprise Identity Gateway",
          submitLabel: "Authenticate",
          announcementText: "Scheduled maintenance Sunday 02:00 UTC",
          announcementTone: "warning",
          customFooterText: "Acme Corp Security",
          showForgotPassword: false,
        },
      },
      "split-editorial": {
        splitDirection: "showcase-right",
        showcaseOrder: ["hero-headline", "trust-posture", "pipeline-card"],
        hiddenShowcaseBlocks: ["custom-feature"],
      },
    }

    const mapResult = LoginCustomizationMapSchema.safeParse(validCustomization)
    assert.equal(mapResult.success, true)

    const updateResult = UpdateLoginCustomizationSchema.safeParse({
      loginTemplate: "minimal",
      loginCustomization: validCustomization,
    })
    assert.equal(updateResult.success, true)

    const brandingResult = BrandingSchema.safeParse({
      appName: "Acme Identity",
      loginTemplate: "split-editorial",
      loginCustomization: validCustomization,
    })
    assert.equal(brandingResult.success, true)
  })

  it("accepts null loginCustomization for resetting overrides", () => {
    const resetResult = UpdateLoginCustomizationSchema.safeParse({
      loginTemplate: "glass-aurora",
      loginCustomization: null,
    })
    assert.equal(resetResult.success, true)
    if (resetResult.success) {
      assert.equal(resetResult.data.loginCustomization, null)
    }

    const defaultBranding = BrandingSchema.safeParse({
      appName: "Acme Identity",
    })
    assert.equal(defaultBranding.success, true)
    if (defaultBranding.success) {
      assert.equal(defaultBranding.data.loginCustomization, null)
    }
  })

  it("rejects invalid template keys, block IDs, and malformed hex colors in loginCustomization", () => {
    const invalidTemplateKey = LoginCustomizationMapSchema.safeParse({
      unknown: { splitDirection: "showcase-left" },
    })
    assert.equal(invalidTemplateKey.success, false)

    const invalidBlockId = LoginCustomizationMapSchema.safeParse({
      minimal: { blockOrder: ["not-a-block"] },
    })
    assert.equal(invalidBlockId.success, false)

    const invalidAccent = LoginCustomizationMapSchema.safeParse({
      minimal: { style: { accentColor: "blurple" } },
    })
    assert.equal(invalidAccent.success, false)

    const shortHex = LoginCustomizationMapSchema.safeParse({
      minimal: { style: { backgroundColor: "#123" } },
    })
    assert.equal(shortHex.success, false)

    const invalidSecondaryBg = LoginCustomizationMapSchema.safeParse({
      minimal: { style: { backgroundSecondaryColor: "rgb(0,0,0)" } },
    })
    assert.equal(invalidSecondaryBg.success, false)

    const invalidCardBg = LoginCustomizationMapSchema.safeParse({
      minimal: { style: { cardBackgroundColor: "#zzzzzz" } },
    })
    assert.equal(invalidCardBg.success, false)
  })

  it("validates cardX and cardY bounds and nullability in LoginTemplateStyleSchema", () => {
    for (const [x, y] of [
      [0, 0],
      [50, 50],
      [100, 100],
      [null, null],
      [undefined, undefined],
    ] as const) {
      const result = LoginCustomizationMapSchema.safeParse({
        minimal: { style: { cardX: x, cardY: y } },
      })
      assert.equal(
        result.success,
        true,
        `Expected cardX=${String(x)}, cardY=${String(y)} to pass`
      )
    }

    const invalidCases: Array<{ cardX?: unknown; cardY?: unknown }> = [
      { cardX: -1, cardY: 50 },
      { cardX: 50, cardY: -0.1 },
      { cardX: 101, cardY: 50 },
      { cardX: 50, cardY: 100.5 },
      { cardX: Number.NaN, cardY: 50 },
      { cardX: 50, cardY: Number.POSITIVE_INFINITY },
      { cardX: "50", cardY: 50 },
    ]

    for (const invalidStyle of invalidCases) {
      const result = LoginCustomizationMapSchema.safeParse({
        minimal: { style: invalidStyle },
      })
      assert.equal(
        result.success,
        false,
        `Expected ${JSON.stringify(invalidStyle)} to fail`
      )
    }
  })

  it("validates logoSize integer bounds (20..160) and nullability across branding schemas", () => {
    for (const validSize of [20, 40, 96, 160, null, undefined]) {
      assert.equal(
        LogoSizeSchema.safeParse(validSize).success,
        true,
        `Expected logoSize=${String(validSize)} to pass LogoSizeSchema`
      )
      assert.equal(
        UpdateBrandingSchema.safeParse({
          appName: "Acme Identity",
          logoSize: validSize,
        }).success,
        true
      )
      const brandingRes = BrandingSchema.safeParse({
        appName: "Acme Identity",
        logoSize: validSize,
      })
      assert.equal(brandingRes.success, true)
    }

    const defaultBranding = BrandingSchema.safeParse({
      appName: "Acme Identity",
    })
    assert.equal(defaultBranding.success, true)
    if (defaultBranding.success) {
      assert.equal(defaultBranding.data.logoSize, null)
    }

    for (const invalidSize of [19, 0, -10, 161, 42.5, "64", Number.NaN, Number.POSITIVE_INFINITY]) {
      assert.equal(
        LogoSizeSchema.safeParse(invalidSize).success,
        false,
        `Expected logoSize=${String(invalidSize)} to fail LogoSizeSchema`
      )
      assert.equal(
        UpdateBrandingSchema.safeParse({
          appName: "Acme Identity",
          logoSize: invalidSize,
        }).success,
        false
      )
    }
  })

  it("validates sidebarLogoSize integer bounds (16..80) and nullability independently", () => {
    for (const validSize of [16, 32, 48, 80, null, undefined]) {
      assert.equal(
        SidebarLogoSizeSchema.safeParse(validSize).success,
        true,
        `Expected sidebarLogoSize=${String(validSize)} to pass SidebarLogoSizeSchema`
      )
      assert.equal(
        UpdateBrandingSchema.safeParse({
          appName: "Acme Identity",
          sidebarLogoSize: validSize,
        }).success,
        true
      )
    }

    const defaultBranding = BrandingSchema.safeParse({
      appName: "Acme Identity",
    })
    assert.equal(defaultBranding.success, true)
    if (defaultBranding.success) {
      assert.equal(defaultBranding.data.sidebarLogoSize, null)
    }

    for (const invalidSize of [15, 0, -4, 81, 24.5, "32", Number.NaN]) {
      assert.equal(
        SidebarLogoSizeSchema.safeParse(invalidSize).success,
        false,
        `Expected sidebarLogoSize=${String(invalidSize)} to fail SidebarLogoSizeSchema`
      )
      assert.equal(
        UpdateBrandingSchema.safeParse({
          appName: "Acme Identity",
          sidebarLogoSize: invalidSize,
        }).success,
        false
      )
    }
  })
})
