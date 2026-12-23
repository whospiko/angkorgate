"use client"

import * as React from "react"
import { usePathname, useRouter } from "next/navigation"
import {
  RiAddLine,
  RiCalendarCheckLine,
  RiCheckLine,
  RiDeleteBinLine,
  RiDownload2Line,
  RiEditLine,
  RiLoader4Line,
  RiLoginBoxLine,
  RiLogoutBoxLine,
  RiMapPinLine,
  RiRefreshLine,
  RiSettings3Line,
  RiShieldCheckLine,
  RiTimeLine,
  RiWifiLine,
} from "@remixicon/react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  clockInEmployeeAction,
  clockOutEmployeeAction,
  createAttendancePolicyAction,
  deleteAttendancePolicyAction,
  exportAttendanceCsvAction,
  getAttendanceClientIpAction,
  getAttendanceLogsAction,
  getAttendancePoliciesAction,
  getAttendanceSummaryAction,
  getAttendanceTimesheetAction,
  restoreAttendanceLogAction,
  softDeleteAttendanceLogAction,
  updateAttendanceLogAction,
  updateAttendancePolicyAction,
} from "../server/employees-actions"
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog"
import type {
  AttendanceLog,
  AttendancePolicy,
  AttendanceSessionRule,
  AttendanceSummary,
  AttendanceTimesheetResult,
  Department,
  Employee,
} from "../types/employees.types"
import { useAppContext } from "@/features/apps/components/app-context"
import type { AppSetting } from "@/features/apps/types/apps.types"
import { GpsMapPicker } from "./gps-map-picker"
import { HrAppScopeBadge, HrAppScopeBar, HrAppScopeSelect } from "./hr-app-scope-bar"

interface AttendanceManagerProps {
  initialPolicies: AttendancePolicy[]
  initialLogs: AttendanceLog[]
  initialSummary: AttendanceSummary | null
  employees: Employee[]
  departments: Department[]
  apps?: AppSetting[]
  initialAppFilter?: string
}

const PRESETS: Record<string, { name: string; sessions: AttendanceSessionRule[] }> = {
  SINGLE: {
    name: "Full Day (1x Check-In / Out)",
    sessions: [{ label: "Full Day", checkInTime: "08:00", checkOutTime: "17:00" }],
  },
  SPLIT: {
    name: "Split Shift (2x Check-In / Out)",
    sessions: [
      { label: "Morning", checkInTime: "08:00", checkOutTime: "11:00" },
      { label: "Afternoon", checkInTime: "13:00", checkOutTime: "17:00" },
    ],
  },
}

const selectClass =
  "h-8 rounded-none border border-input bg-background px-2.5 text-xs font-mono text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"

export function AttendanceManager({
  initialPolicies,
  initialLogs,
  initialSummary,
  employees,
  departments,
  apps = [],
  initialAppFilter = "all",
}: AttendanceManagerProps) {
  const router = useRouter()
  const pathname = usePathname()
  const { switchApp } = useAppContext()
  const [selectedApp, setSelectedApp] = React.useState(initialAppFilter || "all")
  const [policies, setPolicies] = React.useState<AttendancePolicy[]>(initialPolicies)
  const [logs, setLogs] = React.useState<AttendanceLog[]>(initialLogs)
  const [summary, setSummary] = React.useState<AttendanceSummary | null>(initialSummary)
  const [banner, setBanner] = React.useState<{ type: "ok" | "err"; text: string } | null>(null)
  const [isPending, startTransition] = React.useTransition()
  const [activeTab, setActiveTab] = React.useState<string>("live")

  const activeAppScope = selectedApp !== "all" ? selectedApp : undefined
  const activeCreateDefaultApp =
    selectedApp !== "all" && selectedApp !== "_global" ? selectedApp : ""

  // Policy Builder Modal State
  const [editingPolicyId, setEditingPolicyId] = React.useState<string | null>(null)
  const [showBuilder, setShowBuilder] = React.useState(false)
  const [policyName, setPolicyName] = React.useState(PRESETS.SPLIT.name)
  const [departmentId, setDepartmentId] = React.useState("")
  const [policyAppCode, setPolicyAppCode] = React.useState(activeCreateDefaultApp)
  const [graceMinutes, setGraceMinutes] = React.useState(5)
  const [earlyLeaveGraceMinutes, setEarlyLeaveGraceMinutes] = React.useState(5)
  const [isDefault, setIsDefault] = React.useState(true)
  const [isActive, setIsActive] = React.useState(true)
  const [allowSelfServiceWeb, setAllowSelfServiceWeb] = React.useState(true)
  const [restrictByIp, setRestrictByIp] = React.useState(false)
  const [allowedIpsText, setAllowedIpsText] = React.useState("")
  const [requireGeofence, setRequireGeofence] = React.useState(false)
  const [officeLatitude, setOfficeLatitude] = React.useState("")
  const [officeLongitude, setOfficeLongitude] = React.useState("")
  const [geofenceRadiusMeters, setGeofenceRadiusMeters] = React.useState(100)
  const [showMapPicker, setShowMapPicker] = React.useState(false)
  const [sessions, setSessions] = React.useState<AttendanceSessionRule[]>(PRESETS.SPLIT.sessions)

  // Live Clock-In / Out State
  const [selectedEmpId, setSelectedEmpId] = React.useState(employees[0]?.id ?? "")
  const [clockNote, setClockNote] = React.useState("")
  const [filterEmpId, setFilterEmpId] = React.useState("")
  const [showDeleted, setShowDeleted] = React.useState(false)
  const [deleteLogTarget, setDeleteLogTarget] = React.useState<AttendanceLog | null>(null)
  const [deletePolicyTarget, setDeletePolicyTarget] = React.useState<AttendancePolicy | null>(null)
  const [deleteReason, setDeleteReason] = React.useState("")

  // Edit Attendance Log Dialog State
  const [editingLog, setEditingLog] = React.useState<AttendanceLog | null>(null)
  const [editClockIn, setEditClockIn] = React.useState("")
  const [editClockOut, setEditClockOut] = React.useState("")
  const [editStatus, setEditStatus] = React.useState<"ON_TIME" | "LATE">("ON_TIME")
  const [editNotes, setEditNotes] = React.useState("")
  const [editReason, setEditReason] = React.useState("")

  // Monthly Timesheet State
  const [timesheetMonth, setTimesheetMonth] = React.useState(() =>
    new Date().toISOString().slice(0, 7)
  )
  const [timesheetDept, setTimesheetDept] = React.useState("")
  const [timesheet, setTimesheet] = React.useState<AttendanceTimesheetResult | null>(null)

  const departmentNameById = React.useMemo(() => {
    const map = new Map<string, string>()
    for (const d of departments) {
      if (d.id) map.set(d.id, d.name)
    }
    return map
  }, [departments])

  const resetBuilder = (presetKey: "SINGLE" | "SPLIT" = "SPLIT", openModal = true) => {
    setEditingPolicyId(null)
    const preset = PRESETS[presetKey]
    setPolicyName(preset.name)
    setSessions(preset.sessions.map((s) => ({ ...s })))
    setDepartmentId("")
    setPolicyAppCode(activeCreateDefaultApp)
    setGraceMinutes(5)
    setEarlyLeaveGraceMinutes(5)
    setIsDefault(policies.length === 0)
    setIsActive(true)
    setAllowSelfServiceWeb(true)
    setRestrictByIp(false)
    setAllowedIpsText("")
    setRequireGeofence(false)
    setOfficeLatitude("")
    setOfficeLongitude("")
    setGeofenceRadiusMeters(100)
    setShowMapPicker(false)
    if (openModal) setShowBuilder(true)
  }

  const applyPresetInModal = (presetKey: "SINGLE" | "SPLIT") => {
    const preset = PRESETS[presetKey]
    setPolicyName(preset.name)
    setSessions(preset.sessions.map((s) => ({ ...s })))
  }

  const startEditPolicy = (policy: AttendancePolicy) => {
    const ips = policy.allowedIps || []
    setEditingPolicyId(policy.id)
    setPolicyName(policy.name)
    setDepartmentId(policy.departmentId ?? "")
    setPolicyAppCode(policy.appCode ?? "")
    setGraceMinutes(policy.graceMinutes ?? 5)
    setEarlyLeaveGraceMinutes(policy.earlyLeaveGraceMinutes ?? 5)
    setIsDefault(policy.isDefault)
    setIsActive(policy.isActive)
    setAllowSelfServiceWeb(policy.allowSelfServiceWeb ?? true)
    setRestrictByIp(ips.length > 0)
    setAllowedIpsText(ips.join(", "))
    setRequireGeofence(policy.requireGeofence ?? false)
    setOfficeLatitude(
      typeof policy.officeLatitude === "number" ? String(policy.officeLatitude) : ""
    )
    setOfficeLongitude(
      typeof policy.officeLongitude === "number" ? String(policy.officeLongitude) : ""
    )
    setGeofenceRadiusMeters(policy.geofenceRadiusMeters ?? 100)
    setShowMapPicker(false)
    setSessions(
      policy.sessions?.length
        ? policy.sessions.map((s) => ({ ...s }))
        : [{ label: "Session 1", checkInTime: "08:00", checkOutTime: "17:00" }]
    )
    setShowBuilder(true)
  }

  const refreshAttendanceData = async (
    empFilter = filterEmpId,
    includeDel = showDeleted
  ) => {
    const [nextPolicies, nextLogs, nextSummary] = await Promise.all([
      getAttendancePoliciesAction(activeAppScope),
      getAttendanceLogsAction(empFilter || undefined, includeDel, activeAppScope),
      getAttendanceSummaryAction({
        ...(empFilter ? { employeeId: empFilter } : {}),
        appCode: activeAppScope,
      }),
    ])
    setPolicies(nextPolicies)
    setLogs(nextLogs)
    setSummary(nextSummary)
  }

  const handleSelectApp = (nextApp: string) => {
    setSelectedApp(nextApp)
    void switchApp(nextApp)
    const qs = nextApp && nextApp !== "all" ? `?app=${encodeURIComponent(nextApp)}` : ""
    router.push(`${pathname}${qs}`)
  }

  const handleConfirmDeleteLog = async () => {
    if (!deleteLogTarget) return { success: false, message: "No attendance log selected." }
    setBanner(null)
    const res = await softDeleteAttendanceLogAction(deleteLogTarget.id, deleteReason)
    if (!res.success) {
      return { success: false, message: res.message || "Failed to delete attendance log" }
    }
    setDeleteReason("")
    setBanner({ type: "ok", text: "Attendance log soft-deleted (audit tracked)." })
    await refreshAttendanceData()
    return { success: true }
  }

  const handleRestoreLog = (logId: string) => {
    setBanner(null)
    startTransition(async () => {
      const res = await restoreAttendanceLogAction(logId)
      if (!res.success) {
        setBanner({ type: "err", text: res.message || "Failed to restore attendance log" })
        return
      }
      setBanner({ type: "ok", text: "Attendance log restored." })
      await refreshAttendanceData()
    })
  }

  const toLocalDateTimeInput = (iso?: string | null) => {
    if (!iso) return ""
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ""
    const pad = (n: number) => String(n).padStart(2, "0")
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
  }

  const openEditLog = (log: AttendanceLog) => {
    setEditingLog(log)
    setEditClockIn(toLocalDateTimeInput(log.clockInAt))
    setEditClockOut(toLocalDateTimeInput(log.clockOutAt))
    setEditStatus(log.status === "LATE" ? "LATE" : "ON_TIME")
    setEditNotes(log.notes || "")
    setEditReason("")
  }

  const handleSaveEditLog = (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingLog) return
    if (!editReason.trim()) {
      setBanner({ type: "err", text: "Please provide a correction reason for audit trail." })
      return
    }
    setBanner(null)
    startTransition(async () => {
      const res = await updateAttendanceLogAction(editingLog.id, {
        clockInAt: editClockIn ? new Date(editClockIn).toISOString() : undefined,
        clockOutAt: editClockOut ? new Date(editClockOut).toISOString() : null,
        status: editStatus,
        notes: editNotes.trim() || null,
        reason: editReason.trim(),
      })
      if (!res.success) {
        setBanner({ type: "err", text: res.message || "Failed to update attendance log" })
        return
      }
      setEditingLog(null)
      setBanner({ type: "ok", text: "Attendance log corrected and audit logged." })
      await refreshAttendanceData()
    })
  }

  const handleLoadTimesheet = (month = timesheetMonth, dept = timesheetDept) => {
    startTransition(async () => {
      const data = await getAttendanceTimesheetAction(month, dept || undefined, activeAppScope)
      setTimesheet(data)
    })
  }

  const handleExportTimesheetCsv = () => {
    if (!timesheet || timesheet.items.length === 0) return
    const headers = [
      "employeeCode",
      "fullName",
      "department",
      "jobTitle",
      "workedDays",
      "sessionsCount",
      "regularHours",
      "overtimeHours",
      "totalHours",
      "lateCount",
      "lateMinutes",
      "leaveDays",
    ]
    const rows = timesheet.items.map((item) => [
      item.employeeCode,
      item.fullName,
      item.departmentName ?? "",
      item.jobTitleName ?? "",
      item.workedDays,
      item.sessionsCount,
      item.regularHours,
      item.overtimeHours,
      item.totalHours,
      item.lateCount,
      item.lateMinutes,
      item.leaveDays,
    ])
    const csv = [headers, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n")
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `timesheet-${timesheet.month}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleUseCurrentLocation = () => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setBanner({ type: "err", text: "Browser geolocation is not available." })
      return
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setOfficeLatitude(pos.coords.latitude.toFixed(6))
        setOfficeLongitude(pos.coords.longitude.toFixed(6))
        setRequireGeofence(true)
        setShowMapPicker(true)
      },
      () => {
        setBanner({ type: "err", text: "Unable to read GPS location. Allow location permission in browser." })
      },
      { enableHighAccuracy: true, timeout: 6000 }
    )
  }

  const handleDetectCurrentIp = () => {
    setBanner(null)
    startTransition(async () => {
      const ip = await getAttendanceClientIpAction()
      if (!ip) {
        setBanner({ type: "err", text: "Unable to detect server-seen IP." })
        return
      }
      setRestrictByIp(true)
      const existing = allowedIpsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
      if (!existing.includes(ip)) {
        setAllowedIpsText([...existing, ip].join(", "))
      }
      setBanner({ type: "ok", text: `Detected server-seen IP: ${ip}` })
    })
  }

  const handleSavePolicy = (e: React.FormEvent) => {
    e.preventDefault()
    setBanner(null)
    startTransition(async () => {
      const parsedIps = restrictByIp
        ? allowedIpsText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean)
        : []
      const parsedLat = requireGeofence && officeLatitude.trim() ? Number(officeLatitude.trim()) : null
      const parsedLng = requireGeofence && officeLongitude.trim() ? Number(officeLongitude.trim()) : null

      const payload = {
        name: policyName.trim(),
        departmentId: departmentId || null,
        appCode: policyAppCode || null,
        isDefault,
        graceMinutes: Number(graceMinutes) || 0,
        earlyLeaveGraceMinutes: Number(earlyLeaveGraceMinutes) || 0,
        isActive,
        allowSelfServiceWeb,
        allowedIps: parsedIps.length > 0 ? parsedIps : null,
        requireGeofence,
        officeLatitude: parsedLat,
        officeLongitude: parsedLng,
        geofenceRadiusMeters: Number(geofenceRadiusMeters) || 100,
        sessions: sessions.map((s, idx) => ({
          label: s.label.trim() || `Session ${idx + 1}`,
          checkInTime: s.checkInTime,
          checkOutTime: s.checkOutTime,
        })),
      }
      const res = editingPolicyId
        ? await updateAttendancePolicyAction(editingPolicyId, payload)
        : await createAttendancePolicyAction(payload)

      if (!res.success) {
        setBanner({ type: "err", text: res.message || "Failed to save policy" })
        return
      }
      setBanner({
        type: "ok",
        text: editingPolicyId ? "Attendance policy updated." : "Attendance policy created.",
      })
      setShowBuilder(false)
      setEditingPolicyId(null)
      setActiveTab("policies")
      await refreshAttendanceData()
    })
  }

  const handleConfirmDeletePolicy = async () => {
    if (!deletePolicyTarget) return { success: false, message: "No policy selected." }
    setBanner(null)
    const res = await deleteAttendancePolicyAction(deletePolicyTarget.id)
    if (!res.success) {
      return { success: false, message: res.message || "Failed to delete policy" }
    }
    setBanner({ type: "ok", text: "Attendance policy deleted." })
    await refreshAttendanceData()
    return { success: true }
  }

  const handleClock = (mode: "in" | "out") => {
    if (!selectedEmpId) return
    setBanner(null)
    startTransition(async () => {
      const res =
        mode === "in"
          ? await clockInEmployeeAction(selectedEmpId, clockNote)
          : await clockOutEmployeeAction(selectedEmpId, clockNote)
      if (!res.success) {
        setBanner({ type: "err", text: res.message || `Clock-${mode} failed` })
        return
      }
      setClockNote("")
      setBanner({
        type: "ok",
        text: mode === "in" ? "Clock-in recorded." : "Clock-out recorded.",
      })
      await refreshAttendanceData()
    })
  }

  const handleExportCsv = () => {
    startTransition(async () => {
      const res = await exportAttendanceCsvAction({
        ...(filterEmpId ? { employeeId: filterEmpId } : {}),
        appCode: activeAppScope,
      })
      if (!res.success || !res.data) {
        setBanner({ type: "err", text: res.message || "Export failed" })
        return
      }
      const blob = new Blob([res.data.csv], { type: res.data.contentType || "text/csv" })
      const url = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = url
      a.download = res.data.filename || "attendance.csv"
      a.click()
      URL.revokeObjectURL(url)
    })
  }

  const activePoliciesCount = policies.filter((p) => p.isActive).length

  return (
    <div className="space-y-5">
      {/* Clean Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight">
            Attendance &amp; Policies
          </h1>
          <p className="text-xs font-mono text-muted-foreground">
            Daily check-ins, monthly payroll timesheets, and shift/geofence policies.
          </p>
        </div>
        <Button type="button" size="sm" onClick={() => resetBuilder("SPLIT", true)}>
          <RiAddLine className="mr-1.5 size-4" />
          New Policy
        </Button>
      </div>

      <HrAppScopeBar
        apps={apps}
        selectedApp={selectedApp}
        onSelectApp={handleSelectApp}
        scopeLabel="attendance policies, logs, and timesheets"
        activeCount={logs.length}
      />

      {banner && (
        <div
          className={`rounded-none border px-3.5 py-2 text-xs font-mono flex items-center justify-between gap-2 ${
            banner.type === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300"
          }`}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-current/70 hover:text-current text-[11px]"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Compact Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="py-3">
          <CardHeader className="py-0 px-4">
            <CardDescription className="font-mono text-[11px] uppercase">
              Active Policies
            </CardDescription>
            <CardTitle className="font-heading text-xl">{activePoliciesCount}</CardTitle>
          </CardHeader>
        </Card>
        <Card className="py-3">
          <CardHeader className="py-0 px-4">
            <CardDescription className="font-mono text-[11px] uppercase">
              Attendance Logs
            </CardDescription>
            <CardTitle className="font-heading text-xl">
              {summary?.totalLogs ?? logs.length}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card className="py-3">
          <CardHeader className="py-0 px-4">
            <CardDescription className="font-mono text-[11px] uppercase">
              On-Time / Late
            </CardDescription>
            <CardTitle className="font-heading text-xl">
              {summary?.onTimeCount ?? 0}{" "}
              <span className="text-xs font-mono text-amber-600 dark:text-amber-400">
                / {summary?.lateCount ?? 0} late
              </span>
            </CardTitle>
          </CardHeader>
        </Card>
        <Card className="py-3">
          <CardHeader className="py-0 px-4">
            <CardDescription className="font-mono text-[11px] uppercase">
              Worked Hours
            </CardDescription>
            <CardTitle className="font-heading text-xl">
              {summary?.totalWorkedHours ?? 0}h
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      {/* Focused Workspace Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList className="bg-muted/50 border border-border/60 p-1 h-auto flex-wrap">
          <TabsTrigger value="live" className="gap-1.5 font-mono text-xs px-3 py-1.5">
            <RiTimeLine className="size-3.5" />
            Live Attendance
            <Badge variant="secondary" className="font-mono text-[10px] px-1.5 py-0 h-4">
              {logs.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="policies" className="gap-1.5 font-mono text-xs px-3 py-1.5">
            <RiSettings3Line className="size-3.5" />
            Policies &amp; Geofencing
            <Badge variant="secondary" className="font-mono text-[10px] px-1.5 py-0 h-4">
              {policies.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger value="timesheet" className="gap-1.5 font-mono text-xs px-3 py-1.5">
            <RiCalendarCheckLine className="size-3.5" />
            Monthly Timesheet
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: LIVE ATTENDANCE CLOCK & LOGS */}
        <TabsContent value="live" className="mt-0 space-y-4 focus-visible:outline-none">
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-3">
              <div>
                <CardTitle className="font-heading text-base flex items-center gap-2">
                  <RiTimeLine className="size-4 text-primary" />
                  Live Attendance Clock &amp; Logs
                </CardTitle>
                <CardDescription className="text-xs font-mono">
                  Record staff check-ins/outs or review daily attendance logs.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex items-center gap-1.5 rounded-none border border-border/60 bg-muted/30 px-2.5 py-1 text-xs font-mono cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showDeleted}
                    onChange={(e) => {
                      const next = e.target.checked
                      setShowDeleted(next)
                      startTransition(async () => {
                        await refreshAttendanceData(filterEmpId, next)
                      })
                    }}
                    className="rounded-none border-input"
                  />
                  Show Deleted
                </label>
                <select
                  value={filterEmpId}
                  onChange={(e) => {
                    const next = e.target.value
                    setFilterEmpId(next)
                    startTransition(async () => {
                      await refreshAttendanceData(next, showDeleted)
                    })
                  }}
                  className={selectClass}
                >
                  <option value="">All Staff</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.fullName} ({e.employeeCode})
                    </option>
                  ))}
                </select>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isPending}
                  onClick={handleExportCsv}
                >
                  <RiDownload2Line className="mr-1.5 size-4" />
                  Export CSV
                </Button>
              </div>
            </CardHeader>

            <CardContent className="space-y-4">
              {/* Quick Clock Bar */}
              <div className="flex flex-wrap items-center gap-2 rounded-none border border-border/60 bg-muted/20 p-3">
                <select
                  value={selectedEmpId}
                  onChange={(e) => setSelectedEmpId(e.target.value)}
                  className={`${selectClass} min-w-[200px]`}
                >
                  {employees.length === 0 ? (
                    <option value="">No employees yet</option>
                  ) : (
                    employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.fullName} ({e.employeeCode})
                      </option>
                    ))
                  )}
                </select>
                <Input
                  value={clockNote}
                  onChange={(e) => setClockNote(e.target.value)}
                  placeholder="Optional shift note (e.g. Morning / Front desk)"
                  className="h-8 flex-1 min-w-[200px] max-w-sm bg-background"
                />
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isPending || !selectedEmpId}
                    className="border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/25"
                    onClick={() => handleClock("in")}
                  >
                    <RiLoginBoxLine className="mr-1.5 size-4" />
                    Clock In
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={isPending || !selectedEmpId}
                    className="border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300 hover:bg-amber-500/25"
                    onClick={() => handleClock("out")}
                  >
                    <RiLogoutBoxLine className="mr-1.5 size-4" />
                    Clock Out
                  </Button>
                </div>
              </div>

              {/* Logs Table */}
              <div className="w-full overflow-x-auto rounded-none border border-border/60">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted/40">
                      <TableHead>Employee</TableHead>
                      <TableHead>Session</TableHead>
                      <TableHead>Clock In</TableHead>
                      <TableHead>Clock Out</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Worked</TableHead>
                      <TableHead>Source / IP</TableHead>
                      <TableHead>Notes</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {logs.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} className="py-8 text-center text-xs font-mono text-muted-foreground">
                          No attendance logs recorded yet. Select an employee above and click Clock In.
                        </TableCell>
                      </TableRow>
                    ) : (
                      logs.slice(0, 30).map((log) => (
                        <TableRow
                          key={log.id}
                          className={log.deletedAt ? "bg-rose-500/5 opacity-80" : undefined}
                        >
                          <TableCell className="font-medium text-xs">
                            <div>{log.employee?.fullName || log.employeeId.slice(0, 8)}</div>
                            {log.deletedAt && (
                              <div className="mt-0.5 text-[10px] font-mono text-rose-700 dark:text-rose-300">
                                Deleted by {log.deletedBy?.fullName || log.deletedBy?.email || log.deletedById?.slice(0, 8) || "Admin"}
                                {log.deleteReason ? ` · "${log.deleteReason}"` : ""}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {log.sessionIndex !== null && log.sessionIndex !== undefined
                              ? `#${log.sessionIndex + 1}`
                              : "—"}
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {new Date(log.clockInAt).toLocaleString()}
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {log.clockOutAt ? (
                              new Date(log.clockOutAt).toLocaleString()
                            ) : (
                              <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px]">
                                Active
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            <div className="flex flex-wrap gap-1">
                              {log.deletedAt && (
                                <Badge className="bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30 text-[10px]">
                                  DELETED
                                </Badge>
                              )}
                              {log.status === "LATE" ? (
                                <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 text-[10px]">
                                  LATE +{log.lateMinutes ?? 0}m
                                </Badge>
                              ) : (
                                <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px]">
                                  ON TIME
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {log.workedMinutes !== null && log.workedMinutes !== undefined
                              ? `${(log.workedMinutes / 60).toFixed(1)}h`
                              : "—"}
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            <div>{log.source}</div>
                            {(log.clockInIp || typeof log.distanceMeters === "number") && (
                              <div className="text-[10px] text-muted-foreground">
                                {log.clockInIp || ""}
                                {typeof log.distanceMeters === "number"
                                  ? ` (${log.distanceMeters}m)`
                                  : ""}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {log.notes || "—"}
                          </TableCell>
                          <TableCell className="text-right">
                            {log.deletedAt ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isPending}
                                onClick={() => handleRestoreLog(log.id)}
                                className="h-7 px-2 font-mono text-[11px] text-emerald-700 dark:text-emerald-300 border-emerald-500/30"
                              >
                                <RiRefreshLine className="mr-1 size-3.5" />
                                Restore
                              </Button>
                            ) : (
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={isPending}
                                  onClick={() => openEditLog(log)}
                                  title="Correct attendance log"
                                >
                                  <RiEditLine className="size-4 text-muted-foreground" />
                                </Button>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  disabled={isPending}
                                  onClick={() => {
                                    setDeleteReason("")
                                    setDeleteLogTarget(log)
                                  }}
                                  title="Soft delete attendance log"
                                >
                                  <RiDeleteBinLine className="size-4 text-rose-500" />
                                </Button>
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: POLICIES & GEOFENCING */}
        <TabsContent value="policies" className="mt-0 space-y-4 focus-visible:outline-none">
          <Card>
            <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="font-heading text-base flex items-center gap-2">
                  <RiSettings3Line className="size-4 text-primary" />
                  Configured Attendance Policies
                </CardTitle>
                <CardDescription className="text-xs font-mono">
                  Department-specific policies override the default global policy during employee clock-in.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => resetBuilder("SINGLE", true)}
                  className="font-mono text-xs"
                >
                  + 1x Full Day
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => resetBuilder("SPLIT", true)}
                  className="font-mono text-xs"
                >
                  + 2x Split Shift
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {policies.length === 0 ? (
                <div className="rounded-none border border-dashed border-border/60 p-8 text-center space-y-3">
                  <div className="mx-auto flex size-10 items-center justify-center rounded-none bg-muted text-muted-foreground">
                    <RiSettings3Line className="size-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="font-heading text-sm font-semibold">
                      No custom attendance policies configured yet
                    </p>
                    <p className="text-xs font-mono text-muted-foreground max-w-md mx-auto">
                      Quick-start with a preset template or configure custom shifts, Wi-Fi IP locks, and GPS geofencing.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => resetBuilder("SINGLE", true)}
                    >
                      Use 1x Full Day (08:00–17:00)
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => resetBuilder("SPLIT", true)}
                    >
                      Use 2x Split Shift
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="grid gap-3 md:grid-cols-2">
                  {policies.map((pol) => (
                    <div
                      key={pol.id}
                      className="flex flex-col justify-between gap-3 rounded-none border border-border/60 bg-muted/20 p-4"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="font-heading text-sm font-semibold">{pol.name}</div>
                            <div className="text-[11px] font-mono text-muted-foreground">
                              {pol.departmentId
                                ? `Dept: ${departmentNameById.get(pol.departmentId) || pol.departmentId}`
                                : "Global Scope"}{" "}
                              · Grace {pol.graceMinutes}m · Early Out {pol.earlyLeaveGraceMinutes ?? 5}m
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            <HrAppScopeBadge appCode={pol.appCode} />
                            {pol.isDefault && (
                              <Badge className="bg-primary/15 text-primary border-primary/30 text-[10px]">
                                Default
                              </Badge>
                            )}
                            <Badge
                              variant="outline"
                              className={`text-[10px] ${
                                pol.isActive
                                  ? "border-emerald-500/30 text-emerald-700 dark:text-emerald-300"
                                  : "border-border text-muted-foreground"
                              }`}
                            >
                              {pol.isActive ? "Active" : "Paused"}
                            </Badge>
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          {(pol.sessions || []).map((s, idx) => (
                            <Badge
                              key={idx}
                              variant="outline"
                              className="font-mono text-[11px] bg-background"
                            >
                              #{idx + 1} {s.label}: {s.checkInTime} – {s.checkOutTime}
                            </Badge>
                          ))}
                          {pol.allowSelfServiceWeb === false && (
                            <Badge className="bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30 text-[10px]">
                              Front-Desk Only
                            </Badge>
                          )}
                          {pol.allowedIps && pol.allowedIps.length > 0 && (
                            <Badge className="bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30 text-[10px]">
                              Wi-Fi IP Lock ({pol.allowedIps.length})
                            </Badge>
                          )}
                          {pol.requireGeofence && (
                            <Badge className="bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30 text-[10px]">
                              GPS ≤ {pol.geofenceRadiusMeters ?? 100}m
                            </Badge>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-1.5 border-t border-border/40 pt-2">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => startEditPolicy(pol)}
                        >
                          <RiEditLine className="mr-1 size-3.5" />
                          Edit
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={isPending}
                          onClick={() => setDeletePolicyTarget(pol)}
                          className="text-rose-600 dark:text-rose-400 hover:text-rose-600"
                        >
                          <RiDeleteBinLine className="mr-1 size-3.5" />
                          Delete
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: MONTHLY TIMESHEET & OVERTIME */}
        <TabsContent value="timesheet" className="mt-0 focus-visible:outline-none">
          <Card>
            <CardHeader>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <CardTitle className="font-heading text-base">
                    Monthly Timesheet &amp; Overtime
                  </CardTitle>
                  <CardDescription className="font-mono text-xs">
                    Aggregated regular hours (8h/day), overtime hours, late minutes, and approved leave days for payroll.
                  </CardDescription>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    type="month"
                    value={timesheetMonth}
                    onChange={(e) => setTimesheetMonth(e.target.value)}
                    className="h-8 w-40 font-mono text-xs"
                  />
                  <select
                    value={timesheetDept}
                    onChange={(e) => setTimesheetDept(e.target.value)}
                    className={selectClass}
                  >
                    <option value="">All Departments</option>
                    {departments.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isPending}
                    onClick={() => handleLoadTimesheet()}
                    className="h-8 font-mono text-xs"
                  >
                    <RiRefreshLine className="mr-1.5 size-3.5" />
                    Load Timesheet
                  </Button>
                  {timesheet && timesheet.items.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleExportTimesheetCsv}
                      className="h-8 font-mono text-xs"
                    >
                      <RiDownload2Line className="mr-1.5 size-3.5" />
                      Export CSV
                    </Button>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {!timesheet ? (
                <p className="py-8 text-center font-mono text-xs text-muted-foreground">
                  Select a month and click &quot;Load Timesheet&quot; to compute regular &amp; overtime hours.
                </p>
              ) : (
                <div className="rounded-none border border-border/60 overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="font-mono text-[11px] uppercase bg-muted/40">
                        <TableHead>Employee</TableHead>
                        <TableHead>Department</TableHead>
                        <TableHead className="text-right">Worked Days</TableHead>
                        <TableHead className="text-right">Regular</TableHead>
                        <TableHead className="text-right">Overtime</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                        <TableHead className="text-right">Late</TableHead>
                        <TableHead className="text-right">Leave Days</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {timesheet.items.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={8} className="py-6 text-center font-mono text-xs text-muted-foreground">
                            No employees found for {timesheet.month}.
                          </TableCell>
                        </TableRow>
                      ) : (
                        timesheet.items.map((row) => (
                          <TableRow key={row.employeeId} className="font-mono text-xs">
                            <TableCell>
                              <div className="font-sans font-medium">{row.fullName}</div>
                              <div className="text-[10px] text-muted-foreground">{row.employeeCode}</div>
                            </TableCell>
                            <TableCell className="text-muted-foreground">
                              {row.departmentName || "—"}
                            </TableCell>
                            <TableCell className="text-right">{row.workedDays}</TableCell>
                            <TableCell className="text-right">{row.regularHours}h</TableCell>
                            <TableCell className="text-right text-amber-600 dark:text-amber-400">
                              {row.overtimeHours > 0 ? `+${row.overtimeHours}h` : "0h"}
                            </TableCell>
                            <TableCell className="text-right font-semibold">{row.totalHours}h</TableCell>
                            <TableCell className="text-right">
                              {row.lateCount > 0 ? `${row.lateCount} (${row.lateMinutes}m)` : "0"}
                            </TableCell>
                            <TableCell className="text-right">{row.leaveDays}</TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Clean Policy Builder Modal */}
      <Dialog open={showBuilder} onOpenChange={setShowBuilder}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
          <DialogHeader className="p-5 pb-4 border-b border-border/50">
            <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
              <div>
                <DialogTitle className="font-heading text-lg flex items-center gap-2">
                  <RiSettings3Line className="size-4 text-primary" />
                  {editingPolicyId ? "Edit Attendance Policy" : "Create Attendance Policy"}
                </DialogTitle>
                <DialogDescription className="text-xs font-mono mt-0.5">
                  Configure check-in shifts, grace rules, and optional Wi-Fi/GPS verification.
                </DialogDescription>
              </div>
              {!editingPolicyId && (
                <div className="flex items-center gap-1 rounded-none border border-border bg-muted/40 p-1">
                  <button
                    type="button"
                    onClick={() => applyPresetInModal("SINGLE")}
                    className={`rounded-none border px-2 py-1 text-[11px] font-mono transition-colors ${
                      sessions.length === 1
                        ? "bg-card text-primary border-border/80 shadow-none font-semibold"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    1x Full Day
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPresetInModal("SPLIT")}
                    className={`rounded-none border px-2 py-1 text-[11px] font-mono transition-colors ${
                      sessions.length >= 2
                        ? "bg-card text-primary border-border/80 shadow-none font-semibold"
                        : "border-transparent text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    2x Split Shift
                  </button>
                </div>
              )}
            </div>
          </DialogHeader>

          <form onSubmit={handleSavePolicy} className="flex-1 flex flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Basic Settings */}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs">Policy Name *</Label>
                  <Input
                    value={policyName}
                    onChange={(e) => setPolicyName(e.target.value)}
                    placeholder="e.g. Clinic Split Shift (2x)"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Application Scope</Label>
                  <HrAppScopeSelect
                    value={policyAppCode}
                    onChange={setPolicyAppCode}
                    apps={apps}
                    className={`${selectClass} h-9 w-full`}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Department Scope</Label>
                  <select
                    value={departmentId}
                    onChange={(e) => setDepartmentId(e.target.value)}
                    className={`${selectClass} h-9 w-full`}
                  >
                    <option value="">All Departments (Global)</option>
                    {departments.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1.5">
                    <Label className="text-xs">Late Grace (min)</Label>
                    <Input
                      type="number"
                      min={0}
                      max={120}
                      value={graceMinutes}
                      onChange={(e) => setGraceMinutes(Number(e.target.value))}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">Early Out (min)</Label>
                    <Input
                      type="number"
                      min={0}
                      max={120}
                      value={earlyLeaveGraceMinutes}
                      onChange={(e) => setEarlyLeaveGraceMinutes(Number(e.target.value))}
                    />
                  </div>
                </div>
              </div>

              {/* Check-In Sessions */}
              <div className="space-y-2.5 rounded-none border border-border/60 bg-muted/20 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-semibold">
                    Shift Sessions ({sessions.length})
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setSessions((prev) => [
                        ...prev,
                        {
                          label: `Session ${prev.length + 1}`,
                          checkInTime: "13:00",
                          checkOutTime: "17:00",
                        },
                      ])
                    }
                    className="h-7 px-2.5 text-xs font-mono"
                  >
                    <RiAddLine className="mr-1 size-3.5" />
                    Add Session
                  </Button>
                </div>

                <div className="space-y-2">
                  {sessions.map((session, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center gap-2 rounded-none border border-border/50 bg-background p-2"
                    >
                      <Input
                        value={session.label}
                        onChange={(e) =>
                          setSessions((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, label: e.target.value } : item
                            )
                          )
                        }
                        placeholder={`Session ${idx + 1}`}
                        className="h-8 flex-1 min-w-[140px]"
                      />
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-mono text-muted-foreground">In</span>
                        <Input
                          type="time"
                          value={session.checkInTime}
                          onChange={(e) =>
                            setSessions((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, checkInTime: e.target.value } : item
                              )
                            )
                          }
                          className="h-8 w-28"
                          required
                        />
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-mono text-muted-foreground">Out</span>
                        <Input
                          type="time"
                          value={session.checkOutTime}
                          onChange={(e) =>
                            setSessions((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, checkOutTime: e.target.value } : item
                              )
                            )
                          }
                          className="h-8 w-28"
                          required
                        />
                      </div>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={sessions.length <= 1}
                        onClick={() =>
                          setSessions((prev) => prev.filter((_, i) => i !== idx))
                        }
                        title="Remove session"
                        className="size-8 shrink-0"
                      >
                        <RiDeleteBinLine className="size-4 text-rose-500" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Anti-Spoof & Location Rules (Progressive Disclosure) */}
              <div className="space-y-3 rounded-none border border-border/60 bg-muted/20 p-3.5">
                <div className="flex items-center gap-1.5 text-xs font-mono font-semibold">
                  <RiShieldCheckLine className="size-4 text-primary" />
                  Check-In Security &amp; Location Rules
                </div>

                {/* Toggle 1: Self-Service Web */}
                <div className="flex items-center justify-between gap-3 rounded-none border border-border/50 bg-background px-3 py-2.5">
                  <div>
                    <div className="text-xs font-medium">Allow remote web clock-in (/account)</div>
                    <div className="text-[11px] text-muted-foreground">
                      Staff can clock in/out from their personal Account Portal.
                    </div>
                  </div>
                  <Switch checked={allowSelfServiceWeb} onCheckedChange={setAllowSelfServiceWeb} />
                </div>

                {/* Toggle 2: Office Wi-Fi IP Lock */}
                <div className="rounded-none border border-border/50 bg-background px-3 py-2.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <RiWifiLine className="size-4 text-sky-500 shrink-0" />
                      <div>
                        <div className="text-xs font-medium">Restrict by Office / Clinic Wi-Fi IP</div>
                        <div className="text-[11px] text-muted-foreground">
                          Only allow self clock-in from approved clinic IPs or CIDR ranges.
                        </div>
                      </div>
                    </div>
                    <Switch checked={restrictByIp} onCheckedChange={setRestrictByIp} />
                  </div>

                  {restrictByIp && (
                    <div className="space-y-2 pt-1 border-t border-border/40">
                      <div className="flex items-center gap-2">
                        <Input
                          value={allowedIpsText}
                          onChange={(e) => setAllowedIpsText(e.target.value)}
                          placeholder="e.g. 203.189.132.45, 192.168.1.0/24"
                          className="h-8 flex-1 font-mono text-xs"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isPending}
                          onClick={handleDetectCurrentIp}
                          className="h-8 font-mono text-xs shrink-0"
                        >
                          Detect My IP
                        </Button>
                      </div>
                      <p className="text-[10px] font-mono text-muted-foreground">
                        On localhost dev, the server sees 127.0.0.1. In production, use your clinic&apos;s public IP.
                      </p>
                    </div>
                  )}
                </div>

                {/* Toggle 3: GPS Geofence */}
                <div className="rounded-none border border-border/50 bg-background px-3 py-2.5 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <RiMapPinLine className="size-4 text-emerald-500 shrink-0" />
                      <div>
                        <div className="text-xs font-medium">Require GPS Geofence</div>
                        <div className="text-[11px] text-muted-foreground">
                          Verify staff physical distance from clinic coordinates when clocking in.
                        </div>
                      </div>
                    </div>
                    <Switch
                      checked={requireGeofence}
                      onCheckedChange={(checked) => {
                        setRequireGeofence(checked)
                        if (checked && !officeLatitude && !officeLongitude) {
                          setShowMapPicker(true)
                        }
                      }}
                    />
                  </div>

                  {requireGeofence && (
                    <div className="space-y-3 pt-2 border-t border-border/40">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleUseCurrentLocation}
                          className="h-7 text-xs font-mono"
                        >
                          <RiMapPinLine className="mr-1 size-3.5" />
                          Use My GPS
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setShowMapPicker((prev) => !prev)}
                          className="h-7 text-xs font-mono"
                        >
                          {showMapPicker ? "Hide Map" : "Pick on Map"}
                        </Button>
                      </div>

                      <div className="grid gap-2.5 sm:grid-cols-3">
                        <div className="space-y-1">
                          <Label className="text-[11px] font-mono text-muted-foreground">
                            Latitude
                          </Label>
                          <Input
                            type="number"
                            step="0.000001"
                            value={officeLatitude}
                            onChange={(e) => setOfficeLatitude(e.target.value)}
                            placeholder="11.556400"
                            className="h-8 font-mono text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] font-mono text-muted-foreground">
                            Longitude
                          </Label>
                          <Input
                            type="number"
                            step="0.000001"
                            value={officeLongitude}
                            onChange={(e) => setOfficeLongitude(e.target.value)}
                            placeholder="104.928200"
                            className="h-8 font-mono text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-1">
                            <Label className="text-[11px] font-mono text-muted-foreground">
                              Radius (m)
                            </Label>
                            <div className="flex items-center gap-1">
                              {[10, 50, 100].map((r) => (
                                <button
                                  key={r}
                                  type="button"
                                  onClick={() => setGeofenceRadiusMeters(r)}
                                  className={`rounded-none px-1.5 py-0.5 font-mono text-[10px] border transition-colors ${
                                    geofenceRadiusMeters === r
                                      ? "border-primary bg-primary/15 text-primary"
                                      : "border-border text-muted-foreground hover:text-foreground"
                                  }`}
                                >
                                  {r}m
                                </button>
                              ))}
                            </div>
                          </div>
                          <Input
                            type="number"
                            min={1}
                            max={10000}
                            value={geofenceRadiusMeters}
                            onChange={(e) => setGeofenceRadiusMeters(Number(e.target.value))}
                            className="h-8 font-mono text-xs"
                          />
                        </div>
                      </div>

                      {showMapPicker && (
                        <GpsMapPicker
                          latitude={officeLatitude.trim() ? Number(officeLatitude.trim()) : null}
                          longitude={officeLongitude.trim() ? Number(officeLongitude.trim()) : null}
                          radiusMeters={Number(geofenceRadiusMeters) || 100}
                          onChange={(lat, lng) => {
                            setOfficeLatitude(lat.toFixed(6))
                            setOfficeLongitude(lng.toFixed(6))
                            setRequireGeofence(true)
                          }}
                        />
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <DialogFooter className="p-4 border-t border-border/50 bg-card flex-row items-center justify-between gap-3 sm:justify-between">
              <div className="flex items-center gap-4 text-xs font-mono">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isDefault}
                    onChange={(e) => setIsDefault(e.target.checked)}
                    className="rounded-none border-input"
                  />
                  Default global
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="rounded-none border-input"
                  />
                  Active
                </label>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setShowBuilder(false)
                    setEditingPolicyId(null)
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={isPending}>
                  {isPending ? (
                    <RiLoader4Line className="mr-1.5 size-4 animate-spin" />
                  ) : (
                    <RiCheckLine className="mr-1.5 size-4" />
                  )}
                  {editingPolicyId ? "Update Policy" : "Save Policy"}
                </Button>
              </div>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Attendance Log Dialog */}
      <Dialog open={Boolean(editingLog)} onOpenChange={(open) => !open && setEditingLog(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-heading text-base">
              Correct Attendance Log
            </DialogTitle>
            <DialogDescription className="font-mono text-xs">
              {editingLog?.employee?.fullName || editingLog?.employeeId.slice(0, 8)} — audit-tracked time adjustment.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveEditLog} className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="font-mono text-[11px] text-muted-foreground">Clock In</Label>
                <Input
                  type="datetime-local"
                  value={editClockIn}
                  onChange={(e) => setEditClockIn(e.target.value)}
                  className="h-8 font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="font-mono text-[11px] text-muted-foreground">Clock Out</Label>
                <Input
                  type="datetime-local"
                  value={editClockOut}
                  onChange={(e) => setEditClockOut(e.target.value)}
                  className="h-8 font-mono text-xs"
                />
              </div>
              <div className="space-y-1">
                <Label className="font-mono text-[11px] text-muted-foreground">Status</Label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as "ON_TIME" | "LATE")}
                  className="h-8 w-full rounded-none border border-border bg-background px-2 font-mono text-xs"
                >
                  <option value="ON_TIME">ON TIME</option>
                  <option value="LATE">LATE</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label className="font-mono text-[11px] text-muted-foreground">Notes</Label>
                <Input
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Optional notes"
                  className="h-8 font-mono text-xs"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="font-mono text-[11px] text-muted-foreground">
                Audit Reason *
              </Label>
              <Input
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder="e.g. Forgot to clock out"
                className="h-8 font-mono text-xs"
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" size="sm" onClick={() => setEditingLog(null)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isPending}>
                <RiCheckLine className="mr-1.5 size-3.5" />
                Save Correction
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDeleteDialog
        open={Boolean(deleteLogTarget)}
        onOpenChange={(next) => {
          if (!next) {
            setDeleteLogTarget(null)
            setDeleteReason("")
          }
        }}
        title="Soft Delete Attendance Log"
        description={
          <>
            Soft-delete attendance log for{" "}
            <strong className="text-foreground">
              {deleteLogTarget?.employee?.fullName ||
                (deleteLogTarget?.clockInAt
                  ? new Date(deleteLogTarget.clockInAt).toLocaleString()
                  : "this record")}
            </strong>
            ? This action is audit-tracked and can be restored by an administrator.
          </>
        }
        confirmText="DELETE"
        confirmButtonLabel="Soft Delete Log"
        onConfirm={handleConfirmDeleteLog}
      >
        <div className="space-y-1.5">
          <Label className="font-mono text-[11px] text-muted-foreground">
            Audit Reason (optional)
          </Label>
          <Input
            value={deleteReason}
            onChange={(e) => setDeleteReason(e.target.value)}
            placeholder="e.g. Duplicate test punch"
            className="h-8 font-mono text-xs"
          />
        </div>
      </ConfirmDeleteDialog>

      <ConfirmDeleteDialog
        open={Boolean(deletePolicyTarget)}
        onOpenChange={(next) => {
          if (!next) setDeletePolicyTarget(null)
        }}
        title="Delete Attendance Policy"
        description={
          <>
            Delete attendance policy{" "}
            <strong className="text-foreground">{deletePolicyTarget?.name}</strong>?
          </>
        }
        confirmText={deletePolicyTarget?.name?.trim() || "DELETE"}
        confirmLabel={deletePolicyTarget?.name?.trim() ? "policy name" : undefined}
        confirmButtonLabel="Delete Policy"
        onConfirm={handleConfirmDeletePolicy}
      />
    </div>
  )
}
