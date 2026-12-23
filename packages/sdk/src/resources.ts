import type {
  AcceptInviteInput,
  AddTenantMemberInput,
  AdminResetPasswordInput,
  AngkorGateSession,
  ApiKeyCreatedRecord,
  ApiKeyRecord,
  AppAssignedUserRecord,
  AppRecord,
  AppSecretReveal,
  AppUserAssignmentResult,
  AppUsersListResult,
  AssignPositionInput,
  AttendanceClockInput,
  AttendanceLogRecord,
  AttendancePolicyRecord,
  AttendanceSummaryRecord,
  AttributeSchemaRecord,
  AttributeTargetType,
  AuditLogRecord,
  BrandingRecord,
  BulkCreatePermissionsResult,
  BulkImportEmployeesInput,
  CacheStatusResult,
  ChangePasswordInput,
  CoreAuthResponse,
  CoreLoginResponse,
  CreateApiKeyInput,
  CreateAppInput,
  CreateAttendancePolicyInput,
  CreateDepartmentInput,
  CreateEmployeeInput,
  CreateJobTitleInput,
  CreateLeaveRequestInput,
  CreateOAuthProviderInput,
  CreatePermissionInput,
  CreatePublicHolidayInput,
  CreateRoleInput,
  CreateScheduleInput,
  CreateScheduleOverrideInput,
  CreateScopeInput,
  CreateTenantInput,
  CreateUserInput,
  CreateWebhookEndpointInput,
  DepartmentRecord,
  DevOutboxMessage,
  DownloadedDocumentFile,
  EmployeeAvailabilityResult,
  EmployeeDocumentRecord,
  EmployeePositionRecord,
  EmployeeRecord,
  EmploymentStatus,
  ExpiringEmployeeDocumentRecord,
  ImportRbacBundleInput,
  ImportRbacBundleResult,
  InviteUserInput,
  InviteUserResult,
  JobTitleRecord,
  LeaveBalanceSummary,
  LeavePolicyRecord,
  LeaveRequestRecord,
  LinkedOauthAccount,
  ListEmployeesParams,
  MessageResult,
  MfaLoginSuccessResponse,
  MfaSetupResponse,
  MfaStatusRecord,
  OAuthGlobalSettingsRecord,
  OAuthProviderRecord,
  OAuthProviderSecretReveal,
  OauthProvidersListResult,
  OauthTicketResponse,
  OidcInteractionDetails,
  OidcInteractionResult,
  OidcSettingsRecord,
  OverridePermissionInput,
  PaginatedDirectoryResult,
  PasskeyRecord,
  PasskeyRegisterOptionsInput,
  PasskeyVerifyAuthInput,
  PasskeyVerifyRegistrationInput,
  PasswordlessRequestResponse,
  PendingEmailChangeStatus,
  PermissionOverrideRecord,
  PermissionRecord,
  PublicAuthMethodsResult,
  PublicHolidayRecord,
  QueryAuditLogsParams,
  QueryUsersParams,
  QuotaLeaveType,
  RbacBundle,
  RegenerateBackupCodesResponse,
  RegisterInput,
  RequestEmailChangeInput,
  RequestMagicLinkInput,
  RequestOtpInput,
  ResendVerificationInput,
  ResetPasswordInput,
  ResourceSchemaMeta,
  ReviewLeaveRequestInput,
  RevokeSessionsResult,
  RoleRecord,
  RuntimeSettingRecord,
  ScheduleOverrideRecord,
  ScopeRecord,
  SelfServiceClockInInput,
  SetupStatusResult,
  StepUpPasskeyVerifyInput,
  StepUpStatus,
  StepUpVerifyInput,
  SystemHealthResult,
  TeamRosterResult,
  TenantMemberRecord,
  TenantMemberRole,
  TenantWorkspaceRecord,
  TransferAppWorkspaceResult,
  TransferPermissionWorkspaceResult,
  TransferRoleWorkspaceResult,
  TransferUserWorkspaceResult,
  UpdateApiKeyInput,
  UpdateAppSettingsInput,
  UpdateAttendanceLogInput,
  UpdateAttendancePolicyInput,
  UpdateBrandingInput,
  UpdateDepartmentInput,
  UpdateEmployeeInput,
  UpdateJobTitleInput,
  UpdateLeavePolicyInput,
  UpdateOAuthProviderInput,
  UpdateOAuthSettingsInput,
  UpdatePositionInput,
  UpdateProfileInput,
  UpdateRoleInput,
  UpdateScheduleInput,
  UpdateTenantInput,
  UpdateUserInput,
  UpdateWebhookEndpointInput,
  UploadEmployeeDocumentInput,
  UpsertAttributeSchemaInput,
  UserAssignedAppRecord,
  UserProfileRecord,
  UserRecord,
  VerifyOtpInput,
  WebhookDeliveryRecord,
  WebhookEndpointRecord,
  WorkScheduleRecord,
} from "./types";

export interface SdkRequestOptions {
  method?: string;
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  token?: string | null;
  headers?: Record<string, string>;
  unwrap?: boolean;
}

export interface SdkTransport {
  request<T>(path: string, options?: SdkRequestOptions): Promise<T>;
  download(path: string, token?: string | null): Promise<DownloadedDocumentFile>;
}

const enc = encodeURIComponent;

export class AuthResource {
  constructor(private readonly transport: SdkTransport) {}

  login(credentials: {
    email?: string;
    phone?: string;
    password: string;
  }): Promise<CoreLoginResponse> {
    return this.transport.request<CoreLoginResponse>("/auth/login", {
      method: "POST",
      body: credentials,
    });
  }

  loginMfa(mfaToken: string, code: string): Promise<MfaLoginSuccessResponse> {
    return this.transport.request<MfaLoginSuccessResponse>("/auth/login/mfa", {
      method: "POST",
      token: mfaToken,
      body: { code },
    });
  }

  register(input: RegisterInput): Promise<CoreAuthResponse> {
    return this.transport.request<CoreAuthResponse>("/auth/register", {
      method: "POST",
      body: input,
    });
  }

  refresh(refreshToken: string): Promise<CoreAuthResponse> {
    return this.transport.request<CoreAuthResponse>("/auth/refresh", {
      method: "POST",
      body: { refreshToken },
    });
  }

  logout(refreshToken: string): Promise<void> {
    return this.transport.request<void>("/auth/logout", {
      method: "POST",
      body: { refreshToken },
    });
  }

  logoutAll(accessToken: string): Promise<void> {
    return this.transport.request<void>("/auth/logout-all", {
      method: "POST",
      token: accessToken,
    });
  }

  changePassword(
    accessToken: string,
    input: ChangePasswordInput
  ): Promise<void> {
    return this.transport.request<void>("/auth/change-password", {
      method: "POST",
      token: accessToken,
      body: input,
    });
  }

  getMe(accessToken: string): Promise<UserProfileRecord> {
    return this.transport.request<UserProfileRecord>("/auth/me", {
      token: accessToken,
    });
  }

  updateMe(
    accessToken: string,
    input: UpdateProfileInput
  ): Promise<UserProfileRecord> {
    return this.transport.request<UserProfileRecord>("/auth/me", {
      method: "PATCH",
      token: accessToken,
      body: input,
    });
  }

  getMyPermissions(accessToken: string): Promise<string[]> {
    return this.transport.request<string[]>("/auth/me/permissions", {
      token: accessToken,
    });
  }

  verifyEmail(token: string): Promise<MessageResult> {
    return this.transport.request<MessageResult>("/auth/verify-email", {
      method: "POST",
      body: { token },
    });
  }

  resendVerification(input: ResendVerificationInput): Promise<MessageResult> {
    return this.transport.request<MessageResult>("/auth/resend-verification", {
      method: "POST",
      body: input,
    });
  }

  forgotPassword(email: string): Promise<MessageResult> {
    return this.transport.request<MessageResult>("/auth/forgot-password", {
      method: "POST",
      body: { email },
    });
  }

  resetPassword(input: ResetPasswordInput): Promise<MessageResult> {
    return this.transport.request<MessageResult>("/auth/reset-password", {
      method: "POST",
      body: input,
    });
  }

  acceptInvite(
    input: AcceptInviteInput
  ): Promise<MessageResult | CoreAuthResponse> {
    return this.transport.request<MessageResult | CoreAuthResponse>(
      "/auth/accept-invite",
      { method: "POST", body: input }
    );
  }

  async listSessions(
    accessToken: string,
    currentRefreshToken?: string
  ): Promise<AngkorGateSession[]> {
    const sessions = await this.transport.request<AngkorGateSession[]>(
      "/auth/sessions",
      {
        token: accessToken,
        query: { currentRefreshToken },
      }
    );
    return Array.isArray(sessions) ? sessions : [];
  }

  revokeSession(accessToken: string, sessionId: string): Promise<void> {
    return this.transport.request<void>(
      `/auth/sessions/${enc(sessionId)}`,
      { method: "DELETE", token: accessToken }
    );
  }

  revokeOtherSessions(
    accessToken: string,
    currentRefreshTokenOrInput:
      | string
      | { currentRefreshToken?: string; keepSessionId?: string }
  ): Promise<RevokeSessionsResult> {
    const body =
      typeof currentRefreshTokenOrInput === "string"
        ? { currentRefreshToken: currentRefreshTokenOrInput }
        : currentRefreshTokenOrInput;
    return this.transport.request<RevokeSessionsResult>(
      "/auth/sessions/revoke-others",
      { method: "POST", token: accessToken, body }
    );
  }

  // --- MFA ---
  getMfaStatus(accessToken: string): Promise<MfaStatusRecord> {
    return this.transport.request<MfaStatusRecord>("/auth/mfa/status", {
      token: accessToken,
    });
  }

  setupMfa(accessToken: string, password: string): Promise<MfaSetupResponse> {
    return this.transport.request<MfaSetupResponse>("/auth/mfa/setup", {
      method: "POST",
      token: accessToken,
      body: { password },
    });
  }

  verifyMfaSetup(accessToken: string, code: string): Promise<MessageResult> {
    return this.transport.request<MessageResult>("/auth/mfa/verify", {
      method: "POST",
      token: accessToken,
      body: { code },
    });
  }

  disableMfa(
    accessToken: string,
    password: string,
    code: string
  ): Promise<void> {
    return this.transport.request<void>("/auth/mfa/disable", {
      method: "POST",
      token: accessToken,
      body: { password, code },
    });
  }

  regenerateMfaBackupCodes(
    accessToken: string,
    password: string,
    code: string
  ): Promise<RegenerateBackupCodesResponse> {
    return this.transport.request<RegenerateBackupCodesResponse>(
      "/auth/mfa/backup-codes/regenerate",
      { method: "POST", token: accessToken, body: { password, code } }
    );
  }

  // --- Email Change ---
  requestEmailChange(
    accessToken: string,
    input: RequestEmailChangeInput
  ): Promise<MessageResult> {
    return this.transport.request<MessageResult>("/auth/email/change-request", {
      method: "POST",
      token: accessToken,
      body: input,
    });
  }

  confirmEmailChange(token: string): Promise<MessageResult> {
    return this.transport.request<MessageResult>("/auth/email/confirm", {
      method: "POST",
      body: { token },
    });
  }

  resendEmailChange(accessToken: string): Promise<MessageResult> {
    return this.transport.request<MessageResult>("/auth/email/resend", {
      method: "POST",
      token: accessToken,
    });
  }

  getEmailChangeStatus(
    accessToken: string
  ): Promise<PendingEmailChangeStatus> {
    return this.transport.request<PendingEmailChangeStatus>(
      "/auth/email/change-status",
      { token: accessToken }
    );
  }

  // --- Passkeys / WebAuthn ---
  getPasskeyRegisterOptions(
    accessToken: string,
    input: PasskeyRegisterOptionsInput = {}
  ): Promise<Record<string, unknown>> {
    return this.transport.request<Record<string, unknown>>(
      "/auth/passkey/register/options",
      { method: "POST", token: accessToken, body: input }
    );
  }

  verifyPasskeyRegistration(
    accessToken: string,
    input: PasskeyVerifyRegistrationInput
  ): Promise<Record<string, unknown>> {
    return this.transport.request<Record<string, unknown>>(
      "/auth/passkey/register/verify",
      { method: "POST", token: accessToken, body: input }
    );
  }

  listPasskeys(accessToken: string): Promise<PasskeyRecord[]> {
    return this.transport.request<PasskeyRecord[]>("/auth/passkey/list", {
      token: accessToken,
    });
  }

  renamePasskey(
    accessToken: string,
    passkeyId: string,
    friendlyName: string
  ): Promise<PasskeyRecord> {
    return this.transport.request<PasskeyRecord>(
      `/auth/passkey/${enc(passkeyId)}`,
      { method: "PATCH", token: accessToken, body: { friendlyName } }
    );
  }

  deletePasskey(accessToken: string, passkeyId: string): Promise<void> {
    return this.transport.request<void>(`/auth/passkey/${enc(passkeyId)}`, {
      method: "DELETE",
      token: accessToken,
    });
  }

  getPasskeyAuthOptions(email?: string): Promise<Record<string, unknown>> {
    return this.transport.request<Record<string, unknown>>(
      "/auth/passkey/authenticate/options",
      { method: "POST", body: email ? { email } : {} }
    );
  }

  verifyPasskeyAuth(input: PasskeyVerifyAuthInput): Promise<CoreAuthResponse> {
    return this.transport.request<CoreAuthResponse>(
      "/auth/passkey/authenticate/verify",
      { method: "POST", body: input }
    );
  }

  adminListPasskeys(
    accessToken: string,
    userId: string
  ): Promise<PasskeyRecord[]> {
    return this.transport.request<PasskeyRecord[]>(
      `/auth/passkey/admin/users/${enc(userId)}`,
      { token: accessToken }
    );
  }

  adminDeletePasskey(
    accessToken: string,
    userId: string,
    passkeyId: string
  ): Promise<void> {
    return this.transport.request<void>(
      `/auth/passkey/admin/users/${enc(userId)}/${enc(passkeyId)}`,
      { method: "DELETE", token: accessToken }
    );
  }

  // --- Passwordless ---
  requestMagicLink(
    input: RequestMagicLinkInput
  ): Promise<PasswordlessRequestResponse> {
    return this.transport.request<PasswordlessRequestResponse>(
      "/auth/passwordless/magic-link/request",
      { method: "POST", body: input }
    );
  }

  verifyMagicLink(
    token: string
  ): Promise<CoreAuthResponse & { redirectUrl?: string | null }> {
    return this.transport.request<
      CoreAuthResponse & { redirectUrl?: string | null }
    >("/auth/passwordless/magic-link/verify", {
      method: "POST",
      body: { token },
    });
  }

  requestOtp(input: RequestOtpInput): Promise<PasswordlessRequestResponse> {
    return this.transport.request<PasswordlessRequestResponse>(
      "/auth/passwordless/otp/request",
      { method: "POST", body: input }
    );
  }

  verifyOtp(input: VerifyOtpInput): Promise<CoreAuthResponse> {
    return this.transport.request<CoreAuthResponse>(
      "/auth/passwordless/otp/verify",
      { method: "POST", body: input }
    );
  }

  // --- Step-Up ---
  getStepUpStatus(accessToken: string): Promise<StepUpStatus> {
    return this.transport.request<StepUpStatus>("/auth/step-up/status", {
      token: accessToken,
    });
  }

  verifyStepUp(
    accessToken: string,
    input: StepUpVerifyInput
  ): Promise<StepUpStatus> {
    return this.transport.request<StepUpStatus>("/auth/step-up/verify", {
      method: "POST",
      token: accessToken,
      body: input,
    });
  }

  requestStepUpEmailOtp(accessToken: string): Promise<MessageResult> {
    return this.transport.request<MessageResult>(
      "/auth/step-up/email-otp/request",
      { method: "POST", token: accessToken }
    );
  }

  getStepUpPasskeyOptions(
    accessToken: string
  ): Promise<Record<string, unknown>> {
    return this.transport.request<Record<string, unknown>>(
      "/auth/step-up/passkey/options",
      { method: "POST", token: accessToken }
    );
  }

  verifyStepUpPasskey(
    accessToken: string,
    input: StepUpPasskeyVerifyInput
  ): Promise<StepUpStatus> {
    return this.transport.request<StepUpStatus>(
      "/auth/step-up/passkey/verify",
      { method: "POST", token: accessToken, body: input }
    );
  }

  lockStepUp(accessToken: string): Promise<void> {
    return this.transport.request<void>("/auth/step-up", {
      method: "DELETE",
      token: accessToken,
    });
  }

  // --- OAuth Federation ---
  listOauthProviders(): Promise<OauthProvidersListResult> {
    return this.transport.request<OauthProvidersListResult>(
      "/auth/oauth/providers"
    );
  }

  redeemOauthTicket(ticket: string): Promise<OauthTicketResponse> {
    return this.transport.request<OauthTicketResponse>("/auth/oauth/ticket", {
      method: "POST",
      body: { ticket },
    });
  }

  listMyOauthAccounts(
    accessToken: string
  ): Promise<{ accounts: LinkedOauthAccount[] }> {
    return this.transport.request<{ accounts: LinkedOauthAccount[] }>(
      "/auth/oauth/me/accounts",
      { token: accessToken }
    );
  }

  unlinkMyOauthAccount(accessToken: string, provider: string): Promise<void> {
    return this.transport.request<void>(
      `/auth/oauth/me/accounts/${enc(provider)}`,
      { method: "DELETE", token: accessToken }
    );
  }

  startOauthLink(
    accessToken: string,
    provider: string,
    redirect?: string
  ): Promise<{ state: string; authorizeUrl: string }> {
    return this.transport.request<{ state: string; authorizeUrl: string }>(
      `/auth/oauth/${enc(provider)}/link/start`,
      { method: "POST", token: accessToken, body: redirect ? { redirect } : {} }
    );
  }
}

export class OidcResource {
  constructor(private readonly transport: SdkTransport) {}

  exchangeSsoSession(oidcAccessToken: string): Promise<CoreAuthResponse> {
    return this.transport.request<CoreAuthResponse>("/oidc/sso-session", {
      method: "POST",
      body: { accessToken: oidcAccessToken },
      unwrap: false,
    });
  }

  getInteraction(uid: string): Promise<OidcInteractionDetails> {
    return this.transport.request<OidcInteractionDetails>(
      `/oidc/interaction/${enc(uid)}`,
      { unwrap: false }
    );
  }

  interactionLogin(
    uid: string,
    body: { email?: string; username?: string; password: string; mfaCode?: string }
  ): Promise<OidcInteractionResult> {
    return this.transport.request<OidcInteractionResult>(
      `/oidc/interaction/${enc(uid)}/login`,
      { method: "POST", body, unwrap: false }
    );
  }

  interactionTokenLogin(
    uid: string,
    coreAccessToken: string
  ): Promise<OidcInteractionResult> {
    return this.transport.request<OidcInteractionResult>(
      `/oidc/interaction/${enc(uid)}/token-login`,
      { method: "POST", token: coreAccessToken, unwrap: false }
    );
  }

  interactionConfirm(uid: string): Promise<OidcInteractionResult> {
    return this.transport.request<OidcInteractionResult>(
      `/oidc/interaction/${enc(uid)}/confirm`,
      { method: "POST", unwrap: false }
    );
  }

  interactionAbort(uid: string): Promise<OidcInteractionResult> {
    return this.transport.request<OidcInteractionResult>(
      `/oidc/interaction/${enc(uid)}/abort`,
      { method: "POST", unwrap: false }
    );
  }

  getSettings(accessToken: string): Promise<OidcSettingsRecord> {
    return this.transport.request<OidcSettingsRecord>("/admin/oidc/settings", {
      token: accessToken,
    });
  }

  updateSettings(
    accessToken: string,
    input: Partial<OidcSettingsRecord>
  ): Promise<OidcSettingsRecord> {
    return this.transport.request<OidcSettingsRecord>("/admin/oidc/settings", {
      method: "PATCH",
      token: accessToken,
      body: input,
    });
  }
}

export class OAuthAdminResource {
  constructor(private readonly transport: SdkTransport) {}

  list(accessToken: string): Promise<OAuthProviderRecord[]> {
    return this.transport.request<OAuthProviderRecord[]>(
      "/admin/oauth/providers",
      { token: accessToken }
    );
  }

  get(accessToken: string, code: string): Promise<OAuthProviderRecord> {
    return this.transport.request<OAuthProviderRecord>(
      `/admin/oauth/providers/${enc(code)}`,
      { token: accessToken }
    );
  }

  revealSecret(
    accessToken: string,
    code: string
  ): Promise<OAuthProviderSecretReveal> {
    return this.transport.request<OAuthProviderSecretReveal>(
      `/admin/oauth/providers/${enc(code)}/reveal-secret`,
      { token: accessToken }
    );
  }

  create(
    accessToken: string,
    input: CreateOAuthProviderInput
  ): Promise<OAuthProviderRecord> {
    return this.transport.request<OAuthProviderRecord>(
      "/admin/oauth/providers",
      { method: "POST", token: accessToken, body: input }
    );
  }

  update(
    accessToken: string,
    code: string,
    input: UpdateOAuthProviderInput
  ): Promise<OAuthProviderRecord> {
    return this.transport.request<OAuthProviderRecord>(
      `/admin/oauth/providers/${enc(code)}`,
      { method: "PATCH", token: accessToken, body: input }
    );
  }

  toggle(accessToken: string, code: string): Promise<void> {
    return this.transport.request<void>(
      `/admin/oauth/providers/${enc(code)}/toggle`,
      { method: "PATCH", token: accessToken }
    );
  }

  delete(accessToken: string, code: string): Promise<void> {
    return this.transport.request<void>(
      `/admin/oauth/providers/${enc(code)}`,
      { method: "DELETE", token: accessToken }
    );
  }

  getSettings(accessToken: string): Promise<OAuthGlobalSettingsRecord> {
    return this.transport.request<OAuthGlobalSettingsRecord>(
      "/admin/oauth/providers/settings",
      { token: accessToken }
    );
  }

  updateSettings(
    accessToken: string,
    input: UpdateOAuthSettingsInput
  ): Promise<OAuthGlobalSettingsRecord> {
    return this.transport.request<OAuthGlobalSettingsRecord>(
      "/admin/oauth/providers/settings",
      { method: "PATCH", token: accessToken, body: input }
    );
  }

  listUserAccounts(
    accessToken: string,
    userId: string
  ): Promise<LinkedOauthAccount[]> {
    return this.transport.request<LinkedOauthAccount[]>(
      `/admin/oauth/providers/users/${enc(userId)}/accounts`,
      { token: accessToken }
    );
  }

  unlinkUserAccount(
    accessToken: string,
    userId: string,
    provider: string
  ): Promise<void> {
    return this.transport.request<void>(
      `/admin/oauth/providers/users/${enc(userId)}/accounts/${enc(provider)}`,
      { method: "DELETE", token: accessToken }
    );
  }
}

export class EmployeesResource {
  constructor(private readonly transport: SdkTransport) {}

  list(
    tokenOrApiKey: string,
    params?: ListEmployeesParams
  ): Promise<PaginatedDirectoryResult<EmployeeRecord>> {
    return this.transport.request<PaginatedDirectoryResult<EmployeeRecord>>(
      "/employees",
      {
        token: tokenOrApiKey,
        query: {
          appCode: params?.appCode,
          status: params?.status,
          employmentType: params?.employmentType,
          departmentCode: params?.departmentCode,
          jobTitleCode: params?.jobTitleCode,
          search: params?.search,
          page: params?.page,
          limit: params?.limit,
          fields: params?.fields?.length ? params.fields.join(",") : undefined,
        },
      }
    );
  }

  get(
    tokenOrApiKey: string,
    id: string,
    fields?: string[]
  ): Promise<EmployeeRecord> {
    return this.transport.request<EmployeeRecord>(`/employees/${enc(id)}`, {
      token: tokenOrApiKey,
      query: { fields: fields?.length ? fields.join(",") : undefined },
    });
  }

  getByUserId(
    tokenOrApiKey: string,
    userId: string,
    fields?: string[]
  ): Promise<EmployeeRecord | null> {
    return this.transport.request<EmployeeRecord | null>(
      `/employees/by-user/${enc(userId)}`,
      {
        token: tokenOrApiKey,
        query: { fields: fields?.length ? fields.join(",") : undefined },
      }
    );
  }

  getByCode(
    tokenOrApiKey: string,
    code: string,
    fields?: string[]
  ): Promise<EmployeeRecord> {
    return this.transport.request<EmployeeRecord>(
      `/employees/by-code/${enc(code)}`,
      {
        token: tokenOrApiKey,
        query: { fields: fields?.length ? fields.join(",") : undefined },
      }
    );
  }

  create(
    tokenOrApiKey: string,
    input: CreateEmployeeInput
  ): Promise<EmployeeRecord> {
    return this.transport.request<EmployeeRecord>("/employees", {
      method: "POST",
      token: tokenOrApiKey,
      body: input,
    });
  }

  update(
    tokenOrApiKey: string,
    id: string,
    input: UpdateEmployeeInput
  ): Promise<EmployeeRecord> {
    return this.transport.request<EmployeeRecord>(`/employees/${enc(id)}`, {
      method: "PATCH",
      token: tokenOrApiKey,
      body: input,
    });
  }

  delete(tokenOrApiKey: string, id: string): Promise<void> {
    return this.transport.request<void>(`/employees/${enc(id)}`, {
      method: "DELETE",
      token: tokenOrApiKey,
    });
  }

  linkUser(
    tokenOrApiKey: string,
    id: string,
    userId: string | null
  ): Promise<EmployeeRecord> {
    return this.transport.request<EmployeeRecord>(
      `/employees/${enc(id)}/user`,
      { method: "PATCH", token: tokenOrApiKey, body: { userId } }
    );
  }

  setStatus(
    tokenOrApiKey: string,
    id: string,
    status: EmploymentStatus
  ): Promise<void> {
    return this.transport.request<void>(
      `/employees/${enc(id)}/status/${enc(status)}`,
      { method: "PATCH", token: tokenOrApiKey }
    );
  }

  getDirectReports(
    tokenOrApiKey: string,
    id: string,
    fields?: string[]
  ): Promise<EmployeeRecord[]> {
    return this.transport.request<EmployeeRecord[]>(
      `/employees/${enc(id)}/direct-reports`,
      {
        token: tokenOrApiKey,
        query: { fields: fields?.length ? fields.join(",") : undefined },
      }
    );
  }

  getOrgChart(tokenOrApiKey: string, appCode?: string): Promise<unknown[]> {
    return this.transport.request<unknown[]>("/employees/org-chart", {
      token: tokenOrApiKey,
      query: { appCode },
    });
  }

  exportCsv(
    tokenOrApiKey: string,
    params?: {
      search?: string;
      status?: string;
      departmentId?: string;
      employmentType?: string;
      appCode?: string;
    }
  ): Promise<unknown> {
    return this.transport.request<unknown>("/employees/export", {
      token: tokenOrApiKey,
      query: params,
    });
  }

  importBulk(
    tokenOrApiKey: string,
    input: BulkImportEmployeesInput
  ): Promise<Record<string, unknown>> {
    return this.transport.request<Record<string, unknown>>(
      "/employees/import",
      { method: "POST", token: tokenOrApiKey, body: input }
    );
  }

  // --- Positions ---
  listPositions(
    tokenOrApiKey: string,
    employeeId: string
  ): Promise<EmployeePositionRecord[]> {
    return this.transport.request<EmployeePositionRecord[]>(
      `/employees/${enc(employeeId)}/positions`,
      { token: tokenOrApiKey }
    );
  }

  assignPosition(
    tokenOrApiKey: string,
    employeeId: string,
    input: AssignPositionInput
  ): Promise<EmployeePositionRecord> {
    return this.transport.request<EmployeePositionRecord>(
      `/employees/${enc(employeeId)}/positions`,
      { method: "POST", token: tokenOrApiKey, body: input }
    );
  }

  getPosition(
    tokenOrApiKey: string,
    employeeId: string,
    positionId: string
  ): Promise<EmployeePositionRecord> {
    return this.transport.request<EmployeePositionRecord>(
      `/employees/${enc(employeeId)}/positions/${enc(positionId)}`,
      { token: tokenOrApiKey }
    );
  }

  updatePosition(
    tokenOrApiKey: string,
    employeeId: string,
    positionId: string,
    input: UpdatePositionInput
  ): Promise<EmployeePositionRecord> {
    return this.transport.request<EmployeePositionRecord>(
      `/employees/${enc(employeeId)}/positions/${enc(positionId)}`,
      { method: "PATCH", token: tokenOrApiKey, body: input }
    );
  }

  removePosition(
    tokenOrApiKey: string,
    employeeId: string,
    positionId: string
  ): Promise<void> {
    return this.transport.request<void>(
      `/employees/${enc(employeeId)}/positions/${enc(positionId)}`,
      { method: "DELETE", token: tokenOrApiKey }
    );
  }

  getPositionAttributes(
    tokenOrApiKey: string,
    employeeId: string,
    positionId: string
  ): Promise<Record<string, unknown>> {
    return this.transport.request<Record<string, unknown>>(
      `/employees/${enc(employeeId)}/positions/${enc(positionId)}/attributes`,
      { token: tokenOrApiKey }
    );
  }

  setPositionAttribute(
    tokenOrApiKey: string,
    employeeId: string,
    positionId: string,
    key: string,
    value: unknown
  ): Promise<Record<string, unknown>> {
    return this.transport.request<Record<string, unknown>>(
      `/employees/${enc(employeeId)}/positions/${enc(positionId)}/attributes/${enc(key)}`,
      { method: "PUT", token: tokenOrApiKey, body: { value } }
    );
  }

  deletePositionAttribute(
    tokenOrApiKey: string,
    employeeId: string,
    positionId: string,
    key: string
  ): Promise<void> {
    return this.transport.request<void>(
      `/employees/${enc(employeeId)}/positions/${enc(positionId)}/attributes/${enc(key)}`,
      { method: "DELETE", token: tokenOrApiKey }
    );
  }

  // --- Schedules & Overrides & Availability ---
  listSchedules(
    tokenOrApiKey: string,
    employeeId: string
  ): Promise<WorkScheduleRecord[]> {
    return this.transport.request<WorkScheduleRecord[]>(
      `/employees/${enc(employeeId)}/schedules`,
      { token: tokenOrApiKey }
    );
  }

  createSchedule(
    tokenOrApiKey: string,
    employeeId: string,
    input: CreateScheduleInput
  ): Promise<WorkScheduleRecord> {
    return this.transport.request<WorkScheduleRecord>(
      `/employees/${enc(employeeId)}/schedules`,
      { method: "POST", token: tokenOrApiKey, body: input }
    );
  }

  getSchedule(
    tokenOrApiKey: string,
    employeeId: string,
    scheduleId: string
  ): Promise<WorkScheduleRecord> {
    return this.transport.request<WorkScheduleRecord>(
      `/employees/${enc(employeeId)}/schedules/${enc(scheduleId)}`,
      { token: tokenOrApiKey }
    );
  }

  updateSchedule(
    tokenOrApiKey: string,
    employeeId: string,
    scheduleId: string,
    input: UpdateScheduleInput
  ): Promise<WorkScheduleRecord> {
    return this.transport.request<WorkScheduleRecord>(
      `/employees/${enc(employeeId)}/schedules/${enc(scheduleId)}`,
      { method: "PATCH", token: tokenOrApiKey, body: input }
    );
  }

  deleteSchedule(
    tokenOrApiKey: string,
    employeeId: string,
    scheduleId: string
  ): Promise<void> {
    return this.transport.request<void>(
      `/employees/${enc(employeeId)}/schedules/${enc(scheduleId)}`,
      { method: "DELETE", token: tokenOrApiKey }
    );
  }

  getAvailability(
    tokenOrApiKey: string,
    employeeId: string,
    date: string,
    time: string
  ): Promise<EmployeeAvailabilityResult> {
    return this.transport.request<EmployeeAvailabilityResult>(
      `/employees/${enc(employeeId)}/schedules/availability`,
      { token: tokenOrApiKey, query: { date, time } }
    );
  }

  listScheduleOverrides(
    tokenOrApiKey: string,
    employeeId: string
  ): Promise<ScheduleOverrideRecord[]> {
    return this.transport.request<ScheduleOverrideRecord[]>(
      `/employees/${enc(employeeId)}/schedules/overrides`,
      { token: tokenOrApiKey }
    );
  }

  setScheduleOverride(
    tokenOrApiKey: string,
    employeeId: string,
    input: CreateScheduleOverrideInput
  ): Promise<ScheduleOverrideRecord> {
    return this.transport.request<ScheduleOverrideRecord>(
      `/employees/${enc(employeeId)}/schedules/overrides`,
      { method: "POST", token: tokenOrApiKey, body: input }
    );
  }

  removeScheduleOverride(
    tokenOrApiKey: string,
    employeeId: string,
    overrideId: string
  ): Promise<void> {
    return this.transport.request<void>(
      `/employees/${enc(employeeId)}/schedules/overrides/${enc(overrideId)}`,
      { method: "DELETE", token: tokenOrApiKey }
    );
  }

  // --- Roster, Attendance & Policies ---
  getTeamRoster(
    tokenOrApiKey: string,
    params?: {
      startDate?: string;
      endDate?: string;
      departmentCode?: string;
      appCode?: string;
    }
  ): Promise<TeamRosterResult> {
    return this.transport.request<TeamRosterResult>("/employees/roster", {
      token: tokenOrApiKey,
      query: params,
    });
  }

  listAttendanceLogs(
    tokenOrApiKey: string,
    params?: {
      employeeId?: string;
      limit?: number;
      startDate?: string;
      endDate?: string;
      includeDeleted?: boolean;
      appCode?: string;
    }
  ): Promise<AttendanceLogRecord[]> {
    return this.transport.request<AttendanceLogRecord[]>(
      "/employees/attendance",
      { token: tokenOrApiKey, query: params }
    );
  }

  getAttendanceSummary(
    tokenOrApiKey: string,
    params?: {
      startDate?: string;
      endDate?: string;
      employeeId?: string;
      appCode?: string;
    }
  ): Promise<AttendanceSummaryRecord> {
    return this.transport.request<AttendanceSummaryRecord>(
      "/employees/attendance/summary",
      { token: tokenOrApiKey, query: params }
    );
  }

  getMonthlyTimesheet(
    tokenOrApiKey: string,
    params?: {
      month?: string;
      departmentCode?: string;
      employeeId?: string;
      appCode?: string;
    }
  ): Promise<unknown> {
    return this.transport.request<unknown>("/employees/attendance/timesheet", {
      token: tokenOrApiKey,
      query: params,
    });
  }

  exportAttendanceCsv(
    tokenOrApiKey: string,
    params?: {
      startDate?: string;
      endDate?: string;
      employeeId?: string;
      appCode?: string;
    }
  ): Promise<unknown> {
    return this.transport.request<unknown>("/employees/attendance/export", {
      token: tokenOrApiKey,
      query: params,
    });
  }

  updateAttendanceLog(
    tokenOrApiKey: string,
    logId: string,
    input: UpdateAttendanceLogInput
  ): Promise<AttendanceLogRecord> {
    return this.transport.request<AttendanceLogRecord>(
      `/employees/attendance/${enc(logId)}`,
      { method: "PATCH", token: tokenOrApiKey, body: input }
    );
  }

  softDeleteAttendanceLog(
    tokenOrApiKey: string,
    logId: string,
    reason?: string
  ): Promise<unknown> {
    return this.transport.request<unknown>(
      `/employees/attendance/${enc(logId)}`,
      {
        method: "DELETE",
        token: tokenOrApiKey,
        body: reason !== undefined ? { reason } : {},
      }
    );
  }

  restoreAttendanceLog(
    tokenOrApiKey: string,
    logId: string
  ): Promise<AttendanceLogRecord> {
    return this.transport.request<AttendanceLogRecord>(
      `/employees/attendance/${enc(logId)}/restore`,
      { method: "POST", token: tokenOrApiKey }
    );
  }

  clockIn(
    tokenOrApiKey: string,
    employeeId: string,
    input: AttendanceClockInput = {}
  ): Promise<AttendanceLogRecord> {
    return this.transport.request<AttendanceLogRecord>(
      `/employees/${enc(employeeId)}/attendance/clock-in`,
      { method: "POST", token: tokenOrApiKey, body: input }
    );
  }

  clockOut(
    tokenOrApiKey: string,
    employeeId: string,
    input: AttendanceClockInput = {}
  ): Promise<AttendanceLogRecord> {
    return this.transport.request<AttendanceLogRecord>(
      `/employees/${enc(employeeId)}/attendance/clock-out`,
      { method: "POST", token: tokenOrApiKey, body: input }
    );
  }

  getAttendancePolicyClientIp(
    tokenOrApiKey: string
  ): Promise<{ ip: string | null }> {
    return this.transport.request<{ ip: string | null }>(
      "/attendance-policies/client-ip",
      { token: tokenOrApiKey }
    );
  }

  listAttendancePolicies(
    tokenOrApiKey: string,
    appCode?: string
  ): Promise<AttendancePolicyRecord[]> {
    return this.transport.request<AttendancePolicyRecord[]>(
      "/attendance-policies",
      { token: tokenOrApiKey, query: { appCode } }
    );
  }

  createAttendancePolicy(
    tokenOrApiKey: string,
    input: CreateAttendancePolicyInput
  ): Promise<AttendancePolicyRecord> {
    return this.transport.request<AttendancePolicyRecord>(
      "/attendance-policies",
      { method: "POST", token: tokenOrApiKey, body: input }
    );
  }

  updateAttendancePolicy(
    tokenOrApiKey: string,
    id: string,
    input: UpdateAttendancePolicyInput
  ): Promise<AttendancePolicyRecord> {
    return this.transport.request<AttendancePolicyRecord>(
      `/attendance-policies/${enc(id)}`,
      { method: "PATCH", token: tokenOrApiKey, body: input }
    );
  }

  deleteAttendancePolicy(tokenOrApiKey: string, id: string): Promise<void> {
    return this.transport.request<void>(`/attendance-policies/${enc(id)}`, {
      method: "DELETE",
      token: tokenOrApiKey,
    });
  }

  // --- Self-Service (/employees/me/*) ---
  getMyProfile(accessToken: string): Promise<EmployeeRecord | null> {
    return this.transport.request<EmployeeRecord | null>("/employees/me", {
      token: accessToken,
    });
  }

  getMySchedules(accessToken: string): Promise<{
    schedules: WorkScheduleRecord[];
    overrides: ScheduleOverrideRecord[];
  }> {
    return this.transport.request<{
      schedules: WorkScheduleRecord[];
      overrides: ScheduleOverrideRecord[];
    }>("/employees/me/schedules", { token: accessToken });
  }

  getMyLeaves(accessToken: string): Promise<{
    requests: LeaveRequestRecord[];
    balances: LeaveBalanceSummary;
  }> {
    return this.transport.request<{
      requests: LeaveRequestRecord[];
      balances: LeaveBalanceSummary;
    }>("/employees/me/leave-requests", { token: accessToken });
  }

  submitMyLeave(
    accessToken: string,
    input: CreateLeaveRequestInput
  ): Promise<LeaveRequestRecord> {
    return this.transport.request<LeaveRequestRecord>(
      "/employees/me/leave-requests",
      { method: "POST", token: accessToken, body: input }
    );
  }

  cancelMyLeave(
    accessToken: string,
    leaveId: string
  ): Promise<LeaveRequestRecord> {
    return this.transport.request<LeaveRequestRecord>(
      `/employees/me/leave-requests/${enc(leaveId)}/cancel`,
      { method: "PATCH", token: accessToken }
    );
  }

  getMyApprovals(accessToken: string): Promise<LeaveRequestRecord[]> {
    return this.transport.request<LeaveRequestRecord[]>(
      "/employees/me/approvals",
      { token: accessToken }
    );
  }

  reviewMyApproval(
    accessToken: string,
    leaveId: string,
    input: ReviewLeaveRequestInput
  ): Promise<LeaveRequestRecord> {
    return this.transport.request<LeaveRequestRecord>(
      `/employees/me/approvals/${enc(leaveId)}/review`,
      { method: "PATCH", token: accessToken, body: input }
    );
  }

  getMyAttendance(accessToken: string): Promise<AttendanceLogRecord[]> {
    return this.transport.request<AttendanceLogRecord[]>(
      "/employees/me/attendance",
      { token: accessToken }
    );
  }

  clockInMe(
    accessToken: string,
    input: SelfServiceClockInInput = {}
  ): Promise<AttendanceLogRecord> {
    return this.transport.request<AttendanceLogRecord>(
      "/employees/me/attendance/clock-in",
      { method: "POST", token: accessToken, body: input }
    );
  }

  clockOutMe(
    accessToken: string,
    input: { notes?: string } = {}
  ): Promise<AttendanceLogRecord> {
    return this.transport.request<AttendanceLogRecord>(
      "/employees/me/attendance/clock-out",
      { method: "POST", token: accessToken, body: input }
    );
  }

  // --- Leaves, Balances & Policies ---
  createLeaveRequest(
    tokenOrApiKey: string,
    employeeId: string,
    input: CreateLeaveRequestInput
  ): Promise<LeaveRequestRecord> {
    return this.transport.request<LeaveRequestRecord>(
      `/employees/${enc(employeeId)}/leave-requests`,
      { method: "POST", token: tokenOrApiKey, body: input }
    );
  }

  listEmployeeLeaveRequests(
    tokenOrApiKey: string,
    employeeId: string
  ): Promise<LeaveRequestRecord[]> {
    return this.transport.request<LeaveRequestRecord[]>(
      `/employees/${enc(employeeId)}/leave-requests`,
      { token: tokenOrApiKey }
    );
  }

  getLeaveBalance(
    tokenOrApiKey: string,
    employeeId: string,
    year?: number
  ): Promise<LeaveBalanceSummary> {
    return this.transport.request<LeaveBalanceSummary>(
      `/employees/${enc(employeeId)}/leave-balance`,
      { token: tokenOrApiKey, query: { year } }
    );
  }

  listLeaveRequests(
    tokenOrApiKey: string,
    params?: {
      status?: string;
      employeeId?: string;
      appCode?: string;
      page?: number;
      limit?: number;
    }
  ): Promise<PaginatedDirectoryResult<LeaveRequestRecord>> {
    return this.transport.request<PaginatedDirectoryResult<LeaveRequestRecord>>(
      "/leave-requests",
      { token: tokenOrApiKey, query: params }
    );
  }

  reviewLeaveRequest(
    tokenOrApiKey: string,
    id: string,
    input: ReviewLeaveRequestInput
  ): Promise<LeaveRequestRecord> {
    return this.transport.request<LeaveRequestRecord>(
      `/leave-requests/${enc(id)}/review`,
      { method: "PATCH", token: tokenOrApiKey, body: input }
    );
  }

  cancelLeaveRequest(
    tokenOrApiKey: string,
    id: string
  ): Promise<LeaveRequestRecord> {
    return this.transport.request<LeaveRequestRecord>(
      `/leave-requests/${enc(id)}/cancel`,
      { method: "PATCH", token: tokenOrApiKey }
    );
  }

  listLeavePolicies(tokenOrApiKey: string): Promise<LeavePolicyRecord[]> {
    return this.transport.request<LeavePolicyRecord[]>("/leave-policies", {
      token: tokenOrApiKey,
    });
  }

  updateLeavePolicy(
    tokenOrApiKey: string,
    leaveType: QuotaLeaveType,
    input: UpdateLeavePolicyInput
  ): Promise<LeavePolicyRecord> {
    return this.transport.request<LeavePolicyRecord>(
      `/leave-policies/${enc(leaveType)}`,
      { method: "PATCH", token: tokenOrApiKey, body: input }
    );
  }

  // --- Public Holidays ---
  listHolidays(
    tokenOrApiKey: string,
    year?: number,
    appCode?: string
  ): Promise<PublicHolidayRecord[]> {
    return this.transport.request<PublicHolidayRecord[]>(
      "/employees/holidays",
      { token: tokenOrApiKey, query: { year, appCode } }
    );
  }

  createHoliday(
    tokenOrApiKey: string,
    input: CreatePublicHolidayInput
  ): Promise<PublicHolidayRecord> {
    return this.transport.request<PublicHolidayRecord>(
      "/employees/holidays",
      { method: "POST", token: tokenOrApiKey, body: input }
    );
  }

  deleteHoliday(tokenOrApiKey: string, id: string): Promise<void> {
    return this.transport.request<void>(`/employees/holidays/${enc(id)}`, {
      method: "DELETE",
      token: tokenOrApiKey,
    });
  }

  // --- Employee Documents ---
  getExpiringDocuments(
    tokenOrApiKey: string,
    days?: number
  ): Promise<ExpiringEmployeeDocumentRecord[]> {
    return this.transport.request<ExpiringEmployeeDocumentRecord[]>(
      "/employees/documents/expiring",
      { token: tokenOrApiKey, query: { days } }
    );
  }

  listDocuments(
    tokenOrApiKey: string,
    employeeId: string
  ): Promise<EmployeeDocumentRecord[]> {
    return this.transport.request<EmployeeDocumentRecord[]>(
      `/employees/${enc(employeeId)}/documents`,
      { token: tokenOrApiKey }
    );
  }

  uploadDocument(
    tokenOrApiKey: string,
    employeeId: string,
    input: UploadEmployeeDocumentInput
  ): Promise<EmployeeDocumentRecord> {
    const form = new FormData();
    const blob =
      input.file instanceof Blob
        ? input.file
        : new Blob([input.file as BlobPart], {
            type: input.mimeType || "application/octet-stream",
          });
    form.append("file", blob, input.fileName || "document");
    form.append("title", input.title);
    form.append("docType", input.docType);
    if (input.expiryDate) form.append("expiryDate", input.expiryDate);
    if (input.notes) form.append("notes", input.notes);

    return this.transport.request<EmployeeDocumentRecord>(
      `/employees/${enc(employeeId)}/documents`,
      { method: "POST", token: tokenOrApiKey, body: form }
    );
  }

  downloadDocumentFile(
    tokenOrApiKey: string,
    employeeId: string,
    docId: string
  ): Promise<DownloadedDocumentFile> {
    return this.transport.download(
      `/employees/${enc(employeeId)}/documents/${enc(docId)}/file`,
      tokenOrApiKey
    );
  }

  deleteDocument(
    tokenOrApiKey: string,
    employeeId: string,
    docId: string
  ): Promise<void> {
    return this.transport.request<void>(
      `/employees/${enc(employeeId)}/documents/${enc(docId)}`,
      { method: "DELETE", token: tokenOrApiKey }
    );
  }

  // --- Departments & Job Titles ---
  listDepartments(
    tokenOrApiKey: string,
    appCode?: string
  ): Promise<DepartmentRecord[]> {
    return this.transport.request<DepartmentRecord[]>("/departments", {
      token: tokenOrApiKey,
      query: { appCode },
    });
  }

  getDepartmentTree(
    tokenOrApiKey: string,
    appCode?: string
  ): Promise<DepartmentRecord[]> {
    return this.transport.request<DepartmentRecord[]>("/departments/tree", {
      token: tokenOrApiKey,
      query: { appCode },
    });
  }

  getDepartment(
    tokenOrApiKey: string,
    code: string
  ): Promise<DepartmentRecord> {
    return this.transport.request<DepartmentRecord>(
      `/departments/${enc(code)}`,
      { token: tokenOrApiKey }
    );
  }

  createDepartment(
    tokenOrApiKey: string,
    input: CreateDepartmentInput
  ): Promise<DepartmentRecord> {
    return this.transport.request<DepartmentRecord>("/departments", {
      method: "POST",
      token: tokenOrApiKey,
      body: input,
    });
  }

  updateDepartment(
    tokenOrApiKey: string,
    code: string,
    input: UpdateDepartmentInput
  ): Promise<DepartmentRecord> {
    return this.transport.request<DepartmentRecord>(
      `/departments/${enc(code)}`,
      { method: "PATCH", token: tokenOrApiKey, body: input }
    );
  }

  deleteDepartment(tokenOrApiKey: string, code: string): Promise<void> {
    return this.transport.request<void>(`/departments/${enc(code)}`, {
      method: "DELETE",
      token: tokenOrApiKey,
    });
  }

  seedDepartments(
    tokenOrApiKey: string,
    template: string,
    appCode?: string
  ): Promise<DepartmentRecord[]> {
    return this.transport.request<DepartmentRecord[]>(
      `/departments/seed/${enc(template)}`,
      { method: "POST", token: tokenOrApiKey, query: { appCode } }
    );
  }

  listJobTitles(
    tokenOrApiKey: string,
    category?: string,
    appCode?: string
  ): Promise<JobTitleRecord[]> {
    return this.transport.request<JobTitleRecord[]>("/job-titles", {
      token: tokenOrApiKey,
      query: { category, appCode },
    });
  }

  getJobTitle(tokenOrApiKey: string, code: string): Promise<JobTitleRecord> {
    return this.transport.request<JobTitleRecord>(`/job-titles/${enc(code)}`, {
      token: tokenOrApiKey,
    });
  }

  createJobTitle(
    tokenOrApiKey: string,
    input: CreateJobTitleInput
  ): Promise<JobTitleRecord> {
    return this.transport.request<JobTitleRecord>("/job-titles", {
      method: "POST",
      token: tokenOrApiKey,
      body: input,
    });
  }

  updateJobTitle(
    tokenOrApiKey: string,
    code: string,
    input: UpdateJobTitleInput
  ): Promise<JobTitleRecord> {
    return this.transport.request<JobTitleRecord>(`/job-titles/${enc(code)}`, {
      method: "PATCH",
      token: tokenOrApiKey,
      body: input,
    });
  }

  deleteJobTitle(tokenOrApiKey: string, code: string): Promise<void> {
    return this.transport.request<void>(`/job-titles/${enc(code)}`, {
      method: "DELETE",
      token: tokenOrApiKey,
    });
  }

  // --- Position Attribute Schemas (/attribute-schemas*) ---

  listAttributeSchemas(
    tokenOrApiKey: string,
    params?: { targetType?: AttributeTargetType; domain?: string }
  ): Promise<AttributeSchemaRecord[]> {
    return this.transport.request<AttributeSchemaRecord[]>(
      "/attribute-schemas",
      { token: tokenOrApiKey, query: params }
    );
  }

  upsertAttributeSchema(
    tokenOrApiKey: string,
    input: UpsertAttributeSchemaInput
  ): Promise<AttributeSchemaRecord> {
    return this.transport.request<AttributeSchemaRecord>("/attribute-schemas", {
      method: "POST",
      token: tokenOrApiKey,
      body: input,
    });
  }

  seedAttributeSchemas(
    tokenOrApiKey: string
  ): Promise<AttributeSchemaRecord[]> {
    return this.transport.request<AttributeSchemaRecord[]>(
      "/attribute-schemas/seed",
      { method: "POST", token: tokenOrApiKey }
    );
  }

  deleteAttributeSchema(tokenOrApiKey: string, id: string): Promise<void> {
    return this.transport.request<void>(`/attribute-schemas/${enc(id)}`, {
      method: "DELETE",
      token: tokenOrApiKey,
    });
  }
}

export class UsersResource {
  constructor(private readonly transport: SdkTransport) {}

  list(
    tokenOrApiKey: string,
    params?: QueryUsersParams
  ): Promise<PaginatedDirectoryResult<UserRecord>> {
    return this.transport.request<PaginatedDirectoryResult<UserRecord>>(
      "/users",
      {
        token: tokenOrApiKey,
        query: {
          page: params?.page,
          limit: params?.limit,
          search: params?.search,
          isActive: params?.isActive,
          isEmailVerified: params?.isEmailVerified,
          appCode: params?.appCode,
          fields: params?.fields?.length ? params.fields.join(",") : undefined,
        },
      }
    );
  }

  get(
    tokenOrApiKey: string,
    id: string,
    fields?: string[]
  ): Promise<UserRecord> {
    return this.transport.request<UserRecord>(`/users/${enc(id)}`, {
      token: tokenOrApiKey,
      query: { fields: fields?.length ? fields.join(",") : undefined },
    });
  }

  create(tokenOrApiKey: string, input: CreateUserInput): Promise<UserRecord> {
    return this.transport.request<UserRecord>("/users", {
      method: "POST",
      token: tokenOrApiKey,
      body: input,
    });
  }

  invite(
    tokenOrApiKey: string,
    input: InviteUserInput
  ): Promise<InviteUserResult> {
    return this.transport.request<InviteUserResult>("/users/invite", {
      method: "POST",
      token: tokenOrApiKey,
      body: input,
    });
  }

  update(
    tokenOrApiKey: string,
    id: string,
    input: UpdateUserInput
  ): Promise<UserRecord> {
    return this.transport.request<UserRecord>(`/users/${enc(id)}`, {
      method: "PATCH",
      token: tokenOrApiKey,
      body: input,
    });
  }

  getRoles(tokenOrApiKey: string, id: string): Promise<string[]> {
    return this.transport.request<string[]>(`/users/${enc(id)}/roles`, {
      token: tokenOrApiKey,
    });
  }

  unlock(tokenOrApiKey: string, id: string): Promise<void> {
    return this.transport.request<void>(`/users/${enc(id)}/unlock`, {
      method: "PATCH",
      token: tokenOrApiKey,
    });
  }

  resetPassword(
    tokenOrApiKey: string,
    id: string,
    input: AdminResetPasswordInput
  ): Promise<void> {
    return this.transport.request<void>(`/users/${enc(id)}/reset-password`, {
      method: "POST",
      token: tokenOrApiKey,
      body: input,
    });
  }

  activate(tokenOrApiKey: string, id: string): Promise<void> {
    return this.transport.request<void>(`/users/${enc(id)}/activate`, {
      method: "PATCH",
      token: tokenOrApiKey,
    });
  }

  deactivate(tokenOrApiKey: string, id: string): Promise<void> {
    return this.transport.request<void>(`/users/${enc(id)}/deactivate`, {
      method: "PATCH",
      token: tokenOrApiKey,
    });
  }

  delete(tokenOrApiKey: string, id: string): Promise<void> {
    return this.transport.request<void>(`/users/${enc(id)}`, {
      method: "DELETE",
      token: tokenOrApiKey,
    });
  }

  listSessions(
    tokenOrApiKey: string,
    userId: string,
    currentRefreshToken?: string
  ): Promise<AngkorGateSession[]> {
    return this.transport.request<AngkorGateSession[]>(
      `/users/${enc(userId)}/sessions`,
      { token: tokenOrApiKey, query: { currentRefreshToken } }
    );
  }

  revokeOtherSessions(
    tokenOrApiKey: string,
    userId: string,
    input: { currentRefreshToken?: string; keepSessionId?: string }
  ): Promise<RevokeSessionsResult> {
    return this.transport.request<RevokeSessionsResult>(
      `/users/${enc(userId)}/sessions/revoke-others`,
      { method: "POST", token: tokenOrApiKey, body: input }
    );
  }

  revokeAllSessions(
    tokenOrApiKey: string,
    userId: string
  ): Promise<RevokeSessionsResult> {
    return this.transport.request<RevokeSessionsResult>(
      `/users/${enc(userId)}/sessions/revoke-all`,
      { method: "POST", token: tokenOrApiKey }
    );
  }

  revokeSession(
    tokenOrApiKey: string,
    userId: string,
    sessionId: string
  ): Promise<void> {
    return this.transport.request<void>(
      `/users/${enc(userId)}/sessions/${enc(sessionId)}`,
      { method: "DELETE", token: tokenOrApiKey }
    );
  }

  listApps(
    tokenOrApiKey: string,
    userId: string
  ): Promise<UserAssignedAppRecord[]> {
    return this.transport.request<UserAssignedAppRecord[]>(
      `/users/${enc(userId)}/apps`,
      { token: tokenOrApiKey }
    );
  }

  setApps(
    tokenOrApiKey: string,
    userId: string,
    appCodes: string[]
  ): Promise<UserAssignedAppRecord[]> {
    return this.transport.request<UserAssignedAppRecord[]>(
      `/users/${enc(userId)}/apps`,
      { method: "PUT", token: tokenOrApiKey, body: { appCodes } }
    );
  }

  transferWorkspace(
    tokenOrApiKey: string,
    userId: string,
    targetTenantId: string,
    sourceTenantId?: string
  ): Promise<TransferUserWorkspaceResult> {
    return this.transport.request<TransferUserWorkspaceResult>(
      `/users/${enc(userId)}/transfer-workspace`,
      {
        method: "POST",
        token: tokenOrApiKey,
        body: {
          targetTenantId,
          ...(sourceTenantId ? { sourceTenantId } : {}),
        },
      }
    );
  }
}

export class RbacResource {
  constructor(private readonly transport: SdkTransport) {}

  listRoles(accessToken: string, appCode?: string): Promise<RoleRecord[]> {
    const qs = appCode ? `?appCode=${encodeURIComponent(appCode)}` : "";
    return this.transport.request<RoleRecord[]>(`/rbac/roles${qs}`, {
      token: accessToken,
    });
  }

  getRole(accessToken: string, id: string): Promise<RoleRecord> {
    return this.transport.request<RoleRecord>(`/rbac/roles/${enc(id)}`, {
      token: accessToken,
    });
  }

  createRole(accessToken: string, input: CreateRoleInput): Promise<RoleRecord> {
    return this.transport.request<RoleRecord>("/rbac/roles", {
      method: "POST",
      token: accessToken,
      body: input,
    });
  }

  updateRole(
    accessToken: string,
    id: string,
    input: UpdateRoleInput
  ): Promise<RoleRecord> {
    return this.transport.request<RoleRecord>(`/rbac/roles/${enc(id)}`, {
      method: "PATCH",
      token: accessToken,
      body: input,
    });
  }

  deleteRole(accessToken: string, id: string): Promise<void> {
    return this.transport.request<void>(`/rbac/roles/${enc(id)}`, {
      method: "DELETE",
      token: accessToken,
    });
  }

  transferRoleWorkspace(
    accessToken: string,
    id: string,
    targetTenantId: string,
    appCode?: string | null
  ): Promise<TransferRoleWorkspaceResult> {
    return this.transport.request<TransferRoleWorkspaceResult>(
      `/rbac/roles/${enc(id)}/transfer-workspace`,
      {
        method: "POST",
        token: accessToken,
        body: {
          targetTenantId,
          ...(appCode !== undefined ? { appCode } : {}),
        },
      }
    );
  }

  getRolePermissions(accessToken: string, id: string): Promise<string[]> {
    return this.transport.request<string[]>(
      `/rbac/roles/${enc(id)}/permissions`,
      { token: accessToken }
    );
  }

  setRolePermissions(
    accessToken: string,
    id: string,
    permissionCodes: string[]
  ): Promise<void> {
    return this.transport.request<void>(`/rbac/roles/${enc(id)}/permissions`, {
      method: "PUT",
      token: accessToken,
      body: { permissionCodes },
    });
  }

  assignRole(
    accessToken: string,
    userId: string,
    roleCode: string,
    assignedBy?: string
  ): Promise<void> {
    return this.transport.request<void>("/rbac/roles/assign", {
      method: "POST",
      token: accessToken,
      body: { userId, roleCode, assignedBy },
    });
  }

  unassignRole(
    accessToken: string,
    userId: string,
    roleCode: string
  ): Promise<void> {
    return this.transport.request<void>("/rbac/roles/unassign", {
      method: "POST",
      token: accessToken,
      body: { userId, roleCode },
    });
  }

  replaceUserRoles(
    accessToken: string,
    userId: string,
    roleCodes: string[],
    assignedBy?: string
  ): Promise<void> {
    return this.transport.request<void>("/rbac/roles/assign-bulk", {
      method: "PUT",
      token: accessToken,
      body: { userId, roleCodes, assignedBy },
    });
  }

  listPermissions(accessToken: string, appCode?: string): Promise<PermissionRecord[]> {
    const qs = appCode ? `?appCode=${encodeURIComponent(appCode)}` : "";
    return this.transport.request<PermissionRecord[]>(`/rbac/permissions${qs}`, {
      token: accessToken,
    });
  }

  getPermission(accessToken: string, code: string): Promise<PermissionRecord> {
    return this.transport.request<PermissionRecord>(
      `/rbac/permissions/${enc(code)}`,
      { token: accessToken }
    );
  }

  createPermission(
    accessToken: string,
    input: CreatePermissionInput
  ): Promise<PermissionRecord> {
    return this.transport.request<PermissionRecord>("/rbac/permissions", {
      method: "POST",
      token: accessToken,
      body: input,
    });
  }

  createPermissionsBulk(
    accessToken: string,
    permissions: CreatePermissionInput[]
  ): Promise<BulkCreatePermissionsResult> {
    return this.transport.request<BulkCreatePermissionsResult>(
      "/rbac/permissions/bulk",
      {
        method: "POST",
        token: accessToken,
        body: { permissions },
      }
    );
  }

  deletePermission(accessToken: string, code: string): Promise<void> {
    return this.transport.request<void>(`/rbac/permissions/${enc(code)}`, {
      method: "DELETE",
      token: accessToken,
    });
  }

  transferPermissionWorkspace(
    accessToken: string,
    code: string,
    targetTenantId: string,
    appCode?: string | null
  ): Promise<TransferPermissionWorkspaceResult> {
    return this.transport.request<TransferPermissionWorkspaceResult>(
      `/rbac/permissions/${enc(code)}/transfer-workspace`,
      {
        method: "POST",
        token: accessToken,
        body: {
          targetTenantId,
          ...(appCode !== undefined ? { appCode } : {}),
        },
      }
    );
  }

  exportBundle(accessToken: string, appCode?: string): Promise<RbacBundle> {
    const qs = appCode ? `?appCode=${encodeURIComponent(appCode)}` : "";
    return this.transport.request<RbacBundle>(`/rbac/export${qs}`, {
      token: accessToken,
    });
  }

  importBundle(
    accessToken: string,
    input: ImportRbacBundleInput
  ): Promise<ImportRbacBundleResult> {
    return this.transport.request<ImportRbacBundleResult>("/rbac/import", {
      method: "POST",
      token: accessToken,
      body: input,
    });
  }

  getUserPermissions(accessToken: string, userId: string): Promise<string[]> {
    return this.transport.request<string[]>(
      `/rbac/users/${enc(userId)}/permissions`,
      { token: accessToken }
    );
  }

  getUserRoles(accessToken: string, userId: string): Promise<string[]> {
    return this.transport.request<string[]>(
      `/rbac/users/${enc(userId)}/roles`,
      { token: accessToken }
    );
  }

  getUserOverrides(
    accessToken: string,
    userId: string
  ): Promise<PermissionOverrideRecord[]> {
    return this.transport.request<PermissionOverrideRecord[]>(
      `/rbac/overrides/${enc(userId)}`,
      { token: accessToken }
    );
  }

  setUserOverride(
    accessToken: string,
    input: OverridePermissionInput
  ): Promise<void> {
    return this.transport.request<void>("/rbac/overrides", {
      method: "POST",
      token: accessToken,
      body: input,
    });
  }

  clearUserOverride(
    accessToken: string,
    userId: string,
    permissionCode: string
  ): Promise<void> {
    return this.transport.request<void>("/rbac/overrides", {
      method: "DELETE",
      token: accessToken,
      query: { userId, permissionCode },
    });
  }
}

export class WebhooksResource {
  constructor(private readonly transport: SdkTransport) {}

  listEndpoints(tokenOrApiKey: string): Promise<WebhookEndpointRecord[]> {
    return this.transport.request<WebhookEndpointRecord[]>("/webhooks", {
      token: tokenOrApiKey,
    });
  }

  createEndpoint(
    tokenOrApiKey: string,
    input: CreateWebhookEndpointInput
  ): Promise<WebhookEndpointRecord> {
    return this.transport.request<WebhookEndpointRecord>("/webhooks", {
      method: "POST",
      token: tokenOrApiKey,
      body: input,
    });
  }

  updateEndpoint(
    tokenOrApiKey: string,
    id: string,
    input: UpdateWebhookEndpointInput
  ): Promise<WebhookEndpointRecord> {
    return this.transport.request<WebhookEndpointRecord>(
      `/webhooks/${enc(id)}`,
      { method: "PATCH", token: tokenOrApiKey, body: input }
    );
  }

  deleteEndpoint(tokenOrApiKey: string, id: string): Promise<void> {
    return this.transport.request<void>(`/webhooks/${enc(id)}`, {
      method: "DELETE",
      token: tokenOrApiKey,
    });
  }

  listDeliveries(
    tokenOrApiKey: string,
    endpointId: string
  ): Promise<WebhookDeliveryRecord[]> {
    return this.transport.request<WebhookDeliveryRecord[]>(
      `/webhooks/${enc(endpointId)}/deliveries`,
      { token: tokenOrApiKey }
    );
  }

  testEndpoint(
    tokenOrApiKey: string,
    endpointId: string
  ): Promise<WebhookDeliveryRecord> {
    return this.transport.request<WebhookDeliveryRecord>(
      `/webhooks/${enc(endpointId)}/test`,
      { method: "POST", token: tokenOrApiKey }
    );
  }

  retryDelivery(
    tokenOrApiKey: string,
    deliveryId: string
  ): Promise<WebhookDeliveryRecord> {
    return this.transport.request<WebhookDeliveryRecord>(
      `/webhooks/deliveries/${enc(deliveryId)}/retry`,
      { method: "POST", token: tokenOrApiKey }
    );
  }
}

export class AuditResource {
  constructor(private readonly transport: SdkTransport) {}

  query(
    accessToken: string,
    params?: QueryAuditLogsParams
  ): Promise<PaginatedDirectoryResult<AuditLogRecord>> {
    return this.transport.request<PaginatedDirectoryResult<AuditLogRecord>>(
      "/audit-logs",
      {
        token: accessToken,
        query: params as Record<string, string | number | boolean | undefined>,
      }
    );
  }

  byEntity(
    accessToken: string,
    entity: string,
    entityId: string
  ): Promise<AuditLogRecord[]> {
    return this.transport.request<AuditLogRecord[]>(
      `/audit-logs/entity/${enc(entity)}/${enc(entityId)}`,
      { token: accessToken }
    );
  }

  listActions(accessToken: string): Promise<string[]> {
    return this.transport.request<string[]>("/audit-logs/actions", {
      token: accessToken,
    });
  }

  get(accessToken: string, id: string): Promise<AuditLogRecord> {
    return this.transport.request<AuditLogRecord>(`/audit-logs/${enc(id)}`, {
      token: accessToken,
    });
  }
}

export class ApiKeysResource {
  constructor(private readonly transport: SdkTransport) {}

  getResources(accessToken: string): Promise<ResourceSchemaMeta[]> {
    return this.transport.request<ResourceSchemaMeta[]>(
      "/admin/api-keys/resources",
      { token: accessToken }
    );
  }

  list(accessToken: string): Promise<ApiKeyRecord[]> {
    return this.transport.request<ApiKeyRecord[]>("/admin/api-keys", {
      token: accessToken,
    });
  }

  get(accessToken: string, id: string): Promise<ApiKeyRecord> {
    return this.transport.request<ApiKeyRecord>(
      `/admin/api-keys/${enc(id)}`,
      { token: accessToken }
    );
  }

  create(
    accessToken: string,
    input: CreateApiKeyInput
  ): Promise<ApiKeyCreatedRecord> {
    return this.transport.request<ApiKeyCreatedRecord>("/admin/api-keys", {
      method: "POST",
      token: accessToken,
      body: input,
    });
  }

  update(
    accessToken: string,
    id: string,
    input: UpdateApiKeyInput
  ): Promise<ApiKeyRecord> {
    return this.transport.request<ApiKeyRecord>(
      `/admin/api-keys/${enc(id)}`,
      { method: "PATCH", token: accessToken, body: input }
    );
  }

  revoke(accessToken: string, id: string): Promise<ApiKeyRecord> {
    return this.transport.request<ApiKeyRecord>(
      `/admin/api-keys/${enc(id)}/revoke`,
      { method: "POST", token: accessToken }
    );
  }

  delete(accessToken: string, id: string): Promise<void> {
    return this.transport.request<void>(`/admin/api-keys/${enc(id)}`, {
      method: "DELETE",
      token: accessToken,
    });
  }
}

export class AppsResource {
  constructor(private readonly transport: SdkTransport) {}

  list(accessToken: string): Promise<AppRecord[]> {
    return this.transport.request<AppRecord[]>("/admin/apps", {
      token: accessToken,
    });
  }

  get(accessToken: string, code: string): Promise<AppRecord> {
    return this.transport.request<AppRecord>(`/admin/apps/${enc(code)}`, {
      token: accessToken,
    });
  }

  revealSecret(accessToken: string, code: string): Promise<AppSecretReveal> {
    return this.transport.request<AppSecretReveal>(
      `/admin/apps/${enc(code)}/reveal-secret`,
      { token: accessToken }
    );
  }

  create(accessToken: string, input: CreateAppInput): Promise<AppRecord> {
    return this.transport.request<AppRecord>("/admin/apps", {
      method: "POST",
      token: accessToken,
      body: input,
    });
  }

  update(
    accessToken: string,
    code: string,
    input: UpdateAppSettingsInput
  ): Promise<AppRecord> {
    return this.transport.request<AppRecord>(`/admin/apps/${enc(code)}`, {
      method: "PATCH",
      token: accessToken,
      body: input,
    });
  }

  delete(accessToken: string, code: string): Promise<void> {
    return this.transport.request<void>(`/admin/apps/${enc(code)}`, {
      method: "DELETE",
      token: accessToken,
    });
  }

  regenerateSecret(
    accessToken: string,
    code: string,
    gracePeriodHours?: number
  ): Promise<AppRecord> {
    return this.transport.request<AppRecord>(
      `/admin/apps/${enc(code)}/regenerate-secret`,
      { method: "POST", token: accessToken, query: { gracePeriodHours } }
    );
  }

  setScopes(
    accessToken: string,
    code: string,
    scopeIds: string[]
  ): Promise<AppRecord> {
    return this.transport.request<AppRecord>(
      `/admin/apps/${enc(code)}/scopes`,
      { method: "PUT", token: accessToken, body: { scopeIds } }
    );
  }

  toggle(
    accessToken: string,
    code: string,
    feature?: "passwordLogin" | "oauth" | "registration"
  ): Promise<AppRecord> {
    return this.transport.request<AppRecord>(
      `/admin/apps/${enc(code)}/toggle`,
      { method: "PATCH", token: accessToken, query: { feature } }
    );
  }

  listUsers(accessToken: string, code: string): Promise<AppUsersListResult> {
    return this.transport.request<AppUsersListResult>(
      `/admin/apps/${enc(code)}/users`,
      { token: accessToken }
    );
  }

  setUsers(
    accessToken: string,
    code: string,
    userIds: string[]
  ): Promise<AppUsersListResult> {
    return this.transport.request<AppUsersListResult>(
      `/admin/apps/${enc(code)}/users`,
      { method: "PUT", token: accessToken, body: { userIds } }
    );
  }

  assignUser(
    accessToken: string,
    code: string,
    userId: string
  ): Promise<AppUserAssignmentResult> {
    return this.transport.request<AppUserAssignmentResult>(
      `/admin/apps/${enc(code)}/users/${enc(userId)}`,
      { method: "POST", token: accessToken }
    );
  }

  removeUser(accessToken: string, code: string, userId: string): Promise<void> {
    return this.transport.request<void>(
      `/admin/apps/${enc(code)}/users/${enc(userId)}`,
      { method: "DELETE", token: accessToken }
    );
  }

  transferWorkspace(
    accessToken: string,
    code: string,
    targetTenantId: string
  ): Promise<TransferAppWorkspaceResult> {
    return this.transport.request<TransferAppWorkspaceResult>(
      `/admin/apps/${enc(code)}/transfer-workspace`,
      {
        method: "POST",
        token: accessToken,
        body: { targetTenantId },
      }
    );
  }
}

export class ScopesResource {
  constructor(private readonly transport: SdkTransport) {}

  list(accessToken: string): Promise<ScopeRecord[]> {
    return this.transport.request<ScopeRecord[]>("/admin/scopes", {
      token: accessToken,
    });
  }

  create(accessToken: string, input: CreateScopeInput): Promise<ScopeRecord> {
    return this.transport.request<ScopeRecord>("/admin/scopes", {
      method: "POST",
      token: accessToken,
      body: input,
    });
  }

  delete(accessToken: string, id: string): Promise<void> {
    return this.transport.request<void>(`/admin/scopes/${enc(id)}`, {
      method: "DELETE",
      token: accessToken,
    });
  }
}

export class SystemResource {
  constructor(private readonly transport: SdkTransport) {}

  health(): Promise<SystemHealthResult> {
    return this.transport.request<SystemHealthResult>("/", { unwrap: false });
  }

  cacheStatus(): Promise<CacheStatusResult> {
    return this.transport.request<CacheStatusResult>("/cache/status");
  }

  getSetupStatus(): Promise<SetupStatusResult> {
    return this.transport.request<SetupStatusResult>("/system/setup-status");
  }

  executeSetup(
    input: Record<string, unknown>
  ): Promise<CoreAuthResponse | Record<string, unknown>> {
    return this.transport.request<CoreAuthResponse | Record<string, unknown>>(
      "/system/setup",
      { method: "POST", body: input }
    );
  }

  getBranding(): Promise<BrandingRecord> {
    return this.transport.request<BrandingRecord>("/system/branding");
  }

  getAuthMethods(appCode?: string): Promise<PublicAuthMethodsResult> {
    return this.transport.request<PublicAuthMethodsResult>(
      "/system/auth-methods",
      { query: appCode ? { app: appCode } : undefined }
    );
  }

  updateBranding(
    accessToken: string,
    input: UpdateBrandingInput
  ): Promise<BrandingRecord> {
    return this.transport.request<BrandingRecord>("/system/branding", {
      method: "PATCH",
      token: accessToken,
      body: input,
    });
  }

  getRuntimeConfig(accessToken: string): Promise<RuntimeSettingRecord[]> {
    return this.transport.request<RuntimeSettingRecord[]>(
      "/system/runtime-config",
      { token: accessToken }
    );
  }

  revealRuntimeSecret(
    accessToken: string,
    key: string
  ): Promise<{ key: string; value: string }> {
    return this.transport.request<{ key: string; value: string }>(
      `/system/runtime-config/${enc(key)}/reveal`,
      { token: accessToken }
    );
  }

  updateRuntimeConfig(
    accessToken: string,
    settings: Record<string, string>
  ): Promise<RuntimeSettingRecord[]> {
    return this.transport.request<RuntimeSettingRecord[]>(
      "/system/runtime-config",
      { method: "PATCH", token: accessToken, body: { settings } }
    );
  }

  testMailConfig(accessToken: string, to: string): Promise<MessageResult> {
    return this.transport.request<MessageResult>(
      "/system/runtime-config/test-mail",
      { method: "POST", token: accessToken, body: { to } }
    );
  }

  testSmsConfig(accessToken: string, to: string): Promise<MessageResult> {
    return this.transport.request<MessageResult>(
      "/system/runtime-config/test-sms",
      { method: "POST", token: accessToken, body: { to } }
    );
  }

  getDevOutbox(
    accessToken: string,
    channel?: "email" | "sms"
  ): Promise<DevOutboxMessage[]> {
    return this.transport.request<DevOutboxMessage[]>("/system/dev-outbox", {
      token: accessToken,
      query: { channel },
    });
  }

  clearDevOutbox(accessToken: string): Promise<{ cleared: true }> {
    return this.transport.request<{ cleared: true }>("/system/dev-outbox", {
      method: "DELETE",
      token: accessToken,
    });
  }

  getMaintenanceMode(): Promise<{ maintenanceMode: boolean }> {
    return this.transport.request<{ maintenanceMode: boolean }>(
      "/system/maintenance"
    );
  }

  purgeCache(
    accessToken: string
  ): Promise<{ purged: true; provider: string }> {
    return this.transport.request<{ purged: true; provider: string }>(
      "/system/cache/purge",
      { method: "POST", token: accessToken }
    );
  }
}

export class TenantsResource {
  constructor(private readonly transport: SdkTransport) {}

  list(accessToken: string): Promise<TenantWorkspaceRecord[]> {
    return this.transport.request<TenantWorkspaceRecord[]>("/tenants", {
      token: accessToken,
    });
  }

  get(
    accessToken: string,
    idOrSlug: string
  ): Promise<TenantWorkspaceRecord> {
    return this.transport.request<TenantWorkspaceRecord>(
      `/tenants/${enc(idOrSlug)}`,
      { token: accessToken }
    );
  }

  create(
    accessToken: string,
    input: CreateTenantInput
  ): Promise<TenantWorkspaceRecord> {
    return this.transport.request<TenantWorkspaceRecord>("/tenants", {
      method: "POST",
      token: accessToken,
      body: input,
    });
  }

  update(
    accessToken: string,
    idOrSlug: string,
    input: UpdateTenantInput
  ): Promise<TenantWorkspaceRecord> {
    return this.transport.request<TenantWorkspaceRecord>(
      `/tenants/${enc(idOrSlug)}`,
      { method: "PATCH", token: accessToken, body: input }
    );
  }

  delete(accessToken: string, idOrSlug: string): Promise<void> {
    return this.transport.request<void>(`/tenants/${enc(idOrSlug)}`, {
      method: "DELETE",
      token: accessToken,
    });
  }

  listMembers(
    accessToken: string,
    idOrSlug: string
  ): Promise<TenantMemberRecord[]> {
    return this.transport.request<TenantMemberRecord[]>(
      `/tenants/${enc(idOrSlug)}/members`,
      { token: accessToken }
    );
  }

  addMember(
    accessToken: string,
    idOrSlug: string,
    input: AddTenantMemberInput
  ): Promise<TenantMemberRecord> {
    return this.transport.request<TenantMemberRecord>(
      `/tenants/${enc(idOrSlug)}/members`,
      { method: "POST", token: accessToken, body: input }
    );
  }

  updateMemberRole(
    accessToken: string,
    idOrSlug: string,
    userId: string,
    role: TenantMemberRole
  ): Promise<TenantMemberRecord> {
    return this.transport.request<TenantMemberRecord>(
      `/tenants/${enc(idOrSlug)}/members/${enc(userId)}`,
      { method: "PATCH", token: accessToken, body: { role } }
    );
  }

  removeMember(
    accessToken: string,
    idOrSlug: string,
    userId: string
  ): Promise<void> {
    return this.transport.request<void>(
      `/tenants/${enc(idOrSlug)}/members/${enc(userId)}`,
      { method: "DELETE", token: accessToken }
    );
  }
}
