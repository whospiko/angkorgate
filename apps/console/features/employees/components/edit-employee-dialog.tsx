"use client"

import { useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RiLoader4Line } from "@remixicon/react"
import { updateEmployeeAction } from "../server/employees-actions"
import { UpdateEmployeeSchema } from "../types/employees.schemas"
import type { Employee, EmployeeGender, EmploymentType } from "../types/employees.types"
import type { AppSetting } from "@/features/apps/types/apps.types"
import { HrAppScopeSelect } from "./hr-app-scope-bar"

interface EditEmployeeDialogProps {
  employee: Employee
  employees?: Employee[]
  apps?: AppSetting[]
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function EditEmployeeDialog({
  employee,
  employees = [],
  apps = [],
  open,
  onOpenChange,
}: EditEmployeeDialogProps) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [fullName, setFullName] = useState(employee.fullName || "")
  const [gender, setGender] = useState<EmployeeGender>(employee.gender || "FEMALE")
  const [dateOfBirth, setDateOfBirth] = useState(
    employee.dateOfBirth ? employee.dateOfBirth.split("T")[0] : ""
  )
  const [phone, setPhone] = useState(employee.phone || "")
  const [nationalId, setNationalId] = useState(employee.nationalId || "")
  const [address, setAddress] = useState(employee.address || "")
  const [hireDate, setHireDate] = useState(
    employee.hireDate ? employee.hireDate.split("T")[0] : ""
  )
  const [employmentType, setEmploymentType] = useState<EmploymentType>(
    employee.employmentType || "FULL_TIME"
  )
  const [managerId, setManagerId] = useState(employee.managerId || "")
  const [appCode, setAppCode] = useState(employee.appCode || "")

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const parsed = UpdateEmployeeSchema.safeParse({
      fullName,
      gender,
      dateOfBirth: dateOfBirth || undefined,
      phone: phone || undefined,
      nationalId: nationalId || undefined,
      address: address || undefined,
      hireDate: hireDate || undefined,
      employmentType,
      managerId: managerId || null,
      appCode: appCode || null,
    })

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || "Please check the form inputs")
      return
    }

    setLoading(true)
    const res = await updateEmployeeAction(employee.id, {
      fullName: parsed.data.fullName,
      gender: parsed.data.gender,
      dateOfBirth: parsed.data.dateOfBirth || undefined,
      phone: parsed.data.phone || undefined,
      nationalId: parsed.data.nationalId || undefined,
      address: parsed.data.address || undefined,
      hireDate: parsed.data.hireDate || undefined,
      employmentType: parsed.data.employmentType,
      managerId: parsed.data.managerId ?? null,
      appCode: parsed.data.appCode ?? null,
    })

    setLoading(false)
    if (res.success) {
      onOpenChange(false)
    } else {
      setError(res.message || "Failed to update employee profile")
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="font-heading text-lg">Edit Employee Profile</DialogTitle>
            <DialogDescription className="font-mono text-xs">
              Update staff details for {employee.employeeCode} ({employee.fullName}).
            </DialogDescription>
          </DialogHeader>

          {error && (
            <div className="font-mono text-xs text-destructive bg-destructive/10 p-2.5 rounded-none my-2 border border-destructive/20">
              {error}
            </div>
          )}

          <div className="grid gap-3.5 py-4 font-mono text-xs">
            <div className="grid gap-1.5">
              <Label htmlFor="edit-emp-name">Full Legal / Display Name</Label>
              <Input
                id="edit-emp-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="edit-emp-gender">Gender</Label>
                <select
                  id="edit-emp-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value as EmployeeGender)}
                  className="flex h-9 w-full min-w-0 rounded-none border border-input bg-background/90 dark:bg-black/25 px-3 py-1.5 text-xs font-mono text-foreground transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/40 outline-none"
                >
                  <option value="FEMALE">Female</option>
                  <option value="MALE">Male</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="edit-emp-hire">Hire Date</Label>
                <Input
                  id="edit-emp-hire"
                  type="date"
                  value={hireDate}
                  onChange={(e) => setHireDate(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="edit-emp-dob">Date of Birth</Label>
                <Input
                  id="edit-emp-dob"
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                />
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="edit-emp-phone">Phone</Label>
                <Input
                  id="edit-emp-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="edit-emp-nid">National ID / Passport</Label>
              <Input
                id="edit-emp-nid"
                value={nationalId}
                onChange={(e) => setNationalId(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="edit-emp-type">Contract Type</Label>
                <select
                  id="edit-emp-type"
                  value={employmentType}
                  onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
                  className="flex h-9 w-full min-w-0 rounded-none border border-input bg-background/90 dark:bg-black/25 px-3 py-1.5 text-xs font-mono text-foreground outline-none"
                >
                  <option value="FULL_TIME">FULL_TIME</option>
                  <option value="PART_TIME">PART_TIME</option>
                  <option value="CONTRACTOR">CONTRACTOR</option>
                  <option value="INTERN">INTERN</option>
                </select>
              </div>

              <div className="grid gap-1.5">
                <Label htmlFor="edit-emp-manager">Reports To (Manager)</Label>
                <select
                  id="edit-emp-manager"
                  value={managerId}
                  onChange={(e) => setManagerId(e.target.value)}
                  className="flex h-9 w-full min-w-0 rounded-none border border-input bg-background/90 dark:bg-black/25 px-3 py-1.5 text-xs font-mono text-foreground outline-none"
                >
                  <option value="">None (Top-level)</option>
                  {employees
                    .filter((e) => e.id !== employee.id)
                    .map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.fullName} ({e.employeeCode})
                      </option>
                    ))}
                </select>
              </div>
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="edit-emp-addr">Residential Address</Label>
              <Input
                id="edit-emp-addr"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
              />
            </div>

            <div className="grid gap-1.5">
              <Label htmlFor="edit-emp-app">Application Scope</Label>
              <HrAppScopeSelect
                id="edit-emp-app"
                value={appCode}
                onChange={setAppCode}
                apps={apps}
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
              className="font-mono text-xs"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={loading} className="font-mono text-xs">
              {loading ? (
                <>
                  <RiLoader4Line className="mr-1.5 size-4 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save Changes"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
