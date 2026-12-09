import { Inject, Injectable } from "@nestjs/common";
import {
  AngkorGateClient,
  ApiKeysResource,
  AppsResource,
  AuditResource,
  AuthResource,
  CustomersResource,
  EmployeesResource,
  OidcResource,
  RbacResource,
  ScopesResource,
  SystemResource,
  UsersResource,
  WebhooksResource,
  verifyWebhookSignature,
  type AdminResetPasswordInput,
  type AngkorGateClientConfig,
  type AngkorGateSession,
  type AngkorGateUser,
  type AttendanceLogRecord,
  type AttendanceSummaryRecord,
  type CoreAuthResponse,
  type CoreLoginResponse,
  type CreateCustomerContactInput,
  type CreateCustomerInput,
  type CreateEmployeeInput,
  type CreateLeaveRequestInput,
  type CreatePublicHolidayInput,
  type CreateUserInput,
  type CustomerContactRecord,
  type CustomerRecord,
  type CustomerStatus,
  type DepartmentRecord,
  type DownloadedDocumentFile,
  type EmployeeAvailabilityResult,
  type EmployeeDocumentRecord,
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
  type ListCustomersParams,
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
  type RegisterCustomerInput,
  type ReviewLeaveRequestInput,
  type RevokeSessionsResult,
  type SystemHealthResult,
  type TeamRosterResult,
  type UpdateCustomerContactInput,
  type UpdateCustomerInput,
  type UpdateEmployeeInput,
  type UpdateLeavePolicyInput,
  type UpdateProfileInput,
  type UpdateUserInput,
  type UploadEmployeeDocumentInput,
  type UserProfileRecord,
  type UserRecord,
  type VerifyTokenOptions,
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

  get customers(): CustomersResource {
    return this.client.customers;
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

  register(input: RegisterCustomerInput): Promise<CoreAuthResponse> {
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

  // --- CRM Customers Wrappers ---

  async listCustomers(
    params?: ListCustomersParams,
    tokenOrApiKey?: string
  ): Promise<PaginatedDirectoryResult<CustomerRecord>> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.listCustomers(cred, params);
  }

  async getCustomer(
    id: string,
    fields?: string[],
    tokenOrApiKey?: string
  ): Promise<CustomerRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.getCustomer(cred, id, fields);
  }

  async getCustomerByUser(
    userId: string,
    tokenOrApiKey?: string
  ): Promise<CustomerRecord | null> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.getCustomerByUser(cred, userId);
  }

  async createCustomer(
    input: CreateCustomerInput,
    tokenOrApiKey?: string
  ): Promise<CustomerRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.createCustomer(cred, input);
  }

  async updateCustomer(
    id: string,
    input: UpdateCustomerInput,
    tokenOrApiKey?: string
  ): Promise<CustomerRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.updateCustomer(cred, id, input);
  }

  async deleteCustomer(id: string, tokenOrApiKey?: string): Promise<void> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.deleteCustomer(cred, id);
  }

  async setCustomerStatus(
    id: string,
    status: CustomerStatus,
    tokenOrApiKey?: string
  ): Promise<void> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.setCustomerStatus(cred, id, status);
  }

  async linkCustomerUser(
    id: string,
    userId: string | null,
    tokenOrApiKey?: string
  ): Promise<CustomerRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.linkCustomerUser(cred, id, userId);
  }

  async listCustomerContacts(
    customerId: string,
    tokenOrApiKey?: string
  ): Promise<CustomerContactRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.listCustomerContacts(cred, customerId);
  }

  async addCustomerContact(
    customerId: string,
    input: CreateCustomerContactInput,
    tokenOrApiKey?: string
  ): Promise<CustomerContactRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.addCustomerContact(cred, customerId, input);
  }

  async updateCustomerContact(
    customerId: string,
    contactId: string,
    input: UpdateCustomerContactInput,
    tokenOrApiKey?: string
  ): Promise<CustomerContactRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.updateCustomerContact(
      cred,
      customerId,
      contactId,
      input
    );
  }

  async removeCustomerContact(
    customerId: string,
    contactId: string,
    tokenOrApiKey?: string
  ): Promise<void> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.removeCustomerContact(cred, customerId, contactId);
  }

  async getCustomerAttributes(
    customerId: string,
    tokenOrApiKey?: string
  ): Promise<Record<string, unknown>> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.getCustomerAttributes(cred, customerId);
  }

  async setCustomerAttribute(
    customerId: string,
    key: string,
    value: unknown,
    tokenOrApiKey?: string
  ): Promise<Record<string, unknown>> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.setCustomerAttribute(cred, customerId, key, value);
  }

  async deleteCustomerAttribute(
    customerId: string,
    key: string,
    tokenOrApiKey?: string
  ): Promise<void> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.deleteCustomerAttribute(cred, customerId, key);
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
    tokenOrApiKey?: string
  ): Promise<EmployeeRecord | null> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.getEmployeeByUser(cred, userId);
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

  async listDepartments(tokenOrApiKey?: string): Promise<DepartmentRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.listDepartments(cred);
  }

  async listJobTitles(
    tokenOrApiKey?: string,
    category?: string
  ): Promise<JobTitleRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.listJobTitles(cred, category);
  }

  async getTeamRoster(
    params?: { startDate?: string; endDate?: string; departmentCode?: string },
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
    },
    tokenOrApiKey?: string
  ): Promise<AttendanceLogRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.listAttendanceLogs(cred, params);
  }

  async getAttendanceSummary(
    params?: { startDate?: string; endDate?: string; employeeId?: string },
    tokenOrApiKey?: string
  ): Promise<AttendanceSummaryRecord> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.getAttendanceSummary(cred, params);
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

  async listLeaveRequests(
    params?: {
      status?: string;
      employeeId?: string;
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
    tokenOrApiKey?: string
  ): Promise<PublicHolidayRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.listPublicHolidays(cred, year);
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
