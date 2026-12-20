"use client"

import { useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { UserAvatar } from "@/components/user-avatar"
import {
  buildCuteAvatarPath,
  createRandomCuteAvatarSeed,
  resolveUserAvatarUrl,
} from "@/lib/avatar"
import {
  RiBriefcase4Line,
  RiCheckLine,
  RiCloseLine,
  RiExternalLinkLine,
  RiFileCopyLine,
  RiFingerprintLine,
  RiImageEditLine,
  RiLoader4Line,
  RiMailLine,
  RiPhoneLine,
  RiRefreshLine,
  RiShieldCheckLine,
  RiShieldUserLine,
  RiSparklingLine,
  RiTimeLine,
  RiUserLine,
} from "@remixicon/react"
import type {
  AccountQuickAction,
  PendingEmailChangeStatus,
  UserProfile,
} from "../types/account.types"
import {
  getPendingEmailChangeAction,
  requestEmailChangeAction,
  resendEmailChangeAction,
  updateMyProfile,
} from "../server/account-actions"
import { AccountSettingGroup, AccountSettingRow } from "./account-setting-row"

interface AccountProfileTabProps {
  profile: UserProfile
  initialPendingEmail?: PendingEmailChangeStatus
  quickAction?: AccountQuickAction
  onQuickActionHandled?: () => void
  onProfileUpdated?: (updated: UserProfile) => void
  onOpenWorkspace?: () => void
}

type ProfileDialogKind = "avatar" | "name" | "phone" | "email" | null

export function AccountProfileTab({
  profile,
  initialPendingEmail,
  quickAction,
  onQuickActionHandled,
  onProfileUpdated,
  onOpenWorkspace,
}: AccountProfileTabProps) {
  const [activeDialog, setActiveDialog] = useState<ProfileDialogKind>(null)

  // Editable form states inside dialogs
  const [fullName, setFullName] = useState(profile.fullName || "")
  const [phone, setPhone] = useState(profile.phone || "")
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl || "")
  const [presetSeeds, setPresetSeeds] = useState<string[]>(() =>
    [1, 2, 3, 4, 5, 6].map((n) => `${profile.id}-buddy-${n}`)
  )

  // Email change state
  const [pendingEmail, setPendingEmail] = useState<PendingEmailChangeStatus>(
    initialPendingEmail ?? { pending: false }
  )
  const [newEmail, setNewEmail] = useState("")
  const [emailMfaCode, setEmailMfaCode] = useState("")

  // Feedback & busy states
  const [saving, setSaving] = useState(false)
  const [dialogFeedback, setDialogFeedback] = useState<{
    type: "success" | "error"
    message: string
  } | null>(null)
  const [copiedId, setCopiedId] = useState(false)

  const mappedQuickDialog: ProfileDialogKind =
    quickAction === "edit-avatar"
      ? "avatar"
      : quickAction === "edit-name"
      ? "name"
      : quickAction === "edit-phone"
      ? "phone"
      : quickAction === "change-email"
      ? "email"
      : null

  const effectiveDialog = activeDialog ?? mappedQuickDialog

  const closeDialog = () => {
    setActiveDialog(null)
    if (quickAction) {
      onQuickActionHandled?.()
    }
  }

  const openDialog = (kind: ProfileDialogKind) => {
    if (quickAction) {
      onQuickActionHandled?.()
    }
    setDialogFeedback(null)
    setFullName(profile.fullName || "")
    setPhone(profile.phone || "")
    setAvatarUrl(profile.avatarUrl || "")
    setNewEmail("")
    setEmailMfaCode("")
    setActiveDialog(kind)
  }

  const handleCopyId = () => {
    navigator.clipboard.writeText(profile.id)
    setCopiedId(true)
    setTimeout(() => setCopiedId(false), 2000)
  }

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setDialogFeedback(null)
    const res = await updateMyProfile({
      fullName: fullName.trim() || undefined,
    })
    setSaving(false)
    if (res.success && res.data) {
      onProfileUpdated?.(res.data)
      closeDialog()
    } else {
      setDialogFeedback({
        type: "error",
        message: res.message || "Failed to update display name.",
      })
    }
  }

  const handleSavePhone = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setDialogFeedback(null)
    const res = await updateMyProfile({
      phone: phone.trim() || undefined,
    })
    setSaving(false)
    if (res.success && res.data) {
      onProfileUpdated?.(res.data)
      closeDialog()
    } else {
      setDialogFeedback({
        type: "error",
        message: res.message || "Failed to update phone number.",
      })
    }
  }

  const handleSaveAvatar = async () => {
    setSaving(true)
    setDialogFeedback(null)
    const nextAvatar = avatarUrl.trim()
    const res = await updateMyProfile({
      avatarUrl: nextAvatar || undefined,
    })
    setSaving(false)
    if (res.success && res.data) {
      setAvatarUrl(res.data.avatarUrl || nextAvatar)
      onProfileUpdated?.(res.data)
      closeDialog()
    } else {
      setDialogFeedback({
        type: "error",
        message: res.message || "Failed to update profile picture.",
      })
    }
  }

  const handleRequestEmailChange = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setDialogFeedback(null)
    const res = await requestEmailChangeAction(newEmail, emailMfaCode)
    if (res.success) {
      const refreshed = await getPendingEmailChangeAction()
      setPendingEmail(refreshed)
      setNewEmail("")
      setEmailMfaCode("")
      setDialogFeedback({
        type: "success",
        message:
          res.message ||
          "Confirmation email dispatched. Check your new inbox to complete the change.",
      })
    } else {
      setDialogFeedback({
        type: "error",
        message: res.message || "Unable to request email change.",
      })
    }
    setSaving(false)
  }

  const handleResendEmailChange = async () => {
    setSaving(true)
    setDialogFeedback(null)
    const res = await resendEmailChangeAction()
    setSaving(false)
    setDialogFeedback({
      type: res.success ? "success" : "error",
      message: res.message || (res.success ? "Confirmation email resent." : "Failed to resend."),
    })
  }

  const memberSince = profile.createdAt
    ? new Date(profile.createdAt).toLocaleDateString(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "Unknown"

  return (
    <div className="space-y-6">
      {/* Group 1: Basic info (Google Account style clickable rows) */}
      <AccountSettingGroup
        title="Basic info"
        description="Some info may be visible to other people and connected apps using AngkorGate."
      >
        <AccountSettingRow
          icon={<RiImageEditLine />}
          label="Profile picture"
          value="Personalize your account with an AngkorGate avatar"
          helper="Click to pick a buddy or randomize a fresh look"
          trailing={
            <UserAvatar
              src={profile.avatarUrl}
              fallbackSeed={profile.id || profile.email}
              name={profile.fullName}
              email={profile.email}
              className="size-11 border border-border bg-muted"
              fallbackClassName="text-xs font-bold text-primary font-mono"
            />
          }
          onClick={() => openDialog("avatar")}
        />

        <AccountSettingRow
          icon={<RiUserLine />}
          label="Name"
          value={profile.fullName || <span className="text-muted-foreground">Not set</span>}
          helper="Public display name shown across Console & OIDC claims"
          onClick={() => openDialog("name")}
        />

        <AccountSettingRow
          icon={<RiFingerprintLine />}
          label="Account ID"
          value={<span className="font-mono text-xs sm:text-sm">{profile.id}</span>}
          helper="Unique immutable subject identifier (`sub` claim)"
          trailing={
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyId}
              className="h-8 gap-1.5 rounded-none border-border font-mono text-xs"
            >
              {copiedId ? (
                <>
                  <RiCheckLine className="size-3.5 text-emerald-500" />
                  Copied
                </>
              ) : (
                <>
                  <RiFileCopyLine className="size-3.5 text-muted-foreground" />
                  Copy ID
                </>
              )}
            </Button>
          }
        />

        <AccountSettingRow
          icon={<RiShieldUserLine />}
          label="Roles & access"
          value={
            <div className="flex flex-wrap items-center gap-1.5">
              {profile.roles?.length ? (
                profile.roles.map((role) => (
                  <Badge
                    key={role}
                    variant="outline"
                    className="border-primary/40 bg-primary/10 font-mono text-[11px] uppercase text-primary"
                  >
                    {role}
                  </Badge>
                ))
              ) : (
                <span className="text-muted-foreground">Standard User</span>
              )}
            </div>
          }
          helper={`${profile.permissions?.length ?? 0} effective permissions granted`}
        />

        <AccountSettingRow
          icon={<RiTimeLine />}
          label="Member since"
          value={<span className="font-mono text-xs sm:text-sm">{memberSince}</span>}
        />
      </AccountSettingGroup>

      {/* Group 2: Contact info */}
      <AccountSettingGroup
        title="Contact info"
        description="Manage your primary email address and recovery phone number."
      >
        <AccountSettingRow
          icon={<RiMailLine />}
          label="Email"
          value={
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs sm:text-sm">
                {profile.email || "No email on file"}
              </span>
              {profile.isEmailVerified ? (
                <Badge
                  variant="outline"
                  className="border-emerald-500/40 bg-emerald-500/10 font-mono text-[10px] text-emerald-600 dark:text-emerald-400"
                >
                  <RiShieldCheckLine className="mr-1 size-3" />
                  VERIFIED
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="border-amber-500/40 bg-amber-500/10 font-mono text-[10px] text-amber-600 dark:text-amber-400"
                >
                  UNVERIFIED
                </Badge>
              )}
              {pendingEmail.pending && pendingEmail.newEmail ? (
                <Badge
                  variant="outline"
                  className="border-primary/40 bg-primary/10 font-mono text-[10px] text-primary"
                >
                  PENDING: {pendingEmail.newEmail}
                </Badge>
              ) : null}
            </div>
          }
          helper={
            pendingEmail.pending && pendingEmail.newEmail
              ? `Verification pending for ${pendingEmail.newEmail}. Click to resend or update.`
              : "Used for sign-in, security alerts, and OIDC email claims"
          }
          onClick={() => openDialog("email")}
        />

        <AccountSettingRow
          icon={<RiPhoneLine />}
          label="Phone"
          value={
            profile.phone ? (
              <span className="font-mono text-xs sm:text-sm">{profile.phone}</span>
            ) : (
              <span className="text-muted-foreground">
                Add a recovery phone to help keep your account secure
              </span>
            )
          }
          helper={
            profile.phone
              ? profile.isPhoneVerified
                ? "Verified contact phone"
                : "Saved contact phone"
              : "E.164 format recommended (e.g. +85512345678)"
          }
          onClick={() => openDialog("phone")}
        />
      </AccountSettingGroup>

      {/* Group 3: Linked Staff Record */}
      {profile.employee ? (
        <AccountSettingGroup
          title="Organization & directory"
          description="Your AngkorGate account is linked to an employee directory profile."
        >
          <AccountSettingRow
            icon={<RiBriefcase4Line />}
            label="Employee record"
            value={
              <span className="font-mono text-xs sm:text-sm font-semibold text-primary">
                {profile.employee.employeeCode}
              </span>
            }
            helper={`Employment status: ${profile.employee.employmentStatus || "ACTIVE"}`}
            trailing={
              onOpenWorkspace ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onOpenWorkspace}
                  className="h-8 gap-1.5 rounded-none border-border font-mono text-xs"
                >
                  Open Workspace
                  <RiExternalLinkLine className="size-3.5" />
                </Button>
              ) : null
            }
          />
        </AccountSettingGroup>
      ) : null}

      {/* Dialog: Edit Profile Picture / Avatar */}
      <Dialog
        open={effectiveDialog === "avatar"}
        onOpenChange={(open) => !open && closeDialog()}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-heading">Profile picture</DialogTitle>
            <DialogDescription>
              Pick an AngkorGate buddy or shuffle for a fresh unique avatar.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="flex items-center justify-between gap-4 border border-border bg-muted/20 p-4">
              <div className="flex items-center gap-3.5">
                <UserAvatar
                  src={avatarUrl || profile.avatarUrl}
                  fallbackSeed={profile.id || profile.email}
                  name={profile.fullName}
                  email={profile.email}
                  className="size-16 border-2 border-primary/30 bg-card"
                />
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-foreground">
                    {profile.fullName || "Account User"}
                  </p>
                  <p className="font-mono text-xs text-muted-foreground">
                    Preview avatar
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-1.5 sm:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setAvatarUrl(buildCuteAvatarPath(createRandomCuteAvatarSeed()))
                  }
                  className="h-8 gap-1.5 rounded-none font-mono text-xs"
                >
                  <RiSparklingLine className="size-3.5 text-primary" />
                  Randomize
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setPresetSeeds(
                      Array.from({ length: 6 }, () => createRandomCuteAvatarSeed())
                    )
                  }
                  className="h-8 gap-1.5 rounded-none font-mono text-xs"
                >
                  <RiRefreshLine className="size-3.5" />
                  More Styles
                </Button>
              </div>
            </div>

            <div className="grid grid-cols-6 gap-2.5">
              {presetSeeds.map((seed) => {
                const candidatePath = buildCuteAvatarPath(seed)
                const previewUrl = resolveUserAvatarUrl(candidatePath)
                const isSelected =
                  avatarUrl === candidatePath ||
                  (avatarUrl && previewUrl && avatarUrl === previewUrl)
                return (
                  <button
                    key={seed}
                    type="button"
                    onClick={() => setAvatarUrl(candidatePath)}
                    title="Select cute avatar"
                    className={`relative aspect-square cursor-pointer overflow-hidden rounded-none border bg-card transition-colors ${
                      isSelected
                        ? "border-primary ring-2 ring-primary/40"
                        : "border-border hover:border-primary/60"
                    }`}
                  >
                    {previewUrl ? (
                      <UserAvatar
                        src={candidatePath}
                        fallbackSeed={seed}
                        name="Cute avatar option"
                        className="size-full border-0 bg-transparent"
                      />
                    ) : null}
                  </button>
                )
              })}
            </div>

            {dialogFeedback ? (
              <div className="flex items-center gap-2 border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                <RiCloseLine className="size-4 shrink-0" />
                <span>{dialogFeedback.message}</span>
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={closeDialog}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="button" onClick={handleSaveAvatar} disabled={saving}>
              {saving ? <RiLoader4Line className="mr-1.5 size-4 animate-spin" /> : null}
              Save Picture
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: Edit Full Name */}
      <Dialog
        open={effectiveDialog === "name"}
        onOpenChange={(open) => !open && closeDialog()}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-heading">Name</DialogTitle>
            <DialogDescription>
              Changes to your name will be reflected across AngkorGate Console and
              OIDC profile claims.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveName} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="dialog-fullName" className="font-mono text-xs text-muted-foreground">
                FULL NAME
              </Label>
              <Input
                id="dialog-fullName"
                placeholder="e.g. Dara Sok"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                autoFocus
              />
            </div>

            {dialogFeedback ? (
              <div className="flex items-center gap-2 border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                <RiCloseLine className="size-4 shrink-0" />
                <span>{dialogFeedback.message}</span>
              </div>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={closeDialog}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <RiLoader4Line className="mr-1.5 size-4 animate-spin" /> : null}
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Edit Phone Number */}
      <Dialog
        open={effectiveDialog === "phone"}
        onOpenChange={(open) => !open && closeDialog()}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-heading">Phone number</DialogTitle>
            <DialogDescription>
              Add or update your contact and recovery phone number.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSavePhone} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="dialog-phone" className="font-mono text-xs text-muted-foreground">
                PHONE NUMBER
              </Label>
              <div className="relative">
                <RiPhoneLine className="absolute top-2.5 left-3 size-4 text-muted-foreground" />
                <Input
                  id="dialog-phone"
                  placeholder="+85512345678"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="pl-9 font-mono text-sm"
                  autoFocus
                />
              </div>
            </div>

            {dialogFeedback ? (
              <div className="flex items-center gap-2 border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                <RiCloseLine className="size-4 shrink-0" />
                <span>{dialogFeedback.message}</span>
              </div>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={closeDialog}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? <RiLoader4Line className="mr-1.5 size-4 animate-spin" /> : null}
                Save
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Email & Email Change Request */}
      <Dialog
        open={effectiveDialog === "email"}
        onOpenChange={(open) => !open && closeDialog()}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-heading">Email address</DialogTitle>
            <DialogDescription>
              Your primary email is used to sign in and receive security alerts.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 border border-border bg-muted/30 px-3.5 py-2.5">
              <div className="min-w-0">
                <p className="font-mono text-[10px] uppercase text-muted-foreground">
                  Current Primary Email
                </p>
                <p className="truncate font-mono text-sm text-foreground">
                  {profile.email || "Not set"}
                </p>
              </div>
              <Badge
                variant="outline"
                className={
                  profile.isEmailVerified
                    ? "border-emerald-500/40 bg-emerald-500/10 font-mono text-[10px] text-emerald-600 dark:text-emerald-400"
                    : "border-amber-500/40 bg-amber-500/10 font-mono text-[10px] text-amber-600 dark:text-amber-400"
                }
              >
                {profile.isEmailVerified ? "VERIFIED" : "UNVERIFIED"}
              </Badge>
            </div>

            {pendingEmail.pending && pendingEmail.newEmail ? (
              <div className="flex flex-col gap-2 border border-primary/30 bg-primary/10 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-0.5 text-xs">
                  <p className="font-medium text-foreground">
                    Pending confirmation: {pendingEmail.newEmail}
                  </p>
                  {pendingEmail.expiresAt ? (
                    <p className="font-mono text-[11px] text-muted-foreground">
                      Expires {new Date(pendingEmail.expiresAt).toLocaleString()}
                    </p>
                  ) : null}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={saving}
                  onClick={handleResendEmailChange}
                  className="h-8 shrink-0 rounded-none font-mono text-xs"
                >
                  Resend email
                </Button>
              </div>
            ) : null}

            <form onSubmit={handleRequestEmailChange} className="space-y-3 border-t border-border pt-3">
              <div className="space-y-1.5">
                <Label htmlFor="dialog-new-email" className="font-mono text-xs text-muted-foreground">
                  REQUEST NEW EMAIL ADDRESS
                </Label>
                <Input
                  id="dialog-new-email"
                  type="email"
                  placeholder="new.address@example.com"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="font-mono text-sm"
                  required
                />
              </div>

              {profile.mfaEnabled ? (
                <div className="space-y-1.5">
                  <Label htmlFor="dialog-email-mfa" className="font-mono text-xs text-muted-foreground">
                    AUTHENTICATOR / BACKUP CODE (MFA REQUIRED)
                  </Label>
                  <Input
                    id="dialog-email-mfa"
                    placeholder="123456"
                    value={emailMfaCode}
                    onChange={(e) => setEmailMfaCode(e.target.value)}
                    className="font-mono text-sm"
                    required
                  />
                </div>
              ) : null}

              {dialogFeedback ? (
                <div
                  className={`flex items-center gap-2 border p-3 text-xs ${
                    dialogFeedback.type === "success"
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                      : "border-destructive/30 bg-destructive/10 text-destructive"
                  }`}
                >
                  {dialogFeedback.type === "success" ? (
                    <RiCheckLine className="size-4 shrink-0" />
                  ) : (
                    <RiCloseLine className="size-4 shrink-0" />
                  )}
                  <span>{dialogFeedback.message}</span>
                </div>
              ) : null}

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={closeDialog}
                  disabled={saving}
                >
                  Close
                </Button>
                <Button type="submit" disabled={saving}>
                  {saving ? <RiLoader4Line className="mr-1.5 size-4 animate-spin" /> : null}
                  Send Confirmation
                </Button>
              </DialogFooter>
            </form>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
