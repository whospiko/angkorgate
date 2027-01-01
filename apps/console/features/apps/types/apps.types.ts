import { z } from "zod"
import type { Scope } from "@/features/scopes"

export const APP_COOKIE_NAME = "angkorgate_app"
export const APP_RBAC_MODES = ["APP_LOCAL", "CENTRALIZED"] as const
export type AppRbacMode = (typeof APP_RBAC_MODES)[number]

export interface AppSetting {
  id?: string
  appCode: string
  name: string
  description?: string | null
  tenantId?: string | null
  ownerUserId?: string | null
  clientSecret?: string | null
  hasClientSecret?: boolean
  secondaryClientSecret?: string | null
  hasSecondaryClientSecret?: boolean
  secondarySecretExpiresAt?: string | null
  rootUrl?: string | null
  homeUrl?: string | null
  validRedirectUris: string[]
  validPostLogoutRedirectUris: string[]
  webOrigins: string[]
  standardFlowEnabled: boolean
  implicitFlowEnabled: boolean
  directAccessGrantsEnabled: boolean
  serviceAccountsEnabled: boolean
  requirePkce: boolean
  isPublicClient: boolean
  requireAppAssignment?: boolean
  rbacMode?: AppRbacMode
  realmId?: string
  allowedScopes?: Scope[]
  // Legacy fields
  oauthEnabled: boolean
  enabledProviders: string[]
  passwordLoginEnabled: boolean
  registrationEnabled: boolean
  emailVerificationRequired: boolean
  defaultRegisterRoles?: string[]
  autoAssignOnRegister?: boolean
  allowedRedirectUrls: string[]
  createdAt?: string
  updatedAt?: string
}

export const CreateAppSchema = z.object({
  appCode: z
    .string()
    .min(2, "App code must be at least 2 characters")
    .max(50)
    .regex(/^[a-z][a-z0-9-]{1,49}$/, "App code must be lowercase letters, numbers, or hyphens"),
  name: z.string().min(2, "Name must be at least 2 characters").max(100),
  description: z.string().max(255).optional(),
  clientSecret: z.string().optional(),
  rootUrl: z.string().url("Must be a valid URL").optional().or(z.literal("")),
  homeUrl: z.string().url("Must be a valid URL").optional().or(z.literal("")),
  validRedirectUris: z.array(z.string()).optional().default(["http://localhost:5173/callback"]),
  validPostLogoutRedirectUris: z.array(z.string()).optional().default([]),
  webOrigins: z.array(z.string()).optional().default([]),
  standardFlowEnabled: z.boolean().optional().default(true),
  implicitFlowEnabled: z.boolean().optional().default(false),
  directAccessGrantsEnabled: z.boolean().optional().default(false),
  serviceAccountsEnabled: z.boolean().optional().default(false),
  requirePkce: z.boolean().optional().default(true),
  isPublicClient: z.boolean().optional().default(false),
  requireAppAssignment: z.boolean().optional().default(false),
  rbacMode: z.enum(APP_RBAC_MODES).optional().default("APP_LOCAL"),
  scopeIds: z.array(z.string()).optional().default([]),
  // Legacy settings
  oauthEnabled: z.boolean().optional().default(false),
  enabledProviders: z.array(z.string()).optional().default([]),
  passwordLoginEnabled: z.boolean().optional().default(true),
  registrationEnabled: z.boolean().optional().default(true),
  emailVerificationRequired: z.boolean().optional().default(true),
  defaultRegisterRoles: z.array(z.string()).optional().default([]),
  autoAssignOnRegister: z.boolean().optional().default(true),
  allowedRedirectUrls: z.array(z.string()).optional(),
})

export type CreateAppInput = z.input<typeof CreateAppSchema>

export const UpdateAppSchema = CreateAppSchema.partial().omit({ appCode: true })
export type UpdateAppInput = z.infer<typeof UpdateAppSchema>

export interface AppAssignedUser {
  id: string
  email: string | null
  phone?: string | null
  fullName?: string | null
  isActive: boolean
  assignedAt: string
  assignedBy?: string | null
  roles?: string[]
  appRoles?: string[]
}

export interface AppUsersResponse {
  appCode: string
  requireAppAssignment: boolean
  users: AppAssignedUser[]
}

export interface AssignAppUserResponse {
  appCode: string
  userId: string
  assigned: boolean
  assignedAt: string
  assignedBy?: string | null
}

export interface KeycloakClientExport {
  clientId: string
  name?: string
  description?: string
  rootUrl?: string
  baseUrl?: string
  redirectUris?: string[]
  webOrigins?: string[]
  publicClient?: boolean
  standardFlowEnabled?: boolean
  implicitFlowEnabled?: boolean
  directAccessGrantsEnabled?: boolean
  serviceAccountsEnabled?: boolean
}
