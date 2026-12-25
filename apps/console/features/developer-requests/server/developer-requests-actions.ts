"use server"

import { revalidatePath } from "next/cache"
import { ApiError, apiClient } from "@/lib/api-client"
import {
  SubmitDeveloperRequestSchema,
  type DeveloperRequestActionResult,
  type DeveloperRequestItem,
  type DeveloperRequestRecord,
  type DeveloperRequestStatus,
  type MyDeveloperRequestStatus,
} from "../types/developer-requests.types"

export async function getMyDeveloperRequestStatusAction(): Promise<MyDeveloperRequestStatus> {
  try {
    const res = await apiClient.get<MyDeveloperRequestStatus>(
      "/developer-requests/me"
    )
    return {
      isDeveloper: Boolean(res?.isDeveloper),
      hasPendingRequest: Boolean(res?.hasPendingRequest),
      latestRequest: res?.latestRequest ?? null,
      requests: Array.isArray(res?.requests) ? res.requests : [],
    }
  } catch {
    return {
      isDeveloper: false,
      hasPendingRequest: false,
      latestRequest: null,
      requests: [],
    }
  }
}

export async function submitDeveloperRequestAction(input: {
  reason: string
  organizationName?: string
  intendedApp?: string
}): Promise<DeveloperRequestActionResult<DeveloperRequestRecord>> {
  const parsed = SubmitDeveloperRequestSchema.safeParse(input)
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message
    return {
      success: false,
      message: firstIssue || "Please complete all required fields.",
    }
  }

  try {
    const data = await apiClient.post<DeveloperRequestRecord>(
      "/developer-requests",
      {
        reason: parsed.data.reason,
        organizationName: parsed.data.organizationName || undefined,
        intendedApp: parsed.data.intendedApp || undefined,
      }
    )
    revalidatePath("/account")
    revalidatePath("/dashboard")
    revalidatePath("/developer-requests")
    return {
      success: true,
      message: "Your developer account request has been submitted for review.",
      data,
    }
  } catch (err) {
    const message =
      err instanceof ApiError
        ? err.message
        : err instanceof Error
          ? err.message
          : "Failed to submit developer request."
    return { success: false, message }
  }
}

export async function listDeveloperRequestsAction(
  status?: DeveloperRequestStatus
): Promise<DeveloperRequestItem[]> {
  try {
    const qs = status ? `?status=${encodeURIComponent(status)}` : ""
    const res = await apiClient.get<DeveloperRequestItem[]>(
      `/developer-requests${qs}`
    )
    return Array.isArray(res) ? res : []
  } catch {
    return []
  }
}

export async function getPendingDeveloperRequestsCountAction(): Promise<number> {
  try {
    const res = await apiClient.get<{ count: number }>(
      "/developer-requests/pending-count"
    )
    return typeof res?.count === "number" ? res.count : 0
  } catch {
    return 0
  }
}

export async function approveDeveloperRequestAction(
  requestId: string,
  reviewNote?: string
): Promise<DeveloperRequestActionResult<DeveloperRequestRecord>> {
  try {
    const data = await apiClient.post<DeveloperRequestRecord>(
      `/developer-requests/${encodeURIComponent(requestId)}/approve`,
      { reviewNote: reviewNote?.trim() || undefined }
    )
    revalidatePath("/dashboard")
    revalidatePath("/developer-requests")
    revalidatePath("/users")
    return {
      success: true,
      message: "Developer request approved and DEVELOPER role granted.",
      data,
    }
  } catch (err) {
    const message =
      err instanceof ApiError
        ? err.message
        : err instanceof Error
          ? err.message
          : "Failed to approve developer request."
    return { success: false, message }
  }
}

export async function rejectDeveloperRequestAction(
  requestId: string,
  reviewNote?: string
): Promise<DeveloperRequestActionResult<DeveloperRequestRecord>> {
  try {
    const data = await apiClient.post<DeveloperRequestRecord>(
      `/developer-requests/${encodeURIComponent(requestId)}/reject`,
      { reviewNote: reviewNote?.trim() || undefined }
    )
    revalidatePath("/dashboard")
    revalidatePath("/developer-requests")
    return {
      success: true,
      message: "Developer request rejected and requester notified.",
      data,
    }
  } catch (err) {
    const message =
      err instanceof ApiError
        ? err.message
        : err instanceof Error
          ? err.message
          : "Failed to reject developer request."
    return { success: false, message }
  }
}
