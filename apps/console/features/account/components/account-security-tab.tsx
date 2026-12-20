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
import {
  RiCheckLine,
  RiCloseLine,
  RiEyeLine,
  RiEyeOffLine,
  RiFileCopyLine,
  RiFingerprintLine,
  RiKey2Line,
  RiLoader4Line,
  RiLockPasswordLine,
  RiRefreshLine,
  RiShieldCheckLine,
  RiShieldFlashLine,
} from "@remixicon/react"
import type {
  AccountQuickAction,
  MfaSetupResult,
  MfaStatus,
  UserProfile,
} from "../types/account.types"
import {
  changeMyPasswordAction,
  disableMyMfaAction,
  getMyMfaStatusAction,
  regenerateMyBackupCodesAction,
  setupMyMfaAction,
  verifyMyMfaSetupAction,
} from "../server/account-actions"
import { PasskeyManager } from "@/features/users/components/passkey-manager"
import { AccountSettingGroup, AccountSettingRow } from "./account-setting-row"

interface AccountSecurityTabProps {
  profile: UserProfile
  initialMfaStatus?: MfaStatus
  quickAction?: AccountQuickAction
  onQuickActionHandled?: () => void
  onMfaChanged?: (enabled: boolean) => void
}

type SecurityDialogKind = "password" | "mfa" | null

export function AccountSecurityTab({
  profile,
  initialMfaStatus,
  quickAction,
  onQuickActionHandled,
  onMfaChanged,
}: AccountSecurityTabProps) {
  const [activeDialog, setActiveDialog] = useState<SecurityDialogKind>(null)

  // Password change state
  const [oldPassword, setOldPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showOld, setShowOld] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [loadingPassword, setLoadingPassword] = useState(false)
  const [passwordFeedback, setPasswordFeedback] = useState<{
    type: "success" | "error"
    message: string
  } | null>(null)

  // TOTP MFA state
  const [mfaStatus, setMfaStatus] = useState<MfaStatus>(
    initialMfaStatus ?? {
      isEnabled: profile.mfaEnabled,
      enabledAt: null,
      lastUsedAt: null,
      remainingBackupCodes: 0,
    }
  )
  const [mfaSetup, setMfaSetup] = useState<MfaSetupResult | null>(null)
  const [mfaPassword, setMfaPassword] = useState("")
  const [mfaCode, setMfaCode] = useState("")
  const [mfaMode, setMfaMode] = useState<"overview" | "regenerate" | "disable">("overview")
  const [regeneratedCodes, setRegeneratedCodes] = useState<string[] | null>(null)
  const [copiedCodes, setCopiedCodes] = useState(false)
  const [loadingMfa, setLoadingMfa] = useState(false)
  const [mfaFeedback, setMfaFeedback] = useState<{
    type: "success" | "error"
    message: string
  } | null>(null)

  const mappedQuickDialog: SecurityDialogKind =
    quickAction === "change-password"
      ? "password"
      : quickAction === "manage-mfa"
      ? "mfa"
      : null

  const effectiveDialog = activeDialog ?? mappedQuickDialog

  const closeDialog = () => {
    setActiveDialog(null)
    if (quickAction) {
      onQuickActionHandled?.()
    }
  }

  const openPasswordDialog = () => {
    if (quickAction) {
      onQuickActionHandled?.()
    }
    setPasswordFeedback(null)
    setOldPassword("")
    setNewPassword("")
    setConfirmPassword("")
    setActiveDialog("password")
  }

  const openMfaDialog = () => {
    if (quickAction) {
      onQuickActionHandled?.()
    }
    setMfaFeedback(null)
    setMfaSetup(null)
    setMfaPassword("")
    setMfaCode("")
    setMfaMode("overview")
    setRegeneratedCodes(null)
    setActiveDialog("mfa")
  }

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setPasswordFeedback(null)

    if (newPassword !== confirmPassword) {
      setPasswordFeedback({
        type: "error",
        message: "New passwords do not match. Please re-enter.",
      })
      return
    }

    setLoadingPassword(true)
    const res = await changeMyPasswordAction(oldPassword, newPassword)
    setLoadingPassword(false)

    if (res.success) {
      setPasswordFeedback({
        type: "success",
        message: res.message || "Password changed successfully.",
      })
      setOldPassword("")
      setNewPassword("")
      setConfirmPassword("")
    } else {
      setPasswordFeedback({
        type: "error",
        message: res.message || "Failed to update password.",
      })
    }
  }

  const handleStartMfaSetup = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoadingMfa(true)
    setMfaFeedback(null)
    const res = await setupMyMfaAction(mfaPassword)
    setLoadingMfa(false)
    if (res.success && res.data) {
      setMfaSetup(res.data)
      setMfaPassword("")
      setMfaCode("")
    } else {
      setMfaFeedback({
        type: "error",
        message: res.message || "Failed to initialize two-factor setup.",
      })
    }
  }

  const handleVerifyMfaSetup = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoadingMfa(true)
    setMfaFeedback(null)
    const res = await verifyMyMfaSetupAction(mfaCode)
    if (res.success) {
      const fresh = await getMyMfaStatusAction()
      setMfaStatus(fresh)
      setMfaSetup(null)
      setMfaCode("")
      onMfaChanged?.(true)
      setMfaFeedback({
        type: "success",
        message: res.message || "Two-factor authentication enabled.",
      })
    } else {
      setMfaFeedback({
        type: "error",
        message: res.message || "Invalid verification code.",
      })
    }
    setLoadingMfa(false)
  }

  const handleRegenerateCodes = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoadingMfa(true)
    setMfaFeedback(null)
    const res = await regenerateMyBackupCodesAction(mfaPassword, mfaCode)
    if (res.success && res.data?.backupCodes) {
      setRegeneratedCodes(res.data.backupCodes)
      const fresh = await getMyMfaStatusAction()
      setMfaStatus(fresh)
      setMfaPassword("")
      setMfaCode("")
      setMfaFeedback({
        type: "success",
        message: res.message || "Backup codes regenerated.",
      })
    } else {
      setMfaFeedback({
        type: "error",
        message: res.message || "Failed to regenerate backup codes.",
      })
    }
    setLoadingMfa(false)
  }

  const handleDisableMfa = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoadingMfa(true)
    setMfaFeedback(null)
    const res = await disableMyMfaAction(mfaPassword, mfaCode)
    if (res.success) {
      const fresh = await getMyMfaStatusAction()
      setMfaStatus(fresh)
      setMfaMode("overview")
      setMfaPassword("")
      setMfaCode("")
      onMfaChanged?.(false)
      setMfaFeedback({
        type: "success",
        message: res.message || "Two-factor authentication disabled.",
      })
    } else {
      setMfaFeedback({
        type: "error",
        message: res.message || "Failed to disable two-factor authentication.",
      })
    }
    setLoadingMfa(false)
  }

  const copyBackupCodes = (codes: string[]) => {
    navigator.clipboard.writeText(codes.join("\n"))
    setCopiedCodes(true)
    setTimeout(() => setCopiedCodes(false), 2000)
  }

  const mfaActive = mfaStatus.isEnabled

  return (
    <div className="space-y-6">
      {/* Security Posture Summary Strip */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="flex items-center gap-3 border border-border bg-card p-4">
          <div className="flex size-9 shrink-0 items-center justify-center border border-primary/25 bg-primary/10 text-primary">
            <RiFingerprintLine className="size-4.5" />
          </div>
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase text-muted-foreground">
              Passkeys
            </p>
            <p className="font-heading text-sm font-semibold text-foreground">
              {profile.passkeysCount} Registered
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 border border-border bg-card p-4">
          <div
            className={`flex size-9 shrink-0 items-center justify-center border ${
              mfaActive
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
                : "border-border bg-muted/40 text-muted-foreground"
            }`}
          >
            <RiShieldFlashLine className="size-4.5" />
          </div>
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase text-muted-foreground">
              Authenticator 2FA
            </p>
            <p className="font-heading text-sm font-semibold text-foreground">
              {mfaActive ? "Enabled" : "Not configured"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 border border-border bg-card p-4">
          <div
            className={`flex size-9 shrink-0 items-center justify-center border ${
              profile.isEmailVerified
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
                : "border-amber-500/30 bg-amber-500/10 text-amber-500"
            }`}
          >
            <RiShieldCheckLine className="size-4.5" />
          </div>
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase text-muted-foreground">
              Recovery Email
            </p>
            <p className="font-heading text-sm font-semibold text-foreground">
              {profile.isEmailVerified ? "Verified" : "Unverified"}
            </p>
          </div>
        </div>
      </div>

      {/* Group 1: How you sign in to AngkorGate */}
      <AccountSettingGroup
        title="How you sign in to AngkorGate"
        description="Make sure you can always access your account and keep sign-in factors protected."
      >
        <AccountSettingRow
          icon={<RiLockPasswordLine />}
          label="Password"
          value="••••••••••••"
          helper="Changing your password terminates all other active sessions for safety"
          trailing={
            <Badge variant="secondary" className="font-mono text-[10px]">
              Update
            </Badge>
          }
          onClick={openPasswordDialog}
        />

        <AccountSettingRow
          icon={<RiShieldFlashLine />}
          label="2-Step Verification"
          value={
            <div className="flex flex-wrap items-center gap-2">
              <span>Authenticator App (TOTP)</span>
              <Badge
                variant="outline"
                className={
                  mfaActive
                    ? "border-emerald-500/40 bg-emerald-500/10 font-mono text-[10px] text-emerald-600 dark:text-emerald-400"
                    : "border-border font-mono text-[10px] text-muted-foreground"
                }
              >
                {mfaActive ? "ENABLED" : "DISABLED"}
              </Badge>
            </div>
          }
          helper={
            mfaActive
              ? `${mfaStatus.remainingBackupCodes} emergency backup codes remaining`
              : "Add a time-based 6-digit code via Google Authenticator, Authy, or 1Password"
          }
          onClick={openMfaDialog}
        />
      </AccountSettingGroup>

      {/* WebAuthn Passkeys Card */}
      <PasskeyManager
        userId={profile.id}
        isAdminView={false}
        userEmail={profile.email}
      />

      {/* Dialog: Change Password */}
      <Dialog
        open={effectiveDialog === "password"}
        onOpenChange={(open) => !open && closeDialog()}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-heading">Change password</DialogTitle>
            <DialogDescription>
              Use a strong password (minimum 8 characters). Updating your password
              invalidates all other active sessions.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="oldPassword" className="font-mono text-xs text-muted-foreground">
                CURRENT PASSWORD
              </Label>
              <div className="relative">
                <Input
                  id="oldPassword"
                  type={showOld ? "text" : "password"}
                  placeholder="••••••••••••"
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  className="pr-10 font-mono text-sm"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowOld(!showOld)}
                  className="absolute top-2.5 right-3 text-muted-foreground hover:text-foreground"
                  aria-label="Toggle current password visibility"
                >
                  {showOld ? (
                    <RiEyeOffLine className="size-4" />
                  ) : (
                    <RiEyeLine className="size-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="newPassword" className="font-mono text-xs text-muted-foreground">
                NEW PASSWORD
              </Label>
              <div className="relative">
                <Input
                  id="newPassword"
                  type={showNew ? "text" : "password"}
                  placeholder="Minimum 8 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="pr-10 font-mono text-sm"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowNew(!showNew)}
                  className="absolute top-2.5 right-3 text-muted-foreground hover:text-foreground"
                  aria-label="Toggle new password visibility"
                >
                  {showNew ? (
                    <RiEyeOffLine className="size-4" />
                  ) : (
                    <RiEyeLine className="size-4" />
                  )}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="confirmPassword" className="font-mono text-xs text-muted-foreground">
                CONFIRM NEW PASSWORD
              </Label>
              <Input
                id="confirmPassword"
                type="password"
                placeholder="Repeat new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="font-mono text-sm"
                required
              />
            </div>

            {passwordFeedback ? (
              <div
                className={`flex items-center gap-2 border p-3 text-xs ${
                  passwordFeedback.type === "success"
                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                    : "border-destructive/30 bg-destructive/10 text-destructive"
                }`}
              >
                {passwordFeedback.type === "success" ? (
                  <RiCheckLine className="size-4 shrink-0" />
                ) : (
                  <RiCloseLine className="size-4 shrink-0" />
                )}
                <span>{passwordFeedback.message}</span>
              </div>
            ) : null}

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={closeDialog}
                disabled={loadingPassword}
              >
                Close
              </Button>
              <Button type="submit" disabled={loadingPassword} className="gap-1.5">
                {loadingPassword ? (
                  <RiLoader4Line className="size-4 animate-spin" />
                ) : null}
                Update Password
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Dialog: Two-Factor Authentication (TOTP) */}
      <Dialog
        open={effectiveDialog === "mfa"}
        onOpenChange={(open) => !open && closeDialog()}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-heading flex items-center gap-2">
              <RiShieldFlashLine className="size-5 text-primary" />
              Two-Factor Authentication (TOTP)
            </DialogTitle>
            <DialogDescription>
              Protect your sign-in with a 6-digit authenticator code and one-time
              emergency backup codes.
            </DialogDescription>
          </DialogHeader>

          {mfaFeedback ? (
            <div
              className={`flex items-center gap-2 border p-3 text-xs ${
                mfaFeedback.type === "success"
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                  : "border-destructive/30 bg-destructive/10 text-destructive"
              }`}
            >
              {mfaFeedback.type === "success" ? (
                <RiCheckLine className="size-4 shrink-0" />
              ) : (
                <RiCloseLine className="size-4 shrink-0" />
              )}
              <span>{mfaFeedback.message}</span>
            </div>
          ) : null}

          {!mfaActive && !mfaSetup ? (
            <form onSubmit={handleStartMfaSetup} className="space-y-4">
              <p className="text-xs leading-relaxed text-muted-foreground">
                Verify your current password to generate a TOTP QR code and
                emergency backup codes.
              </p>
              <div className="space-y-1.5">
                <Label htmlFor="mfa-init-pass" className="font-mono text-xs text-muted-foreground">
                  CURRENT PASSWORD
                </Label>
                <Input
                  id="mfa-init-pass"
                  type="password"
                  placeholder="••••••••••••"
                  value={mfaPassword}
                  onChange={(e) => setMfaPassword(e.target.value)}
                  className="font-mono text-sm"
                  required
                />
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={closeDialog}
                  disabled={loadingMfa}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={loadingMfa}>
                  {loadingMfa ? <RiLoader4Line className="mr-1.5 size-4 animate-spin" /> : null}
                  Generate QR Code
                </Button>
              </DialogFooter>
            </form>
          ) : null}

          {!mfaActive && mfaSetup ? (
            <form onSubmit={handleVerifyMfaSetup} className="space-y-4">
              <div className="flex flex-col items-center gap-4 border border-border bg-muted/20 p-4 sm:flex-row">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={mfaSetup.qrCodeDataUrl}
                  alt="TOTP QR Code"
                  className="size-36 shrink-0 border border-border bg-white p-1"
                />
                <div className="min-w-0 space-y-2 text-xs">
                  <p className="font-medium text-foreground">
                    1. Scan this QR code in your authenticator app
                  </p>
                  <p className="text-muted-foreground">
                    Or enter the setup key manually:
                  </p>
                  <code className="block break-all border border-border bg-card px-2 py-1 font-mono text-[11px] text-primary">
                    {mfaSetup.secret}
                  </code>
                </div>
              </div>

              <div className="space-y-2 border border-border bg-muted/20 p-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-semibold uppercase text-muted-foreground">
                    Save One-Time Backup Codes
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => copyBackupCodes(mfaSetup.backupCodes)}
                    className="h-7 gap-1 rounded-none font-mono text-[11px]"
                  >
                    {copiedCodes ? (
                      <>
                        <RiCheckLine className="size-3 text-emerald-500" />
                        Copied
                      </>
                    ) : (
                      <>
                        <RiFileCopyLine className="size-3" />
                        Copy All
                      </>
                    )}
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-1.5 font-mono text-xs">
                  {mfaSetup.backupCodes.map((code) => (
                    <span
                      key={code}
                      className="border border-border bg-card px-2 py-1 text-center"
                    >
                      {code}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="mfa-verify-code" className="font-mono text-xs text-muted-foreground">
                  2. ENTER 6-DIGIT VERIFICATION CODE
                </Label>
                <Input
                  id="mfa-verify-code"
                  placeholder="123456"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  className="font-mono text-sm"
                  required
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setMfaSetup(null)}
                  disabled={loadingMfa}
                >
                  Back
                </Button>
                <Button type="submit" disabled={loadingMfa}>
                  {loadingMfa ? <RiLoader4Line className="mr-1.5 size-4 animate-spin" /> : null}
                  Verify &amp; Enable 2FA
                </Button>
              </DialogFooter>
            </form>
          ) : null}

          {mfaActive && mfaMode === "overview" ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 border border-border bg-muted/20 p-4 text-xs">
                <div>
                  <p className="font-mono text-[10px] uppercase text-muted-foreground">
                    Status
                  </p>
                  <p className="font-mono font-semibold text-emerald-500">ENABLED</p>
                </div>
                <div>
                  <p className="font-mono text-[10px] uppercase text-muted-foreground">
                    Remaining Backup Codes
                  </p>
                  <p className="font-mono font-semibold text-foreground">
                    {mfaStatus.remainingBackupCodes}
                  </p>
                </div>
              </div>

              {regeneratedCodes ? (
                <div className="space-y-2 border border-border bg-muted/20 p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[11px] font-semibold uppercase text-muted-foreground">
                      New Emergency Backup Codes
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => copyBackupCodes(regeneratedCodes)}
                      className="h-7 gap-1 rounded-none font-mono text-[11px]"
                    >
                      {copiedCodes ? (
                        <>
                          <RiCheckLine className="size-3 text-emerald-500" />
                          Copied
                        </>
                      ) : (
                        <>
                          <RiFileCopyLine className="size-3" />
                          Copy All
                        </>
                      )}
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 font-mono text-xs">
                    {regeneratedCodes.map((code) => (
                      <span
                        key={code}
                        className="border border-border bg-card px-2 py-1 text-center"
                      >
                        {code}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setMfaFeedback(null)
                    setMfaMode("regenerate")
                  }}
                  className="gap-1.5 rounded-none font-mono text-xs"
                >
                  <RiRefreshLine className="size-3.5" />
                  Regenerate Backup Codes
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  onClick={() => {
                    setMfaFeedback(null)
                    setMfaMode("disable")
                  }}
                  className="gap-1.5 rounded-none font-mono text-xs"
                >
                  <RiKey2Line className="size-3.5" />
                  Disable 2FA
                </Button>
              </div>
            </div>
          ) : null}

          {mfaActive && (mfaMode === "regenerate" || mfaMode === "disable") ? (
            <form
              onSubmit={
                mfaMode === "regenerate" ? handleRegenerateCodes : handleDisableMfa
              }
              className="space-y-4"
            >
              <p className="text-xs text-muted-foreground">
                {mfaMode === "regenerate"
                  ? "Confirm your current password and a valid authenticator or backup code to issue a new set of backup codes."
                  : "Confirm your current password and a valid authenticator or backup code to disable two-factor authentication."}
              </p>
              <div className="space-y-1.5">
                <Label htmlFor="mfa-action-pass" className="font-mono text-xs text-muted-foreground">
                  CURRENT PASSWORD
                </Label>
                <Input
                  id="mfa-action-pass"
                  type="password"
                  value={mfaPassword}
                  onChange={(e) => setMfaPassword(e.target.value)}
                  className="font-mono text-sm"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="mfa-action-code" className="font-mono text-xs text-muted-foreground">
                  TOTP OR BACKUP CODE
                </Label>
                <Input
                  id="mfa-action-code"
                  placeholder="123456"
                  value={mfaCode}
                  onChange={(e) => setMfaCode(e.target.value)}
                  className="font-mono text-sm"
                  required
                />
              </div>
              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setMfaMode("overview")}
                  disabled={loadingMfa}
                >
                  Back
                </Button>
                <Button
                  type="submit"
                  variant={mfaMode === "disable" ? "destructive" : "default"}
                  disabled={loadingMfa}
                >
                  {loadingMfa ? <RiLoader4Line className="mr-1.5 size-4 animate-spin" /> : null}
                  {mfaMode === "regenerate" ? "Regenerate Codes" : "Disable 2FA"}
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  )
}
