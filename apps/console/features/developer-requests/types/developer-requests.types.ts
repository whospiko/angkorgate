import { z } from "zod"

export type DeveloperRequestStatus = "PENDING" | "APPROVED" | "REJECTED"

export interface DeveloperRequestRecord {
  id: string
  userId: string
  status: DeveloperRequestStatus
  reason: string
  organizationName: string | null
  intendedApp: string | null
  reviewedByUserId: string | null
  reviewedAt: string | null
  reviewNote: string | null
  createdAt: string
  updatedAt: string
}

export interface DeveloperRequestItem extends DeveloperRequestRecord {
  userEmail: string | null
  userFullName: string | null
  userAvatarUrl: string | null
  userRoles: string[]
  reviewedByEmail: string | null
}

export interface MyDeveloperRequestStatus {
  isDeveloper: boolean
  hasPendingRequest: boolean
  latestRequest: DeveloperRequestRecord | null
  requests: DeveloperRequestRecord[]
}

export const SubmitDeveloperRequestSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, "Please explain why you need developer access (at least 10 characters).")
    .max(1000, "Reason must be under 1000 characters."),
  organizationName: z.string().trim().max(120).optional(),
  intendedApp: z.string().trim().max(120).optional(),
})

export interface DeveloperRequestActionResult<T = unknown> {
  success: boolean
  message?: string
  data?: T
}
