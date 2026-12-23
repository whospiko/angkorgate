"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { cn } from "cn"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  RiAlertLine,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiCalendar2Line,
  RiCalendarEventLine,
  RiCloseLine,
  RiCommunityLine,
  RiContactsBook2Line,
  RiDeleteBinLine,
  RiDownload2Line,
  RiEditLine,
  RiEyeLine,
  RiFileList3Line,
  RiFileTextLine,
  RiMoreLine,
  RiNodeTree,
  RiSearchLine,
  RiSuitcaseLine,
  RiUserFollowLine,
  RiUserLine,
} from "@remixicon/react"
import type {
  AttendanceLog,
  Department,
  DepartmentTreeNode,
  Employee,
  ExpiringEmployeeDocument,
  JobTitle,
  LeavePolicy,
  LeaveRequest,
  OrgChartNode,
  PublicHoliday,
  TeamRosterData,
} from "../types/employees.types"
import {
  deleteEmployeeAction,
  exportEmployeesCsvAction,
} from "../server/employees-actions"
import { downloadCsvFile } from "@/lib/csv-download"
import { UserAvatar } from "@/components/user-avatar"
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog"
import { CreateEmployeeDialog } from "./create-employee-dialog"
import { BulkImportEmployeesDialog } from "./bulk-import-employees-dialog"
import { EditEmployeeDialog } from "./edit-employee-dialog"
import { EmployeeDetailsDialog } from "./employee-details-dialog"
import { DepartmentsManager } from "./departments-manager"
import { JobTitlesManager } from "./job-titles-manager"
import { OrgChartView } from "./org-chart-view"
import { TeamRosterView } from "./team-roster-view"
import { LeaveQueueManager } from "./leave-queue-manager"
import { PublicHolidaysManager } from "./public-holidays-manager"
import type { Role } from "@/features/rbac/types/rbac.types"
import type { User } from "@/features/users/types/users.types"
import { useAppContext } from "@/features/apps/components/app-context"
import type { AppSetting } from "@/features/apps/types/apps.types"
import { HrAppScopeBadge, HrAppScopeBar } from "./hr-app-scope-bar"
import {
  buildEmployeesUrl,
  resolveEmployeesTab,
  type EmployeesTab,
} from "../lib/employees-nav.helpers"

interface EmployeesOverviewProps {
  departments: Department[]
  departmentTree?: DepartmentTreeNode[]
  orgChart?: OrgChartNode[]
  leaveRequests?: LeaveRequest[]
  leavePolicies?: LeavePolicy[]
  publicHolidays?: PublicHoliday[]
  initialRoster?: TeamRosterData
  initialAttendance?: AttendanceLog[]
  expiringDocuments?: ExpiringEmployeeDocument[]
  jobTitles: JobTitle[]
  employees: Employee[]
  roles?: Role[]
  users?: User[]
  apps?: AppSetting[]
  initialAppFilter?: string
  total?: number
  page?: number
  limit?: number
  initialSearch?: string
  initialStatus?: string
  initialDepartment?: string
  initialJobTitle?: string
  initialTab?: string
}

interface NavGroupItem {
  id: EmployeesTab
  label: string
  subtitle: string
  badge?: string
  highlightAmber?: boolean
}

function TabIcon({ tab, active }: { tab: EmployeesTab; active?: boolean }) {
  const cls = cn(
    "size-4 shrink-0",
    active ? "text-primary" : "text-muted-foreground"
  )
  switch (tab) {
    case "staff":
      return <RiContactsBook2Line className={cls} />
    case "roster":
      return <RiCalendar2Line className={cls} />
    case "org-chart":
      return <RiNodeTree className={cls} />
    case "leaves":
      return <RiFileList3Line className={cls} />
    case "holidays":
      return <RiCalendarEventLine className={cls} />
    case "departments":
      return <RiCommunityLine className={cls} />
    case "job-titles":
      return <RiSuitcaseLine className={cls} />
  }
}

export function EmployeesOverview({
  departments,
  departmentTree = [],
  orgChart = [],
  leaveRequests = [],
  leavePolicies = [],
  publicHolidays = [],
  initialRoster = { startDate: "", endDate: "", dates: [], employees: [] },
  initialAttendance = [],
  expiringDocuments = [],
  jobTitles,
  employees,
  roles = [],
  users = [],
  apps = [],
  initialAppFilter = "all",
  total = employees.length,
  page = 1,
  limit = 20,
  initialSearch = "",
  initialStatus = "",
  initialDepartment = "",
  initialJobTitle = "",
  initialTab = "staff",
}: EmployeesOverviewProps) {
  const router = useRouter()
  const pathname = usePathname()
  const { switchApp } = useAppContext()

  const [selectedViewEmployee, setSelectedViewEmployee] = useState<Employee | null>(null)
  const [selectedEditEmployee, setSelectedEditEmployee] = useState<Employee | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const [searchText, setSearchText] = useState(initialSearch)
  const [statusFilter, setStatusFilter] = useState(initialStatus)
  const [deptFilter, setDeptFilter] = useState(initialDepartment)
  const [jtFilter, setJtFilter] = useState(initialJobTitle)
  const [selectedApp, setSelectedApp] = useState(initialAppFilter || "all")
  const [activeTab, setActiveTab] = useState<EmployeesTab>(() =>
    resolveEmployeesTab(initialTab)
  )

  useEffect(() => {
    setActiveTab(resolveEmployeesTab(initialTab))
  }, [initialTab])

  const totalPages = Math.max(1, Math.ceil(total / limit))
  const usersById = new Map(users.map((u) => [u.id, u]))
  const activeAppScope = selectedApp !== "all" ? selectedApp : undefined
  const activeCreateDefaultApp =
    selectedApp !== "all" && selectedApp !== "_global" ? selectedApp : ""
  const pendingLeavesCount = leaveRequests.filter((l) => l.status === "PENDING").length

  const extraAppCodes = Array.from(
    new Set([
      ...employees.map((e) => e.appCode).filter((c): c is string => Boolean(c)),
      ...departments.map((d) => d.appCode).filter((c): c is string => Boolean(c)),
      ...jobTitles.map((jt) => jt.appCode).filter((c): c is string => Boolean(c)),
      ...publicHolidays.map((h) => h.appCode).filter((c): c is string => Boolean(c)),
    ])
  )

  const pushFilters = (next: {
    search?: string
    status?: string
    departmentCode?: string
    jobTitleCode?: string
    app?: string
    page?: number
    tab?: EmployeesTab
  }) => {
    const url = buildEmployeesUrl(pathname || "/employees", {
      tab: next.tab ?? activeTab,
      app: next.app !== undefined ? next.app : selectedApp,
      search: next.search !== undefined ? next.search : searchText,
      status: next.status !== undefined ? next.status : statusFilter,
      departmentCode: next.departmentCode !== undefined ? next.departmentCode : deptFilter,
      jobTitleCode: next.jobTitleCode !== undefined ? next.jobTitleCode : jtFilter,
      page: next.page !== undefined ? next.page : 1,
    })
    router.push(url)
  }

  const handleTabSelect = (nextTab: EmployeesTab) => {
    setActiveTab(nextTab)
    if (typeof window !== "undefined") {
      const nextUrl = buildEmployeesUrl(pathname || "/employees", {
        tab: nextTab,
        app: selectedApp,
        search: searchText,
        status: statusFilter,
        departmentCode: deptFilter,
        jobTitleCode: jtFilter,
        page,
      })
      window.history.replaceState(null, "", nextUrl)
    }
  }

  const handleAppChange = (nextApp: string) => {
    setSelectedApp(nextApp)
    setDeptFilter("")
    setJtFilter("")
    void switchApp(nextApp)
    pushFilters({ app: nextApp, departmentCode: "", jobTitleCode: "", page: 1 })
  }

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    pushFilters({ search: searchText, page: 1 })
  }

  const handleResetFilters = () => {
    setSearchText("")
    setStatusFilter("")
    setDeptFilter("")
    setJtFilter("")
    router.push(
      buildEmployeesUrl(pathname || "/employees", {
        tab: activeTab,
        app: selectedApp,
      })
    )
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return { success: false, message: "No employee selected." }
    const emp = deleteTarget
    setDeletingId(emp.id)
    setActionError(null)
    try {
      const res = await deleteEmployeeAction(emp.id)
      if (!res.success) {
        return { success: false, message: res.message || "Failed to delete employee" }
      }
      router.refresh()
      return { success: true }
    } finally {
      setDeletingId(null)
    }
  }

  const hasActiveFilters = Boolean(
    initialSearch || initialStatus || initialDepartment || initialJobTitle
  )

  const navGroups: { title: string; items: NavGroupItem[] }[] = [
    {
      title: "People",
      items: [
        {
          id: "staff",
          label: "Staff Directory",
          subtitle: "Profiles & accounts",
          badge: String(total),
        },
        {
          id: "roster",
          label: "Team Roster",
          subtitle: "Weekly shifts",
          badge: "7d",
        },
        {
          id: "org-chart",
          label: "Org Chart",
          subtitle: "Reporting hierarchy",
        },
      ],
    },
    {
      title: "Time Off",
      items: [
        {
          id: "leaves",
          label: "Leave Queue",
          subtitle: "Approvals & balances",
          badge: String(pendingLeavesCount),
          highlightAmber: pendingLeavesCount > 0,
        },
        {
          id: "holidays",
          label: "Public Holidays",
          subtitle: "Observed dates",
          badge: String(publicHolidays.length),
        },
      ],
    },
    {
      title: "Structure",
      items: [
        {
          id: "departments",
          label: "Departments",
          subtitle: "Units & teams",
          badge: String(departments.length),
        },
        {
          id: "job-titles",
          label: "Job Titles",
          subtitle: "Staff roles",
          badge: String(jobTitles.length),
        },
      ],
    },
  ]

  const flatNavItems = navGroups.flatMap((g) => g.items)

  return (
    <div className="space-y-5">
      {/* Compact Application Scope Bar */}
      <HrAppScopeBar
        apps={apps}
        selectedApp={selectedApp}
        onSelectApp={handleAppChange}
        scopeLabel="staff, departments, job titles, leaves, and holidays"
        activeCount={total}
        extraCodes={extraAppCodes}
      />

      {/* Expiring Documents Banner (only shown when documents need attention) */}
      {expiringDocuments.length > 0 && (
        <div className="space-y-2.5 rounded-none border border-amber-500/40 bg-amber-500/10 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
              <RiAlertLine className="size-4 shrink-0" />
              <span className="font-mono text-xs font-semibold uppercase tracking-wider">
                Contract &amp; Document Expiry Alert ({expiringDocuments.length})
              </span>
            </div>
            <span className="font-mono text-[11px] text-amber-700/80 dark:text-amber-300/80">
              Expiring within 30 days or already expired
            </span>
          </div>
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {expiringDocuments.slice(0, 6).map((doc) => {
              const matchedEmp = employees.find((e) => e.id === doc.employeeId)
              return (
                <div
                  key={doc.id}
                  className="flex items-center justify-between gap-2 rounded-none border border-amber-500/25 bg-background/80 px-2.5 py-1.5 font-mono text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 truncate font-medium text-foreground">
                      <RiFileTextLine className="size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span className="truncate">{doc.employeeName || doc.employeeCode || "Employee"}</span>
                    </div>
                    <div className="truncate text-[11px] text-muted-foreground">
                      {doc.title} &middot;{" "}
                      <span
                        className={
                          doc.isExpired
                            ? "font-medium text-destructive"
                            : "text-amber-600 dark:text-amber-400"
                        }
                      >
                        {doc.isExpired
                          ? `Expired ${Math.abs(doc.daysRemaining)}d ago`
                          : doc.daysRemaining === 0
                            ? "Expires today"
                            : `Expires in ${doc.daysRemaining}d`}
                      </span>
                    </div>
                  </div>
                  {matchedEmp && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      className="h-6 shrink-0 px-2 text-[11px]"
                      onClick={() => setSelectedViewEmployee(matchedEmp)}
                    >
                      View
                    </Button>
                  )}
                </div>
              )
            })}
          </div>
          {expiringDocuments.length > 6 && (
            <p className="font-mono text-[11px] text-muted-foreground">
              +{expiringDocuments.length - 6} more expiring document(s)
            </p>
          )}
        </div>
      )}

      {/* Mobile / Tablet Horizontal Pill Bar (<lg) */}
      <div
        role="tablist"
        aria-label="HR and organization sections"
        className="flex flex-wrap gap-1.5 pb-1 lg:hidden"
      >
        {flatNavItems.map((item) => {
          const active = activeTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => handleTabSelect(item.id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-none border px-3 py-1.5 font-mono text-xs transition-colors cursor-pointer",
                active
                  ? "border-primary/50 bg-primary/10 font-medium text-foreground"
                  : "border-border/60 bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              <TabIcon tab={item.id} active={active} />
              <span>{item.label}</span>
              {item.badge !== undefined && (
                <Badge variant="secondary" className="h-4 px-1.5 py-0 font-mono text-[10px]">
                  {item.badge}
                </Badge>
              )}
            </button>
          )
        })}
      </div>

      {/* Main Split Blade Layout: Grouped Vertical Rail + Active Section */}
      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        {/* Desktop Grouped Vertical Navigation Rail */}
        <nav
          aria-label="HR and organization sections"
          className="hidden w-60 shrink-0 flex-col gap-4 lg:flex"
        >
          {navGroups.map((group) => (
            <div key={group.title} className="space-y-1">
              <div className="px-3 pb-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {group.title}
              </div>
              {group.items.map((item) => {
                const active = activeTab === item.id
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleTabSelect(item.id)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-none border px-3 py-2 text-left transition-all cursor-pointer",
                      active
                        ? "border-primary/40 bg-primary/10 text-foreground"
                        : "border-transparent bg-transparent text-muted-foreground hover:bg-muted/40 hover:text-foreground"
                    )}
                  >
                    <span className="flex min-w-0 items-start gap-2.5">
                      <span className="mt-0.5">
                        <TabIcon tab={item.id} active={active} />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate font-mono text-xs font-medium">
                          {item.label}
                        </span>
                        <span className="block truncate font-sans text-[10px] text-muted-foreground">
                          {item.subtitle}
                        </span>
                      </span>
                    </span>
                    {item.badge !== undefined && (
                      <Badge
                        variant={active ? "outline" : "secondary"}
                        className={cn(
                          "h-4 shrink-0 px-1.5 py-0 font-mono text-[9px]",
                          item.highlightAmber &&
                            "border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                        )}
                      >
                        {item.badge}
                      </Badge>
                    )}
                  </button>
                )
              })}
            </div>
          ))}
        </nav>

        {/* Active Content Pane */}
        <div className="min-w-0 flex-1 space-y-4">
          {activeTab === "staff" && (
            <>
              {/* Staff Header & Grouped Actions */}
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                <div className="min-w-0 flex-1">
                  <h2 className="font-heading text-base font-semibold">Staff Directory</h2>
                  <p className="font-mono text-xs text-muted-foreground">
                    Manage staff profiles, schedules, and linked IAM accounts.
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="font-mono text-xs"
                    onClick={async () => {
                      const res = await exportEmployeesCsvAction({
                        search: searchText || undefined,
                        status: statusFilter || undefined,
                        appCode: activeAppScope,
                      })
                      if (res.success && res.data) {
                        downloadCsvFile(res.data.filename, res.data.csv)
                      }
                    }}
                  >
                    <RiDownload2Line className="mr-1.5 size-4" /> Export CSV
                  </Button>
                  <BulkImportEmployeesDialog />
                  <CreateEmployeeDialog
                    employees={employees}
                    roles={roles}
                    users={users}
                    apps={apps}
                    defaultAppCode={activeCreateDefaultApp}
                  />
                </div>
              </div>

              {/* Search & Filters Toolbar */}
              <form
                onSubmit={handleSearchSubmit}
                className="flex flex-col gap-2 rounded-none border border-border/50 bg-card p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex flex-1 flex-wrap items-center gap-2 font-mono text-xs">
                  <div className="relative min-w-[200px] flex-1">
                    <RiSearchLine className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
                    <Input
                      placeholder="Search name, EMP code, phone..."
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      className="h-9 pl-8 font-mono text-xs"
                    />
                  </div>

                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      const val = e.target.value
                      setStatusFilter(val)
                      pushFilters({ status: val, page: 1 })
                    }}
                    className="h-9 rounded-none border border-input bg-background/90 px-2.5 font-mono text-xs text-foreground outline-none focus-visible:border-primary dark:bg-black/25"
                  >
                    <option value="">All Statuses</option>
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="ON_LEAVE">ON_LEAVE</option>
                    <option value="RESIGNED">RESIGNED</option>
                    <option value="TERMINATED">TERMINATED</option>
                  </select>

                  <select
                    value={deptFilter}
                    onChange={(e) => {
                      const val = e.target.value
                      setDeptFilter(val)
                      pushFilters({ departmentCode: val, page: 1 })
                    }}
                    className="h-9 rounded-none border border-input bg-background/90 px-2.5 font-mono text-xs text-foreground outline-none focus-visible:border-primary dark:bg-black/25"
                  >
                    <option value="">All Departments</option>
                    {departments.map((d) => (
                      <option key={d.code} value={d.code}>
                        {d.name}
                      </option>
                    ))}
                  </select>

                  <select
                    value={jtFilter}
                    onChange={(e) => {
                      const val = e.target.value
                      setJtFilter(val)
                      pushFilters({ jobTitleCode: val, page: 1 })
                    }}
                    className="h-9 rounded-none border border-input bg-background/90 px-2.5 font-mono text-xs text-foreground outline-none focus-visible:border-primary dark:bg-black/25"
                  >
                    <option value="">All Job Titles</option>
                    {jobTitles.map((jt) => (
                      <option key={jt.code} value={jt.code}>
                        {jt.name}
                      </option>
                    ))}
                  </select>

                  <Button type="submit" size="sm" variant="secondary" className="h-9 font-mono text-xs">
                    Search
                  </Button>

                  {hasActiveFilters && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={handleResetFilters}
                      className="h-9 font-mono text-xs text-muted-foreground"
                    >
                      <RiCloseLine className="mr-1 size-3.5" />
                      Clear
                    </Button>
                  )}
                </div>
              </form>

              {actionError && (
                <div className="rounded-none border border-destructive/20 bg-destructive/10 p-2.5 font-mono text-xs text-destructive">
                  {actionError}
                </div>
              )}

              {employees.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-none border border-dashed border-border/60 bg-card p-12 text-center">
                  <RiUserLine className="mb-3 size-10 text-muted-foreground/60" />
                  <h3 className="font-heading text-base font-semibold">No Employees Found</h3>
                  <p className="mt-1 max-w-sm font-mono text-xs text-muted-foreground">
                    {hasActiveFilters
                      ? "No staff matched your current filters."
                      : 'No staff profiles found. Click "Add Employee" above to register your first staff member.'}
                  </p>
                </div>
              ) : (
                <Card className="overflow-hidden rounded-none border-border/50 bg-card shadow-none">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/30">
                        <TableHead className="font-mono text-xs">Employee</TableHead>
                        <TableHead className="font-mono text-xs">App</TableHead>
                        <TableHead className="font-mono text-xs">Position / Dept</TableHead>
                        <TableHead className="font-mono text-xs">Status</TableHead>
                        <TableHead className="font-mono text-xs">Contact</TableHead>
                        <TableHead className="font-mono text-xs">Account</TableHead>
                        <TableHead className="font-mono text-xs">Onboarding</TableHead>
                        <TableHead className="font-mono text-xs">Hired</TableHead>
                        <TableHead className="text-right font-mono text-xs">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {employees.map((emp) => {
                        const primaryPos =
                          emp.positions?.find((p) => p.isPrimary) || emp.positions?.[0]
                        return (
                          <TableRow key={emp.id} className="font-mono text-xs">
                            <TableCell className="font-medium text-foreground">
                              <div className="flex min-w-0 items-center gap-2.5">
                                <UserAvatar
                                  src={
                                    emp.avatarUrl ||
                                    (emp.userId ? usersById.get(emp.userId)?.avatarUrl : null)
                                  }
                                  fallbackSeed={emp.userId || emp.id}
                                  name={emp.fullName}
                                  className="size-8 shrink-0 border border-border/60 bg-muted"
                                />
                                <div className="min-w-0">
                                  <div className="truncate font-sans text-sm font-semibold">
                                    {emp.fullName}
                                  </div>
                                  <div className="font-mono text-[11px] font-bold text-primary">
                                    {emp.employeeCode}
                                  </div>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell>
                              <HrAppScopeBadge appCode={emp.appCode} />
                            </TableCell>
                            <TableCell className="text-[11px]">
                              {primaryPos ? (
                                <div className="space-y-0.5">
                                  <div className="font-medium text-foreground">
                                    {primaryPos.jobTitle?.name || primaryPos.jobTitle?.code || "Role"}
                                  </div>
                                  {primaryPos.department && (
                                    <Badge variant="outline" className="font-mono text-[10px]">
                                      {primaryPos.department.name}
                                    </Badge>
                                  )}
                                </div>
                              ) : (
                                <span className="text-muted-foreground">Unassigned</span>
                              )}
                            </TableCell>
                            <TableCell>
                              <Badge
                                variant="outline"
                                className={`font-mono text-[10px] uppercase ${
                                  emp.employmentStatus === "ACTIVE"
                                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                    : emp.employmentStatus === "ON_LEAVE"
                                      ? "border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                                      : "border-border text-muted-foreground"
                                }`}
                              >
                                {emp.employmentStatus || "ACTIVE"}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-[11px] text-muted-foreground">
                              <div>{emp.phone || "No phone"}</div>
                              <div className="max-w-[150px] truncate">{emp.address || "—"}</div>
                            </TableCell>
                            <TableCell className="text-[11px]">
                              {emp.userId ? (
                                <Link
                                  href={`/users/${emp.userId}`}
                                  className="inline-flex max-w-[170px] items-center gap-1 text-primary hover:underline"
                                  title={usersById.get(emp.userId)?.email || emp.userId}
                                >
                                  <RiUserFollowLine className="size-3.5 shrink-0" />
                                  <span className="truncate">
                                    {usersById.get(emp.userId)?.email ||
                                      usersById.get(emp.userId)?.fullName ||
                                      "Linked"}
                                  </span>
                                </Link>
                              ) : (
                                <span className="text-muted-foreground">Unlinked</span>
                              )}
                            </TableCell>
                            <TableCell>
                              {(() => {
                                const hasUser = Boolean(emp.userId)
                                const hasPos = Boolean(emp.positions && emp.positions.length > 0)
                                const hasSched = Boolean(emp.schedules?.some((s) => s.isActive))
                                const done = [hasUser, hasPos, hasSched].filter(Boolean).length
                                return (
                                  <Badge
                                    variant="outline"
                                    className={`font-mono text-[10px] ${
                                      done === 3
                                        ? "border-emerald-500/40 text-emerald-500"
                                        : "border-amber-500/40 text-amber-500"
                                    }`}
                                  >
                                    {done}/3 {done === 3 ? "Ready" : "Setup"}
                                  </Badge>
                                )
                              })()}
                            </TableCell>
                            <TableCell className="text-[11px] text-muted-foreground">
                              {emp.hireDate ? emp.hireDate.split("T")[0] : "—"}
                            </TableCell>
                            <TableCell className="text-right">
                              <DropdownMenu>
                                <DropdownMenuTrigger
                                  render={
                                    <Button
                                      variant="ghost"
                                      size="icon-xs"
                                      disabled={deletingId === emp.id}
                                    >
                                      <RiMoreLine className="size-4" />
                                    </Button>
                                  }
                                />
                                <DropdownMenuContent align="end">
                                  <DropdownMenuItem onClick={() => setSelectedViewEmployee(emp)}>
                                    <RiEyeLine className="size-4" /> View Details &amp; Schedules
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => setSelectedEditEmployee(emp)}>
                                    <RiEditLine className="size-4" /> Edit Profile
                                  </DropdownMenuItem>
                                  <DropdownMenuSeparator />
                                  <DropdownMenuItem
                                    variant="destructive"
                                    onClick={() => setDeleteTarget(emp)}
                                  >
                                    <RiDeleteBinLine className="size-4" /> Delete
                                  </DropdownMenuItem>
                                </DropdownMenuContent>
                              </DropdownMenu>
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>

                  {totalPages > 1 && (
                    <div className="flex items-center justify-between border-t border-border/50 px-4 py-2.5 font-mono text-xs text-muted-foreground">
                      <span>
                        Page {page} of {totalPages}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={page <= 1}
                          onClick={() => pushFilters({ page: page - 1 })}
                          className="h-7 px-2 font-mono text-xs"
                        >
                          <RiArrowLeftSLine className="size-4" /> Prev
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={page >= totalPages}
                          onClick={() => pushFilters({ page: page + 1 })}
                          className="h-7 px-2 font-mono text-xs"
                        >
                          Next <RiArrowRightSLine className="size-4" />
                        </Button>
                      </div>
                    </div>
                  )}
                </Card>
              )}
            </>
          )}

          {activeTab === "roster" && (
            <TeamRosterView
              initialRoster={initialRoster}
              initialAttendance={initialAttendance}
              departments={departments}
              employees={employees}
            />
          )}

          {activeTab === "org-chart" && (
            <OrgChartView orgChart={orgChart} departmentTree={departmentTree} />
          )}

          {activeTab === "leaves" && (
            <LeaveQueueManager leaveRequests={leaveRequests} leavePolicies={leavePolicies} />
          )}

          {activeTab === "holidays" && (
            <PublicHolidaysManager
              holidays={publicHolidays}
              apps={apps}
              defaultAppCode={activeCreateDefaultApp}
            />
          )}

          {activeTab === "departments" && (
            <DepartmentsManager
              departments={departments}
              apps={apps}
              defaultAppCode={activeCreateDefaultApp}
            />
          )}

          {activeTab === "job-titles" && (
            <JobTitlesManager
              jobTitles={jobTitles}
              apps={apps}
              defaultAppCode={activeCreateDefaultApp}
            />
          )}
        </div>
      </div>

      {/* Details Dialog */}
      {selectedViewEmployee && (
        <EmployeeDetailsDialog
          key={selectedViewEmployee.id}
          employee={selectedViewEmployee}
          employees={employees}
          users={users}
          departments={departments}
          jobTitles={jobTitles}
          open={Boolean(selectedViewEmployee)}
          onOpenChange={(open) => !open && setSelectedViewEmployee(null)}
        />
      )}

      {/* Edit Dialog */}
      {selectedEditEmployee && (
        <EditEmployeeDialog
          key={selectedEditEmployee.id}
          employee={selectedEditEmployee}
          employees={employees}
          apps={apps}
          open={Boolean(selectedEditEmployee)}
          onOpenChange={(open) => !open && setSelectedEditEmployee(null)}
        />
      )}

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(next) => {
          if (!next) setDeleteTarget(null)
        }}
        title="Delete Employee Record"
        description={
          <>
            Delete employee{" "}
            <strong className="text-foreground">{deleteTarget?.fullName}</strong> (
            <code className="font-mono text-foreground">{deleteTarget?.employeeCode}</code>)?
          </>
        }
        confirmText={deleteTarget?.employeeCode || "DELETE"}
        confirmLabel="employee code"
        confirmButtonLabel="Delete Employee"
        onConfirm={handleConfirmDelete}
      />
    </div>
  )
}
