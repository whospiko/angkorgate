export type EmploymentStatus = "ACTIVE" | "ON_LEAVE" | "RESIGNED" | "TERMINATED"
export type EmploymentType = "FULL_TIME" | "PART_TIME" | "CONTRACTOR" | "INTERN"
export type EmployeeGender = "MALE" | "FEMALE" | "OTHER"

export interface Department {
  id?: string
  code: string
  name: string
  appCode?: string | null
  description?: string | null
  parentId?: string | null
  isActive?: boolean
  createdAt?: string
}

export interface DepartmentTreeNode extends Department {
  id: string
  children: DepartmentTreeNode[]
}

export interface OrgChartNode {
  id: string
  employeeCode: string
  appCode?: string | null
  fullName: string
  employmentStatus: EmploymentStatus
  employmentType: EmploymentType
  managerId: string | null
  primaryPosition: {
    jobTitleCode: string
    jobTitleName: string
    departmentCode: string | null
    departmentName: string | null
  } | null
  children: OrgChartNode[]
}

export interface JobTitle {
  id?: string
  code: string
  name: string
  appCode?: string | null
  category?: string | null
  description?: string | null
  isActive?: boolean
  createdAt?: string
}

export interface EmployeePosition {
  id: string
  employeeId: string
  jobTitleId?: string
  departmentId?: string | null
  jobTitle?: JobTitle
  department?: Department | null
  isPrimary: boolean
  startDate?: string | null
  endDate?: string | null
  createdAt?: string
}

export interface EmployeeSchedule {
  id: string
  employeeId: string
  departmentId?: string | null
  dayOfWeek: number
  startTime: string
  endTime: string
  isActive: boolean
  createdAt?: string
}

export interface ScheduleOverride {
  id: string
  employeeId: string
  date: string
  isAvailable: boolean
  startTime?: string | null
  endTime?: string | null
  reason?: string | null
  createdAt?: string
}

export type LeaveType = "ANNUAL" | "SICK" | "UNPAID" | "MATERNITY" | "OTHER"
export type LeaveStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED"

export interface EmployeeBulkImportResult {
  createdCount: number
  skippedCount: number
  errorCount: number
  createdCodes: string[]
  skipped: { rowIndex: number; fullName: string; reason: string; existingCode: string }[]
  errors: { rowIndex: number; fullName: string; message: string }[]
}

export interface AttendanceLog {
  id: string
  employeeId: string
  employee?: {
    id: string
    employeeCode: string
    fullName: string
  } | null
  clockInAt: string
  clockOutAt?: string | null
  source: "WEB" | "KIOSK" | "API"
  status?: "ON_TIME" | "LATE"
  lateMinutes?: number
  workedMinutes?: number | null
  sessionIndex?: number | null
  policyId?: string | null
  clockInIp?: string | null
  distanceMeters?: number | null
  notes?: string | null
  deletedAt?: string | null
  deletedById?: string | null
  deletedBy?: {
    id: string
    email?: string | null
    fullName?: string | null
  } | null
  deleteReason?: string | null
}

export interface AttendanceSessionRule {
  label: string
  checkInTime: string
  checkOutTime: string
}

export interface AttendancePolicy {
  id: string
  name: string
  departmentId?: string | null
  appCode?: string | null
  isDefault: boolean
  graceMinutes: number
  earlyLeaveGraceMinutes: number
  sessions: AttendanceSessionRule[]
  isActive: boolean
  allowSelfServiceWeb?: boolean
  allowedIps?: string[] | null
  requireGeofence?: boolean
  officeLatitude?: number | null
  officeLongitude?: number | null
  geofenceRadiusMeters?: number
  createdAt?: string
  updatedAt?: string
}

export interface CreateAttendancePolicyInput {
  name: string
  departmentId?: string | null
  appCode?: string | null
  isDefault?: boolean
  graceMinutes?: number
  earlyLeaveGraceMinutes?: number
  sessions: AttendanceSessionRule[]
  isActive?: boolean
  allowSelfServiceWeb?: boolean
  allowedIps?: string[] | null
  requireGeofence?: boolean
  officeLatitude?: number | null
  officeLongitude?: number | null
  geofenceRadiusMeters?: number
}

export type UpdateAttendancePolicyInput = Partial<CreateAttendancePolicyInput>

export interface AttendanceSummary {
  startDate: string
  endDate: string
  totalLogs: number
  onTimeCount: number
  lateCount: number
  totalLateMinutes: number
  totalWorkedMinutes: number
  totalWorkedHours: number
}

export interface RosterDayCell {
  date: string
  status: "SHIFT" | "OVERRIDE_SHIFT" | "OVERRIDE_OFF" | "ON_LEAVE" | "OFF"
  shifts: { startTime: string; endTime: string }[]
  leaveType?: string
  note?: string
  attendance?: { id: string; clockInAt: string; clockOutAt?: string | null }[]
}

export interface RosterEmployeeRow {
  id: string
  employeeCode: string
  fullName: string
  departmentName?: string | null
  jobTitleName?: string | null
  days: RosterDayCell[]
}

export interface TeamRosterData {
  startDate: string
  endDate: string
  dates: string[]
  employees: RosterEmployeeRow[]
}

export interface LeavePolicy {
  id: string
  leaveType: "ANNUAL" | "SICK" | "MATERNITY"
  annualQuotaDays: number
  enforceQuota: boolean
  updatedAt?: string
}

export interface LeaveBalanceItem {
  leaveType: "ANNUAL" | "SICK" | "MATERNITY"
  allowanceDays: number
  usedDays: number
  pendingDays: number
  remainingDays: number
}

export interface LeaveBalanceSummary {
  year: number
  annualLeaveQuota: number
  sickLeaveQuota: number
  usedAnnualDays: number
  usedSickDays: number
  remainingAnnualDays: number
  remainingSickDays: number
  items: LeaveBalanceItem[]
}

export interface PublicHoliday {
  id: string
  date: string
  name: string
  appCode?: string | null
  description?: string | null
  isRecurring: boolean
  createdAt?: string
  updatedAt?: string
}

export interface CreatePublicHolidayInput {
  date: string
  name: string
  appCode?: string | null
  description?: string
  isRecurring?: boolean
}

export interface LeaveRequest {
  id: string
  employeeId: string
  employee?: Employee
  leaveType: LeaveType
  startDate: string
  endDate: string
  reason?: string | null
  status: LeaveStatus
  assignedApproverId?: string | null
  assignedApprover?: {
    id: string
    employeeCode: string
    fullName: string
  } | null
  reviewedById?: string | null
  reviewedBy?: {
    id: string
    email?: string | null
    fullName?: string | null
  } | null
  reviewedAt?: string | null
  reviewNote?: string | null
  attachmentName?: string | null
  attachmentMimeType?: string | null
  attachmentDataUrl?: string | null
  createdAt?: string
}

export interface Employee {
  id: string
  userId?: string | null
  appCode?: string | null
  employeeCode: string
  fullName: string
  gender?: EmployeeGender | null
  dateOfBirth?: string | null
  nationalId?: string | null
  phone?: string | null
  address?: string | null
  avatarUrl?: string | null
  hireDate?: string | null
  employmentStatus: EmploymentStatus
  employmentType?: EmploymentType
  managerId?: string | null
  annualLeaveQuota?: number
  sickLeaveQuota?: number
  usedAnnualDays?: number
  usedSickDays?: number
  positions?: EmployeePosition[]
  schedules?: EmployeeSchedule[]
  createdAt?: string
  updatedAt?: string
}

export interface PaginatedEmployees {
  items: Employee[]
  total: number
  page: number
  limit: number
}

export interface CreateDepartmentInput {
  code: string
  name: string
  appCode?: string | null
  description?: string
  parentId?: string | null
  isActive?: boolean
}

export interface UpdateDepartmentInput {
  name?: string
  appCode?: string | null
  description?: string
  parentId?: string | null
  isActive?: boolean
}

export interface CreateJobTitleInput {
  code: string
  name: string
  appCode?: string | null
  category?: string
  description?: string
  isActive?: boolean
}

export interface UpdateJobTitleInput {
  name?: string
  appCode?: string | null
  category?: string
  description?: string
  isActive?: boolean
}

export interface CreateEmployeeInput {
  userId?: string | null
  appCode?: string | null
  provisionUser?: {
    email: string
    password: string
    roles?: string[]
  }
  employeeCode?: string
  fullName: string
  gender?: EmployeeGender
  dateOfBirth?: string
  nationalId?: string
  phone?: string
  address?: string
  avatarUrl?: string
  hireDate?: string
  employmentType?: EmploymentType
  managerId?: string | null
}

export interface UpdateEmployeeInput {
  fullName?: string
  appCode?: string | null
  gender?: EmployeeGender
  dateOfBirth?: string
  nationalId?: string
  phone?: string
  address?: string
  avatarUrl?: string
  hireDate?: string
  employmentType?: EmploymentType
  managerId?: string | null
}

export interface AssignPositionInput {
  jobTitleCode: string
  departmentCode?: string
  isPrimary?: boolean
  startDate?: string
  endDate?: string
}

export interface UpdatePositionInput {
  departmentCode?: string | null
  isPrimary?: boolean
  startDate?: string | null
  endDate?: string | null
}

export interface CreateScheduleInput {
  dayOfWeek: number
  startTime: string
  endTime: string
  departmentId?: string
  isActive?: boolean
}

export type UpdateScheduleInput = Partial<CreateScheduleInput>

export interface UpdateAttendanceLogInput {
  clockInAt?: string
  clockOutAt?: string | null
  status?: "ON_TIME" | "LATE"
  lateMinutes?: number
  notes?: string | null
  reason: string
}

export interface AttendanceTimesheetItem {
  employeeId: string
  employeeCode: string
  fullName: string
  departmentName?: string | null
  jobTitleName?: string | null
  workedDays: number
  sessionsCount: number
  totalMinutes: number
  regularMinutes: number
  overtimeMinutes: number
  totalHours: number
  regularHours: number
  overtimeHours: number
  lateCount: number
  lateMinutes: number
  leaveDays: number
}

export interface AttendanceTimesheetResult {
  month: string
  startDate: string
  endDate: string
  items: AttendanceTimesheetItem[]
}

export type EmployeeDocumentType = "contract" | "id_card" | "certificate" | "other"

export interface EmployeeDocument {
  id: string
  employeeId: string
  title: string
  docType: EmployeeDocumentType
  fileName: string
  mimeType: string
  fileSize: number
  storagePath: string
  expiryDate?: string | null
  notes?: string | null
  uploadedBy?: string | null
  createdAt: string
}

export interface ExpiringEmployeeDocument {
  id: string
  employeeId: string
  employeeName?: string | null
  employeeCode?: string | null
  title: string
  docType: EmployeeDocumentType
  fileName: string
  mimeType: string
  fileSize: number
  expiryDate: string
  daysRemaining: number
  isExpired: boolean
  notes?: string | null
  createdAt: string
}
