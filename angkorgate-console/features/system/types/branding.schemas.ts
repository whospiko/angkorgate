import { z } from "zod"
import { LOGIN_TEMPLATE_IDS } from "./branding.types"

export const LoginTemplateSchema = z.enum(LOGIN_TEMPLATE_IDS)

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
  allowedDashboardRoles: z.array(z.string()).optional(),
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
  allowedDashboardRoles: z.array(z.string()).optional(),
  enableErpHrModules: z.boolean().optional(),
  sidebarGroupRoles: z.record(z.string(), z.array(z.string())).optional(),
})

export type InitialSetupFormData = z.infer<typeof InitialSetupSchema>
export type BrandingSchemaData = z.infer<typeof BrandingSchema>
export type UpdateBrandingFormData = z.infer<typeof UpdateBrandingSchema>
