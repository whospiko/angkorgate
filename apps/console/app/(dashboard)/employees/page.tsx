import Link from "next/link"
import {
  RiCalendarCheckLine,
  RiCommunityLine,
  RiContactsBook2Line,
  RiFileList3Line,
  RiUserLine,
} from "@remixicon/react"
import { EntraPageHeader } from "@/components/entra-page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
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

  const pendingLeavesCount = leaveRequests.filter(
    (leave) => leave.status === "PENDING"
  ).length

  return (
    <div className="flex flex-1 flex-col gap-6 min-w-0">
      <EntraPageHeader
        title="Organization & Staff"
        subtitle="Internal departments, job titles, reporting lines, positions, and staff schedules."
        icon={<RiContactsBook2Line />}
        badge={
          pendingLeavesCount > 0 ? (
            <Badge
              variant="outline"
              className="rounded-none border-amber-500/40 bg-amber-500/10 font-mono text-[11px] text-amber-600 dark:text-amber-300 shadow-none"
            >
              {pendingLeavesCount} Pending {pendingLeavesCount === 1 ? "Leave" : "Leaves"}
            </Badge>
          ) : undefined
        }
        meta={[
          { label: "Staff", value: String(employeesData.total), mono: true },
          { label: "Departments", value: String(departments.length), mono: true },
          { label: "Job Titles", value: String(jobTitles.length), mono: true },
          ...(expiringDocuments.length > 0
            ? [
                {
                  label: "Expiring Docs",
                  value: String(expiringDocuments.length),
                  mono: true,
                },
              ]
            : []),
        ]}
        commandBar={
          <>
            <Button
              variant="outline"
              size="xs"
              render={<Link href="/employees" />}
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiContactsBook2Line className="size-3.5" />
              Staff Directory
            </Button>
            <Button
              variant="outline"
              size="xs"
              render={<Link href="/employees?tab=departments" />}
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiCommunityLine className="size-3.5" />
              Departments
            </Button>
            <Button
              variant="outline"
              size="xs"
              render={<Link href="/employees?tab=roster" />}
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiUserLine className="size-3.5" />
              Team Roster
            </Button>
            <Button
              variant="outline"
              size="xs"
              render={<Link href="/employees?tab=leaves" />}
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiFileList3Line className="size-3.5" />
              Leave Queue
            </Button>
            <Button
              variant="outline"
              size="xs"
              render={<Link href="/attendance" />}
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiCalendarCheckLine className="size-3.5" />
              Attendance &amp; Policies
            </Button>
          </>
        }
      />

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
