export type AppRbacMode = "APP_LOCAL" | "CENTRALIZED";

export interface LinkedEmployeeSummary {
  id: string;
  employeeCode: string;
  employmentStatus?: EmploymentStatus | string;
  employmentType?: EmploymentType | string;
  fullName?: string | null;
  departmentCode?: string | null;
  jobTitleCode?: string | null;
}

export interface AngkorGateUser {
  id: string;
  sub: string;
  email: string | null;
  name: string | null;
  preferredUsername?: string | null;
  picture?: string | null;
  avatarUrl?: string | null;
  emailVerified?: boolean;
  phone?: string | null;
  phoneVerified?: boolean;
  mfaEnabled?: boolean;
  passkeysCount?: number;
  createdAt?: string;
  employee?: LinkedEmployeeSummary | null;
  rbacMode?: AppRbacMode;
  roles: string[];
  permissions: string[];
  claims: Record<string, unknown>;
}

export interface OidcTokenSet {
  access_token: string;
  refresh_token?: string;
  id_token?: string;
  expires_in?: number;
  token_type?: string;
  scope?: string;
}

export interface OidcTransaction {
  state: string;
  nonce: string;
  codeVerifier: string;
  redirectUri: string;
  redirectTo: string;
}

export interface IntrospectionResult {
  active: boolean;
  sub?: string;
  client_id?: string;
  scope?: string;
  exp?: number;
  iat?: number;
  [key: string]: unknown;
}

export interface OidcDiscoveryDocument {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  userinfo_endpoint: string;
  jwks_uri: string;
  end_session_endpoint?: string;
  introspection_endpoint?: string;
  revocation_endpoint?: string;
  [key: string]: unknown;
}

export interface CoreUserSummary {
  id: string;
  email: string | null;
  phone: string | null;
  avatarUrl?: string | null;
  roles: string[];
  mustChangePassword: boolean;
}

export interface CoreAuthResponse {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresIn: number;
  refreshTokenExpiresIn: number;
  user: CoreUserSummary;
}

export interface MfaChallengeDto {
  mfaRequired: true;
  mfaToken: string;
  backupCodesRemaining: number;
}

export type CoreLoginResponse = CoreAuthResponse | MfaChallengeDto;

export interface MfaLoginSuccessResponse extends CoreAuthResponse {
  mfaUsed: "totp" | "backup_code";
  backupCodesRemaining: number;
}

export interface UserProfileRecord {
  id: string;
  email: string | null;
  phone: string | null;
  fullName: string | null;
  avatarUrl?: string | null;
  roles: string[];
  permissions: string[];
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  mfaEnabled: boolean;
  passkeysCount: number;
  createdAt: string;
  employee?: LinkedEmployeeSummary | null;
}

export type SessionDeviceType =
  | "desktop"
  | "mobile"
  | "tablet"
  | "cli"
  | "bot"
  | "unknown";

export interface AngkorGateSession {
  id: string;
  familyId: string;
  userAgent?: string;
  browser: string;
  os: string;
  deviceType: SessionDeviceType;
  ipAddress?: string;
  lastActiveAt: string;
  createdAt: string;
  expiresAt: string;
  isCurrent: boolean;
}

export interface RevokeSessionsResult {
  revokedCount: number;
}

export interface VerifyTokenOptions {
  /**
   * Expected JWT `iss` claim (overrides client-level `issuer`).
   */
  issuer?: string | string[];
  /**
   * Expected JWT `aud` claim (overrides client-level `audience`).
   */
  audience?: string | string[];
  /**
   * Explicitly treat `token` as an AngkorGate API key (`x-api-key`), even if it lacks `ag_live_` / `ag_test_` prefix.
   */
  isApiKey?: boolean;
  /**
   * Optional custom path to probe when verifying an API key (defaults to `/employees/me` with `/users?limit=1` fallback).
   */
  apiKeyVerifyPath?: string;
}

export interface AngkorGateClientConfig {
  baseUrl: string;
  clientId?: string;
  clientSecret?: string;
  fetchImpl?: typeof fetch;
  /**
   * In-memory TTL (ms) for verified token results, keyed by SHA-256 hash of the token.
   * Defaults to 30_000 (30 seconds). Set to 0 to disable caching.
   */
  tokenCacheTtlMs?: number;
  /**
   * Maximum number of cached token entries before oldest entry is evicted.
   * Defaults to 1000.
   */
  tokenCacheMaxEntries?: number;
  /**
   * When true, 3-part JWT access tokens are verified locally against GET /oidc/jwks
   * using Web Crypto before falling back to remote verification.
   */
  useJwks?: boolean;
  /**
   * In-memory TTL (ms) for cached JWKS keys. Defaults to 300_000 (5 minutes).
   */
  jwksCacheTtlMs?: number;
  /**
   * Optional expected JWT `iss` claim(s) validated during local JWKS verification.
   */
  issuer?: string | string[];
  /**
   * Optional expected JWT `aud` claim(s) validated during local JWKS verification.
   */
  audience?: string | string[];
  /**
   * When true (default when `clientId` + `clientSecret` are configured), opaque tokens that
   * fail `/oidc/me` and `/auth/me` are checked via RFC 7662 `POST /oidc/introspect`.
   */
  introspectOpaqueTokens?: boolean;
  /**
   * Optional default tenant/workspace UUID forwarded as `X-Tenant-Id` on REST requests.
   */
  tenantId?: string;
  /**
   * Optional default tenant/workspace slug forwarded as `X-Tenant-Slug` on REST requests.
   */
  tenantSlug?: string;
}

// --- Multi-Tenant Workspaces & Delegated Ownership ---

export type TenantMemberRole = "OWNER" | "ADMIN" | "DEVELOPER" | "MEMBER";
export type ActorTenantRole = TenantMemberRole | "PLATFORM_ADMIN";

export interface TenantWorkspaceRecord {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  ownerUserId: string | null;
  isDefault: boolean;
  isActive: boolean;
  allowSelfRegistration: boolean | null;
  requireEmailVerification: boolean | null;
  memberRole: ActorTenantRole;
  appCount?: number;
  memberCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateTenantInput {
  slug: string;
  name: string;
  description?: string;
  ownerUserId?: string;
  allowSelfRegistration?: boolean | null;
  requireEmailVerification?: boolean | null;
}

export interface UpdateTenantInput {
  name?: string;
  description?: string | null;
  isActive?: boolean;
  allowSelfRegistration?: boolean | null;
  requireEmailVerification?: boolean | null;
}

export interface TenantMemberRecord {
  id: string;
  tenantId: string;
  userId: string;
  role: TenantMemberRole;
  invitedByUserId: string | null;
  createdAt: string;
  user?: {
    id: string;
    email: string | null;
    fullName: string | null;
    avatarUrl?: string | null;
    isActive: boolean;
  };
}

export interface AddTenantMemberInput {
  userId?: string;
  email?: string;
  role?: TenantMemberRole;
}

// --- Auth, Self-Service, MFA, Passkey, Passwordless, Step-Up & OIDC Types ---

export interface RegisterInput {
  email?: string;
  phone?: string;
  password: string;
  fullName: string;
  dateOfBirth?: string;
  gender?: string;
  /** Optional target application code (`client_id`) to enroll the new user and apply its default registration role(s). */
  appCode?: string;
}

export interface CoreRegisterResponse {
  message: string;
  userId: string;
  verificationRequired?: boolean;
  appCode?: string | null;
  assignedRoles?: string[];
  accessToken?: string;
  refreshToken?: string;
  accessTokenExpiresIn?: number;
  refreshTokenExpiresIn?: number;
  user?: CoreUserSummary;
}

/** @deprecated Use `RegisterInput` instead. */
export type RegisterCustomerInput = RegisterInput;

export interface UpdateProfileInput {
  fullName?: string;
  phone?: string;
}

export interface ChangePasswordInput {
  oldPassword: string;
  newPassword: string;
}

export interface ResendVerificationInput {
  email?: string;
  phone?: string;
}

export interface ResetPasswordInput {
  token: string;
  newPassword: string;
}

export interface AcceptInviteInput {
  token: string;
  password: string;
}

export interface MessageResult {
  message: string;
}

export interface MfaStatusRecord {
  isEnabled: boolean;
  enabledAt: string | null;
  lastUsedAt: string | null;
  remainingBackupCodes: number;
}

export interface MfaSetupResponse {
  secret: string;
  otpauthUrl: string;
  qrCodeDataUrl: string;
  backupCodes: string[];
}

export interface RegenerateBackupCodesResponse {
  backupCodes: string[];
}

export interface RequestEmailChangeInput {
  newEmail: string;
  mfaCode?: string;
}

export interface PendingEmailChangeStatus {
  pending: boolean;
  newEmail?: string;
  expiresAt?: string;
}

export interface PasskeyRecord {
  id: string;
  credentialId: string;
  friendlyName?: string | null;
  deviceType?: string | null;
  backedUp?: boolean;
  createdAt: string;
  lastUsedAt?: string | null;
}

export interface PasskeyRegisterOptionsInput {
  userDisplayName?: string;
  targetUserId?: string;
}

export interface PasskeyVerifyRegistrationInput {
  response: Record<string, unknown>;
  friendlyName?: string;
  targetUserId?: string;
}

export interface PasskeyVerifyAuthInput {
  challengeId: string;
  response: Record<string, unknown>;
}

export interface RequestMagicLinkInput {
  email: string;
  redirectUrl?: string;
}

export interface RequestOtpInput {
  channel: "email" | "sms";
  email?: string;
  phone?: string;
}

export interface VerifyOtpInput {
  channel: "email" | "sms";
  email?: string;
  phone?: string;
  code: string;
}

export interface PasswordlessRequestResponse {
  message: string;
  channel: "magic_link" | "email_otp" | "sms_otp";
  expiresInSeconds: number;
}

export type StepUpVerificationMethod = "password" | "totp" | "email_otp" | "passkey";

export interface StepUpStatus {
  verified: boolean;
  expiresAt?: string | null;
  availableMethods?: StepUpVerificationMethod[];
  [key: string]: unknown;
}

export interface StepUpVerifyInput {
  method: "password" | "totp" | "email_otp";
  password?: string;
  code?: string;
}

export interface StepUpPasskeyVerifyInput {
  challengeId: string;
  response: Record<string, unknown>;
}

export interface OauthProvidersListResult {
  providers: Array<{
    code: string;
    name?: string;
    enabled?: boolean;
    [key: string]: unknown;
  }>;
  callbackBaseUrl: string;
  webUrl: string;
}

export interface OauthTicketResponse {
  accessToken: string;
  refreshToken: string;
  userId: string;
  provider: string;
  webUrl: string;
}

export interface LinkedOauthAccount {
  id?: string;
  provider: string;
  providerUserId?: string;
  email?: string | null;
  displayName?: string | null;
  createdAt?: string;
  [key: string]: unknown;
}

export interface OAuthProviderRecord {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
  clientId: string;
  clientSecret?: string | null;
  hasClientSecret?: boolean;
  hasPrivateKey?: boolean;
  scopes?: string | null;
  extraConfig?: Record<string, unknown> | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateOAuthProviderInput {
  code: string;
  name: string;
  isActive?: boolean;
  clientId: string;
  clientSecret?: string;
  scopes?: string;
  extraConfig?: Record<string, unknown>;
}

export type UpdateOAuthProviderInput = Partial<Omit<CreateOAuthProviderInput, "code">>;

export interface OAuthProviderSecretReveal {
  clientSecret: string | null;
  privateKey: string | null;
}

export interface OAuthGlobalSettingsRecord {
  oauthEnabled: boolean;
  callbackBaseUrl: string | null;
  webUrl: string;
}

export type UpdateOAuthSettingsInput = Partial<{
  oauthEnabled: boolean;
  callbackBaseUrl: string;
  webUrl: string;
}>;

export interface OidcInteractionDetails {
  uid: string;
  prompt: { name: string; details?: Record<string, unknown> };
  params: Record<string, unknown>;
}

export interface OidcInteractionResult {
  success: boolean;
  redirectTo: string;
}

export interface OidcSettingsRecord {
  issuer: string;
  consoleUrl: string;
  [key: string]: unknown;
}

// --- HR & Workforce Directory Types ---

export type EmploymentStatus = "ACTIVE" | "ON_LEAVE" | "RESIGNED" | "TERMINATED";
export type EmploymentType = "FULL_TIME" | "PART_TIME" | "CONTRACTOR" | "INTERN";

export type AttributeTargetType = "EMPLOYEE_POSITION";

export interface AttributeSchemaRecord {
  id: string;
  targetType: AttributeTargetType;
  domain: string;
  key: string;
  label: string;
  dataType: string;
  required?: boolean;
  options?: unknown;
  [key: string]: unknown;
}

export interface UpsertAttributeSchemaInput {
  targetType: AttributeTargetType;
  domain: string;
  key: string;
  label?: string;
  dataType?: string;
  required?: boolean;
  options?: unknown;
  [key: string]: unknown;
}

export interface WorkScheduleRecord {
  id: string;
  employeeId: string;
  departmentId?: string | null;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  isActive: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface EmployeePositionRecord {
  id: string;
  employeeId?: string;
  isPrimary: boolean;
  startDate?: string | null;
  endDate?: string | null;
  jobTitle?: { code: string; name: string; category?: string | null };
  department?: { code: string; name: string } | null;
}

export interface EmployeeRecord {
  id: string;
  userId?: string | null;
  tenantId?: string | null;
  appCode?: string | null;
  employeeCode: string;
  fullName: string;
  gender?: string | null;
  dateOfBirth?: string | null;
  nationalId?: string | null;
  phone?: string | null;
  address?: string | null;
  avatarUrl?: string | null;
  hireDate?: string | null;
  terminationDate?: string | null;
  employmentStatus: EmploymentStatus;
  employmentType: EmploymentType;
  managerId?: string | null;
  annualLeaveQuota?: number;
  sickLeaveQuota?: number;
  usedAnnualDays?: number;
  usedSickDays?: number;
  positions?: EmployeePositionRecord[];
  schedules?: WorkScheduleRecord[];
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateEmployeeInput {
  userId?: string;
  appCode?: string;
  employeeCode?: string;
  fullName: string;
  gender?: "MALE" | "FEMALE" | "OTHER";
  dateOfBirth?: string;
  nationalId?: string;
  phone?: string;
  address?: string;
  avatarUrl?: string;
  hireDate?: string;
  employmentType?: EmploymentType;
  managerId?: string | null;
}

export type UpdateEmployeeInput = Partial<CreateEmployeeInput> & {
  employmentStatus?: EmploymentStatus;
  terminationDate?: string | null;
  annualLeaveQuota?: number;
  sickLeaveQuota?: number;
};

export interface BulkImportEmployeesInput {
  rows: CreateEmployeeInput[];
  skipDuplicates?: boolean;
}

export interface AssignPositionInput {
  jobTitleCode: string;
  departmentCode?: string;
  isPrimary?: boolean;
  startDate?: string;
  endDate?: string;
}

export type UpdatePositionInput = Partial<AssignPositionInput>;

export interface CreateScheduleInput {
  departmentId?: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  isActive?: boolean;
}

export type UpdateScheduleInput = Partial<CreateScheduleInput>;

export interface ScheduleOverrideRecord {
  id: string;
  employeeId: string;
  date: string;
  isAvailable: boolean;
  startTime?: string | null;
  endTime?: string | null;
  reason?: string | null;
}

export interface CreateScheduleOverrideInput {
  date: string;
  isAvailable: boolean;
  startTime?: string;
  endTime?: string;
  reason?: string;
}

export interface PaginatedDirectoryResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

export interface ListEmployeesParams {
  appCode?: string;
  status?: EmploymentStatus;
  employmentType?: EmploymentType;
  departmentCode?: string;
  jobTitleCode?: string;
  search?: string;
  page?: number;
  limit?: number;
  fields?: string[];
}

export interface EmployeeAvailabilityResult {
  available: boolean;
  reason?: string;
}

export interface DepartmentRecord {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  parentId?: string | null;
  isActive: boolean;
  children?: DepartmentRecord[];
}

export interface CreateDepartmentInput {
  code: string;
  name: string;
  description?: string;
  parentId?: string | null;
  isActive?: boolean;
}

export type UpdateDepartmentInput = Partial<Omit<CreateDepartmentInput, "code">>;

export interface JobTitleRecord {
  id: string;
  code: string;
  name: string;
  category?: string | null;
  description?: string | null;
  isActive: boolean;
}

export interface CreateJobTitleInput {
  code: string;
  name: string;
  category?: string;
  description?: string;
  isActive?: boolean;
}

export type UpdateJobTitleInput = Partial<Omit<CreateJobTitleInput, "code">>;

export interface AttendanceLogRecord {
  id: string;
  employeeId: string;
  clockInAt: string;
  clockOutAt?: string | null;
  source: "WEB" | "KIOSK" | "API";
  status?: "ON_TIME" | "LATE";
  lateMinutes?: number;
  workedMinutes?: number | null;
  sessionIndex?: number | null;
  notes?: string | null;
}

export interface AttendanceClockInput {
  notes?: string;
  source?: "WEB" | "KIOSK" | "API";
}

export interface SelfServiceClockInInput {
  notes?: string;
  latitude?: number;
  longitude?: number;
}

export interface UpdateAttendanceLogInput {
  clockInAt?: string;
  clockOutAt?: string | null;
  status?: "ON_TIME" | "LATE";
  lateMinutes?: number;
  notes?: string | null;
  reason: string;
}

export interface AttendanceSessionRule {
  label: string;
  checkInTime: string;
  checkOutTime: string;
}

export interface AttendancePolicyRecord {
  id: string;
  name: string;
  departmentId?: string | null;
  isDefault: boolean;
  graceMinutes: number;
  earlyLeaveGraceMinutes: number;
  sessions: AttendanceSessionRule[];
  isActive: boolean;
  allowSelfServiceWeb?: boolean;
  allowedIps?: string[] | null;
  requireGeofence?: boolean;
  officeLatitude?: number | null;
  officeLongitude?: number | null;
  geofenceRadiusMeters?: number;
}

export interface CreateAttendancePolicyInput {
  name: string;
  departmentId?: string | null;
  isDefault?: boolean;
  graceMinutes?: number;
  earlyLeaveGraceMinutes?: number;
  sessions: AttendanceSessionRule[];
  isActive?: boolean;
  allowSelfServiceWeb?: boolean;
  allowedIps?: string[] | null;
  requireGeofence?: boolean;
  officeLatitude?: number | null;
  officeLongitude?: number | null;
  geofenceRadiusMeters?: number;
}

export type UpdateAttendancePolicyInput = Partial<CreateAttendancePolicyInput>;

export interface AttendanceSummaryRecord {
  startDate: string;
  endDate: string;
  totalLogs: number;
  onTimeCount: number;
  lateCount: number;
  totalLateMinutes: number;
  totalWorkedMinutes: number;
  totalWorkedHours: number;
}

export interface TeamRosterResult {
  startDate: string;
  endDate: string;
  dates: string[];
  employees: Array<{
    id: string;
    employeeCode: string;
    fullName: string;
    departmentName?: string | null;
    jobTitleName?: string | null;
    days: Array<{
      date: string;
      status: "SHIFT" | "OFF" | "ON_LEAVE" | "OVERRIDE";
      shifts: Array<{ startTime: string; endTime: string }>;
      leaveType?: string;
      note?: string;
    }>;
  }>;
}

export type LeaveType = "ANNUAL" | "SICK" | "UNPAID" | "MATERNITY" | "OTHER";
export type QuotaLeaveType = "ANNUAL" | "SICK" | "MATERNITY";
export type LeaveRequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export interface LeaveRequestRecord {
  id: string;
  employeeId: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  status: LeaveRequestStatus;
  reason?: string | null;
  reviewNote?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  attachmentName?: string | null;
  attachmentMimeType?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateLeaveRequestInput {
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  reason?: string;
  attachmentName?: string;
  attachmentMimeType?: "application/pdf" | "image/png" | "image/jpeg";
  attachmentDataUrl?: string;
}

export interface ReviewLeaveRequestInput {
  decision: "APPROVED" | "REJECTED";
  reviewNote?: string;
}

export interface LeavePolicyRecord {
  id: string;
  leaveType: QuotaLeaveType;
  annualQuotaDays: number;
  enforceQuota: boolean;
}

export interface UpdateLeavePolicyInput {
  annualQuotaDays: number;
  enforceQuota?: boolean;
}

export interface LeaveBalanceSummary {
  year: number;
  annualLeaveQuota: number;
  sickLeaveQuota: number;
  usedAnnualDays: number;
  usedSickDays: number;
  remainingAnnualDays: number;
  remainingSickDays: number;
  items: Array<{
    leaveType: QuotaLeaveType;
    allowanceDays: number;
    usedDays: number;
    pendingDays: number;
    remainingDays: number;
  }>;
}

export interface PublicHolidayRecord {
  id: string;
  date: string;
  name: string;
  description?: string | null;
  isRecurring: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreatePublicHolidayInput {
  date: string;
  name: string;
  description?: string;
  isRecurring?: boolean;
}

export type EmployeeDocumentType = "contract" | "id_card" | "certificate" | "other";

export interface EmployeeDocumentRecord {
  id: string;
  employeeId: string;
  title: string;
  docType: EmployeeDocumentType;
  fileName: string;
  mimeType: string;
  fileSize: number;
  storagePath?: string;
  expiryDate: string | null;
  notes: string | null;
  uploadedBy: string | null;
  createdAt: string;
}

export interface ExpiringEmployeeDocumentRecord extends EmployeeDocumentRecord {
  employee?: Pick<EmployeeRecord, "id" | "employeeCode" | "fullName">;
  daysUntilExpiry?: number;
}

export interface UploadEmployeeDocumentInput {
  file: Blob | Uint8Array | ArrayBuffer;
  fileName?: string;
  mimeType?: string;
  title: string;
  docType: EmployeeDocumentType;
  expiryDate?: string;
  notes?: string;
}

export interface DownloadedDocumentFile {
  data: ArrayBuffer;
  contentType: string;
  contentDisposition: string | null;
}

// --- Users, RBAC, Webhooks, Audit, API Keys, Apps, Scopes, System ---

export interface UserRecord {
  id: string;
  email: string | null;
  phone: string | null;
  fullName?: string | null;
  primaryTenantId?: string | null;
  isActive: boolean;
  isEmailVerified: boolean;
  isPhoneVerified: boolean;
  lastLoginAt: string | null;
  mustChangePassword: boolean;
  failedAttempts: number;
  lockedUntil: string | null;
  roles?: string[];
  appCodes?: string[];
  oauthProviders?: string[];
  createdAt: string;
  updatedAt: string;
}

export interface QueryUsersParams {
  page?: number;
  limit?: number;
  search?: string;
  isActive?: boolean;
  isEmailVerified?: boolean;
  appCode?: string;
  fields?: string[];
}

export interface CreateUserInput {
  email?: string;
  phone?: string;
  password: string;
  isActive?: boolean;
  isEmailVerified?: boolean;
  isPhoneVerified?: boolean;
  mustChangePassword?: boolean;
  appCodes?: string[];
}

export interface UpdateUserInput {
  email?: string;
  phone?: string;
  isActive?: boolean;
  isEmailVerified?: boolean;
  isPhoneVerified?: boolean;
  mustChangePassword?: boolean;
}

export interface InviteUserInput {
  email: string;
  roles?: string[];
  expiresInHours?: number;
  appCodes?: string[];
}

export interface InviteUserResult {
  userId: string;
  email: string;
  expiresAt: string;
  inviteUrl?: string;
  [key: string]: unknown;
}

export interface AdminResetPasswordInput {
  newPassword: string;
  mustChangePassword?: boolean;
}

export interface RoleRecord {
  id: string;
  code: string;
  appCode?: string | null;
  tenantId?: string | null;
  name: string;
  description?: string | null;
  isSystem: boolean;
  createdAt: string;
}

export interface CreateRoleInput {
  code: string;
  appCode?: string | null;
  name: string;
  description?: string;
}

export type UpdateRoleInput = Partial<Omit<CreateRoleInput, "code">>;

export interface PermissionRecord {
  id: string;
  code: string;
  appCode?: string | null;
  tenantId?: string | null;
  resource?: string;
  action?: string;
  name?: string;
  description?: string | null;
  module?: string | null;
}

export interface TransferWorkspaceMeta {
  previousTenantId: string | null;
  targetTenantId: string;
  targetTenantSlug: string;
}

export interface TransferAppWorkspaceResult extends TransferWorkspaceMeta {
  app: AppRecord;
}

export interface TransferUserWorkspaceResult extends TransferWorkspaceMeta {
  user: UserRecord;
}

export interface TransferRoleWorkspaceResult extends TransferWorkspaceMeta {
  role: RoleRecord;
}

export interface TransferPermissionWorkspaceResult extends TransferWorkspaceMeta {
  permission: PermissionRecord;
}

export interface CreatePermissionInput {
  code: string;
  appCode?: string;
  resource?: string;
  action?: string;
  name?: string;
  description?: string;
  module?: string;
}

export interface BulkCreatePermissionsResult {
  created: number;
  skipped: number;
  permissions: PermissionRecord[];
}

export interface RbacBundlePermission {
  code: string;
  appCode?: string | null;
  resource: string;
  action: string;
  description?: string | null;
}

export interface RbacBundleRole {
  code: string;
  name: string;
  appCode?: string | null;
  description?: string | null;
  isSystem?: boolean;
  permissions?: string[];
}

export interface RbacBundle {
  version: "1";
  exportedAt: string;
  appCode: string | null;
  permissions: RbacBundlePermission[];
  roles: RbacBundleRole[];
}

export interface ImportRbacBundleInput {
  permissions?: RbacBundlePermission[];
  roles?: Array<Omit<RbacBundleRole, "isSystem">>;
  updateExistingRoles?: boolean;
}

export interface ImportRbacBundleResult {
  permissionsCreated: number;
  permissionsSkipped: number;
  rolesCreated: number;
  rolesUpdated: number;
  rolesSynced: number;
  skippedSystemRoles: string[];
}

export interface PermissionOverrideRecord {
  id?: string;
  userId: string;
  permissionCode: string;
  effect: "GRANT" | "REVOKE";
}

export interface OverridePermissionInput {
  userId: string;
  permissionCode: string;
  effect: "GRANT" | "REVOKE";
}

export type WebhookEventName =
  | "employee.onboarded"
  | "employee.updated"
  | "employee.terminated"
  | "leave.requested"
  | "leave.approved"
  | "leave.rejected"
  | "leave.cancelled"
  | "attendance.clocked_in"
  | "attendance.clocked_out"
  | "webhook.test";

export interface WebhookPayload<T = Record<string, unknown>> {
  id?: string;
  event: WebhookEventName | (string & {});
  timestamp?: string;
  data: T;
  [key: string]: unknown;
}

export interface WebhookEndpointRecord {
  id: string;
  name: string;
  url: string;
  secret?: string;
  events: string[];
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateWebhookEndpointInput {
  name: string;
  url: string;
  events: string[];
  secret?: string;
  isActive?: boolean;
}

export type UpdateWebhookEndpointInput = Partial<CreateWebhookEndpointInput>;

export interface WebhookDeliveryRecord {
  id: string;
  endpointId: string;
  event: string;
  status: string;
  attempts?: number;
  responseStatus?: number | null;
  error?: string | null;
  createdAt: string;
  updatedAt?: string;
}

export interface AuditLogRecord {
  id: string;
  actorId: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  oldValue: Record<string, unknown> | null;
  newValue: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface QueryAuditLogsParams {
  actorId?: string;
  entity?: string;
  entityId?: string;
  action?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export type ApiKeyStatus = "ACTIVE" | "REVOKED" | "EXPIRED";

export interface ApiKeyRecord {
  id: string;
  name: string;
  keyPrefix: string;
  lastFour: string;
  maskedKey: string;
  userId: string;
  userEmail?: string;
  appCode: string | null;
  status: ApiKeyStatus;
  allowedResources: string[];
  allowedMethods: Record<string, string[]>;
  allowedEndpoints?: Record<string, string[]>;
  permissions: string[];
  fieldProjections: Record<string, string[]>;
  rateLimit: number;
  expiresAt: string | null;
  lastUsedAt: string | null;
  totalRequests: number;
  createdAt: string;
  updatedAt: string;
}

export interface ApiKeyCreatedRecord extends ApiKeyRecord {
  secretKey: string;
}

export interface CreateApiKeyInput {
  name: string;
  environment?: "live" | "test";
  appCode?: string;
  expirationDays?: number;
  allowedResources?: string[];
  allowedMethods?: Record<string, string[]>;
  allowedEndpoints?: Record<string, string[]>;
  permissions?: string[];
  fieldProjections?: Record<string, string[]>;
  rateLimit?: number;
}

export interface UpdateApiKeyInput {
  name?: string;
  status?: ApiKeyStatus;
  allowedResources?: string[];
  allowedMethods?: Record<string, string[]>;
  allowedEndpoints?: Record<string, string[]>;
  permissions?: string[];
  fieldProjections?: Record<string, string[]>;
  rateLimit?: number;
  expiresAt?: string | null;
}

export type ResourceHttpMethod = "GET" | "POST" | "PATCH" | "PUT" | "DELETE";

export interface ResourceEndpointMeta {
  method: ResourceHttpMethod;
  path: string;
  summary: string;
  group: string;
}

export interface ResourceSchemaMeta {
  resource: string;
  title: string;
  description: string;
  basePath: string;
  supportedMethods: ResourceHttpMethod[];
  fields: Array<{
    name: string;
    label: string;
    type: string;
    isPii: boolean;
    isDefault: boolean;
  }>;
  endpoints?: ResourceEndpointMeta[];
}

export interface AppRecord {
  id?: string;
  appCode: string;
  name: string;
  description?: string | null;
  tenantId?: string | null;
  ownerUserId?: string | null;
  clientSecret?: string | null;
  secondaryClientSecret?: string | null;
  hasClientSecret?: boolean;
  hasSecondaryClientSecret?: boolean;
  rootUrl?: string | null;
  homeUrl?: string | null;
  validRedirectUris?: string[];
  validPostLogoutRedirectUris?: string[];
  webOrigins?: string[];
  standardFlowEnabled?: boolean;
  implicitFlowEnabled?: boolean;
  directAccessGrantsEnabled?: boolean;
  serviceAccountsEnabled?: boolean;
  requirePkce?: boolean;
  isPublicClient?: boolean;
  oauthEnabled?: boolean;
  enabledProviders?: string[];
  passwordLoginEnabled?: boolean;
  registrationEnabled?: boolean;
  emailVerificationRequired?: boolean;
  requireAppAssignment?: boolean;
  rbacMode?: AppRbacMode;
  [key: string]: unknown;
}

export interface CreateAppInput {
  appCode: string;
  name: string;
  description?: string;
  clientSecret?: string;
  rootUrl?: string;
  homeUrl?: string;
  validRedirectUris?: string[];
  validPostLogoutRedirectUris?: string[];
  webOrigins?: string[];
  standardFlowEnabled?: boolean;
  implicitFlowEnabled?: boolean;
  directAccessGrantsEnabled?: boolean;
  serviceAccountsEnabled?: boolean;
  requirePkce?: boolean;
  isPublicClient?: boolean;
  scopeIds?: string[];
  oauthEnabled?: boolean;
  enabledProviders?: string[];
  passwordLoginEnabled?: boolean;
  registrationEnabled?: boolean;
  emailVerificationRequired?: boolean;
  requireAppAssignment?: boolean;
  rbacMode?: AppRbacMode;
  allowedRedirectUrls?: string[];
}

export type UpdateAppSettingsInput = Partial<Omit<CreateAppInput, "appCode">>;

export interface AppSecretReveal {
  clientSecret: string | null;
  secondaryClientSecret: string | null;
  secondarySecretExpiresAt: string | null;
}

export interface AppAssignedUserRecord {
  id: string;
  email: string | null;
  phone: string | null;
  fullName: string | null;
  isActive: boolean;
  assignedAt: string;
  assignedBy: string | null;
}

export interface AppUsersListResult {
  appCode: string;
  requireAppAssignment: boolean;
  users: AppAssignedUserRecord[];
}

export interface AppUserAssignmentResult {
  appCode: string;
  userId: string;
  assigned: boolean;
  assignedAt: string;
  assignedBy: string | null;
}

export interface UserAssignedAppRecord {
  appId: string;
  appCode: string;
  name: string;
  description: string | null;
  requireAppAssignment: boolean;
  assignedAt: string;
  assignedBy: string | null;
}

export interface ScopeRecord {
  id: string;
  name: string;
  displayName?: string | null;
  description?: string | null;
  claims?: string[];
  isDefault?: boolean;
  createdAt?: string;
}

export interface CreateScopeInput {
  name: string;
  displayName?: string;
  description?: string;
  claims?: string[];
  isDefault?: boolean;
}

export interface CacheStatusResult {
  provider: string;
  connected: boolean;
  enabled: boolean;
  prefix: string;
  [key: string]: unknown;
}

export interface SystemHealthResult {
  status: string;
  cache: CacheStatusResult;
}

export interface SetupStatusResult {
  isInitialized: boolean;
  requiresAdmin: boolean;
  appName: string;
  logoUrl?: string | null;
}

export interface BrandingRecord {
  appName: string;
  appDescription?: string | null;
  logoUrl?: string | null;
  faviconUrl?: string | null;
  organizationName?: string | null;
  supportEmail?: string | null;
  footerText?: string | null;
  allowedDashboardRoles: string[];
  enableErpHrModules: boolean;
  sidebarGroupRoles: Record<string, string[]>;
}

export type UpdateBrandingInput = Partial<BrandingRecord>;

export interface PublicAuthMethodsResult {
  passkeyEnabled: boolean;
  magicLinkEnabled: boolean;
  emailOtpEnabled: boolean;
  smsOtpEnabled: boolean;
}

export interface RuntimeSettingRecord {
  key: string;
  value: string;
  isSecret?: boolean;
  description?: string;
  [key: string]: unknown;
}

export interface DevOutboxMessage {
  id: string;
  channel: "email" | "sms";
  to: string;
  subject?: string;
  body: string;
  createdAt: string;
  [key: string]: unknown;
}

export interface OpenApiDocument {
  openapi: string;
  info: {
    title: string;
    version: string;
    description?: string;
  };
  paths: Record<string, Record<string, unknown>>;
  components?: Record<string, unknown>;
}
