import { z } from "zod"

export const TENANT_COOKIE_NAME = "angkorgate_tenant"

export const TENANT_MEMBER_ROLES = ["OWNER", "ADMIN", "DEVELOPER", "MEMBER"] as const
export type TenantMemberRole = (typeof TENANT_MEMBER_ROLES)[number]
export type ActorTenantRole = TenantMemberRole | "PLATFORM_ADMIN"

export interface TenantWorkspace {
  id: string
  slug: string
  name: string
  description: string | null
  ownerUserId: string | null
  isDefault: boolean
  isActive: boolean
  allowSelfRegistration: boolean | null
  requireEmailVerification: boolean | null
  memberRole: ActorTenantRole
  appCount?: number
  memberCount?: number
  createdAt?: string
  updatedAt?: string
}

export interface TenantMemberItem {
  id: string
  tenantId: string
  userId: string
  role: TenantMemberRole
  invitedByUserId: string | null
  createdAt: string
  user?: {
    id: string
    email: string | null
    fullName: string | null
    avatarUrl: string | null
    isActive: boolean
  }
}

export const CreateTenantSchema = z.object({
  slug: z
    .string()
    .min(2, "Slug must be at least 2 characters")
    .max(60, "Slug must be at most 60 characters")
    .regex(
      /^[a-z0-9][a-z0-9-]{1,58}$/,
      "Use lowercase letters, numbers, and hyphens (e.g. sokha-labs)"
    ),
  name: z.string().min(2, "Workspace name must be at least 2 characters").max(120),
  description: z.string().max(500).optional(),
  allowSelfRegistration: z.boolean().nullable().optional(),
  requireEmailVerification: z.boolean().nullable().optional(),
})

export const UpdateTenantSchema = z.object({
  name: z.string().min(2).max(120).optional(),
  description: z.string().max(500).nullable().optional(),
  isActive: z.boolean().optional(),
  allowSelfRegistration: z.boolean().nullable().optional(),
  requireEmailVerification: z.boolean().nullable().optional(),
})

export const AddTenantMemberSchema = z
  .object({
    email: z.string().email("Enter a valid email address").optional().or(z.literal("")),
    userId: z.string().uuid("Enter a valid user UUID").optional().or(z.literal("")),
    role: z.enum(TENANT_MEMBER_ROLES).default("DEVELOPER"),
  })
  .refine((val) => Boolean(val.email?.trim() || val.userId?.trim()), {
    message: "Provide either an email address or a user UUID",
  })

export type CreateTenantInput = z.infer<typeof CreateTenantSchema>
export type UpdateTenantInput = z.infer<typeof UpdateTenantSchema>
export type AddTenantMemberInput = z.infer<typeof AddTenantMemberSchema>
