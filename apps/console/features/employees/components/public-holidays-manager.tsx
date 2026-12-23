"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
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
import { Input } from "@/components/ui/input"
import {
  RiAddLine,
  RiCalendarEventLine,
  RiDeleteBinLine,
  RiLoader4Line,
} from "@remixicon/react"
import type { PublicHoliday } from "../types/employees.types"
import type { AppSetting } from "@/features/apps/types/apps.types"
import { HrAppScopeBadge, HrAppScopeSelect } from "./hr-app-scope-bar"
import {
  createPublicHolidayAction,
  deletePublicHolidayAction,
} from "../server/employees-actions"
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog"

interface PublicHolidaysManagerProps {
  holidays: PublicHoliday[]
  apps?: AppSetting[]
  defaultAppCode?: string
}

export function PublicHolidaysManager({
  holidays,
  apps = [],
  defaultAppCode = "",
}: PublicHolidaysManagerProps) {
  const router = useRouter()
  const [date, setDate] = useState("")
  const [name, setName] = useState("")
  const [appCode, setAppCode] = useState(defaultAppCode)
  const [description, setDescription] = useState("")
  const [isRecurring, setIsRecurring] = useState(false)
  const [creating, setCreating] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<PublicHoliday | null>(null)
  const [error, setError] = useState<string | null>(null)

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!date || !name.trim()) return

    setCreating(true)
    setError(null)
    const res = await createPublicHolidayAction({
      date,
      name: name.trim(),
      appCode: appCode || null,
      description: description.trim() || undefined,
      isRecurring,
    })
    setCreating(false)

    if (!res.success) {
      setError(res.message || "Failed to add public holiday")
      return
    }

    setDate("")
    setName("")
    setAppCode(defaultAppCode)
    setDescription("")
    setIsRecurring(false)
    router.refresh()
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return { success: false, message: "No holiday selected." }
    const id = deleteTarget.id
    setDeletingId(id)
    setError(null)
    const res = await deletePublicHolidayAction(id)
    setDeletingId(null)

    if (!res.success) {
      return { success: false, message: res.message || "Failed to delete public holiday" }
    }
    router.refresh()
    return { success: true }
  }

  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-heading text-base font-semibold">Public Holidays</h3>
        <p className="font-mono text-xs text-muted-foreground">
          Configured holidays are automatically excluded when calculating approved leave days and quota deductions.
        </p>
      </div>

      {error && (
        <div className="rounded-none bg-destructive/15 border border-destructive/30 p-3 font-mono text-xs text-destructive">
          {error}
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="rounded-none border border-border/50 bg-card p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 items-center"
      >
        <Input
          type="date"
          required
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="h-8 text-xs font-mono sm:col-span-2"
          aria-label="Holiday date"
        />
        <Input
          placeholder="Holiday name (e.g. Khmer New Year)"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="h-8 text-xs font-mono sm:col-span-3"
        />
        <HrAppScopeSelect
          value={appCode}
          onChange={setAppCode}
          apps={apps}
          globalLabel="Global (All Apps)"
          className="h-8 w-full rounded-none border border-input bg-background/90 dark:bg-black/25 px-2 text-xs font-mono text-foreground outline-none sm:col-span-2"
        />
        <Input
          placeholder="Description (optional)"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="h-8 text-xs font-mono sm:col-span-2"
        />
        <label className="flex items-center gap-1.5 font-mono text-xs text-muted-foreground sm:col-span-2 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={isRecurring}
            onChange={(e) => setIsRecurring(e.target.checked)}
            className="rounded-none border-input"
          />
          Recurring yearly
        </label>
        <Button
          type="submit"
          size="sm"
          disabled={creating}
          className="h-8 font-mono text-xs sm:col-span-1"
        >
          {creating ? (
            <RiLoader4Line className="size-3.5 animate-spin" />
          ) : (
            <>
              <RiAddLine className="mr-1 size-3.5" /> Add
            </>
          )}
        </Button>
      </form>

      {holidays.length === 0 ? (
        <div className="rounded-none border border-border/50 bg-card p-8 text-center">
          <RiCalendarEventLine className="mx-auto size-8 text-muted-foreground/40" />
          <p className="mt-2 font-mono text-xs text-muted-foreground">
            No public holidays configured yet.
          </p>
        </div>
      ) : (
        <div className="rounded-none border border-border/50 bg-card overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30 font-mono text-[11px] uppercase tracking-wider">
                <TableHead>Date</TableHead>
                <TableHead>Holiday Name</TableHead>
                <TableHead>App</TableHead>
                <TableHead>Description</TableHead>
                <TableHead>Recurrence</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {holidays.map((h) => (
                <TableRow key={h.id} className="font-mono text-xs">
                  <TableCell className="font-semibold text-foreground">{h.date}</TableCell>
                  <TableCell className="text-foreground">{h.name}</TableCell>
                  <TableCell>
                    <HrAppScopeBadge appCode={h.appCode} />
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {h.description || "—"}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={h.isRecurring ? "default" : "secondary"}
                      className="text-[10px]"
                    >
                      {h.isRecurring ? "RECURRING" : "ONE-OFF"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      className="text-destructive hover:text-destructive"
                      disabled={deletingId === h.id}
                      onClick={() => setDeleteTarget(h)}
                      title="Delete holiday"
                    >
                      {deletingId === h.id ? (
                        <RiLoader4Line className="size-3.5 animate-spin" />
                      ) : (
                        <RiDeleteBinLine className="size-3.5" />
                      )}
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(next) => {
          if (!next) setDeleteTarget(null)
        }}
        title="Delete Public Holiday"
        description={
          <>
            Delete public holiday{" "}
            <strong className="text-foreground">{deleteTarget?.name}</strong> (
            <code className="font-mono text-foreground">{deleteTarget?.date}</code>)?
          </>
        }
        confirmText="DELETE"
        confirmButtonLabel="Delete Holiday"
        onConfirm={handleConfirmDelete}
      />
    </div>
  )
}
