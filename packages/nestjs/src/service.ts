import { Inject, Injectable } from "@nestjs/common";
import {
  AngkorGateClient,
  ApiKeysResource,
  AppsResource,
  AuditResource,
  AuthResource,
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
  type CoreAuthResponse,
  type CoreLoginResponse,
  type CreateUserInput,
  type DownloadedDocumentFile,
  type IntrospectionResult,
  type InviteUserInput,
  type InviteUserResult,
  type MessageResult,
  type MfaLoginSuccessResponse,
  type OidcDiscoveryDocument,
  type OidcTokenSet,
  type OpenApiDocument,
  type PaginatedDirectoryResult,
  type QueryUsersParams,
  type RegisterInput,
  type RevokeSessionsResult,
  type SystemHealthResult,
  type TransferUserWorkspaceResult,
  type UpdateProfileInput,
  type UpdateUserInput,
  type UserAssignedAppRecord,
  type UserProfileRecord,
  type UserRecord,
  type VerifyTokenOptions,
} from "@angkorgate/sdk";
import { ANGKORGATE_OPTIONS } from "./constants";

export interface AngkorGateModuleOptions extends AngkorGateClientConfig {
  /**
   * Optional AngkorGate API key (`ag_...`) for server-to-server IAM Open API access (Users, Roles, Permissions).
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
