"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import {
  RiApps2Line,
  RiCheckLine,
  RiCloseLine,
  RiInformationLine,
  RiLoader4Line,
  RiSaveLine,
  RiSearchLine,
  RiShieldCheckLine,
} from "@remixicon/react"
import type { AppSetting } from "@/features/apps/types/apps.types"
import { getApps } from "@/features/apps/server/apps-actions"
import type { User, UserAppAssignment } from "../types/users.types"
import { getUserAppsAction, setUserAppsAction } from "../server/users-actions"

interface UserAppsTabProps {
  user: User
  allApps?: AppSetting[]
  initialAssignedApps?: UserAppAssignment[]
  onAssignedAppsChange?: (apps: UserAppAssignment[]) => void
}

export function UserAppsTab({
  user,
  allApps: initialAllApps,
  initialAssignedApps,
  onAssignedAppsChange,
}: UserAppsTabProps) {
  const [fetchedApps, setFetchedApps] = useState<AppSetting[]>([])
  const [savedAssignments, setSavedAssignments] = useState<UserAppAssignment[]>(
    initialAssignedApps || []
  )
  const [selectedAppCodes, setSelectedAppCodes] = useState<string[]>(
    () => (initialAssignedApps || []).map((a) => a.appCode)
  )
  const [search, setSearch] = useState("")
  const [loading, setLoading] = useState(
    !initialAllApps || initialAssignedApps === undefined
  )
  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{
    type: "success" | "error"
    text: string
  } | null>(null)

  const apps = initialAllApps ?? fetchedApps

  useEffect(() => {
    const needsApps = !initialAllApps
    const needsAssigned = initialAssignedApps === undefined
    if (!needsApps && !needsAssigned) {
      return
    }

    let cancelled = false

    Promise.all([
      needsApps ? getApps() : Promise.resolve(initialAllApps || []),
      needsAssigned
        ? getUserAppsAction(user.id)
        : Promise.resolve<{
            success: boolean
            data?: UserAppAssignment[]
            message?: string
          }>({ success: true, data: initialAssignedApps || [] }),
    ])
      .then(([appsList, assignedRes]) => {
        if (cancelled) return
        if (needsApps) {
          setFetchedApps(Array.isArray(appsList) ? appsList : [])
        }
        if (needsAssigned) {
          if (assignedRes.success && assignedRes.data) {
            setSavedAssignments(assignedRes.data)
            setSelectedAppCodes(assignedRes.data.map((a) => a.appCode))
            onAssignedAppsChange?.(assignedRes.data)
          } else if (!assignedRes.success) {
            setFeedback({
              type: "error",
              text: assignedRes.message || "Failed to load application assignments.",
            })
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user.id])

  const mergedAppList = useMemo(() => {
    const map = new Map<
      string,
      {
        appCode: string
        name: string
        description?: string | null
        requireAppAssignment: boolean
      }
    >()

    for (const app of apps) {
      map.set(app.appCode, {
        appCode: app.appCode,
        name: app.name,
        description: app.description,
        requireAppAssignment: Boolean(app.requireAppAssignment),
      })
    }

    for (const assigned of savedAssignments) {
      if (!map.has(assigned.appCode)) {
        map.set(assigned.appCode, {
          appCode: assigned.appCode,
          name: assigned.name,
          description: assigned.description,
          requireAppAssignment: Boolean(assigned.requireAppAssignment),
        })
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.requireAppAssignment !== b.requireAppAssignment) {
        return a.requireAppAssignment ? -1 : 1
      }
      return a.appCode.localeCompare(b.appCode)
    })
  }, [apps, savedAssignments])

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return mergedAppList
    return mergedAppList.filter((app) => {
      const haystack = [app.appCode, app.name, app.description || ""]
        .join(" ")
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [mergedAppList, search])

  const savedCodeSet = useMemo(
    () => new Set(savedAssignments.map((a) => a.appCode)),
    [savedAssignments]
  )

  const assignmentMap = useMemo(
    () => new Map(savedAssignments.map((a) => [a.appCode, a])),
    [savedAssignments]
  )

  const hasChanges = useMemo(() => {
    if (selectedAppCodes.length !== savedCodeSet.size) return true
    return selectedAppCodes.some((code) => !savedCodeSet.has(code))
  }, [selectedAppCodes, savedCodeSet])

  const handleToggleApp = (appCode: string) => {
    setSelectedAppCodes((prev) =>
      prev.includes(appCode)
        ? prev.filter((c) => c !== appCode)
        : [...prev, appCode]
    )
  }

  const handleSaveApps = async () => {
    setSaving(true)
    setFeedback(null)

    try {
      const res = await setUserAppsAction(user.id, selectedAppCodes)
      if (res.success) {
        const nextAssignments = res.data || []
        setSavedAssignments(nextAssignments)
        setSelectedAppCodes(nextAssignments.map((a) => a.appCode))
        onAssignedAppsChange?.(nextAssignments)
        setFeedback({
          type: "success",
          text:
            selectedAppCodes.length > 0
              ? `Application access updated to: ${selectedAppCodes.join(", ")}.`
              : "Cleared all explicit application assignments for this user.",
        })
      } else {
        setFeedback({
          type: "error",
          text: res.message || "Failed to update application access.",
        })
      }
    } catch (err: unknown) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error ? err.message : "An unexpected error occurred.",
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grid gap-6">
      <Card className="border-border/60 shadow-none">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2">
              <RiApps2Line className="size-5 text-primary" />
              <CardTitle className="font-heading text-base font-semibold">
                Application Access &amp; Assignments
              </CardTitle>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="font-mono text-xs">
                {selectedAppCodes.length} Assigned Apps
              </Badge>
              {hasChanges && (
                <Badge
                  variant="secondary"
                  className="font-mono text-xs bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/30"
                >
                  Unsaved Changes
                </Badge>
              )}
            </div>
          </div>
          <CardDescription className="text-xs font-mono">
            Control which OIDC client applications this user is explicitly assigned to sign in to. Applications marked Assignment Required block unassigned users.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-4">
          {feedback && (
            <div
              className={`p-3 rounded-none font-mono text-xs flex items-center gap-2 ${
                feedback.type === "success"
                  ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30"
                  : "bg-destructive/10 text-destructive border border-destructive/30"
              }`}
            >
              {feedback.type === "success" ? (
                <RiCheckLine className="size-4 shrink-0" />
              ) : (
                <RiCloseLine className="size-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Active Application Assignments Pill Bar */}
          <div className="rounded-none border border-border/50 bg-muted/20 p-3 space-y-2">
            <span className="font-heading text-xs font-semibold text-muted-foreground uppercase tracking-wider block">
              Active Application Assignments
            </span>
            <div className="flex flex-wrap gap-1.5">
              {selectedAppCodes.length > 0 ? (
                selectedAppCodes.map((appCode) => {
                  const appObj = mergedAppList.find((a) => a.appCode === appCode)
                  return (
                    <Badge
                      key={appCode}
                      variant="outline"
                      className="font-mono text-xs gap-1.5 py-1 px-2.5 bg-card border-primary/30"
                    >
                      <RiApps2Line className="size-3.5 text-primary" />
                      <span className="font-semibold text-foreground">{appCode}</span>
                      {appObj?.name && appObj.name !== appCode && (
                        <span className="text-muted-foreground font-sans">
                          ({appObj.name})
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleApp(appCode)}
                        className="ml-1 text-muted-foreground hover:text-destructive focus:outline-none"
                        title={`Remove ${appCode}`}
                      >
                        <RiCloseLine className="size-3" />
                      </button>
                    </Badge>
                  )
                })
              ) : (
                <span className="font-mono text-xs text-muted-foreground italic">
                  No applications explicitly assigned to this user.
                </span>
              )}
            </div>
          </div>

          {/* Search Filter */}
          <div className="relative">
            <RiSearchLine className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground/60" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter applications by appCode, name, or description..."
              className="pl-9 font-mono text-xs"
            />
          </div>

          {/* Applications Selector Table */}
          <div className="rounded-none border border-border/50 overflow-hidden">
            <div className="bg-muted/40 px-4 py-2 border-b border-border/50 grid grid-cols-12 text-[11px] font-mono text-muted-foreground font-medium">
              <span className="col-span-1 text-center">Access</span>
              <span className="col-span-3">App Code</span>
              <span className="col-span-3">Application Name</span>
              <span className="col-span-3">Access Policy</span>
              <span className="col-span-2 text-right">Status</span>
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-10 font-mono text-xs text-muted-foreground">
                <RiLoader4Line className="size-4 animate-spin" />
                Loading applications...
              </div>
            ) : filteredApps.length === 0 ? (
              <div className="p-8 text-center font-mono text-xs text-muted-foreground">
                {mergedAppList.length === 0
                  ? "No registered applications found."
                  : `No applications match "${search}".`}
              </div>
            ) : (
              <div className="divide-y divide-border/40 font-mono text-xs">
                {filteredApps.map((app) => {
                  const isSelected = selectedAppCodes.includes(app.appCode)
                  const savedMeta = assignmentMap.get(app.appCode)
                  return (
                    <div
                      key={app.appCode}
                      className={`px-4 py-3 grid grid-cols-12 items-center hover:bg-muted/20 transition-colors cursor-pointer ${
                        isSelected ? "bg-primary/5" : ""
                      }`}
                      onClick={() => handleToggleApp(app.appCode)}
                    >
                      <div className="col-span-1 flex items-center justify-center">
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => handleToggleApp(app.appCode)}
                          onClick={(e) => e.stopPropagation()}
                        />
                      </div>
                      <div className="col-span-3 font-semibold text-foreground truncate pr-2">
                        <Link
                          href={`/apps/${encodeURIComponent(app.appCode)}?tab=users`}
                          onClick={(e) => e.stopPropagation()}
                          className="hover:text-primary hover:underline transition-colors"
                        >
                          {app.appCode}
                        </Link>
                      </div>
                      <div className="col-span-3 min-w-0 pr-2">
                        <Link
                          href={`/apps/${encodeURIComponent(app.appCode)}?tab=users`}
                          onClick={(e) => e.stopPropagation()}
                          className="font-sans text-xs font-medium text-foreground hover:text-primary hover:underline truncate block transition-colors"
                        >
                          {app.name}
                        </Link>
                        {app.description && (
                          <div className="font-sans text-[11px] text-muted-foreground truncate">
                            {app.description}
                          </div>
                        )}
                      </div>
                      <div className="col-span-3 pr-2">
                        {app.requireAppAssignment ? (
                          <Badge
                            variant="outline"
                            className="text-[10px] gap-1 border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                          >
                            <RiShieldCheckLine className="size-3" />
                            Assignment Required
                          </Badge>
                        ) : (
                          <Badge
                            variant="secondary"
                            className="text-[10px] text-muted-foreground"
                          >
                            All Active Users
                          </Badge>
                        )}
                      </div>
                      <div className="col-span-2 text-right">
                        {isSelected ? (
                          <Badge
                            variant="outline"
                            className="text-[10px] border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          >
                            {savedMeta ? "Assigned" : "Pending"}
                          </Badge>
                        ) : (
                          <span className="text-[10px] text-muted-foreground">
                            —
                          </span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          {/* Info Note & Save Action Bar */}
          <div className="rounded-none border border-border/50 bg-muted/20 p-3 flex items-start gap-2 text-[11px] font-sans text-muted-foreground">
            <RiInformationLine className="size-4 shrink-0 mt-0.5 text-primary" />
            <span>
              Applications marked <strong>Assignment Required</strong> reject OIDC sign-in attempts unless the user is explicitly assigned here. Applications set to <strong>All Active Users</strong> allow any active user to sign in regardless of assignment.
            </span>
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-[11px] font-mono text-muted-foreground">
              Toggle checkboxes above, then click Save Application Access.
            </span>
            <Button
              onClick={handleSaveApps}
              disabled={saving || !hasChanges}
              className="gap-2 font-mono text-xs"
            >
              <RiSaveLine className="size-4" />
              <span>{saving ? "Saving..." : "Save Application Access"}</span>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
