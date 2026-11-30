export interface AngkorGateUser {
  id: string;
  sub: string;
  email: string | null;
  name: string | null;
  preferredUsername?: string | null;
  emailVerified?: boolean;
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

export interface CoreAuthResponse {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresIn: number;
  refreshTokenExpiresIn: number;
  user: {
    id: string;
    email: string | null;
    phone: string | null;
    roles: string[];
    mustChangePassword: boolean;
  };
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
   * using Web Crypto before falling back to /oidc/me (opaque tokens still use /oidc/me).
   */
  useJwks?: boolean;
  /**
   * In-memory TTL (ms) for cached JWKS keys. Defaults to 300_000 (5 minutes).
   */
  jwksCacheTtlMs?: number;
}

// --- ERP & HR Directory Types ---

export type CustomerType = "PATIENT" | "GUEST" | "CUSTOMER";
export type CustomerStatus = "ACTIVE" | "INACTIVE" | "ARCHIVED";
export type EmploymentStatus = "ACTIVE" | "ON_LEAVE" | "RESIGNED" | "TERMINATED";
export type EmploymentType = "FULL_TIME" | "PART_TIME" | "CONTRACTOR" | "INTERN";

export interface CustomerRecord {
  id: string;
  customerCode: string;
  userId?: string | null;
  type: CustomerType;
  fullName: string;
  gender?: string | null;
  dateOfBirth: string;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  nationalId?: string | null;
  status: CustomerStatus;
  isMinor?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CustomerContactRecord {
  id: string;
  customerId: string;
  fullName: string;
  relationship?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  isPrimary: boolean;
}

export interface EmployeeRecord {
  id: string;
  userId?: string | null;
  employeeCode: string;
  fullName: string;
  gender?: string | null;
  dateOfBirth?: string | null;
  phone?: string | null;
  address?: string | null;
  hireDate?: string | null;
  employmentStatus: EmploymentStatus;
  employmentType: EmploymentType;
  managerId?: string | null;
  positions?: Array<{
    id: string;
    isPrimary: boolean;
    jobTitle?: { code: string; name: string; category?: string | null };
    department?: { code: string; name: string } | null;
  }>;
  createdAt?: string;
  updatedAt?: string;
}

export interface PaginatedDirectoryResult<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

export interface ListCustomersParams {
  type?: CustomerType;
  status?: CustomerStatus;
  search?: string;
  page?: number;
  limit?: number;
  fields?: string[];
}

export interface ListEmployeesParams {
  status?: EmploymentStatus;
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

export interface CreateCustomerInput {
  type?: CustomerType;
  fullName: string;
  gender?: string;
  dateOfBirth: string;
  phone?: string;
  email?: string;
  address?: string;
  nationalId?: string;
  customerCode?: string;
  userId?: string | null;
}

export type UpdateCustomerInput = Partial<CreateCustomerInput> & {
  status?: CustomerStatus;
};

export interface DepartmentRecord {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  parentId?: string | null;
  isActive: boolean;
}

export interface JobTitleRecord {
  id: string;
  code: string;
  name: string;
  category?: string | null;
  description?: string | null;
  isActive: boolean;
}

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
