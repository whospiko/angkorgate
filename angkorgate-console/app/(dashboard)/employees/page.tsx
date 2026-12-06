import {
  getDepartments,
  getDepartmentTree,
  getOrgChart,
  getLeaveRequests,
  getLeavePolicies,
  getPublicHolidays,
  getTeamRosterAction,
  getAttendanceLogsAction,
  getJobTitles,
  getEmployees,
  getExpiringEmployeeDocuments,
  EmployeesOverview,
} from "@/features/employees"

import { requireErpHrAccess } from "@/lib/module-guards"
import { getRoles } from "@/features/rbac"
import { getUsers } from "@/features/users"

export const metadata = {
  title: "Organization & Staff | AngkorGate",
}

interface EmployeesPageProps {
  searchParams?: Promise<{
    tab?: string
    search?: string
    status?: string
    departmentCode?: string
    jobTitleCode?: string
    page?: string
  }>
}

export default async function EmployeesPage({ searchParams }: EmployeesPageProps) {
  const params = (await searchParams) || {}
  const isHrTab =
    params.tab === "leaves" ||
    params.tab === "holidays" ||
    params.tab === "departments" ||
    params.tab === "roster"
  await requireErpHrAccess({
    allowedSections: isHrTab ? ["hr"] : ["directory", "hr"],
    requiredPermission: "employee:read",
  })

  const page = params.page ? Math.max(1, parseInt(params.page, 10) || 1) : 1

  const [departments, departmentTree, orgChart, leaveRequests, leavePolicies, publicHolidays, initialRoster, initialAttendance, jobTitles, employeesData, expiringDocuments, roles, usersData] = await Promise.all([
    getDepartments(),
    getDepartmentTree(),
    getOrgChart(),
    getLeaveRequests(),
    getLeavePolicies(),
    getPublicHolidays(),
    getTeamRosterAction(),
    getAttendanceLogsAction(),
    getJobTitles(),
    getEmployees({
      search: params.search,
      status: params.status,
      departmentCode: params.departmentCode,
      jobTitleCode: params.jobTitleCode,
      page,
      limit: 20,
    }),
    getExpiringEmployeeDocuments(30),
    getRoles(),
    getUsers({ page: 1, limit: 100 }),
  ])

  return (
    <div className="flex flex-1 flex-col gap-6 min-w-0">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground">
            Organization & Staff
          </h1>
          <p className="text-xs text-muted-foreground">
            Internal departments, job titles, reporting lines, positions, and staff schedules.
          </p>
        </div>
      </div>

      <EmployeesOverview
        departments={departments}
        departmentTree={departmentTree}
        orgChart={orgChart}
        leaveRequests={leaveRequests}
        leavePolicies={leavePolicies}
        publicHolidays={publicHolidays}
        initialRoster={initialRoster}
        initialAttendance={initialAttendance}
        expiringDocuments={expiringDocuments}
        jobTitles={jobTitles}
        employees={employeesData.items}
        total={employeesData.total}
        page={employeesData.page}
        limit={employeesData.limit}
        initialSearch={params.search || ""}
        initialStatus={params.status || ""}
        initialDepartment={params.departmentCode || ""}
        initialJobTitle={params.jobTitleCode || ""}
        initialTab={params.tab || "staff"}
        roles={roles}
        users={usersData.items}
      />
    </div>
  )
}
