export type AccountSectionId =
  | "home"
  | "profile"
  | "security"
  | "sessions"
  | "linked"
  | "developer"

export type AccountQuickAction =
  | "edit-avatar"
  | "edit-name"
  | "edit-phone"
  | "change-email"
  | "change-password"
  | "manage-mfa"
  | null

export interface MfaStatus {
  isEnabled: boolean
  enabledAt: string | null
  lastUsedAt: string | null
  remainingBackupCodes: number
}

export interface MfaSetupResult {
  secret: string
  otpauthUrl: string
  qrCodeDataUrl: string
  backupCodes: string[]
}

export interface PendingEmailChangeStatus {
  pending: boolean
  newEmail?: string
  expiresAt?: string
}

export interface MyLinkedOAuthAccount {
  provider: string
  email: string | null
  linkedAt: string
  lastLoginAt: string | null
}

export interface AvailableOAuthProvider {
  code: string
  name: string
}

export interface MyLinkedOAuthOverview {
  accounts: MyLinkedOAuthAccount[]
  availableProviders: AvailableOAuthProvider[]
}

export interface UserProfile {
  id: string
  email: string | null
  phone: string | null
  fullName: string | null
  avatarUrl?: string | null
  roles: string[]
  permissions: string[]
  isEmailVerified: boolean
  isPhoneVerified: boolean
  mfaEnabled: boolean
  passkeysCount: number
  createdAt: string
}

export interface UpdateProfileInput {
  fullName?: string
  phone?: string
  avatarUrl?: string | null
}

export type SessionDeviceType =
  | "desktop"
  | "mobile"
  | "tablet"
  | "cli"
  | "bot"
  | "unknown"

export interface AccountSession {
  id: string
  familyId?: string
  userAgent?: string | null
  browser?: string
  os?: string
  deviceType?: SessionDeviceType
  ipAddress?: string | null
  lastActiveAt?: string
  createdAt: string
  expiresAt: string
  isCurrent: boolean
}

export interface AccountActionResult<T = unknown> {
  success: boolean
  message?: string
  data?: T
  errors?: Record<string, string[]>
}
