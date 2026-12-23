import { Inject, Injectable } from "@nestjs/common";
import {
  AngkorGateClient,
  ApiKeysResource,
  AppsResource,
  AuditResource,
  AuthResource,
  EmployeesResource,
  OAuthAdminResource,
  OidcResource,
  RbacResource,
  ScopesResource,
  SystemResource,
  TenantsResource,
  UsersResource,
  WebhooksResource,
  verifyWebhookSignature,
  type AdminResetPasswordInput,
  type AngkorGateClientConfig,
  type AngkorGateSession,
  type AngkorGateUser,
  type AssignPositionInput,
  type AttendanceLogRecord,
  type AttendancePolicyRecord,
  type AttendanceSummaryRecord,
  type AttributeSchemaRecord,
  type AttributeTargetType,
  type BulkImportEmployeesInput,
  type CoreAuthResponse,
  type CoreLoginResponse,
  type CreateAttendancePolicyInput,
  type CreateDepartmentInput,
  type CreateEmployeeInput,
  type CreateJobTitleInput,
  type CreateLeaveRequestInput,
  type CreatePublicHolidayInput,
  type CreateScheduleInput,
  type CreateScheduleOverrideInput,
  type CreateUserInput,
  type DepartmentRecord,
  type DownloadedDocumentFile,
  type EmployeeAvailabilityResult,
  type EmployeeDocumentRecord,
  type EmployeePositionRecord,
  type EmployeeRecord,
  type EmploymentStatus,
  type ExpiringEmployeeDocumentRecord,
  type IntrospectionResult,
  type InviteUserInput,
  type InviteUserResult,
  type JobTitleRecord,
  type LeaveBalanceSummary,
  type LeavePolicyRecord,
  type LeaveRequestRecord,
  type ListEmployeesParams,
  type MessageResult,
  type MfaLoginSuccessResponse,
  type OidcDiscoveryDocument,
  type OidcTokenSet,
  type OpenApiDocument,
  type PaginatedDirectoryResult,
  type PublicHolidayRecord,
  type QueryUsersParams,
  type QuotaLeaveType,
  type RegisterInput,
  type ReviewLeaveRequestInput,
  type RevokeSessionsResult,
  type ScheduleOverrideRecord,
  type SystemHealthResult,
  type TeamRosterResult,
  type TransferUserWorkspaceResult,
  type UpdateAttendanceLogInput,
  type UpdateAttendancePolicyInput,
  type UpdateDepartmentInput,
  type UpdateEmployeeInput,
  type UpdateJobTitleInput,
  type UpdateLeavePolicyInput,
  type UpdatePositionInput,
  type UpdateProfileInput,
  type UpdateScheduleInput,
  type UpdateUserInput,
  type UploadEmployeeDocumentInput,
  type UpsertAttributeSchemaInput,
  type UserAssignedAppRecord,
  type UserProfileRecord,
  type UserRecord,
  type VerifyTokenOptions,
  type WorkScheduleRecord,
} from "@angkorgate/sdk";
import { ANGKORGATE_OPTIONS } from "./constants";

export interface AngkorGateModuleOptions extends AngkorGateClientConfig {
  /**
   * Optional AngkorGate API key (`ag_...`) for server-to-server OpenAPI/ERP/HR data sharing.
   */
  apiKey?: string;
  /**
   * Optional webhook signing secret (`whsec_...`) for verifying `X-AngkorGate-Signature`.
   */
  webhookSecret?: string;
  /**
   * When true, `AngkorGateAuthGuard` allows unauthenticated requests through with `req.authUser = undefined`.
   */
  optional?: boolean;
  /**
   * When false, `AngkorGateAuthGuard` ignores `x-api-key` and `ag_` API keys. Defaults to `true`.
   */
  acceptApiKey?: boolean;
  /**
   * Optional custom header checked for API keys when `acceptApiKey` is enabled. Defaults to `"x-api-key"`.
   */
  apiKeyHeader?: string;
  /**
   * Optional custom Core verification path probed when verifying incoming API keys.
   */
  apiKeyVerifyPath?: string;
  /**
   * Registers `AngkorGateModule` globally across all NestJS modules.
   */
  isGlobal?: boolean;
}

interface CachedM2mEntry {
  token: string;
  expiresAt: number;
}

@Injectable()
export class AngkorGateService {
  readonly client: AngkorGateClient;
  private readonly m2mTokenCache = new Map<string, CachedM2mEntry>();
  private readonly m2mInFlight = new Map<string, Promise<string>>();

  constructor(
    @Inject(ANGKORGATE_OPTIONS)
    private readonly options: AngkorGateModuleOptions
  ) {
    this.client = new AngkorGateClient(options);
  }

  /**
   * Returns the underlying `AngkorGateClient` instance.
   */
  getClient(): AngkorGateClient {
    return this.client;
  }

  // --- SDK Resource Getters ---

  get auth(): AuthResource {
    return this.client.auth;
  }

  get oidc(): OidcResource {
    return this.client.oidc;
  }

  get oauthProviders(): OAuthAdminResource {
    return this.client.oauthProviders;
  }

  get employees(): EmployeesResource {
    return this.client.employees;
  }

  get users(): UsersResource {
    return this.client.users;
  }

  get rbac(): RbacResource {
    return this.client.rbac;
  }

  get webhooks(): WebhooksResource {
    return this.client.webhooks;
  }

  get audit(): AuditResource {
    return this.client.audit;
  }

  get apiKeys(): ApiKeysResource {
    return this.client.apiKeys;
  }

  get apps(): AppsResource {
    return this.client.apps;
  }

  get scopes(): ScopesResource {
    return this.client.scopes;
  }

  get system(): SystemResource {
    return this.client.system;
  }

  get tenants(): TenantsResource {
    return this.client.tenants;
  }

  /**
   * Returns a tenant-scoped `AngkorGateClient` bound to the given workspace UUID or slug.
   */
  forTenant(tenantIdOrSlug: string): AngkorGateClient {
    return this.client.forTenant(tenantIdOrSlug);
  }

  // --- Token Verification, Discovery & Cache Controls ---

  async verifyToken(
    token: string,
    options?: VerifyTokenOptions
  ): Promise<AngkorGateUser | null> {
    return this.client.verifyToken(token, options);
  }

  getDiscovery(): Promise<OidcDiscoveryDocument> {
    return this.client.getDiscovery();
  }

  getClientCredentialsToken(options?: {
    clientId?: string;
    clientSecret?: string;
    scope?: string;
  }): Promise<OidcTokenSet> {
    return this.client.getClientCredentialsToken(options);
  }

  introspectToken(
    token: string,
    options?: { clientId?: string; clientSecret?: string }
  ): Promise<IntrospectionResult> {
    return this.client.introspectToken(token, options);
  }

  revokeToken(
    token: string,
    options?: { clientId?: string; clientSecret?: string }
  ): Promise<void> {
    return this.client.revokeToken(token, options);
  }

  clearTokenCache(): void {
    this.client.clearTokenCache();
  }

  clearJwksCache(): void {
    this.client.clearJwksCache();
  }

  clearM2mTokenCache(): void {
    this.m2mTokenCache.clear();
  }

  /**
   * Resolves a server-to-server credential: uses `overrideToken` or configured `apiKey`
   * if provided, otherwise fetches & caches an M2M `client_credentials` token per scope
   * with in-flight promise deduplication.
   */
  async resolveServiceCredential(
    overrideToken?: string,
    scope?: string
  ): Promise<string> {
    if (overrideToken) return overrideToken;
    if (this.options.apiKey) return this.options.apiKey;

    const normalizedScope = scope?.trim() || "";
    const cacheKey = normalizedScope || "__default__";
    const now = Date.now();
    const cached = this.m2mTokenCache.get(cacheKey);
    if (cached && cached.expiresAt > now + 10_000) {
      return cached.token;
    }
    if (cached) {
      this.m2mTokenCache.delete(cacheKey);
    }

    const existing = this.m2mInFlight.get(cacheKey);
    if (existing) {
      return existing;
    }

    const inFlight = this.client
      .getClientCredentialsToken(
        normalizedScope ? { scope: normalizedScope } : undefined
      )
      .then((tokenSet) => {
        const ttlMs = (tokenSet.expires_in ?? 300) * 1000;
        this.m2mTokenCache.set(cacheKey, {
          token: tokenSet.access_token,
          expiresAt: Date.now() + ttlMs,
        });
        return tokenSet.access_token;
      })
      .finally(() => {
        this.m2mInFlight.delete(cacheKey);
      });

    this.m2mInFlight.set(cacheKey, inFlight);
    return inFlight;
  }

  // --- Auth & Session Wrappers ---

  login(credentials: {
    email?: string;
    phone?: string;
    password: string;
  }): Promise<CoreLoginResponse> {
    return this.client.login(credentials);
  }

  loginMfa(
    mfaTokenOrInput: string | { mfaToken: string; code: string },
    code?: string
  ): Promise<MfaLoginSuccessResponse> {
    return this.client.loginMfa(mfaTokenOrInput, code);
  }

  register(input: RegisterInput): Promise<CoreAuthResponse> {
    return this.client.register(input);
  }

  refresh(refreshToken: string): Promise<CoreAuthResponse> {
    return this.client.refresh(refreshToken);
  }

  logout(refreshToken: string): Promise<void> {
    return this.client.logout(refreshToken);
  }

  logoutAll(accessToken: string): Promise<void> {
    return this.client.logoutAll(accessToken);
  }

  getMe(accessToken: string): Promise<UserProfileRecord> {
    return this.client.getMe(accessToken);
  }

  updateMe(
    accessToken: string,
    input: UpdateProfileInput
  ): Promise<UserProfileRecord> {
    return this.client.updateMe(accessToken, input);
  }

  getMyPermissions(accessToken: string): Promise<string[]> {
    return this.client.getMyPermissions(accessToken);
  }

  changePassword(
    accessToken: string,
    oldPassword: string,
    newPassword: string
  ): Promise<void> {
    return this.client.changePassword(accessToken, oldPassword, newPassword);
  }

  verifyEmail(token: string): Promise<MessageResult> {
    return this.client.verifyEmail(token);
  }

  forgotPassword(email: string): Promise<MessageResult> {
    return this.client.forgotPassword(email);
  }

  resetPassword(token: string, newPassword: string): Promise<MessageResult> {
    return this.client.resetPassword(token, newPassword);
  }

  acceptInvite(
    token: string,
    password: string
  ): Promise<MessageResult | CoreAuthResponse> {
    return this.client.acceptInvite(token, password);
  }

  listSessions(
    accessToken: string,
    currentRefreshToken?: string
  ): Promise<AngkorGateSession[]> {
    return this.client.listSessions(accessToken, currentRefreshToken);
  }

  revokeSession(accessToken: string, sessionId: string): Promise<void> {
    return this.client.revokeSession(accessToken, sessionId);
  }

  revokeOtherSessions(
    accessToken: string,
    currentRefreshToken: string
  ): Promise<RevokeSessionsResult> {
    return this.client.revokeOtherSessions(accessToken, currentRefreshToken);
  }

  // --- HR Employees, Attendance, Leave & Documents Wrappers ---

  async listEmployees(
    params?: ListEmployeesParams,
    tokenOrApiKey?: string
  ): Promise<PaginatedDirectoryResult<EmployeeRecord>> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.listEmployees(cred, params);
  }

  async getEmployee(
    id: string,
    fields?: string[],
    tokenOrApiKey?: string
  ): Promise<EmployeeRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.getEmployee(cred, id, fields);
  }

  async getEmployeeByUser(
    userId: string,
    tokenOrApiKey?: string,
    fields?: string[]
  ): Promise<EmployeeRecord | null> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.getEmployeeByUser(cred, userId, fields);
  }

  async getEmployeeByCode(
    code: string,
    fields?: string[],
    tokenOrApiKey?: string
  ): Promise<EmployeeRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.getEmployeeByCode(cred, code, fields);
  }

  async getEmployeeDirectReports(
    id: string,
    fields?: string[],
    tokenOrApiKey?: string
  ): Promise<EmployeeRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.getEmployeeDirectReports(cred, id, fields);
  }

  async getEmployeeOrgChart(
    appCode?: string,
    tokenOrApiKey?: string
  ): Promise<unknown[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.getEmployeeOrgChart(cred, appCode);
  }

  async exportEmployeesCsv(
    params?: {
      search?: string;
      status?: string;
      departmentId?: string;
      employmentType?: string;
      appCode?: string;
    },
    tokenOrApiKey?: string
  ): Promise<unknown> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.exportEmployeesCsv(cred, params);
  }

  async importEmployeesBulk(
    input: BulkImportEmployeesInput,
    tokenOrApiKey?: string
  ): Promise<Record<string, unknown>> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.importEmployeesBulk(cred, input);
  }

  async createEmployee(
    input: CreateEmployeeInput,
    tokenOrApiKey?: string
  ): Promise<EmployeeRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.createEmployee(cred, input);
  }

  async updateEmployee(
    id: string,
    input: UpdateEmployeeInput,
    tokenOrApiKey?: string
  ): Promise<EmployeeRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.updateEmployee(cred, id, input);
  }

  async deleteEmployee(id: string, tokenOrApiKey?: string): Promise<void> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.deleteEmployee(cred, id);
  }

  async listEmployeePositions(
    employeeId: string,
    tokenOrApiKey?: string
  ): Promise<EmployeePositionRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.listEmployeePositions(cred, employeeId);
  }

  async assignEmployeePosition(
    employeeId: string,
    input: AssignPositionInput,
    tokenOrApiKey?: string
  ): Promise<EmployeePositionRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.assignEmployeePosition(cred, employeeId, input);
  }

  async getEmployeePosition(
    employeeId: string,
    positionId: string,
    tokenOrApiKey?: string
  ): Promise<EmployeePositionRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.getEmployeePosition(cred, employeeId, positionId);
  }

  async updateEmployeePosition(
    employeeId: string,
    positionId: string,
    input: UpdatePositionInput,
    tokenOrApiKey?: string
  ): Promise<EmployeePositionRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.updateEmployeePosition(
      cred,
      employeeId,
      positionId,
      input
    );
  }

  async removeEmployeePosition(
    employeeId: string,
    positionId: string,
    tokenOrApiKey?: string
  ): Promise<void> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.removeEmployeePosition(cred, employeeId, positionId);
  }

  async getEmployeePositionAttributes(
    employeeId: string,
    positionId: string,
    tokenOrApiKey?: string
  ): Promise<Record<string, unknown>> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.getEmployeePositionAttributes(
      cred,
      employeeId,
      positionId
    );
  }

  async setEmployeePositionAttribute(
    employeeId: string,
    positionId: string,
    key: string,
    value: unknown,
    tokenOrApiKey?: string
  ): Promise<Record<string, unknown>> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.setEmployeePositionAttribute(
      cred,
      employeeId,
      positionId,
      key,
      value
    );
  }

  async deleteEmployeePositionAttribute(
    employeeId: string,
    positionId: string,
    key: string,
    tokenOrApiKey?: string
  ): Promise<void> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.deleteEmployeePositionAttribute(
      cred,
      employeeId,
      positionId,
      key
    );
  }

  async listEmployeeSchedules(
    employeeId: string,
    tokenOrApiKey?: string
  ): Promise<WorkScheduleRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.listEmployeeSchedules(cred, employeeId);
  }

  async createEmployeeSchedule(
    employeeId: string,
    input: CreateScheduleInput,
    tokenOrApiKey?: string
  ): Promise<WorkScheduleRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.createEmployeeSchedule(cred, employeeId, input);
  }

  async getEmployeeSchedule(
    employeeId: string,
    scheduleId: string,
    tokenOrApiKey?: string
  ): Promise<WorkScheduleRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.getEmployeeSchedule(cred, employeeId, scheduleId);
  }

  async updateEmployeeSchedule(
    employeeId: string,
    scheduleId: string,
    input: UpdateScheduleInput,
    tokenOrApiKey?: string
  ): Promise<WorkScheduleRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.updateEmployeeSchedule(
      cred,
      employeeId,
      scheduleId,
      input
    );
  }

  async deleteEmployeeSchedule(
    employeeId: string,
    scheduleId: string,
    tokenOrApiKey?: string
  ): Promise<void> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.deleteEmployeeSchedule(cred, employeeId, scheduleId);
  }

  async listScheduleOverrides(
    employeeId: string,
    tokenOrApiKey?: string
  ): Promise<ScheduleOverrideRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.listScheduleOverrides(cred, employeeId);
  }

  async setScheduleOverride(
    employeeId: string,
    input: CreateScheduleOverrideInput,
    tokenOrApiKey?: string
  ): Promise<ScheduleOverrideRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.setScheduleOverride(cred, employeeId, input);
  }

  async removeScheduleOverride(
    employeeId: string,
    overrideId: string,
    tokenOrApiKey?: string
  ): Promise<void> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.removeScheduleOverride(cred, employeeId, overrideId);
  }

  async listAttributeSchemas(
    params?: { targetType?: AttributeTargetType; domain?: string },
    tokenOrApiKey?: string
  ): Promise<AttributeSchemaRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.listAttributeSchemas(cred, params);
  }

  async upsertAttributeSchema(
    input: UpsertAttributeSchemaInput,
    tokenOrApiKey?: string
  ): Promise<AttributeSchemaRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.upsertAttributeSchema(cred, input);
  }

  async seedAttributeSchemas(
    tokenOrApiKey?: string
  ): Promise<AttributeSchemaRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.seedAttributeSchemas(cred);
  }

  async deleteAttributeSchema(
    id: string,
    tokenOrApiKey?: string
  ): Promise<void> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.deleteAttributeSchema(cred, id);
  }

  async linkEmployeeUser(
    id: string,
    userId: string | null,
    tokenOrApiKey?: string
  ): Promise<EmployeeRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.linkEmployeeUser(cred, id, userId);
  }

  async setEmployeeStatus(
    id: string,
    status: EmploymentStatus,
    tokenOrApiKey?: string
  ): Promise<void> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.setEmployeeStatus(cred, id, status);
  }

  async getEmployeeAvailability(
    employeeId: string,
    date: string,
    time: string,
    tokenOrApiKey?: string
  ): Promise<EmployeeAvailabilityResult> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.getEmployeeAvailability(cred, employeeId, date, time);
  }

  async listDepartments(
    tokenOrApiKey?: string,
    appCode?: string
  ): Promise<DepartmentRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.listDepartments(cred, appCode);
  }

  async getDepartmentTree(
    appCode?: string,
    tokenOrApiKey?: string
  ): Promise<DepartmentRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.getDepartmentTree(cred, appCode);
  }

  async getDepartment(
    code: string,
    tokenOrApiKey?: string
  ): Promise<DepartmentRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.getDepartment(cred, code);
  }

  async createDepartment(
    input: CreateDepartmentInput,
    tokenOrApiKey?: string
  ): Promise<DepartmentRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.createDepartment(cred, input);
  }

  async updateDepartment(
    code: string,
    input: UpdateDepartmentInput,
    tokenOrApiKey?: string
  ): Promise<DepartmentRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.updateDepartment(cred, code, input);
  }

  async deleteDepartment(code: string, tokenOrApiKey?: string): Promise<void> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.deleteDepartment(cred, code);
  }

  async seedDepartments(
    template: string,
    appCode?: string,
    tokenOrApiKey?: string
  ): Promise<DepartmentRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.seedDepartments(cred, template, appCode);
  }

  async listJobTitles(
    tokenOrApiKey?: string,
    category?: string,
    appCode?: string
  ): Promise<JobTitleRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.listJobTitles(cred, category, appCode);
  }

  async getJobTitle(
    code: string,
    tokenOrApiKey?: string
  ): Promise<JobTitleRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.getJobTitle(cred, code);
  }

  async createJobTitle(
    input: CreateJobTitleInput,
    tokenOrApiKey?: string
  ): Promise<JobTitleRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.createJobTitle(cred, input);
  }

  async updateJobTitle(
    code: string,
    input: UpdateJobTitleInput,
    tokenOrApiKey?: string
  ): Promise<JobTitleRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.updateJobTitle(cred, code, input);
  }

  async deleteJobTitle(code: string, tokenOrApiKey?: string): Promise<void> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.deleteJobTitle(cred, code);
  }

  async getTeamRoster(
    params?: {
      startDate?: string;
      endDate?: string;
      departmentCode?: string;
      appCode?: string;
    },
    tokenOrApiKey?: string
  ): Promise<TeamRosterResult> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.getTeamRoster(cred, params);
  }

  async listAttendanceLogs(
    params?: {
      employeeId?: string;
      limit?: number;
      startDate?: string;
      endDate?: string;
      includeDeleted?: boolean;
      appCode?: string;
    },
    tokenOrApiKey?: string
  ): Promise<AttendanceLogRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.listAttendanceLogs(cred, params);
  }

  async getAttendanceSummary(
    params?: {
      startDate?: string;
      endDate?: string;
      employeeId?: string;
      appCode?: string;
    },
    tokenOrApiKey?: string
  ): Promise<AttendanceSummaryRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.getAttendanceSummary(cred, params);
  }

  async getMonthlyTimesheet(
    params?: {
      month?: string;
      departmentCode?: string;
      employeeId?: string;
      appCode?: string;
    },
    tokenOrApiKey?: string
  ): Promise<unknown> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.getMonthlyTimesheet(cred, params);
  }

  async exportAttendanceCsv(
    params?: {
      startDate?: string;
      endDate?: string;
      employeeId?: string;
      appCode?: string;
    },
    tokenOrApiKey?: string
  ): Promise<unknown> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.exportAttendanceCsv(cred, params);
  }

  async updateAttendanceLog(
    logId: string,
    input: UpdateAttendanceLogInput,
    tokenOrApiKey?: string
  ): Promise<AttendanceLogRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.updateAttendanceLog(cred, logId, input);
  }

  async softDeleteAttendanceLog(
    logId: string,
    reason?: string,
    tokenOrApiKey?: string
  ): Promise<unknown> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.softDeleteAttendanceLog(cred, logId, reason);
  }

  async restoreAttendanceLog(
    logId: string,
    tokenOrApiKey?: string
  ): Promise<AttendanceLogRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.restoreAttendanceLog(cred, logId);
  }

  async clockIn(
    employeeId: string,
    input?: { notes?: string; source?: "WEB" | "KIOSK" | "API" },
    tokenOrApiKey?: string
  ): Promise<AttendanceLogRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.clockIn(cred, employeeId, input);
  }

  async clockOut(
    employeeId: string,
    input?: { notes?: string; source?: "WEB" | "KIOSK" | "API" },
    tokenOrApiKey?: string
  ): Promise<AttendanceLogRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.clockOut(cred, employeeId, input);
  }

  async listAttendancePolicies(
    appCode?: string,
    tokenOrApiKey?: string
  ): Promise<AttendancePolicyRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.listAttendancePolicies(cred, appCode);
  }

  async createAttendancePolicy(
    input: CreateAttendancePolicyInput,
    tokenOrApiKey?: string
  ): Promise<AttendancePolicyRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.createAttendancePolicy(cred, input);
  }

  async updateAttendancePolicy(
    id: string,
    input: UpdateAttendancePolicyInput,
    tokenOrApiKey?: string
  ): Promise<AttendancePolicyRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.updateAttendancePolicy(cred, id, input);
  }

  async deleteAttendancePolicy(
    id: string,
    tokenOrApiKey?: string
  ): Promise<void> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.deleteAttendancePolicy(cred, id);
  }

  async getEmployeeLeaveBalance(
    employeeId: string,
    year?: number,
    tokenOrApiKey?: string
  ): Promise<LeaveBalanceSummary> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.getEmployeeLeaveBalance(cred, employeeId, year);
  }

  async createLeaveRequest(
    employeeId: string,
    input: CreateLeaveRequestInput,
    tokenOrApiKey?: string
  ): Promise<LeaveRequestRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.createLeaveRequest(cred, employeeId, input);
  }

  async listEmployeeLeaveRequests(
    employeeId: string,
    tokenOrApiKey?: string
  ): Promise<LeaveRequestRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.listEmployeeLeaveRequests(cred, employeeId);
  }

  async listLeaveRequests(
    params?: {
      status?: string;
      employeeId?: string;
      appCode?: string;
      page?: number;
      limit?: number;
    },
    tokenOrApiKey?: string
  ): Promise<PaginatedDirectoryResult<LeaveRequestRecord>> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.listLeaveRequests(cred, params);
  }

  async reviewLeaveRequest(
    id: string,
    input: ReviewLeaveRequestInput,
    tokenOrApiKey?: string
  ): Promise<LeaveRequestRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.reviewLeaveRequest(cred, id, input);
  }

  async cancelLeaveRequest(
    id: string,
    tokenOrApiKey?: string
  ): Promise<LeaveRequestRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.cancelLeaveRequest(cred, id);
  }

  async listLeavePolicies(
    tokenOrApiKey?: string
  ): Promise<LeavePolicyRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.listLeavePolicies(cred);
  }

  async updateLeavePolicy(
    leaveType: QuotaLeaveType,
    input: UpdateLeavePolicyInput,
    tokenOrApiKey?: string
  ): Promise<LeavePolicyRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.updateLeavePolicy(cred, leaveType, input);
  }

  async listPublicHolidays(
    year?: number,
    tokenOrApiKey?: string,
    appCode?: string
  ): Promise<PublicHolidayRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.listPublicHolidays(cred, year, appCode);
  }

  async createPublicHoliday(
    input: CreatePublicHolidayInput,
    tokenOrApiKey?: string
  ): Promise<PublicHolidayRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.createPublicHoliday(cred, input);
  }

  async deletePublicHoliday(
    id: string,
    tokenOrApiKey?: string
  ): Promise<void> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.deletePublicHoliday(cred, id);
  }

  async getExpiringDocuments(
    days?: number,
    tokenOrApiKey?: string
  ): Promise<ExpiringEmployeeDocumentRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.getExpiringDocuments(cred, days);
  }

  async listEmployeeDocuments(
    employeeId: string,
    tokenOrApiKey?: string
  ): Promise<EmployeeDocumentRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.listEmployeeDocuments(cred, employeeId);
  }

  async uploadEmployeeDocument(
    employeeId: string,
    input: UploadEmployeeDocumentInput,
    tokenOrApiKey?: string
  ): Promise<EmployeeDocumentRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.uploadEmployeeDocument(cred, employeeId, input);
  }

  async downloadEmployeeDocument(
    employeeId: string,
    docId: string,
    tokenOrApiKey?: string
  ): Promise<DownloadedDocumentFile> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.downloadEmployeeDocument(cred, employeeId, docId);
  }

  async deleteEmployeeDocument(
    employeeId: string,
    docId: string,
    tokenOrApiKey?: string
  ): Promise<void> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.deleteEmployeeDocument(cred, employeeId, docId);
  }

  // --- Users & System Convenience Wrappers ---

  async listUsers(
    params?: QueryUsersParams,
    tokenOrApiKey?: string
  ): Promise<PaginatedDirectoryResult<UserRecord>> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.users.list(cred, params);
  }

  async getUser(
    id: string,
    fields?: string[],
    tokenOrApiKey?: string
  ): Promise<UserRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.users.get(cred, id, fields);
  }

  async createUser(
    input: CreateUserInput,
    tokenOrApiKey?: string
  ): Promise<UserRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.users.create(cred, input);
  }

  async inviteUser(
    input: InviteUserInput,
    tokenOrApiKey?: string
  ): Promise<InviteUserResult> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.users.invite(cred, input);
  }

  async updateUser(
    id: string,
    input: UpdateUserInput,
    tokenOrApiKey?: string
  ): Promise<UserRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.users.update(cred, id, input);
  }

  async deleteUser(id: string, tokenOrApiKey?: string): Promise<void> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.users.delete(cred, id);
  }

  async getUserRoles(id: string, tokenOrApiKey?: string): Promise<string[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.users.getRoles(cred, id);
  }

  async unlockUser(id: string, tokenOrApiKey?: string): Promise<void> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.users.unlock(cred, id);
  }

  async resetUserPassword(
    id: string,
    input: AdminResetPasswordInput,
    tokenOrApiKey?: string
  ): Promise<void> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.users.resetPassword(cred, id, input);
  }

  async activateUser(id: string, tokenOrApiKey?: string): Promise<void> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.users.activate(cred, id);
  }

  async deactivateUser(id: string, tokenOrApiKey?: string): Promise<void> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.users.deactivate(cred, id);
  }

  async listUserSessions(
    userId: string,
    currentRefreshToken?: string,
    tokenOrApiKey?: string
  ): Promise<AngkorGateSession[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.users.listSessions(cred, userId, currentRefreshToken);
  }

  async revokeOtherUserSessions(
    userId: string,
    input: { currentRefreshToken?: string; keepSessionId?: string },
    tokenOrApiKey?: string
  ): Promise<RevokeSessionsResult> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.users.revokeOtherSessions(cred, userId, input);
  }

  async revokeAllUserSessions(
    userId: string,
    tokenOrApiKey?: string
  ): Promise<RevokeSessionsResult> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.users.revokeAllSessions(cred, userId);
  }

  async revokeUserSession(
    userId: string,
    sessionId: string,
    tokenOrApiKey?: string
  ): Promise<void> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.users.revokeSession(cred, userId, sessionId);
  }

  async listUserApps(
    userId: string,
    tokenOrApiKey?: string
  ): Promise<UserAssignedAppRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.users.listApps(cred, userId);
  }

  async setUserApps(
    userId: string,
    appCodes: string[],
    tokenOrApiKey?: string
  ): Promise<UserAssignedAppRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.users.setApps(cred, userId, appCodes);
  }

  async transferUserWorkspace(
    userId: string,
    targetTenantId: string,
    sourceTenantId?: string,
    tokenOrApiKey?: string
  ): Promise<TransferUserWorkspaceResult> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.users.transferWorkspace(
      cred,
      userId,
      targetTenantId,
      sourceTenantId
    );
  }

  getSystemHealth(): Promise<SystemHealthResult> {
    return this.client.system.health();
  }

  // --- OpenAPI & Webhooks ---

  async getOpenApiSpec(path = "/api-json"): Promise<OpenApiDocument> {
    return this.client.getOpenApiSpec(path);
  }

  async verifyWebhookSignature(
    rawBody: string | Uint8Array,
    signatureHeader: string | undefined | null,
    secretOverride?: string
  ): Promise<boolean> {
    const secret = secretOverride ?? this.options.webhookSecret;
    if (!secret) return false;
    return verifyWebhookSignature(rawBody, signatureHeader, secret);
  }
}
