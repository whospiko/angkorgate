"use client"

import { useState, useEffect, useRef } from "react"
import Link from "next/link"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  RiPhoneLine,
  RiMapPinLine,
  RiIdCardLine,
  RiCalendarLine,
  RiSuitcaseLine,
  RiTimeLine,
  RiAddLine,
  RiDeleteBinLine,
  RiLoader4Line,
  RiStarLine,
  RiEditLine,
  RiCheckLine,
  RiCloseLine,
  RiLink,
  RiLinkUnlink,
  RiSettings3Line,
  RiFileTextLine,
  RiDownload2Line,
  RiEyeLine,
  RiAlertLine,
} from "@remixicon/react"
import { LeaveAttachmentPreview } from "./leave-attachment-preview"
import { UserAvatar } from "@/components/user-avatar"
import { UserSelect, type User } from "@/features/users"
import {
  updateEmployeeStatusAction,
  linkEmployeeUserAction,
  getEmployeePositions,
  assignPositionAction,
  updatePositionAction,
  removePositionAction,
  getPositionAttributes,
  setPositionAttributeAction,
  deletePositionAttributeAction,
  getEmployeeSchedules,
  createScheduleAction,
  updateScheduleAction,
  deleteScheduleAction,
  getScheduleOverrides,
  setScheduleOverrideAction,
  deleteScheduleOverrideAction,
  getEmployeeLeaveRequests,
  getEmployeeLeaveBalance,
  createLeaveRequestAction,
  getEmployeeDocuments,
  uploadEmployeeDocumentAction,
  getEmployeeDocumentFileAction,
  deleteEmployeeDocumentAction,
} from "../server/employees-actions"
import type {
  Employee,
  EmployeePosition,
  EmployeeSchedule,
  ScheduleOverride,
  LeaveRequest,
  LeaveBalanceSummary,
  LeaveType,
  EmploymentStatus,
  Department,
  JobTitle,
  EmployeeDocument,
  EmployeeDocumentType,
} from "../types/employees.types"
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog"

interface EmployeeDetailsDialogProps {
  employee: Employee
  employees?: Employee[]
  users?: User[]
  departments: Department[]
  jobTitles: JobTitle[]
  open: boolean
  onOpenChange: (open: boolean) => void
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

function parseAttributeInput(raw: string): unknown {
  const trimmed = raw.trim()
  if (trimmed === "true") return true
  if (trimmed === "false") return false
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed)
  if (
    (trimmed.startsWith("[") && trimmed.endsWith("]")) ||
    (trimmed.startsWith("{") && trimmed.endsWith("}"))
  ) {
    try {
      return JSON.parse(trimmed)
    } catch {
      return raw
    }
  }
  return raw
}

export function EmployeeDetailsDialog({
  employee,
  employees = [],
  users = [],
  departments,
  jobTitles,
  open,
  onOpenChange,
}: EmployeeDetailsDialogProps) {
  const [status, setStatus] = useState<EmploymentStatus>(employee.employmentStatus || "ACTIVE")
  const [statusLoading, setStatusLoading] = useState(false)
  const [feedbackError, setFeedbackError] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: "position"; positionId: string; label: string }
    | { kind: "attribute"; key: string }
    | { kind: "schedule"; scheduleId: string; label: string }
    | { kind: "override"; overrideId: string; date: string }
    | { kind: "document"; docId: string; title: string }
    | null
  >(null)

  // User linking
  const [linkedUserId, setLinkedUserId] = useState<string | null>(employee.userId ?? null)
  const [linkedUserPreview, setLinkedUserPreview] = useState<User | null>(null)
  const [userIdInput, setUserIdInput] = useState(employee.userId ?? "")
  const [selectedUserCandidate, setSelectedUserCandidate] = useState<User | null>(null)
  const [userLinkLoading, setUserLinkLoading] = useState(false)

  // Positions
  const [positions, setPositions] = useState<EmployeePosition[]>([])
  const [selectedJobTitle, setSelectedJobTitle] = useState(() => jobTitles[0]?.code || "")
  const [selectedDept, setSelectedDept] = useState(() => departments[0]?.code || "")
  const [posLoading, setPosLoading] = useState(false)

  // Position attributes
  const [expandedPosId, setExpandedPosId] = useState<string | null>(null)
  const [posAttrs, setPosAttrs] = useState<Record<string, unknown>>({})
  const [attrKey, setAttrKey] = useState("")
  const [attrValue, setAttrValue] = useState("")
  const [attrLoading, setAttrLoading] = useState(false)

  // Schedules
  const [schedules, setSchedules] = useState<EmployeeSchedule[]>([])
  const [dayOfWeek, setDayOfWeek] = useState(1)
  const [startTime, setStartTime] = useState("08:00")
  const [endTime, setEndTime] = useState("17:00")
  const [schedLoading, setSchedLoading] = useState(false)

  // Schedule inline edit
  const [editingSchedId, setEditingSchedId] = useState<string | null>(null)
  const [editDay, setEditDay] = useState(1)
  const [editStart, setEditStart] = useState("08:00")
  const [editEnd, setEditEnd] = useState("17:00")
  const [editActive, setEditActive] = useState(true)

  // Schedule Overrides & Leave Requests
  const [overrides, setOverrides] = useState<ScheduleOverride[]>([])
  const [ovDate, setOvDate] = useState("")
  const [ovAvailable, setOvAvailable] = useState(false)
  const [ovReason, setOvReason] = useState("")
  const [ovLoading, setOvLoading] = useState(false)

  const [leaves, setLeaves] = useState<LeaveRequest[]>([])
  const [leaveBalance, setLeaveBalance] = useState<LeaveBalanceSummary | null>(null)
  const [leaveType, setLeaveType] = useState<LeaveType>("ANNUAL")
  const [leaveStart, setLeaveStart] = useState("")
  const [leaveEnd, setLeaveEnd] = useState("")
  const [leaveReason, setLeaveReason] = useState("")
  const [leaveAttachment, setLeaveAttachment] = useState<{
    name: string
    mimeType: "application/pdf" | "image/png" | "image/jpeg"
    dataUrl: string
  } | null>(null)
  const [leaveLoading, setLeaveLoading] = useState(false)
  const leaveFileInputRef = useRef<HTMLInputElement>(null)

  // Documents & Contracts
  const [documents, setDocuments] = useState<EmployeeDocument[]>([])
  const [docTitle, setDocTitle] = useState("")
  const [docType, setDocType] = useState<EmployeeDocumentType>("contract")
  const [docExpiryDate, setDocExpiryDate] = useState("")
  const [docNotes, setDocNotes] = useState("")
  const [docFile, setDocFile] = useState<File | null>(null)
  const [docLoading, setDocLoading] = useState(false)
  const [docActionId, setDocActionId] = useState<string | null>(null)
  const [previewDoc, setPreviewDoc] = useState<{
    name: string
    mimeType: string
    dataUrl: string
  } | null>(null)
  const docFileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    Promise.all([
      getEmployeePositions(employee.id),
      getEmployeeSchedules(employee.id),
      getScheduleOverrides(employee.id),
      getEmployeeLeaveRequests(employee.id),
      getEmployeeLeaveBalance(employee.id),
      getEmployeeDocuments(employee.id),
    ]).then(([pos, sched, ovs, lvs, bal, docs]) => {
      if (cancelled) return
      setPositions(pos)
      setSchedules(sched)
      setOverrides(ovs)
      setLeaves(lvs)
      setLeaveBalance(bal)
      setDocuments(docs)
    })
    return () => {
      cancelled = true
    }
  }, [open, employee.id])

  const handleStatusChange = async (newStatus: EmploymentStatus) => {
    setFeedbackError(null)
    setStatusLoading(true)
    const res = await updateEmployeeStatusAction(employee.id, newStatus)
    setStatusLoading(false)
    if (res.success) {
      setStatus(newStatus)
    } else {
      setFeedbackError(res.message || "Failed to update employment status")
    }
  }

  const handleLinkUser = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!userIdInput.trim()) return
    setFeedbackError(null)
    setUserLinkLoading(true)
    const res = await linkEmployeeUserAction(employee.id, userIdInput.trim())
    setUserLinkLoading(false)
    if (res.success) {
      setLinkedUserId(userIdInput.trim())
      setLinkedUserPreview(selectedUserCandidate)
    } else {
      setFeedbackError(res.message || "Failed to link user account")
    }
  }

  const handleUnlinkUser = async () => {
    setFeedbackError(null)
    setUserLinkLoading(true)
    const res = await linkEmployeeUserAction(employee.id, null)
    setUserLinkLoading(false)
    if (res.success) {
      setLinkedUserId(null)
      setLinkedUserPreview(null)
      setSelectedUserCandidate(null)
      setUserIdInput("")
    } else {
      setFeedbackError(res.message || "Failed to unlink user account")
    }
  }

  const handleAssignPosition = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedJobTitle) return
    setFeedbackError(null)
    setPosLoading(true)
    const res = await assignPositionAction(employee.id, {
      jobTitleCode: selectedJobTitle,
      departmentCode: selectedDept || undefined,
      isPrimary: positions.length === 0,
    })
    setPosLoading(false)
    if (res.success) {
      const refreshed = await getEmployeePositions(employee.id)
      setPositions(refreshed)
    } else {
      setFeedbackError(res.message || "Failed to assign position")
    }
  }

  const handleSetPrimaryPosition = async (positionId: string) => {
    setFeedbackError(null)
    const res = await updatePositionAction(employee.id, positionId, { isPrimary: true })
    if (res.success) {
      const refreshed = await getEmployeePositions(employee.id)
      setPositions(refreshed)
    } else {
      setFeedbackError(res.message || "Failed to update primary position")
    }
  }

  const handleConfirmDeleteTarget = async () => {
    if (!deleteTarget) return { success: false, message: "No item selected." }
    setFeedbackError(null)

    switch (deleteTarget.kind) {
      case "position": {
        const res = await removePositionAction(employee.id, deleteTarget.positionId)
        if (!res.success) {
          return { success: false, message: res.message || "Failed to remove position" }
        }
        const refreshed = await getEmployeePositions(employee.id)
        setPositions(refreshed)
        if (expandedPosId === deleteTarget.positionId) setExpandedPosId(null)
        return { success: true }
      }
      case "attribute": {
        if (!expandedPosId) return { success: false, message: "No position selected." }
        const res = await deletePositionAttributeAction(
          employee.id,
          expandedPosId,
          deleteTarget.key
        )
        if (!res.success) {
          return { success: false, message: res.message || "Failed to delete position attribute" }
        }
        setPosAttrs((prev) => {
          const next = { ...prev }
          delete next[deleteTarget.key]
          return next
        })
        return { success: true }
      }
      case "schedule": {
        const res = await deleteScheduleAction(employee.id, deleteTarget.scheduleId)
        if (!res.success) {
          return { success: false, message: res.message || "Failed to delete schedule" }
        }
        setSchedules((prev) => prev.filter((s) => s.id !== deleteTarget.scheduleId))
        return { success: true }
      }
      case "override": {
        const res = await deleteScheduleOverrideAction(employee.id, deleteTarget.overrideId)
        if (!res.success) {
          return { success: false, message: res.message || "Failed to delete schedule override" }
        }
        setOverrides((prev) => prev.filter((o) => o.id !== deleteTarget.overrideId))
        return { success: true }
      }
      case "document": {
        setDocActionId(deleteTarget.docId)
        const res = await deleteEmployeeDocumentAction(employee.id, deleteTarget.docId)
        setDocActionId(null)
        if (!res.success) {
          return { success: false, message: res.message || "Failed to delete document" }
        }
        setDocuments((prev) => prev.filter((d) => d.id !== deleteTarget.docId))
        return { success: true }
      }
    }
  }

  const togglePositionAttributes = async (positionId: string) => {
    if (expandedPosId === positionId) {
      setExpandedPosId(null)
      return
    }
    setExpandedPosId(positionId)
    const attrs = await getPositionAttributes(employee.id, positionId)
    setPosAttrs(attrs)
  }

  const handleSetPositionAttribute = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!expandedPosId || !attrKey.trim()) return
    setFeedbackError(null)
    setAttrLoading(true)
    const parsedVal = parseAttributeInput(attrValue)
    const res = await setPositionAttributeAction(
      employee.id,
      expandedPosId,
      attrKey.trim(),
      parsedVal
    )
    setAttrLoading(false)
    if (res.success) {
      setPosAttrs((prev) => ({ ...prev, [attrKey.trim()]: parsedVal }))
      setAttrKey("")
      setAttrValue("")
    } else {
      setFeedbackError(res.message || "Failed to set position attribute")
    }
  }

  const handleAddSchedule = async (e: React.FormEvent) => {
    e.preventDefault()
    setFeedbackError(null)
    setSchedLoading(true)
    const res = await createScheduleAction(employee.id, {
      dayOfWeek,
      startTime,
      endTime,
      isActive: true,
    })
    setSchedLoading(false)
    if (res.success) {
      const refreshed = await getEmployeeSchedules(employee.id)
      setSchedules(refreshed)
    } else {
      setFeedbackError(res.message || "Failed to add schedule")
    }
  }

  const startEditSchedule = (s: EmployeeSchedule) => {
    setEditingSchedId(s.id)
    setEditDay(s.dayOfWeek)
    setEditStart(s.startTime.slice(0, 5))
    setEditEnd(s.endTime.slice(0, 5))
    setEditActive(s.isActive)
  }

  const handleSaveSchedule = async (scheduleId: string) => {
    setFeedbackError(null)
    const res = await updateScheduleAction(employee.id, scheduleId, {
      dayOfWeek: editDay,
      startTime: editStart,
      endTime: editEnd,
      isActive: editActive,
    })
    if (res.success) {
      const refreshed = await getEmployeeSchedules(employee.id)
      setSchedules(refreshed)
      setEditingSchedId(null)
    } else {
      setFeedbackError(res.message || "Failed to update schedule")
    }
  }

  const handleAddOverride = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!ovDate) return
    setFeedbackError(null)
    setOvLoading(true)
    const res = await setScheduleOverrideAction(employee.id, {
      date: ovDate,
      isAvailable: ovAvailable,
      reason: ovReason.trim() || undefined,
    })
    setOvLoading(false)
    if (res.success) {
      const refreshed = await getScheduleOverrides(employee.id)
      setOverrides(refreshed)
      setOvDate("")
      setOvReason("")
    } else {
      setFeedbackError(res.message || "Failed to save schedule override")
    }
  }

  const handleLeaveFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) {
      setLeaveAttachment(null)
      return
    }
    const allowed: ("application/pdf" | "image/png" | "image/jpeg")[] = [
      "application/pdf",
      "image/png",
      "image/jpeg",
    ]
    if (!allowed.includes(file.type as "application/pdf" | "image/png" | "image/jpeg")) {
      setFeedbackError("Only PDF, PNG, or JPG files are allowed.")
      e.target.value = ""
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setFeedbackError("Attachment must be smaller than 2 MB.")
      e.target.value = ""
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setFeedbackError(null)
        setLeaveAttachment({
          name: file.name,
          mimeType: file.type as "application/pdf" | "image/png" | "image/jpeg",
          dataUrl: reader.result,
        })
      }
    }
    reader.readAsDataURL(file)
  }

  const handleRequestLeave = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!leaveStart || !leaveEnd) return
    setFeedbackError(null)
    setLeaveLoading(true)
    const res = await createLeaveRequestAction(employee.id, {
      leaveType,
      startDate: leaveStart,
      endDate: leaveEnd,
      reason: leaveReason.trim() || undefined,
      attachmentName: leaveAttachment?.name,
      attachmentMimeType: leaveAttachment?.mimeType,
      attachmentDataUrl: leaveAttachment?.dataUrl,
    })
    setLeaveLoading(false)
    if (res.success) {
      const [refreshed, refreshedBal] = await Promise.all([
        getEmployeeLeaveRequests(employee.id),
        getEmployeeLeaveBalance(employee.id),
      ])
      setLeaves(refreshed)
      setLeaveBalance(refreshedBal)
      setLeaveStart("")
      setLeaveEnd("")
      setLeaveReason("")
      setLeaveAttachment(null)
      if (leaveFileInputRef.current) {
        leaveFileInputRef.current.value = ""
      }
    } else {
      setFeedbackError(res.message || "Failed to submit leave request")
    }
  }

  const handleDocFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) {
      setDocFile(null)
      return
    }
    const allowed = ["image/jpeg", "image/png", "image/webp", "application/pdf"]
    if (!allowed.includes(file.type)) {
      setFeedbackError("Only JPEG, PNG, WEBP, or PDF files are allowed.")
      e.target.value = ""
      setDocFile(null)
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setFeedbackError("Document file must be smaller than 10 MB.")
      e.target.value = ""
      setDocFile(null)
      return
    }
    setFeedbackError(null)
    setDocFile(file)
  }

  const handleUploadDocument = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!docTitle.trim() || !docFile) return
    setFeedbackError(null)
    setDocLoading(true)
    const fd = new FormData()
    fd.append("file", docFile)
    fd.append("title", docTitle.trim())
    fd.append("docType", docType)
    if (docExpiryDate) fd.append("expiryDate", docExpiryDate)
    if (docNotes.trim()) fd.append("notes", docNotes.trim())

    const res = await uploadEmployeeDocumentAction(employee.id, fd)
    setDocLoading(false)
    if (res.success && res.data) {
      setDocuments((prev) => [res.data!, ...prev])
      setDocTitle("")
      setDocType("contract")
      setDocExpiryDate("")
      setDocNotes("")
      setDocFile(null)
      if (docFileInputRef.current) {
        docFileInputRef.current.value = ""
      }
    } else {
      setFeedbackError(res.message || "Failed to upload document")
    }
  }

  const handlePreviewDocument = async (doc: EmployeeDocument) => {
    setFeedbackError(null)
    setDocActionId(doc.id)
    const res = await getEmployeeDocumentFileAction(employee.id, doc.id)
    setDocActionId(null)
    if (res.success && res.data) {
      setPreviewDoc({
        name: doc.fileName || res.data.fileName,
        mimeType: doc.mimeType || res.data.mimeType,
        dataUrl: res.data.dataUrl,
      })
    } else {
      setFeedbackError(res.message || "Failed to load document preview")
    }
  }

  const handleDownloadDocument = async (doc: EmployeeDocument) => {
    setFeedbackError(null)
    setDocActionId(doc.id)
    const res = await getEmployeeDocumentFileAction(employee.id, doc.id)
    setDocActionId(null)
    if (res.success && res.data) {
      const a = document.createElement("a")
      a.href = res.data.dataUrl
      a.download = doc.fileName || res.data.fileName || "document"
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
    } else {
      setFeedbackError(res.message || "Failed to download document")
    }
  }

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  const getExpiryBadge = (expiryDate?: string | null) => {
    if (!expiryDate) return null
    const todayStr = new Date().toISOString().slice(0, 10)
    const todayMs = Date.parse(`${todayStr}T00:00:00Z`)
    const expMs = Date.parse(`${expiryDate}T00:00:00Z`)
    const diffDays = Math.round((expMs - todayMs) / 86_400_000)

    if (diffDays < 0) {
      return (
        <Badge variant="destructive" className="text-[10px] gap-1">
          <RiAlertLine className="size-3" />
          Expired ({expiryDate})
        </Badge>
      )
    }
    if (diffDays <= 30) {
      return (
        <Badge
          variant="outline"
          className="text-[10px] border-amber-500/60 bg-amber-500/10 text-amber-600 dark:text-amber-400 gap-1"
        >
          <RiAlertLine className="size-3" />
          Expires in {diffDays}d ({expiryDate})
        </Badge>
      )
    }
    return (
      <Badge variant="outline" className="text-[10px] text-muted-foreground">
        Expires {expiryDate}
      </Badge>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle className="font-heading text-lg flex items-center gap-2.5">
              <UserAvatar
                src={
                  employee.avatarUrl ||
                  (employee.userId
                    ? users.find((u) => u.id === employee.userId)?.avatarUrl
                    : null)
                }
                fallbackSeed={employee.userId || employee.id}
                name={employee.fullName}
                className="size-8 shrink-0 border border-primary/25 bg-primary/10"
              />
              {employee.fullName}
            </DialogTitle>
            <Badge variant="outline" className="font-mono text-xs">
              {employee.employeeCode}
            </Badge>
          </div>
          <DialogDescription className="font-mono text-xs">
            Employee UUID: {employee.id}
          </DialogDescription>
        </DialogHeader>

        {feedbackError && (
          <div className="font-mono text-xs text-destructive bg-destructive/10 p-2.5 rounded-none border border-destructive/20">
            {feedbackError}
          </div>
        )}

        <div className="space-y-5 py-2 font-mono text-xs">
          {/* Onboarding Checklist */}
          {(() => {
            const hasUser = Boolean(linkedUserId)
            const hasPrimaryPos = positions.some((p) => p.isPrimary) || positions.length > 0
            const hasSchedule = schedules.some((s) => s.isActive)
            const doneCount = [hasUser, hasPrimaryPos, hasSchedule].filter(Boolean).length
            return (
              <div className="rounded-none border border-border/50 bg-muted/20 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-heading text-xs font-semibold">Onboarding Checklist</span>
                  <Badge
                    variant="outline"
                    className={`text-[10px] ${
                      doneCount === 3
                        ? "border-emerald-500/40 text-emerald-500"
                        : "border-amber-500/40 text-amber-500"
                    }`}
                  >
                    {doneCount}/3 {doneCount === 3 ? "Ready" : "Incomplete"}
                  </Badge>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                  <div className={`flex items-center gap-1.5 ${hasUser ? "text-emerald-500" : "text-muted-foreground"}`}>
                    {hasUser ? <RiCheckLine className="size-3.5 shrink-0" /> : <span className="size-3.5 inline-flex items-center justify-center">○</span>}
                    <span>User Account Linked</span>
                  </div>
                  <div className={`flex items-center gap-1.5 ${hasPrimaryPos ? "text-emerald-500" : "text-muted-foreground"}`}>
                    {hasPrimaryPos ? <RiCheckLine className="size-3.5 shrink-0" /> : <span className="size-3.5 inline-flex items-center justify-center">○</span>}
                    <span>Primary Position</span>
                  </div>
                  <div className={`flex items-center gap-1.5 ${hasSchedule ? "text-emerald-500" : "text-muted-foreground"}`}>
                    {hasSchedule ? <RiCheckLine className="size-3.5 shrink-0" /> : <span className="size-3.5 inline-flex items-center justify-center">○</span>}
                    <span>Work Schedule</span>
                  </div>
                </div>
              </div>
            )
          })()}

          {/* Status & User Link Bar */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-center justify-between p-3 rounded-none border border-border/50 bg-muted/20">
              <span className="text-muted-foreground">Status:</span>
              <div className="flex items-center gap-2">
                <select
                  value={status}
                  disabled={statusLoading}
                  onChange={(e) => handleStatusChange(e.target.value as EmploymentStatus)}
                  className="h-7 rounded-none border border-input bg-background/90 dark:bg-black/25 px-2 text-xs font-mono text-foreground focus-visible:border-primary outline-none"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="ON_LEAVE">ON_LEAVE</option>
                  <option value="RESIGNED">RESIGNED</option>
                  <option value="TERMINATED">TERMINATED</option>
                </select>
                {statusLoading && <RiLoader4Line className="size-4 animate-spin text-primary" />}
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 p-3 rounded-none border border-border/50 bg-muted/20 min-w-0">
              {linkedUserId ? (
                <>
                  {(() => {
                    const matchedUser =
                      users.find((u) => u.id === linkedUserId) ??
                      (linkedUserPreview?.id === linkedUserId ? linkedUserPreview : null)
                    const label =
                      matchedUser?.email ||
                      matchedUser?.fullName ||
                      `${linkedUserId.slice(0, 8)}...`
                    return (
                      <div className="truncate min-w-0">
                        <span className="text-muted-foreground">User: </span>
                        <Link
                          href={`/users/${linkedUserId}`}
                          className="text-primary hover:underline font-semibold"
                          title={matchedUser?.email || linkedUserId}
                        >
                          {label}
                        </Link>
                      </div>
                    )
                  })()}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={userLinkLoading}
                    onClick={handleUnlinkUser}
                    className="h-7 font-mono text-[11px] shrink-0"
                  >
                    <RiLinkUnlink className="mr-1 size-3.5" /> Unlink
                  </Button>
                </>
              ) : (
                <form onSubmit={handleLinkUser} className="flex w-full items-center gap-1.5 min-w-0">
                  <UserSelect
                    size="sm"
                    users={users}
                    excludedUserIds={employees
                      .filter((e) => e.id !== employee.id && Boolean(e.userId))
                      .map((e) => e.userId as string)}
                    excludedLabel="Linked"
                    value={userIdInput}
                    onValueChange={(id, pickedUser) => {
                      setUserIdInput(id)
                      setSelectedUserCandidate(pickedUser ?? null)
                    }}
                    placeholder="Select user account..."
                    disabled={userLinkLoading}
                    allowClear
                  />
                  <Button
                    type="submit"
                    size="sm"
                    variant="outline"
                    disabled={userLinkLoading || !userIdInput.trim()}
                    className="h-7 font-mono text-[11px] shrink-0"
                  >
                    <RiLink className="mr-1 size-3.5" /> Link
                  </Button>
                </form>
              )}
            </div>
          </div>

          {/* Core Info Grid */}
          <div className="grid grid-cols-2 gap-3 p-3 rounded-none border border-border/50 bg-card">
            <div className="flex items-center gap-2 text-muted-foreground">
              <RiPhoneLine className="size-4 shrink-0 text-primary" />
              <span className="text-foreground">{employee.phone || "No phone"}</span>
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <RiCalendarLine className="size-4 shrink-0 text-primary" />
              <span className="text-foreground">
                Hired: {employee.hireDate ? employee.hireDate.split("T")[0] : "Not recorded"}
              </span>
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <RiIdCardLine className="size-4 shrink-0 text-primary" />
              <span className="text-foreground">{employee.nationalId || "No NID"}</span>
            </div>
            <div className="flex items-center gap-2 text-muted-foreground">
              <RiMapPinLine className="size-4 shrink-0 text-primary" />
              <span className="text-foreground truncate">{employee.address || "No address"}</span>
            </div>
          </div>

          {/* Assigned Positions / Job Titles */}
          <div className="space-y-2">
            <h4 className="font-heading font-semibold text-sm flex items-center gap-1.5">
              <RiSuitcaseLine className="size-4 text-primary" />
              Assigned Positions & Attributes ({positions.length})
            </h4>

            {positions.length === 0 ? (
              <p className="text-xs text-muted-foreground italic">No positions assigned yet.</p>
            ) : (
              <div className="space-y-2">
                {positions.map((pos) => (
                  <div
                    key={pos.id}
                    className="rounded-none border border-border/40 bg-muted/10 text-xs overflow-hidden"
                  >
                    <div className="flex items-center justify-between p-2 gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-foreground">
                          {pos.jobTitle?.name || pos.jobTitle?.code || "Unknown Title"}
                        </span>
                        {pos.jobTitle?.code && (
                          <span className="text-[10px] text-muted-foreground">
                            ({pos.jobTitle.code})
                          </span>
                        )}
                        {pos.department && (
                          <Badge variant="outline" className="font-mono text-[10px]">
                            {pos.department.name}
                          </Badge>
                        )}
                        {pos.isPrimary && (
                          <Badge className="font-mono text-[10px] bg-primary/15 text-primary border-primary/30" variant="outline">
                            Primary
                          </Badge>
                        )}
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        {!pos.isPrimary && (
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            title="Set as Primary Position"
                            onClick={() => handleSetPrimaryPosition(pos.id)}
                          >
                            <RiStarLine className="size-3.5" />
                          </Button>
                        )}
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          title="Position Attributes"
                          onClick={() => togglePositionAttributes(pos.id)}
                          className={expandedPosId === pos.id ? "text-primary" : ""}
                        >
                          <RiSettings3Line className="size-3.5" />
                        </Button>
                        <Button
                          size="icon-xs"
                          variant="ghost"
                          onClick={() =>
                            setDeleteTarget({
                              kind: "position",
                              positionId: pos.id,
                              label: pos.jobTitle?.code || pos.jobTitle?.name || "position",
                            })
                          }
                          className="text-destructive hover:bg-destructive/10"
                        >
                          <RiDeleteBinLine className="size-3.5" />
                        </Button>
                      </div>
                    </div>

                    {expandedPosId === pos.id && (
                      <div className="border-t border-border/40 bg-background/50 p-2.5 space-y-2">
                        <div className="text-[11px] text-muted-foreground">
                          Position Attributes (e.g. license_number, consultation_fee, languages):
                        </div>
                        {Object.keys(posAttrs).length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {Object.entries(posAttrs).map(([k, v]) => (
                              <Badge key={k} variant="secondary" className="font-mono text-[11px] gap-1">
                                <span className="text-muted-foreground">{k}:</span>
                                <span>{typeof v === "object" ? JSON.stringify(v) : String(v)}</span>
                                <button
                                  type="button"
                                  onClick={() => setDeleteTarget({ kind: "attribute", key: k })}
                                  className="text-muted-foreground hover:text-destructive ml-1"
                                >
                                  &times;
                                </button>
                              </Badge>
                            ))}
                          </div>
                        )}
                        <form onSubmit={handleSetPositionAttribute} className="flex gap-2">
                          <Input
                            placeholder="Key (e.g. license_number)"
                            value={attrKey}
                            onChange={(e) => setAttrKey(e.target.value)}
                            className="h-7 text-xs font-mono flex-1"
                            required
                          />
                          <Input
                            placeholder='Value (e.g. DEN-12345 or ["EN","KH"])'
                            value={attrValue}
                            onChange={(e) => setAttrValue(e.target.value)}
                            className="h-7 text-xs font-mono flex-1"
                            required
                          />
                          <Button type="submit" size="sm" disabled={attrLoading} className="h-7 font-mono text-xs">
                            {attrLoading ? <RiLoader4Line className="size-3 animate-spin" /> : <RiAddLine className="size-3.5" />}
                          </Button>
                        </form>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAssignPosition} className="flex gap-2 pt-1">
              <select
                value={selectedJobTitle}
                onChange={(e) => setSelectedJobTitle(e.target.value)}
                className="h-8 rounded-none border border-input bg-background/90 dark:bg-black/25 px-2 text-xs font-mono text-foreground focus-visible:border-primary outline-none flex-1"
                required
              >
                <option value="">Select Job Title...</option>
                {jobTitles.map((jt) => (
                  <option key={jt.code} value={jt.code}>
                    {jt.name} ({jt.code})
                  </option>
                ))}
              </select>

              <select
                value={selectedDept}
                onChange={(e) => setSelectedDept(e.target.value)}
                className="h-8 rounded-none border border-input bg-background/90 dark:bg-black/25 px-2 text-xs font-mono text-foreground focus-visible:border-primary outline-none flex-1"
              >
                <option value="">Department (Optional)...</option>
                {departments.map((d) => (
                  <option key={d.code} value={d.code}>
                    {d.name}
                  </option>
                ))}
              </select>

              <Button type="submit" size="sm" disabled={posLoading || !selectedJobTitle} className="h-8 font-mono text-xs">
                {posLoading ? <RiLoader4Line className="size-3 animate-spin" /> : <RiAddLine className="size-3.5" />}
              </Button>
            </form>
          </div>

          {/* Shift Work Schedules */}
          <div className="space-y-2">
            <h4 className="font-heading font-semibold text-sm flex items-center gap-1.5">
              <RiTimeLine className="size-4 text-primary" />
              Work Schedules ({schedules.length})
            </h4>

            {schedules.length === 0 ? (
              <p className="text-xs text-muted-foreground italic">No shift work schedules assigned.</p>
            ) : (
              <div className="space-y-1.5">
                {schedules.map((s) => (
                  <div
                    key={s.id}
                    className="p-2 rounded-none border border-border/40 bg-muted/10 text-xs"
                  >
                    {editingSchedId === s.id ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={editDay}
                          onChange={(e) => setEditDay(Number(e.target.value))}
                          className="h-7 rounded-none border border-input bg-background px-2 text-xs font-mono"
                        >
                          {DAYS.map((name, i) => (
                            <option key={name} value={i}>
                              {name}
                            </option>
                          ))}
                        </select>
                        <Input
                          type="time"
                          value={editStart}
                          onChange={(e) => setEditStart(e.target.value)}
                          className="h-7 text-xs font-mono w-24"
                        />
                        <Input
                          type="time"
                          value={editEnd}
                          onChange={(e) => setEditEnd(e.target.value)}
                          className="h-7 text-xs font-mono w-24"
                        />
                        <label className="flex items-center gap-1 text-[11px]">
                          <input
                            type="checkbox"
                            checked={editActive}
                            onChange={(e) => setEditActive(e.target.checked)}
                          />
                          Active
                        </label>
                        <Button
                          type="button"
                          size="icon-xs"
                          variant="ghost"
                          onClick={() => handleSaveSchedule(s.id)}
                          className="text-emerald-600"
                        >
                          <RiCheckLine className="size-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="icon-xs"
                          variant="ghost"
                          onClick={() => setEditingSchedId(null)}
                        >
                          <RiCloseLine className="size-3.5" />
                        </Button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-foreground">
                            {DAYS[s.dayOfWeek] || `Day ${s.dayOfWeek}`}
                          </span>
                          <span className="text-muted-foreground">
                            {s.startTime.slice(0, 5)} &ndash; {s.endTime.slice(0, 5)}
                          </span>
                          <Badge
                            variant="outline"
                            className={`text-[10px] ${
                              s.isActive
                                ? "border-emerald-500/40 text-emerald-600 dark:text-emerald-400"
                                : "text-muted-foreground"
                            }`}
                          >
                            {s.isActive ? "Active" : "Paused"}
                          </Badge>
                        </div>
                        <div className="flex items-center gap-1">
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            onClick={() => startEditSchedule(s)}
                          >
                            <RiEditLine className="size-3.5" />
                          </Button>
                          <Button
                            size="icon-xs"
                            variant="ghost"
                            onClick={() =>
                              setDeleteTarget({
                                kind: "schedule",
                                scheduleId: s.id,
                                label: DAYS[s.dayOfWeek] || "shift",
                              })
                            }
                            className="text-destructive hover:bg-destructive/10"
                          >
                            <RiDeleteBinLine className="size-3.5" />
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAddSchedule} className="flex gap-2 pt-1 items-center">
              <select
                value={dayOfWeek}
                onChange={(e) => setDayOfWeek(Number(e.target.value))}
                className="h-8 rounded-none border border-input bg-background/90 dark:bg-black/25 px-2 text-xs font-mono text-foreground focus-visible:border-primary outline-none w-32"
              >
                {DAYS.map((name, i) => (
                  <option key={name} value={i}>
                    {name}
                  </option>
                ))}
              </select>
              <Input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="h-8 text-xs font-mono w-28"
                required
              />
              <span className="text-muted-foreground">to</span>
              <Input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="h-8 text-xs font-mono w-28"
                required
              />
              <Button type="submit" size="sm" disabled={schedLoading} className="h-8 font-mono text-xs">
                {schedLoading ? <RiLoader4Line className="size-3 animate-spin" /> : <RiAddLine className="size-3.5" />}
              </Button>
            </form>
          </div>

          {/* Schedule Overrides */}
          <div className="space-y-2">
            <h4 className="font-heading font-semibold text-sm">
              Date Overrides & Holidays ({overrides.length})
            </h4>
            {overrides.length > 0 && (
              <div className="space-y-1">
                {overrides.map((ov) => (
                  <div
                    key={ov.id}
                    className="flex items-center justify-between p-2 rounded-none border border-border/40 bg-muted/10 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{ov.date}</span>
                      <Badge variant="outline" className="text-[10px]">
                        {ov.isAvailable ? "Special Shift" : "Day Off"}
                      </Badge>
                      {ov.reason && <span className="text-muted-foreground">{ov.reason}</span>}
                    </div>
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      onClick={() =>
                        setDeleteTarget({
                          kind: "override",
                          overrideId: ov.id,
                          date: ov.date,
                        })
                      }
                      className="text-destructive hover:bg-destructive/10"
                    >
                      <RiDeleteBinLine className="size-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
            <form onSubmit={handleAddOverride} className="flex flex-wrap gap-2 pt-1 items-center">
              <Input
                type="date"
                value={ovDate}
                onChange={(e) => setOvDate(e.target.value)}
                className="h-8 text-xs font-mono w-36"
                required
              />
              <select
                value={ovAvailable ? "true" : "false"}
                onChange={(e) => setOvAvailable(e.target.value === "true")}
                className="h-8 rounded-none border border-input bg-background/90 dark:bg-black/25 px-2 text-xs font-mono"
              >
                <option value="false">Day Off / Holiday</option>
                <option value="true">Available</option>
              </select>
              <Input
                placeholder="Reason (e.g. Holiday)"
                value={ovReason}
                onChange={(e) => setOvReason(e.target.value)}
                className="h-8 text-xs font-mono flex-1 min-w-[140px]"
              />
              <Button type="submit" size="sm" disabled={ovLoading} className="h-8 font-mono text-xs">
                {ovLoading ? <RiLoader4Line className="size-3 animate-spin" /> : <RiAddLine className="size-3.5" />}
              </Button>
            </form>
          </div>

          {/* Leave Requests & Balances */}
          <div className="space-y-2">
            <h4 className="font-heading font-semibold text-sm">
              Leave Requests ({leaves.length})
            </h4>
            {leaveBalance && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {leaveBalance.items.map((item) => (
                  <div
                    key={item.leaveType}
                    className="rounded-none border border-border/50 bg-muted/20 p-2 text-xs font-mono"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-foreground">{item.leaveType}</span>
                      <span className="text-[11px] text-primary font-semibold">
                        {item.remainingDays}d left
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-muted-foreground">
                      Used {item.usedDays} / {item.allowanceDays}d
                      {item.pendingDays > 0 ? ` (${item.pendingDays}d pending)` : ""}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {leaves.length > 0 && (
              <div className="space-y-1 max-h-32 overflow-y-auto">
                {leaves.map((lv) => (
                  <div
                    key={lv.id}
                    className="flex items-center justify-between p-2 rounded-none border border-border/40 bg-muted/10 text-xs"
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary" className="text-[10px]">
                        {lv.leaveType}
                      </Badge>
                      <span>
                        {lv.startDate} &rarr; {lv.endDate}
                      </span>
                      {lv.createdAt && (
                        <span className="text-[10px] text-muted-foreground">
                          Requested{" "}
                          {new Date(lv.createdAt).toLocaleString(undefined, {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      )}
                      {lv.reason && <span className="text-muted-foreground truncate max-w-[160px]">{lv.reason}</span>}
                      {lv.attachmentDataUrl && (
                        <LeaveAttachmentPreview
                          name={lv.attachmentName}
                          mimeType={lv.attachmentMimeType}
                          dataUrl={lv.attachmentDataUrl}
                        />
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {lv.reviewedBy && (
                        <span className="text-[10px] text-muted-foreground">
                          by {lv.reviewedBy.fullName || lv.reviewedBy.email}
                          {lv.reviewedAt
                            ? ` · ${new Date(lv.reviewedAt).toLocaleString(undefined, {
                                year: "numeric",
                                month: "short",
                                day: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}`
                            : ""}
                        </span>
                      )}
                      <Badge variant="outline" className="text-[10px]">
                        {lv.status}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <form onSubmit={handleRequestLeave} className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
              <select
                value={leaveType}
                onChange={(e) => setLeaveType(e.target.value as LeaveType)}
                className="h-8 rounded-none border border-input bg-background/90 dark:bg-black/25 px-2 text-xs font-mono sm:col-span-3"
              >
                <option value="ANNUAL">ANNUAL</option>
                <option value="SICK">SICK</option>
                <option value="UNPAID">UNPAID</option>
                <option value="MATERNITY">MATERNITY</option>
                <option value="OTHER">OTHER</option>
              </select>
              <Input
                type="date"
                value={leaveStart}
                onChange={(e) => setLeaveStart(e.target.value)}
                className="h-8 text-xs font-mono sm:col-span-3"
                required
              />
              <Input
                type="date"
                value={leaveEnd}
                onChange={(e) => setLeaveEnd(e.target.value)}
                className="h-8 text-xs font-mono sm:col-span-3"
                required
              />
              <Input
                placeholder="Reason"
                value={leaveReason}
                onChange={(e) => setLeaveReason(e.target.value)}
                className="h-8 text-xs font-mono sm:col-span-2"
              />
              <Button type="submit" size="sm" disabled={leaveLoading} className="h-8 font-mono text-xs sm:col-span-1">
                {leaveLoading ? <RiLoader4Line className="size-3 animate-spin" /> : <RiAddLine className="size-3.5" />}
              </Button>
              <div className="sm:col-span-12 flex items-center gap-2 pt-0.5">
                <input
                  ref={leaveFileInputRef}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,application/pdf,image/png,image/jpeg"
                  onChange={handleLeaveFileChange}
                  className="text-[11px] font-mono text-muted-foreground file:mr-2 file:rounded-none file:border file:border-border file:bg-muted file:px-2 file:py-1 file:text-[11px] file:font-mono file:text-foreground"
                />
                {leaveAttachment && (
                  <span className="text-[11px] font-mono text-primary truncate">
                    Attached: {leaveAttachment.name}
                  </span>
                )}
              </div>
            </form>
          </div>

          {/* Documents & Contracts */}
          <div className="space-y-3 pt-2 border-t border-border/50">
            <h4 className="text-xs font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <RiFileTextLine className="size-3.5" />
              Documents &amp; Contracts
            </h4>
            {documents.length === 0 ? (
              <p className="text-xs font-mono text-muted-foreground">
                No documents uploaded yet.
              </p>
            ) : (
              <div className="space-y-2">
                {documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-none border border-border/40 bg-muted/10 text-xs font-mono"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-foreground truncate">
                          {doc.title}
                        </span>
                        <Badge variant="secondary" className="text-[10px] uppercase">
                          {doc.docType.replace("_", " ")}
                        </Badge>
                        {getExpiryBadge(doc.expiryDate)}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
                        <span className="truncate max-w-[200px]">{doc.fileName}</span>
                        <span>&middot;</span>
                        <span>{formatFileSize(doc.fileSize)}</span>
                        {doc.notes && (
                          <>
                            <span>&middot;</span>
                            <span className="truncate max-w-[200px]">{doc.notes}</span>
                          </>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        title="Preview"
                        disabled={docActionId === doc.id}
                        onClick={() => handlePreviewDocument(doc)}
                      >
                        {docActionId === doc.id ? (
                          <RiLoader4Line className="size-3.5 animate-spin" />
                        ) : (
                          <RiEyeLine className="size-3.5" />
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        title="Download"
                        disabled={docActionId === doc.id}
                        onClick={() => handleDownloadDocument(doc)}
                      >
                        <RiDownload2Line className="size-3.5" />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        title="Delete"
                        disabled={docActionId === doc.id}
                        onClick={() =>
                          setDeleteTarget({
                            kind: "document",
                            docId: doc.id,
                            title: doc.title,
                          })
                        }
                        className="text-destructive hover:text-destructive"
                      >
                        <RiDeleteBinLine className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleUploadDocument} className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
              <Input
                placeholder="Document title (e.g. Employment Contract)"
                value={docTitle}
                onChange={(e) => setDocTitle(e.target.value)}
                className="h-8 text-xs font-mono sm:col-span-5"
                required
              />
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as EmployeeDocumentType)}
                className="h-8 rounded-none border border-input bg-background/90 dark:bg-black/25 px-2 text-xs font-mono sm:col-span-3"
              >
                <option value="contract">Contract</option>
                <option value="id_card">ID Card</option>
                <option value="certificate">Certificate</option>
                <option value="other">Other</option>
              </select>
              <Input
                type="date"
                title="Expiry date (optional)"
                value={docExpiryDate}
                onChange={(e) => setDocExpiryDate(e.target.value)}
                className="h-8 text-xs font-mono sm:col-span-4"
              />
              <Input
                placeholder="Notes (optional)"
                value={docNotes}
                onChange={(e) => setDocNotes(e.target.value)}
                className="h-8 text-xs font-mono sm:col-span-6"
              />
              <div className="sm:col-span-4 flex items-center">
                <input
                  ref={docFileInputRef}
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                  onChange={handleDocFileChange}
                  required
                  className="w-full text-[11px] font-mono text-muted-foreground file:mr-2 file:rounded-none file:border file:border-border file:bg-muted file:px-2 file:py-1 file:text-[11px] file:font-mono file:text-foreground"
                />
              </div>
              <Button
                type="submit"
                size="sm"
                disabled={docLoading || !docTitle.trim() || !docFile}
                className="h-8 font-mono text-xs sm:col-span-2"
              >
                {docLoading ? (
                  <RiLoader4Line className="size-3.5 animate-spin" />
                ) : (
                  <>
                    <RiAddLine className="size-3.5 mr-1" />
                    Upload
                  </>
                )}
              </Button>
            </form>
          </div>
        </div>
      </DialogContent>

      <Dialog open={Boolean(previewDoc)} onOpenChange={(o) => !o && setPreviewDoc(null)}>
        <DialogContent className="sm:max-w-3xl max-h-[90vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="font-heading text-base truncate pr-6">
              {previewDoc?.name}
            </DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-auto rounded-none border border-border/50 bg-muted/20 p-2 flex items-center justify-center">
            {previewDoc?.mimeType === "application/pdf" ? (
              <iframe
                src={previewDoc.dataUrl}
                title={previewDoc.name}
                className="w-full h-[65vh] rounded-none border-0 bg-white"
              />
            ) : previewDoc ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={previewDoc.dataUrl}
                alt={previewDoc.name}
                className="max-h-[65vh] w-auto rounded-none object-contain"
              />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(next) => {
          if (!next) setDeleteTarget(null)
        }}
        title={
          deleteTarget?.kind === "position"
            ? "Remove Position Assignment"
            : deleteTarget?.kind === "attribute"
              ? "Delete Position Attribute"
              : deleteTarget?.kind === "schedule"
                ? "Delete Work Schedule"
                : deleteTarget?.kind === "override"
                  ? "Delete Schedule Override"
                  : "Delete Employee Document"
        }
        description={
          deleteTarget?.kind === "position" ? (
            <>
              Remove position <strong className="text-foreground">{deleteTarget.label}</strong>{" "}
              from {employee.fullName}?
            </>
          ) : deleteTarget?.kind === "attribute" ? (
            <>
              Delete dynamic attribute{" "}
              <code className="font-mono text-foreground">{deleteTarget.key}</code>?
            </>
          ) : deleteTarget?.kind === "schedule" ? (
            <>
              Delete <strong className="text-foreground">{deleteTarget.label}</strong> shift
              schedule for {employee.fullName}?
            </>
          ) : deleteTarget?.kind === "override" ? (
            <>
              Delete schedule override for{" "}
              <code className="font-mono text-foreground">{deleteTarget.date}</code>?
            </>
          ) : (
            <>
              Delete employee document{" "}
              <strong className="text-foreground">{deleteTarget?.title}</strong>?
            </>
          )
        }
        confirmText={
          deleteTarget?.kind === "attribute"
            ? deleteTarget.key
            : deleteTarget?.kind === "override"
              ? deleteTarget.date
              : "DELETE"
        }
        confirmButtonLabel="Confirm Delete"
        onConfirm={handleConfirmDeleteTarget}
      />
    </Dialog>
  )
}
