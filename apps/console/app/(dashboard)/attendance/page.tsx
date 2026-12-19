import Link from "next/link"
import {
  RiCalendarCheckLine,
  RiContactsBook2Line,
  RiFileList3Line,
  RiUserLine,
} from "@remixicon/react"
import { EntraPageHeader } from "@/components/entra-page-header"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  AttendanceManager,
  getAttendanceLogsAction,
  getAttendancePoliciesAction,
  getAttendanceSummaryAction,
  getDepartments,
  getEmployees,
} from "@/features/employees"

import { getApps } from "@/features/apps"
import { requireErpHrAccess } from "@/lib/module-guards"

export const metadata = {
  title: "Attendance & Policies | AngkorGate",
}

interface AttendancePageProps {
  searchParams?: Promise<{
    app?: string
  }>
}

export default async function AttendancePage({ searchParams }: AttendancePageProps) {
  await requireErpHrAccess({
    allowedSections: ["hr"],
    requiredPermission: "employee:read",
  })

  const params = (await searchParams) || {}
  const selectedApp = params.app?.trim() || "all"
  const appScopeParam = selectedApp !== "all" ? selectedApp : undefined

  const [policies, logs, summary, employeesData, departments, apps] = await Promise.all([
    getAttendancePoliciesAction(appScopeParam),
    getAttendanceLogsAction(undefined, false, appScopeParam),
    getAttendanceSummaryAction({ appCode: appScopeParam }),
    getEmployees({ appCode: appScopeParam, limit: 100 }),
    getDepartments(appScopeParam),
    getApps(),
  ])

  const activePoliciesCount = policies.filter((p) => p.isActive).length

  return (
    <div className="flex flex-1 flex-col gap-6 min-w-0">
      <EntraPageHeader
        title="Attendance & Policies"
        subtitle="Daily check-ins, monthly payroll timesheets, and shift or geofence policies."
        icon={<RiCalendarCheckLine />}
        badge={
          <Badge
            variant="outline"
            className="rounded-none border-border font-mono text-[11px] shadow-none"
          >
            {activePoliciesCount} Active {activePoliciesCount === 1 ? "Policy" : "Policies"}
          </Badge>
        }
        meta={[
          { label: "Policies", value: String(policies.length), mono: true },
          { label: "Recent Logs", value: String(logs.length), mono: true },
          { label: "Staff", value: String(employeesData.total), mono: true },
          { label: "Departments", value: String(departments.length), mono: true },
        ]}
        commandBar={
          <>
            <Button
              variant="outline"
              size="xs"
              render={
                <Link
                  href={
                    appScopeParam
                      ? `/employees?app=${encodeURIComponent(appScopeParam)}`
                      : "/employees"
                  }
                />
              }
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiContactsBook2Line className="size-3.5" />
              Staff Directory
            </Button>
            <Button
              variant="outline"
              size="xs"
              render={
                <Link
                  href={
                    appScopeParam
                      ? `/employees?tab=roster&app=${encodeURIComponent(appScopeParam)}`
                      : "/employees?tab=roster"
                  }
                />
              }
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiUserLine className="size-3.5" />
              Team Roster
            </Button>
            <Button
              variant="outline"
              size="xs"
              render={
                <Link
                  href={
                    appScopeParam
                      ? `/employees?tab=leaves&app=${encodeURIComponent(appScopeParam)}`
                      : "/employees?tab=leaves"
                  }
                />
              }
              className="rounded-none border-border bg-card font-mono text-xs shadow-none"
            >
              <RiFileList3Line className="size-3.5" />
              Leave Queue
            </Button>
          </>
        }
      />

      <div className="[&>div>div:first-child>div:first-child]:hidden [&>div>div:first-child]:justify-end [&>div>div:first-child]:border [&>div>div:first-child]:border-border [&>div>div:first-child]:bg-card [&>div>div:first-child]:px-3 [&>div>div:first-child]:py-2">
        <AttendanceManager
          key={selectedApp}
          initialPolicies={policies}
          initialLogs={logs}
          initialSummary={summary}
          employees={employeesData.items}
          departments={departments}
          apps={apps}
          initialAppFilter={selectedApp}
        />
      </div>
    </div>
  )
}
