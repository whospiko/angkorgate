import { z } from "zod"

export const LoginSchema = z.object({
  email: z
    .string()
    .min(1, "Email address is required")
    .email("Please enter a valid email address"),
  password: z
    .string()
    .min(1, "Password is required"),
})

export type LoginInput = z.infer<typeof LoginSchema>

export const RegisterSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters")
      .max(150, "Full name must not exceed 150 characters"),
    email: z
      .string()
      .trim()
      .min(1, "Email address is required")
      .email("Please enter a valid email address"),
    password: z
      .string()
      .min(10, "Password must be at least 10 characters")
      .refine((v) => /[A-Z]/.test(v), "Password must contain an uppercase letter")
      .refine((v) => /[a-z]/.test(v), "Password must contain a lowercase letter")
      .refine((v) => /[0-9]/.test(v), "Password must contain a number")
      .refine((v) => /[^A-Za-z0-9]/.test(v), "Password must contain a symbol"),
    confirmPassword: z.string().min(1, "Please confirm your password"),
    appCode: z.string().trim().optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  })

export type RegisterFormInput = z.infer<typeof RegisterSchema>

export type RegisterActionResult = {
  success: boolean
  message?: string
  verificationRequired?: boolean
  userId?: string
  appCode?: string | null
  assignedRoles?: string[]
  errors?: {
    fullName?: string[]
    email?: string[]
    password?: string[]
    confirmPassword?: string[]
  }
}

export interface UserSummary {
  id: string
  email: string | null
  phone: string | null
  fullName?: string | null
  avatarUrl?: string | null
  roles: string[]
  mustChangePassword: boolean
}

export interface AuthSuccessData {
  accessToken: string
  refreshToken: string
  accessTokenExpiresIn: number
  refreshTokenExpiresIn: number
  user: UserSummary
}

export type MfaChallengeData = {
  mfaRequired: true
  mfaToken: string
  backupCodesRemaining?: number
}

export type AuthActionResult = {
  success: boolean
  message?: string
  mfaRequired?: boolean
  mfaToken?: string
  backupCodesRemaining?: number
  email?: string
  errors?: {
    email?: string[]
    password?: string[]
    code?: string[]
  }
}
