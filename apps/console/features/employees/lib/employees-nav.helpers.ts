export type EmployeesTab =
  | "staff"
  | "roster"
  | "org-chart"
  | "leaves"
  | "holidays"
  | "departments"
  | "job-titles"

const VALID_EMPLOYEES_TABS: readonly EmployeesTab[] = [
  "staff",
  "roster",
  "org-chart",
  "leaves",
  "holidays",
  "departments",
  "job-titles",
]

export function resolveEmployeesTab(rawTab?: string | null): EmployeesTab {
  if (rawTab && (VALID_EMPLOYEES_TABS as readonly string[]).includes(rawTab)) {
    return rawTab as EmployeesTab
  }
  return "staff"
}

export function buildEmployeesUrl(
  basePath: string,
  opts: {
    tab?: EmployeesTab
    app?: string
    search?: string
    status?: string
    departmentCode?: string
    jobTitleCode?: string
    page?: number
  }
): string {
  const params = new URLSearchParams()
  if (opts.tab && opts.tab !== "staff") params.set("tab", opts.tab)
  if (opts.app && opts.app !== "all") params.set("app", opts.app)
  if (opts.search?.trim()) params.set("search", opts.search.trim())
  if (opts.status) params.set("status", opts.status)
  if (opts.departmentCode) params.set("departmentCode", opts.departmentCode)
  if (opts.jobTitleCode) params.set("jobTitleCode", opts.jobTitleCode)
  if (opts.page && opts.page > 1) params.set("page", String(opts.page))
  const qs = params.toString()
  return qs ? `${basePath}?${qs}` : basePath
}
