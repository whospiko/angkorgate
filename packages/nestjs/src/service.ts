import { Inject, Injectable } from "@nestjs/common";
import {
  AngkorGateClient,
  verifyWebhookSignature,
  type AngkorGateClientConfig,
  type AngkorGateUser,
  type AttendanceLogRecord,
  type AttendanceSummaryRecord,
  type CreateCustomerInput,
  type CustomerContactRecord,
  type CustomerRecord,
  type DepartmentRecord,
  type EmployeeAvailabilityResult,
  type EmployeeRecord,
  type JobTitleRecord,
  type ListCustomersParams,
  type ListEmployeesParams,
  type OpenApiDocument,
  type PaginatedDirectoryResult,
  type TeamRosterResult,
  type UpdateCustomerInput,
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
   * Registers `AngkorGateModule` globally across all NestJS modules.
   */
  isGlobal?: boolean;
}

@Injectable()
export class AngkorGateService {
  readonly client: AngkorGateClient;
  private cachedM2mToken: { token: string; expiresAt: number } | null = null;

  constructor(
    @Inject(ANGKORGATE_OPTIONS)
    private readonly options: AngkorGateModuleOptions
  ) {
    this.client = new AngkorGateClient(options);
  }

  async verifyToken(token: string): Promise<AngkorGateUser | null> {
    return this.client.verifyToken(token);
  }

  /**
   * Resolves a server-to-server credential: uses configured `apiKey` if provided,
   * otherwise fetches & caches an M2M `client_credentials` token.
   */
  async resolveServiceCredential(overrideToken?: string): Promise<string> {
    if (overrideToken) return overrideToken;
    if (this.options.apiKey) return this.options.apiKey;

    const now = Date.now();
    if (this.cachedM2mToken && this.cachedM2mToken.expiresAt > now + 10_000) {
      return this.cachedM2mToken.token;
    }

    const tokenSet = await this.client.getClientCredentialsToken();
    const ttlMs = (tokenSet.expires_in ?? 300) * 1000;
    this.cachedM2mToken = {
      token: tokenSet.access_token,
      expiresAt: now + ttlMs,
    };
    return tokenSet.access_token;
  }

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

  async listCustomerContacts(
    customerId: string,
    tokenOrApiKey?: string
  ): Promise<CustomerContactRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.listCustomerContacts(cred, customerId);
  }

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

  async listJobTitles(tokenOrApiKey?: string): Promise<JobTitleRecord[]> {
    const cred = await this.resolveServiceCredential(tokenOrApiKey);
    return this.client.listJobTitles(cred);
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
