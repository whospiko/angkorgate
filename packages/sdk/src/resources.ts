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
  AuditLogRecord,
  BrandingRecord,
  BulkCreatePermissionsResult,
  CacheStatusResult,
  ChangePasswordInput,
  CoreAuthResponse,
  CoreLoginResponse,
  CreateApiKeyInput,
  CreateAppInput,
  CreateOAuthProviderInput,
  CreatePermissionInput,
  CreateRoleInput,
  CreateScopeInput,
  CreateTenantInput,
  CreateUserInput,
  CreateWebhookEndpointInput,
  DevOutboxMessage,
  DownloadedDocumentFile,
  ImportRbacBundleInput,
  ImportRbacBundleResult,
  InviteUserInput,
  InviteUserResult,
  LinkedOauthAccount,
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
  QueryAuditLogsParams,
  QueryUsersParams,
  RbacBundle,
  RegenerateBackupCodesResponse,
  RegisterInput,
  RequestEmailChangeInput,
  RequestMagicLinkInput,
  RequestOtpInput,
  ResendVerificationInput,
  ResetPasswordInput,
  ResourceSchemaMeta,
  RevokeSessionsResult,
  RoleRecord,
  RuntimeSettingRecord,
  ScopeRecord,
  SetupStatusResult,
  StepUpPasskeyVerifyInput,
  StepUpStatus,
  StepUpVerifyInput,
  SystemHealthResult,
  TenantMemberRecord,
  TenantMemberRole,
  TenantWorkspaceRecord,
  TransferAppWorkspaceResult,
  TransferPermissionWorkspaceResult,
  TransferRoleWorkspaceResult,
  TransferUserWorkspaceResult,
  UpdateApiKeyInput,
  UpdateAppSettingsInput,
  UpdateBrandingInput,
  UpdateOAuthProviderInput,
  UpdateOAuthSettingsInput,
  UpdateProfileInput,
  UpdateRoleInput,
  UpdateTenantInput,
  UpdateUserInput,
  UpdateWebhookEndpointInput,
  UserAssignedAppRecord,
  UserProfileRecord,
  UserRecord,
  VerifyOtpInput,
  WebhookDeliveryRecord,
  WebhookEndpointRecord,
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
