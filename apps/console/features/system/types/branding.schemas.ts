import { z } from "zod"
import { COLOR_MODES, UI_THEMES } from "@/lib/ui-themes"
import { UI_FONTS, UI_MONO_FONTS } from "@/lib/ui-fonts"
import {
  LOGIN_CUSTOMIZATION_BLOCK_IDS,
  LOGIN_SHOWCASE_BLOCK_IDS,
  LOGIN_TEMPLATE_IDS,
  LOGO_SIZE_MAX,
  LOGO_SIZE_MIN,
  SIDEBAR_LOGO_SIZE_MAX,
  SIDEBAR_LOGO_SIZE_MIN,
} from "./branding.types"

export const UiThemeSchema = z.enum(
  UI_THEMES.map((t) => t.id) as [string, ...string[]]
)
export const UiFontSchema = z.enum(
  UI_FONTS.map((f) => f.id) as [string, ...string[]]
)
export const UiMonoFontSchema = z.enum(
  UI_MONO_FONTS.map((f) => f.id) as [string, ...string[]]
)
export const ColorModeSchema = z.enum(
  COLOR_MODES as unknown as [string, ...string[]]
)

export const UpdateAppearanceSchema = z.object({
  uiTheme: UiThemeSchema.optional(),
  uiFont: UiFontSchema.optional(),
  uiMonoFont: UiMonoFontSchema.optional(),
  colorMode: ColorModeSchema.optional(),
})

export const LogoSizeSchema = z
  .number()
  .int("Logo size must be a whole number in pixels")
  .min(LOGO_SIZE_MIN, `Logo size must be at least ${LOGO_SIZE_MIN}px`)
  .max(LOGO_SIZE_MAX, `Logo size must not exceed ${LOGO_SIZE_MAX}px`)
  .nullable()
  .optional()

export const SidebarLogoSizeSchema = z
  .number()
  .int("Sidebar logo size must be a whole number in pixels")
  .min(
    SIDEBAR_LOGO_SIZE_MIN,
    `Sidebar logo size must be at least ${SIDEBAR_LOGO_SIZE_MIN}px`
  )
  .max(
    SIDEBAR_LOGO_SIZE_MAX,
    `Sidebar logo size must not exceed ${SIDEBAR_LOGO_SIZE_MAX}px`
  )
  .nullable()
  .optional()

export const LoginTemplateSchema = z.enum(LOGIN_TEMPLATE_IDS)

const HexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Color must be a valid #RRGGBB hex value")
  .nullable()
  .optional()

export const LoginTemplateStyleSchema = z.object({
  accentColor: HexColorSchema,
  backgroundMode: z
    .enum(["default", "aurora", "grid", "dots", "gradient", "solid"])
    .optional(),
  backgroundColor: HexColorSchema,
  backgroundSecondaryColor: HexColorSchema,
  cardBackgroundColor: HexColorSchema,
  cardRadius: z.enum(["sharp", "rounded", "pill"]).optional(),
  cardShadow: z.enum(["flat", "soft", "elevated", "glow"]).optional(),
  cardWidth: z.enum(["compact", "default", "wide"]).optional(),
  cardBlur: z.enum(["none", "subtle", "frosted"]).optional(),
  buttonStyle: z.enum(["solid", "gradient", "outline"]).optional(),
  cardX: z.number().min(0).max(100).nullable().optional(),
  cardY: z.number().min(0).max(100).nullable().optional(),
})

export const LoginTemplateCopySchema = z.object({
  customHeading: z.string().trim().max(120).nullable().optional(),
  customSubheading: z.string().trim().max(240).nullable().optional(),
  submitLabel: z.string().trim().max(60).nullable().optional(),
  announcementText: z.string().trim().max(280).nullable().optional(),
  announcementTone: z.enum(["info", "warning", "success"]).optional(),
  customFooterText: z.string().trim().max(240).nullable().optional(),
  showForgotPassword: z.boolean().optional(),
})

export const LoginTemplateCustomizationSchema = z.object({
  blockOrder: z.array(z.enum(LOGIN_CUSTOMIZATION_BLOCK_IDS)).optional(),
  hiddenBlocks: z.array(z.enum(LOGIN_CUSTOMIZATION_BLOCK_IDS)).optional(),
  showcaseOrder: z.array(z.enum(LOGIN_SHOWCASE_BLOCK_IDS)).optional(),
  hiddenShowcaseBlocks: z.array(z.enum(LOGIN_SHOWCASE_BLOCK_IDS)).optional(),
  splitDirection: z.enum(["showcase-left", "showcase-right"]).optional(),
  style: LoginTemplateStyleSchema.optional(),
  copy: LoginTemplateCopySchema.optional(),
})

export const LoginCustomizationMapSchema = z.partialRecord(
  LoginTemplateSchema,
  LoginTemplateCustomizationSchema
)

const optionalInt = (min: number, max: number) =>
  z.preprocess(
    (val) => (val === "" || val === null || val === undefined ? undefined : val),
    z.coerce.number().int().min(min).max(max).optional()
  )

export const SetupServerUrlSchema = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (!val) return true
      try {
        const parsed = new URL(val)
        return parsed.protocol === "http:" || parsed.protocol === "https:"
      } catch {
        return false
      }
    },
    { message: "Server URL must be a valid http:// or https:// URL" }
  )
  .optional()
  .or(z.literal(""))

export const SetupDatabaseSchema = z
  .object({
    type: z.enum(["postgres", "sqlite"]),
    host: z.string().trim().max(255).optional(),
    port: optionalInt(1, 65535),
    username: z.string().trim().max(128).optional(),
    password: z.string().max(512).optional(),
    name: z.string().trim().max(128).optional(),
    ssl: z.boolean().optional(),
    sqlitePath: z.string().trim().max(512).optional(),
  })
  .superRefine((db, ctx) => {
    if (db.type === "postgres") {
      if (!db.host) {
        ctx.addIssue({
          code: "custom",
          path: ["host"],
          message: "Database host is required for PostgreSQL",
        })
      }
      if (!db.username) {
        ctx.addIssue({
          code: "custom",
          path: ["username"],
          message: "Database username is required for PostgreSQL",
        })
      }
      if (!db.name) {
        ctx.addIssue({
          code: "custom",
          path: ["name"],
          message: "Database name is required for PostgreSQL",
        })
      }
    } else if (db.type === "sqlite") {
      if (!db.sqlitePath) {
        ctx.addIssue({
          code: "custom",
          path: ["sqlitePath"],
          message: "SQLite database path is required",
        })
      }
    }
  })

export const SetupCacheSchema = z
  .object({
    provider: z.enum(["memory", "redis"]),
    host: z.string().trim().max(255).optional(),
    port: optionalInt(1, 65535),
    password: z.string().max(512).optional(),
    db: optionalInt(0, 15),
    keyPrefix: z.string().trim().max(64).optional(),
  })
  .superRefine((cache, ctx) => {
    if (cache.provider === "redis" && !cache.host) {
      ctx.addIssue({
        code: "custom",
        path: ["host"],
        message: "Redis host is required when Redis cache is selected",
      })
    }
  })

export const SetupKubernetesSecretSchema = z.object({
  enabled: z.boolean(),
  source: z.enum(["k8s_api", "mounted_dir", "pod_env"]),
  secretName: z.string().trim().max(255).optional(),
  namespace: z.string().trim().max(255).optional(),
  mountPath: z.string().trim().max(512).optional(),
  apiServerUrl: z.string().trim().max(512).optional(),
  bearerToken: z.string().max(4096).optional(),
  keepExistingBearerToken: z.boolean().optional(),
  insecureSkipTlsVerify: z.boolean().optional(),
  keyMap: z.record(z.string(), z.string()).optional(),
})

export const SetupConnectionTestSchema = z
  .object({
    target: z.enum(["database", "redis"]),
    database: SetupDatabaseSchema.optional(),
    redis: z
      .object({
        host: z.string().trim().min(1, "Redis host is required").max(255),
        port: z.coerce.number().int().min(1, "Port must be 1-65535").max(65535),
        password: z.string().max(512).optional(),
        db: optionalInt(0, 15),
      })
      .optional(),
    kubernetesSecret: SetupKubernetesSecretSchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.target === "database" && !data.database) {
      ctx.addIssue({
        code: "custom",
        path: ["database"],
        message: "Database configuration is required to test database connection",
      })
    }
    if (data.target === "redis" && !data.redis) {
      ctx.addIssue({
        code: "custom",
        path: ["redis"],
        message: "Redis configuration is required to test Redis connection",
      })
    }
  })

export const InitialSetupSchema = z
  .object({
    adminEmail: z
      .string()
      .trim()
      .min(1, "Administrator email is required")
      .email("Please provide a valid email address"),
    adminPassword: z
      .string()
      .min(8, "Password must be at least 8 characters long")
      .max(128, "Password must not exceed 128 characters"),
    confirmPassword: z.string().min(1, "Please confirm your password"),
    adminName: z.string().trim().max(100).optional(),
    adminPhone: z.string().trim().max(20).optional(),

    // Content Management / Branding & Server URL
    serverUrl: SetupServerUrlSchema,
    appName: z
      .string()
      .trim()
      .min(2, "Application name must be at least 2 characters")
      .max(100, "Application name must not exceed 100 characters"),
    appDescription: z.string().trim().max(255).optional(),
    logoUrl: z.string().trim().optional(),
    logoSize: LogoSizeSchema,
    sidebarLogoSize: SidebarLogoSizeSchema,
    faviconUrl: z.string().trim().optional(),
    organizationName: z.string().trim().max(150).optional(),
    supportEmail: z
      .string()
      .trim()
      .email("Please provide a valid support email")
      .optional()
      .or(z.literal("")),
    footerText: z.string().trim().max(255).optional(),

    // Infrastructure Setup (Setup Mode)
    database: SetupDatabaseSchema.optional(),
    cache: SetupCacheSchema.optional(),
    kubernetesSecret: SetupKubernetesSecretSchema.optional(),
  })
  .refine((data) => data.adminPassword === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })

export const BrandingSchema = z.object({
  appName: z
    .string()
    .trim()
    .min(2, "Application name must be at least 2 characters")
    .max(100, "Application name must not exceed 100 characters"),
  appDescription: z.string().trim().max(255).nullable().optional(),
  logoUrl: z.string().trim().nullable().optional(),
  logoSize: LogoSizeSchema.default(null),
  sidebarLogoSize: SidebarLogoSizeSchema.default(null),
  faviconUrl: z.string().trim().nullable().optional(),
  organizationName: z.string().trim().max(150).nullable().optional(),
  supportEmail: z
    .string()
    .trim()
    .email("Please provide a valid support email")
    .nullable()
    .optional()
    .or(z.literal("")),
  footerText: z.string().trim().max(255).nullable().optional(),
  loginTemplate: LoginTemplateSchema.nullable().optional().default("minimal"),
  loginCustomization: LoginCustomizationMapSchema.nullable().optional().default(null),
  uiTheme: UiThemeSchema.nullable().optional().default("entra-slate"),
  uiFont: UiFontSchema.nullable().optional().default("google-sans"),
  uiMonoFont: UiMonoFontSchema.nullable().optional().default("jetbrains-mono"),
  colorMode: ColorModeSchema.nullable().optional().default("dark"),
  allowedDashboardRoles: z.array(z.string()).optional(),
  allowSelfRegistration: z.boolean().optional(),
  requireEmailVerificationOnRegister: z.boolean().optional(),
  defaultRegisterRoles: z.array(z.string()).optional(),
  enableErpHrModules: z.boolean().optional(),
  sidebarGroupRoles: z.record(z.string(), z.array(z.string())).optional(),
})

export const UpdateBrandingSchema = z.object({
  appName: z
    .string()
    .trim()
    .min(2, "Application name must be at least 2 characters")
    .max(100, "Application name must not exceed 100 characters"),
  appDescription: z.string().trim().max(255).optional(),
  logoUrl: z.string().trim().optional(),
  logoSize: LogoSizeSchema,
  sidebarLogoSize: SidebarLogoSizeSchema,
  faviconUrl: z.string().trim().optional(),
  organizationName: z.string().trim().max(150).optional(),
  supportEmail: z
    .string()
    .trim()
    .email("Please provide a valid support email")
    .optional()
    .or(z.literal("")),
  footerText: z.string().trim().max(255).optional(),
  loginTemplate: LoginTemplateSchema.nullable().optional(),
  loginCustomization: LoginCustomizationMapSchema.nullable().optional(),
  uiTheme: UiThemeSchema.nullable().optional(),
  uiFont: UiFontSchema.nullable().optional(),
  uiMonoFont: UiMonoFontSchema.nullable().optional(),
  colorMode: ColorModeSchema.nullable().optional(),
  allowedDashboardRoles: z.array(z.string()).optional(),
  allowSelfRegistration: z.boolean().optional(),
  requireEmailVerificationOnRegister: z.boolean().optional(),
  defaultRegisterRoles: z.array(z.string()).optional(),
  enableErpHrModules: z.boolean().optional(),
  sidebarGroupRoles: z.record(z.string(), z.array(z.string())).optional(),
})

export const UpdateLoginCustomizationSchema = z.object({
  loginTemplate: LoginTemplateSchema.nullable().optional(),
  loginCustomization: LoginCustomizationMapSchema.nullable(),
})

export type InitialSetupFormData = z.infer<typeof InitialSetupSchema>
export type BrandingSchemaData = z.infer<typeof BrandingSchema>
export type UpdateBrandingFormData = z.infer<typeof UpdateBrandingSchema>
export type UpdateLoginCustomizationFormData = z.infer<
  typeof UpdateLoginCustomizationSchema
>
export type UpdateAppearanceFormData = z.infer<typeof UpdateAppearanceSchema>
