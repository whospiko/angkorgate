import { z } from "zod"
import type { SessionDeviceType } from "@/lib/session-metadata"

export interface UserSession {
  id: string
  familyId?: string
  userAgent?: string | null
  browser?: string
  os?: string
  deviceType?: SessionDeviceType
  ipAddress?: string | null
  lastActiveAt?: string
  createdAt: string
  expiresAt: string
  isCurrent: boolean
}

export interface LinkedSocialAccount {
  id: string
  provider: string
  providerUserId: string
  email: string | null
  emailVerifiedAt?: string | null
  rawProfile?: Record<string, unknown> | null
  linkedAt: string
  lastLoginAt?: string | null
}

export interface User {
  id: string
  email: string | null
  phone?: string | null
  fullName?: string | null
  avatarUrl?: string | null
  oauthProviders?: string[]
  phoneNumber?: string | null
  isActive: boolean
  isEmailVerified: boolean
  isPhoneVerified?: boolean
  mustChangePassword?: boolean
  failedAttempts?: number
  failedLoginAttempts?: number
  lockedUntil?: string | null
  roles?: string[]
  appCodes?: string[]
  primaryTenantId?: string | null
  lastLoginAt?: string | null
  createdAt?: string
  updatedAt?: string
}

export interface UserAppAssignment {
  appId: string
  appCode: string
  name: string
  description?: string | null
  requireAppAssignment: boolean
  assignedAt: string
  assignedBy?: string | null
}

export interface PaginatedUsers {
  items: User[]
  total: number
  page: number
  limit: number
}

export const CreateUserSchema = z.object({
  email: z.string().email("Valid email is required").optional().or(z.literal("")),
  phone: z.string().optional().or(z.literal("")),
  password: z.string().min(8, "Password must be at least 8 characters"),
  phoneNumber: z.string().optional(),
  roles: z.array(z.string()).optional().default(["CUSTOMER"]),
  appCodes: z.array(z.string()).optional(),
  isActive: z.boolean().optional().default(true),
  isEmailVerified: z.boolean().optional().default(true),
  isPhoneVerified: z.boolean().optional().default(false),
  mustChangePassword: z.boolean().optional().default(false),
})

export type CreateUserInput = z.input<typeof CreateUserSchema>

export const UpdateUserSchema = z.object({
  email: z.string().email("Valid email is required").optional().or(z.literal("")),
  phone: z.string().optional().or(z.literal("")),
  isActive: z.boolean().optional(),
  isEmailVerified: z.boolean().optional(),
  isPhoneVerified: z.boolean().optional(),
  mustChangePassword: z.boolean().optional(),
})

export type UpdateUserInput = z.input<typeof UpdateUserSchema>

export const AdminResetPasswordSchema = z.object({
  newPassword: z.string().min(8, "New password must be at least 8 characters"),
  mustChangePassword: z.boolean().optional().default(true),
})

export type AdminResetPasswordInput = z.input<typeof AdminResetPasswordSchema>

export const InviteUserSchema = z.object({
  email: z.string().email("Valid email address is required"),
  roles: z.array(z.string()).optional().default(["CUSTOMER"]),
  appCodes: z.array(z.string()).optional(),
  expiresInHours: z.coerce.number().int().min(1).max(168).optional().default(72),
})

export type InviteUserInput = z.input<typeof InviteUserSchema>

export type LinkedAccount =
  | {
      type: "employee"
      data: {
        id: string
        employeeCode: string
        fullName: string
        employmentStatus: string
        departmentCode?: string | null
        jobTitleCode?: string | null
        phone?: string | null
      }
    }
  | {
      type: "none"
    }
