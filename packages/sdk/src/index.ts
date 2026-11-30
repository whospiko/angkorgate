export { AngkorGateClient, AngkorGateError } from "./client";

export {
  buildAuthorizationUrl,
  buildEndSessionUrl,
  createPkceChallenge,
  decodeJwtPayload,
  exchangeAuthorizationCode,
  isJwtUnexpired,
  randomBase64Url,
  refreshAccessToken,
} from "./oidc";

export {
  hasAnyPermission,
  hasAnyRole,
  hasPermission,
  hasRole,
  normalizeStringArray,
} from "./rbac";

export { verifyWebhookSignature } from "./webhooks";

export type {
  AngkorGateClientConfig,
  AngkorGateSession,
  AngkorGateUser,
  AttendanceLogRecord,
  AttendanceSummaryRecord,
  CoreAuthResponse,
  CreateCustomerInput,
  CustomerContactRecord,
  CustomerRecord,
  CustomerStatus,
  CustomerType,
  DepartmentRecord,
  EmployeeAvailabilityResult,
  EmployeeRecord,
  EmploymentStatus,
  EmploymentType,
  IntrospectionResult,
  JobTitleRecord,
  ListCustomersParams,
  ListEmployeesParams,
  OidcDiscoveryDocument,
  OidcTokenSet,
  OidcTransaction,
  OpenApiDocument,
  PaginatedDirectoryResult,
  RevokeSessionsResult,
  TeamRosterResult,
  UpdateCustomerInput,
} from "./types";
