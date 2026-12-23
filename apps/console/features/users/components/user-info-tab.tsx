"use client"

import { useState } from "react"
import Link from "next/link"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import {
  RiUserLine,
  RiBuildingLine,
  RiUserSharedLine,
  RiCheckLine,
  RiCloseLine,
  RiSaveLine,
  RiExternalLinkLine,
  RiInformationLine,
  RiShieldCheckLine,
  RiLinksLine,
  RiDeleteBinLine,
  RiLockPasswordLine,
  RiArrowLeftRightLine,
} from "@remixicon/react"
import { OAuthProviderIcon } from "@/components/oauth-provider-icon"
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog"
import type { User, LinkedAccount, LinkedSocialAccount } from "../types/users.types"
import {
  updateUserAction,
  adminUnlinkUserOAuthAction,
  transferUserWorkspaceAction,
} from "../server/users-actions"
import { TransferWorkspaceDialog, useTenantContext } from "@/features/tenants"
import { createEmployeeAction } from "@/features/employees/server/employees-actions"
import type { EmploymentType } from "@/features/employees/types/employees.types"

interface UserInfoTabProps {
  user: User
  linkedAccount: LinkedAccount
  oauthAccounts?: LinkedSocialAccount[]
}

export function UserInfoTab({
  user,
  linkedAccount,
  oauthAccounts = [],
}: UserInfoTabProps) {
  const [unlinkingProvider, setUnlinkingProvider] = useState<string | null>(null)
  const [unlinkTarget, setUnlinkTarget] = useState<string | null>(null)
  const [unlinkedProviders, setUnlinkedProviders] = useState<Set<string>>(() => new Set())
  const [unlinkFeedback, setUnlinkFeedback] = useState<string | null>(null)
  const [email, setEmail] = useState(user.email || "")
  const [phone, setPhone] = useState(user.phone || user.phoneNumber || "")
  const [isActive, setIsActive] = useState(user.isActive)
  const [isEmailVerified, setIsEmailVerified] = useState(user.isEmailVerified)
  const [showAssignStaff, setShowAssignStaff] = useState(false)
  const [staffFullName, setStaffFullName] = useState(
    user.fullName || user.email?.split("@")[0] || ""
  )
  const [staffHireDate, setStaffHireDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  )
  const [staffType, setStaffType] = useState<EmploymentType>("FULL_TIME")
  const [staffAppCode, setStaffAppCode] = useState(user.appCodes?.[0] || "")
  const [assigningStaff, setAssigningStaff] = useState(false)
  const [assignStaffFeedback, setAssignStaffFeedback] = useState<{
    type: "ok" | "err"
    text: string
  } | null>(null)
  const [isPhoneVerified, setIsPhoneVerified] = useState(Boolean(user.isPhoneVerified))
  const [mustChangePassword, setMustChangePassword] = useState(Boolean(user.mustChangePassword))

  const [saving, setSaving] = useState(false)
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null)
  const [transferOpen, setTransferOpen] = useState(false)
  const { tenants, activeTenantId } = useTenantContext()
  const assignedTenant = tenants.find((t) => t.id === (user.primaryTenantId ?? activeTenantId)) ?? null

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setFeedback(null)

    try {
      const res = await updateUserAction(user.id, {
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        isActive,
        isEmailVerified,
        isPhoneVerified,
        mustChangePassword,
      })

      if (res.success) {
        setFeedback({ type: "success", text: "User information updated successfully." })
      } else {
        setFeedback({ type: "error", text: res.message || "Failed to update user." })
      }
    } catch (err: any) {
      setFeedback({ type: "error", text: err.message || "An unexpected error occurred." })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grid gap-6">
      {/* Linked Account Card */}
      <Card className="border-border/60 shadow-none">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2">
              <RiUserSharedLine className="size-5 text-primary" />
              <CardTitle className="font-heading text-base font-semibold">
                Linked Account Association
              </CardTitle>
            </div>
            {linkedAccount.type === "employee" && (
              <Badge variant="outline" className="font-mono text-xs gap-1 border-primary/40 bg-primary/5 text-primary w-fit">
                <RiBuildingLine className="size-3.5" />
                Staff Employee
              </Badge>
            )}
            {linkedAccount.type === "none" && (
              <Badge variant="secondary" className="font-mono text-xs gap-1 w-fit">
                <RiInformationLine className="size-3.5" />
                Standalone / Non-linked
              </Badge>
            )}
          </div>
          <CardDescription className="text-xs font-mono">
            Tracks whether this authentication identity is linked to an operational staff employee record.
          </CardDescription>
        </CardHeader>

        <CardContent>
          {linkedAccount.type === "employee" ? (
            <div className="rounded-none border border-border/50 bg-muted/20 p-4 space-y-4 font-mono text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <span className="text-muted-foreground block text-[11px]">Full Name</span>
                  <span className="font-medium text-foreground text-sm">{linkedAccount.data.fullName}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[11px]">Employee Code</span>
                  <span className="font-semibold text-foreground text-sm">{linkedAccount.data.employeeCode}</span>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[11px]">Employment Status</span>
                  <Badge variant="outline" className="text-[10px] mt-0.5">
                    {linkedAccount.data.employmentStatus}
                  </Badge>
                </div>
                <div>
                  <span className="text-muted-foreground block text-[11px]">Department / Role</span>
                  <span className="text-foreground">
                    {linkedAccount.data.departmentCode || linkedAccount.data.jobTitleCode || "General Staff"}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-border/40 flex items-center justify-between">
                <span className="text-muted-foreground text-[11px]">
                  Employee UUID: <code className="text-foreground">{linkedAccount.data.id}</code>
                </span>
                <Button variant="ghost" size="sm" className="h-7 gap-1 font-mono text-xs" render={<Link href="/employees" />}>
                  <span>View in Staff Directory</span>
                  <RiExternalLinkLine className="size-3.5" />
                </Button>
              </div>
            </div>
          ) : (
            <div className="rounded-none border border-dashed border-border/60 bg-muted/10 p-4 space-y-3">
              <div className="text-center sm:text-left sm:flex sm:items-center sm:justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-heading font-medium text-sm text-foreground">
                      Non-Linked Auth Account
                    </span>
                    <Badge variant="secondary" className="font-mono text-[10px]">UNLINKED</Badge>
                  </div>
                  <p className="font-mono text-xs text-muted-foreground max-w-xl">
                    This user account is an independent auth identity and has not yet been linked to an Employee record. Assign this user as staff or link them via UUID (<code className="text-foreground">{user.id}</code>).
                  </p>
                </div>
                <div className="flex items-center gap-2 mt-3 sm:mt-0 shrink-0">
                  <Button
                    type="button"
                    size="sm"
                    className="font-mono text-xs"
                    onClick={() => setShowAssignStaff((prev) => !prev)}
                  >
                    {showAssignStaff ? "Cancel" : "Assign as Staff"}
                  </Button>
                  <Button variant="outline" size="sm" className="font-mono text-xs" render={<Link href="/employees" />}>
                    Staff Directory
                  </Button>
                </div>
              </div>

              {assignStaffFeedback && (
                <div
                  className={`rounded-none border px-3 py-2 font-mono text-xs ${
                    assignStaffFeedback.type === "ok"
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
                      : "border-destructive/30 bg-destructive/10 text-destructive"
                  }`}
                >
                  {assignStaffFeedback.text}
                </div>
              )}

              {showAssignStaff && (
                <div className="grid grid-cols-1 gap-3 pt-2 border-t border-border/40 sm:grid-cols-5 items-end">
                  <div className="space-y-1 sm:col-span-2">
                    <Label className="font-mono text-[11px]">Full Name *</Label>
                    <Input
                      value={staffFullName}
                      onChange={(e) => setStaffFullName(e.target.value)}
                      placeholder="Staff full name"
                      className="h-8 font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="font-mono text-[11px]">Hire Date</Label>
                    <Input
                      type="date"
                      value={staffHireDate}
                      onChange={(e) => setStaffHireDate(e.target.value)}
                      className="h-8 font-mono text-xs"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="font-mono text-[11px]">Contract Type</Label>
                    <select
                      value={staffType}
                      onChange={(e) => setStaffType(e.target.value as EmploymentType)}
                      className="h-8 w-full rounded-none border border-input bg-background px-2 font-mono text-xs"
                    >
                      <option value="FULL_TIME">FULL_TIME</option>
                      <option value="PART_TIME">PART_TIME</option>
                      <option value="CONTRACTOR">CONTRACTOR</option>
                      <option value="INTERN">INTERN</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label className="font-mono text-[11px]">App Scope</Label>
                    <select
                      value={staffAppCode}
                      onChange={(e) => setStaffAppCode(e.target.value)}
                      className="h-8 w-full rounded-none border border-input bg-background px-2 font-mono text-xs"
                    >
                      <option value="">Shared / Global</option>
                      {(user.appCodes || []).map((code) => (
                        <option key={code} value={code}>
                          {code}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-5 flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      disabled={assigningStaff || !staffFullName.trim()}
                      className="font-mono text-xs"
                      onClick={async () => {
                        setAssigningStaff(true)
                        setAssignStaffFeedback(null)
                        const res = await createEmployeeAction({
                          fullName: staffFullName.trim(),
                          hireDate: staffHireDate || undefined,
                          employmentType: staffType,
                          appCode: staffAppCode || null,
                          userId: user.id,
                        })
                        setAssigningStaff(false)
                        if (res.success) {
                          setShowAssignStaff(false)
                          setAssignStaffFeedback({
                            type: "ok",
                            text: "User assigned as Staff! Refresh the page to view their linked Employee profile.",
                          })
                        } else {
                          setAssignStaffFeedback({
                            type: "err",
                            text: res.message || "Failed to assign user as staff",
                          })
                        }
                      }}
                    >
                      {assigningStaff ? "Assigning..." : "Confirm & Link Staff"}
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Connected Social Identities Card */}
      <Card className="border-border/60 shadow-none">
        <CardHeader className="pb-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div className="flex items-center gap-2">
              <RiLinksLine className="size-5 text-primary" />
              <CardTitle className="font-heading text-base font-semibold">
                Connected Social Identities
              </CardTitle>
            </div>
            {oauthAccounts.length > 0 ? (
              <Badge variant="outline" className="font-mono text-xs w-fit">
                {oauthAccounts.length} Provider{oauthAccounts.length > 1 ? "s" : ""} Linked
              </Badge>
            ) : (
              <Badge variant="secondary" className="font-mono text-xs gap-1 w-fit">
                <RiLockPasswordLine className="size-3.5" />
                Password / Local Auth
              </Badge>
            )}
          </div>
          <CardDescription className="text-xs font-mono">
            Federated identity providers (Google, GitHub, Discord, Microsoft, Telegram) linked to this account.
          </CardDescription>
        </CardHeader>

        <CardContent>
          {unlinkFeedback && (
            <div className="mb-3 rounded-none border border-destructive/30 bg-destructive/10 p-2 font-mono text-xs text-destructive">
              {unlinkFeedback}
            </div>
          )}

          {oauthAccounts.filter((a) => !unlinkedProviders.has(a.provider)).length === 0 ? (
            <div className="rounded-none border border-dashed border-border/60 bg-muted/10 p-4 font-mono text-xs text-muted-foreground">
              No external social providers linked. This user signs in using local credentials (email/phone + password or passkey).
            </div>
          ) : (
            <div className="space-y-2.5">
              {oauthAccounts
                .filter((a) => !unlinkedProviders.has(a.provider))
                .map((acc) => {
                const rawUsername =
                  typeof acc.rawProfile?.username === "string"
                    ? `@${acc.rawProfile.username}`
                    : null
                return (
                  <div
                    key={acc.id}
                    className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-none border border-border/50 bg-muted/20 p-3.5 font-mono text-xs"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-none border border-border/60 bg-card text-foreground">
                        <OAuthProviderIcon code={acc.provider} className="size-4" />
                      </div>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-foreground uppercase">
                            {acc.provider}
                          </span>
                          {rawUsername && (
                            <Badge variant="secondary" className="font-mono text-[10px]">
                              {rawUsername}
                            </Badge>
                          )}
                          {acc.email && (
                            <span className="text-muted-foreground truncate">
                              {acc.email}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          Provider ID: {acc.providerUserId}
                          {acc.lastLoginAt
                            ? ` · Last login: ${new Date(acc.lastLoginAt).toLocaleString()}`
                            : ""}
                        </div>
                      </div>
                    </div>

                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive font-mono text-xs gap-1.5 shrink-0 w-fit"
                      disabled={unlinkingProvider === acc.provider}
                      onClick={() => {
                        setUnlinkFeedback(null)
                        setUnlinkTarget(acc.provider)
                      }}
                    >
                      <RiDeleteBinLine className="size-3.5" />
                      Unlink
                    </Button>
                  </div>
                )
              })}
            </div>
          )}

          <ConfirmDeleteDialog
            open={Boolean(unlinkTarget)}
            onOpenChange={(next) => {
              if (!next) setUnlinkTarget(null)
            }}
            title="Unlink Social Provider"
            description={
              <>
                Unlink <strong className="text-foreground uppercase">{unlinkTarget}</strong> from{" "}
                <strong className="text-foreground">{user.email || user.phone || user.id}</strong>?
                The user will no longer be able to sign in using this external provider.
              </>
            }
            confirmText={unlinkTarget || "UNLINK"}
            confirmLabel="provider code"
            confirmButtonLabel="Unlink Provider"
            onConfirm={async () => {
              if (!unlinkTarget) return { success: false, message: "No provider selected" }
              const target = unlinkTarget
              setUnlinkingProvider(target)
              setUnlinkFeedback(null)
              const res = await adminUnlinkUserOAuthAction(user.id, target)
              setUnlinkingProvider(null)
              if (!res.success) {
                return { success: false, message: res.message || "Failed to unlink provider." }
              }
              setUnlinkedProviders((prev) => new Set(prev).add(target))
              return { success: true }
            }}
          />
        </CardContent>
      </Card>

      {/* Edit User Information Form Card */}
      <Card className="border-border/60 shadow-none">
        <CardHeader>
          <div className="flex items-center gap-2">
            <RiInformationLine className="size-5 text-primary" />
            <CardTitle className="font-heading text-base font-semibold">
              Edit User Information
            </CardTitle>
          </div>
          <CardDescription className="text-xs font-mono">
            Modify credentials, contact channels, verification states, and security requirements.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="email" className="font-mono text-xs">
                  Email Address
                </Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="user@example.com"
                  className="font-mono text-xs"
                />
                <span className="text-[11px] text-muted-foreground font-mono block">
                  Primary identifier for console login and notifications.
                </span>
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone" className="font-mono text-xs">
                  Phone Number
                </Label>
                <Input
                  id="phone"
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+85512345678"
                  className="font-mono text-xs"
                />
                <span className="text-[11px] text-muted-foreground font-mono block">
                  E.164 standard formatted international phone number.
                </span>
              </div>
            </div>

            <div className="rounded-none border border-border/50 bg-muted/20 p-4 space-y-4">
              <h4 className="font-heading text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Account Status & Verification Flags
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="flex items-center justify-between p-3 rounded-none bg-card border border-border/40">
                  <div className="space-y-0.5">
                    <Label htmlFor="is-active" className="font-mono text-xs font-medium cursor-pointer">
                      Account Active
                    </Label>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      Deactivating revokes access to console and tokens.
                    </p>
                  </div>
                  <Switch
                    id="is-active"
                    checked={isActive}
                    onCheckedChange={setIsActive}
                  />
                </div>

                <div className="flex items-center justify-between p-3 rounded-none bg-card border border-border/40">
                  <div className="space-y-0.5">
                    <Label htmlFor="is-email-verified" className="font-mono text-xs font-medium cursor-pointer">
                      Email Verified
                    </Label>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      Indicates email address ownership confirmed.
                    </p>
                  </div>
                  <Switch
                    id="is-email-verified"
                    checked={isEmailVerified}
                    onCheckedChange={setIsEmailVerified}
                  />
                </div>

                <div className="flex items-center justify-between p-3 rounded-none bg-card border border-border/40">
                  <div className="space-y-0.5">
                    <Label htmlFor="is-phone-verified" className="font-mono text-xs font-medium cursor-pointer">
                      Phone Verified
                    </Label>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      Indicates SMS OTP / phone verification passed.
                    </p>
                  </div>
                  <Switch
                    id="is-phone-verified"
                    checked={isPhoneVerified}
                    onCheckedChange={setIsPhoneVerified}
                  />
                </div>

                <div className="flex items-center justify-between p-3 rounded-none bg-card border border-border/40">
                  <div className="space-y-0.5">
                    <Label htmlFor="must-change-password" className="font-mono text-xs font-medium cursor-pointer">
                      Force Password Change
                    </Label>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      Require new password setup on next login.
                    </p>
                  </div>
                  <Switch
                    id="must-change-password"
                    checked={mustChangePassword}
                    onCheckedChange={setMustChangePassword}
                  />
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <div className="flex items-center gap-2 text-muted-foreground font-mono text-[11px]">
                <RiShieldCheckLine className="size-4 text-emerald-500" />
                <span>Changes will take effect immediately across all active sessions.</span>
              </div>

              <Button type="submit" disabled={saving} className="gap-2 font-mono text-xs">
                <RiSaveLine className="size-4" />
                <span>{saving ? "Saving..." : "Save Changes"}</span>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Readonly Account Metadata */}
      <Card className="border-border/50 bg-muted/10 shadow-none">
        <CardContent className="pt-4 pb-4 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/50 pb-4">
            <div className="font-mono text-xs space-y-1">
              <span className="text-muted-foreground block text-[11px]">Workspace Assignment</span>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="font-mono text-xs gap-1">
                  <RiBuildingLine className="size-3.5" />
                  {assignedTenant
                    ? `${assignedTenant.name} (${assignedTenant.slug})`
                    : user.primaryTenantId || "Unassigned / Global"}
                </Badge>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1.5 rounded-none font-mono text-xs w-fit"
              onClick={() => setTransferOpen(true)}
            >
              <RiArrowLeftRightLine className="size-3.5" />
              Transfer Workspace
            </Button>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 font-mono text-xs">
            <div>
              <span className="text-muted-foreground block text-[11px]">User UUID</span>
              <span className="font-mono text-[11px] text-foreground select-all">{user.id}</span>
            </div>
            <div>
              <span className="text-muted-foreground block text-[11px]">Account Created</span>
              <span className="text-foreground">
                {user.createdAt ? new Date(user.createdAt).toLocaleString() : "N/A"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block text-[11px]">Last Updated</span>
              <span className="text-foreground">
                {user.updatedAt ? new Date(user.updatedAt).toLocaleString() : "N/A"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block text-[11px]">Last Login</span>
              <span className="text-foreground">
                {user.lastLoginAt ? new Date(user.lastLoginAt).toLocaleString() : "Never logged in"}
              </span>
            </div>
          </div>
        </CardContent>
      </Card>

      <TransferWorkspaceDialog
        open={transferOpen}
        onOpenChange={setTransferOpen}
        resourceKind="user"
        resourceLabel={user.fullName || user.email || "User"}
        resourceIdentifier={user.email || user.phone || user.id}
        currentTenantId={user.primaryTenantId}
        onConfirm={({ targetTenantId }) =>
          transferUserWorkspaceAction(user.id, targetTenantId)
        }
      />
    </div>
  )
}
