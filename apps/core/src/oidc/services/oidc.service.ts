import { Injectable, OnModuleInit, Logger, Optional } from '@nestjs/common';
import { Provider, Configuration, KoaContextWithOIDC, JWK, ClientMetadata, AccountClaims, interactionPolicy, errors } from 'oidc-provider';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { importPKCS8, exportJWK, calculateJwkThumbprint } from 'jose';
import { OidcAdapterService } from '../adapters/oidc.adapter';
import { UsersService } from '../../users/services/users.service';
import { RbacService } from '../../rbac/services/rbac.service';
import { AppsService } from '../../apps/apps.service';
import type { AppRbacMode } from '../../apps/entities/app-setting.entity';
import { OauthProvider } from '../../oauth/entities/oauth-provider.entity';
import { RuntimeConfigService } from '../../system/services/runtime-config.service';
import { CacheService } from '../../cache/cache.service';
import { Tenant } from '../../tenants/entities/tenant.entity';
import { buildCuteAvatarPath, resolveAvatarUrl } from '../../common/utils/cute-avatar.util';

const OIDC_SETTINGS_CODE = '_oidc_settings';

@Injectable()
export class OidcService implements OnModuleInit {
    private readonly logger = new Logger(OidcService.name);
    public oidc: Provider;
    private savedConfiguration: Configuration | null = null;
    private consoleUrlOverride: string | null = null;

    constructor(
        private readonly config: ConfigService,
        private readonly adapterService: OidcAdapterService,
        private readonly usersService: UsersService,
        private readonly rbacService: RbacService,
        private readonly appsService: AppsService,
        @Optional() @InjectDataSource() private readonly dataSource?: DataSource,
        @Optional() private readonly runtimeConfig?: RuntimeConfigService,
        @Optional() private readonly cacheService?: CacheService,
    ) { }

    async onModuleInit() {
        let issuer = this.config.get<string>('OIDC_ISSUER') || 'http://localhost:8080/oidc';

        try {
            const repo = this.dataSource?.getRepository(OauthProvider);
            const row = await repo?.findOne({ where: { code: OIDC_SETTINGS_CODE } });
            if (row?.extraConfig) {
                if (typeof row.extraConfig.issuer === 'string' && row.extraConfig.issuer.trim()) {
                    issuer = row.extraConfig.issuer.trim().replace(/\/+$/, '');
                }
                if (typeof row.extraConfig.consoleUrl === 'string' && row.extraConfig.consoleUrl.trim()) {
                    this.consoleUrlOverride = row.extraConfig.consoleUrl.trim().replace(/\/+$/, '');
                }
            }
        } catch {
            // Ignore when running unit tests without DataSource
        }
        const isProd = process.env.NODE_ENV === 'production';
        const configuredCookieSecret =
            this.config.get<string>('OIDC_COOKIE_SECRET')?.trim() ||
            this.config.get<string>('JWT_ACCESS_SECRET')?.trim();
        if (isProd && (!configuredCookieSecret || configuredCookieSecret.length < 32)) {
            throw new Error(
                'OIDC_COOKIE_SECRET (or JWT_ACCESS_SECRET) must be set to a strong secret (>= 32 characters) in production.',
            );
        }
        const cookieSecret = configuredCookieSecret || 'angkorgate-cookie-secret-min-32-chars';

        const jwkKeys = await this.resolveJwks();

        const staticClients: ClientMetadata[] = [];
        const envClientId = this.config.get<string>('OIDC_CLIENT_ID');
        if (envClientId) {
            const envSecret = this.config.get<string>('OIDC_CLIENT_SECRET');
            const envRedirectUris = (this.config.get<string>('OIDC_CLIENT_REDIRECT_URIS') || '')
                .split(',')
                .map((u) => u.trim())
                .filter(Boolean);
            const redirectUris =
                envRedirectUris.length > 0
                    ? envRedirectUris
                    : isProd
                      ? []
                      : [
                            'http://localhost:5173/callback',
                            'http://localhost:4000/callback',
                            'http://localhost:3000/callback',
                        ];
            if (!isProd || redirectUris.length > 0) {
                staticClients.push({
                    client_id: envClientId,
                    client_name: 'Default Client Application',
                    client_secret: envSecret,
                    redirect_uris: redirectUris,
                    grant_types: ['authorization_code', 'refresh_token', 'client_credentials'],
                    response_types: ['code'],
                    token_endpoint_auth_method: envSecret ? 'client_secret_basic' : 'none',
                });
            }
        }

        const cookieDomain = this.config.get<string>('COOKIE_DOMAIN')?.trim() || undefined;
        const secureCookies =
            this.config.get<string>('COOKIE_SECURE') === 'true' ||
            issuer.toLowerCase().startsWith('https://');
        const cookieDefaults = {
            path: '/',
            sameSite: 'lax' as const,
            ...(secureCookies ? { secure: true } : {}),
            ...(cookieDomain ? { domain: cookieDomain } : {}),
        };

        const configuration: Configuration = {
            adapter: (name: string) => this.adapterService.createAdapter(name),

            jwks: {
                keys: jwkKeys,
            },

            cookies: {
                keys: [cookieSecret],
                short: { ...cookieDefaults },
                long: { ...cookieDefaults },
            },

            clients: staticClients,

            findAccount: async (ctx: KoaContextWithOIDC, id: string, token?: any) => {
                const user = await this.usersService.findById(id);
                if (!user) return undefined;
                const clientId = token?.clientId || ctx?.oidc?.client?.clientId;
                const scopedAppCode =
                    clientId && clientId !== 'angkorgate-console'
                        ? clientId
                        : undefined;
                const roles = scopedAppCode
                    ? await this.rbacService.getUserRoleCodes(id, scopedAppCode)
                    : await this.rbacService.getUserRoleCodes(id);
                const appRoles =
                    scopedAppCode &&
                    typeof this.rbacService.getUserAppRoleCodes === 'function'
                        ? await this.rbacService.getUserAppRoleCodes(id, scopedAppCode)
                        : undefined;
                const permissions = scopedAppCode
                    ? await this.rbacService.getUserPermissions(id, scopedAppCode)
                    : await this.rbacService.getUserPermissions(id);
                const clientApp = clientId ? await this.appsService.findByCode(clientId) : null;
                const rbacMode: AppRbacMode = clientApp?.rbacMode === 'CENTRALIZED' ? 'CENTRALIZED' : 'APP_LOCAL';
                const dataSource = this.dataSource;
                let tenantClaim: { id: string; slug: string; name: string } | null = null;
                const tenantIdToResolve = clientApp?.tenantId ?? user.primaryTenantId ?? null;
                if (tenantIdToResolve && dataSource) {
                    try {
                        const tenantRow = await dataSource
                            .getRepository(Tenant)
                            .findOne({ where: { id: tenantIdToResolve } });
                        if (tenantRow) {
                            tenantClaim = {
                                id: tenantRow.id,
                                slug: tenantRow.slug,
                                name: tenantRow.name,
                            };
                        }
                    } catch {
                        // Ignore when DataSource is mocked
                    }
                }

                return {
                    accountId: id,
                    async claims(use?: string, scope?: string): Promise<AccountClaims> {
                        const scopeList = typeof scope === 'string' ? scope.split(' ').filter(Boolean) : [];
                        const shouldIncludeAll = false;

                        const claimsObj: AccountClaims = {
                            sub: id,
                        };

                        if (shouldIncludeAll || scopeList.includes('email')) {
                            claimsObj.email = user.email;
                            claimsObj.email_verified = user.isEmailVerified;
                        }

                        if (shouldIncludeAll || scopeList.includes('profile')) {
                            claimsObj.name = user.fullName || user.email || id;
                            claimsObj.preferred_username = user.email || id;
                            let oidcOrigin: string | null = null;
                            try {
                                oidcOrigin = new URL(issuer).origin;
                            } catch {
                                oidcOrigin = null;
                            }
                            const pictureUrl = resolveAvatarUrl(
                                user.avatarUrl ?? buildCuteAvatarPath(user.id),
                                oidcOrigin,
                            );
                            if (pictureUrl) {
                                claimsObj.picture = pictureUrl;
                            }
                        }

                        if (shouldIncludeAll || scopeList.includes('phone')) {
                            claimsObj.phone = user.phone;
                            claimsObj.phone_verified = user.isPhoneVerified;
                        }

                        if (shouldIncludeAll || scopeList.includes('roles')) {
                            claimsObj.roles = roles;
                            claimsObj['https://angkorgate.com/roles'] = roles;
                            if (appRoles !== undefined) {
                                claimsObj.app_roles = appRoles;
                                claimsObj['https://angkorgate.com/app_roles'] = appRoles;
                            }
                        }

                        if (
                            shouldIncludeAll ||
                            scopeList.includes('roles') ||
                            scopeList.includes('permissions') ||
                            scopeList.includes('profile') ||
                            scopeList.includes('tenant')
                        ) {
                            claimsObj.rbac_mode = rbacMode;
                            claimsObj['https://angkorgate.com/rbac_mode'] = rbacMode;
                            if (clientId) {
                                claimsObj.app_code = clientId;
                            }
                            if (tenantClaim) {
                                claimsObj.tenant_id = tenantClaim.id;
                                claimsObj.tenant_slug = tenantClaim.slug;
                                claimsObj['https://angkorgate.com/tenant'] = tenantClaim;
                            }
                        }

                        if (
                            shouldIncludeAll ||
                            scopeList.includes('permissions') ||
                            rbacMode === 'CENTRALIZED'
                        ) {
                            claimsObj.permissions = permissions;
                            claimsObj['https://angkorgate.com/permissions'] = permissions;
                        }

                        return claimsObj;
                    },
                };
            },

            claims: {
                openid: ['sub'],
                email: ['email', 'email_verified'],
                phone: ['phone', 'phone_verified'],
                profile: [
                    'name',
                    'preferred_username',
                    'picture',
                    'roles',
                    'app_roles',
                    'https://angkorgate.com/app_roles',
                    'permissions',
                    'https://angkorgate.com/permissions',
                    'rbac_mode',
                    'https://angkorgate.com/rbac_mode',
                    'app_code',
                    'tenant_id',
                    'tenant_slug',
                    'https://angkorgate.com/tenant',
                ],
                roles: [
                    'roles',
                    'https://angkorgate.com/roles',
                    'app_roles',
                    'https://angkorgate.com/app_roles',
                    'rbac_mode',
                    'https://angkorgate.com/rbac_mode',
                    'permissions',
                    'https://angkorgate.com/permissions',
                ],
                permissions: [
                    'permissions',
                    'https://angkorgate.com/permissions',
                    'rbac_mode',
                    'https://angkorgate.com/rbac_mode',
                    'app_code',
                    'tenant_id',
                    'tenant_slug',
                    'https://angkorgate.com/tenant',
                ],
                tenant: [
                    'tenant_id',
                    'tenant_slug',
                    'https://angkorgate.com/tenant',
                    'app_code',
                ],
            },

            scopes: [
                'openid',
                'email',
                'profile',
                'phone',
                'roles',
                'permissions',
                'offline_access',
            ],

            conformIdTokenClaims: false,

            loadExistingGrant: async (ctx: KoaContextWithOIDC) => {
                const accountId = ctx.oidc.session?.accountId || ctx.oidc.account?.accountId;
                const clientId = ctx.oidc.client?.clientId;
                if (accountId && clientId) {
                    const allowed = await this.appsService.canUserAccessApp(clientId, accountId);
                    if (!allowed) {
                        return undefined;
                    }
                }

                const grantId =
                    (ctx.oidc.result && ctx.oidc.result.consent && ctx.oidc.result.consent.grantId) ||
                    ctx.oidc.session?.grantIdFor(ctx.oidc.client!.clientId);

                if (grantId) {
                    return ctx.oidc.provider.Grant.find(grantId);
                }

                // Auto-grant requested scopes for the first-party AngkorGate Console client
                // so silent SSO (prompt=none) succeeds without a consent prompt.
                if (ctx.oidc.client?.clientId === 'angkorgate-console' && ctx.oidc.session?.accountId) {
                    const grant = new ctx.oidc.provider.Grant({
                        clientId: ctx.oidc.client.clientId,
                        accountId: ctx.oidc.session.accountId,
                    });
                    const requestedScope = ctx.oidc.params?.scope
                        ? String(ctx.oidc.params.scope)
                        : 'openid profile email roles';
                    grant.addOIDCScope(requestedScope);
                    await grant.save();
                    return grant;
                }

                return undefined;
            },

            extraClientMetadata: {
                properties: ['secondary_client_secret', 'secondary_secret_expires_at'],
            },

            features: {
                devInteractions: { enabled: false },
                clientCredentials: { enabled: true },
                introspection: { enabled: true },
                revocation: { enabled: true },
                userinfo: { enabled: true },
                backchannelLogout: { enabled: true },
                resourceIndicators: {
                    enabled: true,
                    getResourceServerInfo: async (
                        _ctx: KoaContextWithOIDC,
                        resourceIndicator: string,
                        client: any,
                    ) => {
                        const configuredResources = (
                            this.config.get<string>('OIDC_RESOURCE_INDICATORS') || ''
                        )
                            .split(',')
                            .map((v) => v.trim())
                            .filter(Boolean);
                        if (
                            configuredResources.length > 0 &&
                            !configuredResources.includes(resourceIndicator)
                        ) {
                            throw new errors.InvalidTarget('Invalid resource indicator');
                        }
                        return {
                            scope: client?.scope || 'openid profile email roles permissions',
                            audience: resourceIndicator,
                            accessTokenFormat: 'jwt' as const,
                            accessTokenTTL: 3600,
                        };
                    },
                    ...(process.env.OIDC_JWT_ACCESS_TOKENS === 'true'
                        ? {
                              defaultResource: (
                                  _ctx: KoaContextWithOIDC,
                                  client: any,
                              ) => {
                                  const configuredDefault =
                                      this.config.get<string>('OIDC_DEFAULT_RESOURCE')?.trim();
                                  if (configuredDefault) {
                                      return configuredDefault;
                                  }
                                  const cid = String(client?.clientId || '').trim();
                                  if (!cid) return undefined as unknown as string;
                                  const baseIssuer = issuer.replace(/\/+$/, '');
                                  return `${baseIssuer}/resources/${encodeURIComponent(cid)}`;
                              },
                          }
                        : {}),
                },
                rpInitiatedLogout: {
                    enabled: true,
                    logoutSource: (ctx: KoaContextWithOIDC, form: string) => {
                        ctx.body = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Signing out...</title></head>
<body style="background:#09090b;color:#f4f4f5;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0">
  <p style="font-size:14px;color:#a1a1aa">Signing out of AngkorGate...</p>
  ${form}
  <script>
    const f = document.getElementById('op.logoutForm');
    if (f) {
      const i = document.createElement('input');
      i.type = 'hidden';
      i.name = 'logout';
      i.value = 'yes';
      f.appendChild(i);
      f.submit();
    }
  </script>
</body>
</html>`;
                    },
                },
            },

            formats: {
                customizers: {
                    jwt: async (ctx: KoaContextWithOIDC, token: any, jwt: any) => {
                        if (token.accountId) {
                            const tokenScope = token.scope ? String(token.scope).split(' ').filter(Boolean) : [];
                            const shouldIncludeAll = false;
                            const clientId = token?.clientId || ctx?.oidc?.client?.clientId;
                            const scopedAppCode =
                                clientId && clientId !== 'angkorgate-console'
                                    ? clientId
                                    : undefined;
                            const rbacMode = await this.resolveClientRbacMode(clientId);

                            if (shouldIncludeAll || tokenScope.includes('roles')) {
                                const roles = scopedAppCode
                                    ? await this.rbacService.getUserRoleCodes(token.accountId, scopedAppCode)
                                    : await this.rbacService.getUserRoleCodes(token.accountId);
                                jwt.payload.roles = roles;
                                jwt.payload['https://angkorgate.com/roles'] = roles;
                                if (
                                    scopedAppCode &&
                                    typeof this.rbacService.getUserAppRoleCodes === 'function'
                                ) {
                                    const appRoles = await this.rbacService.getUserAppRoleCodes(
                                        token.accountId,
                                        scopedAppCode,
                                    );
                                    jwt.payload.app_roles = appRoles;
                                    jwt.payload['https://angkorgate.com/app_roles'] = appRoles;
                                }
                            }

                            if (shouldIncludeAll || tokenScope.includes('roles') || tokenScope.includes('permissions')) {
                                jwt.payload.rbac_mode = rbacMode;
                                jwt.payload['https://angkorgate.com/rbac_mode'] = rbacMode;
                            }

                            if (
                                shouldIncludeAll ||
                                tokenScope.includes('permissions') ||
                                rbacMode === 'CENTRALIZED'
                            ) {
                                const permissions = scopedAppCode
                                    ? await this.rbacService.getUserPermissions(token.accountId, scopedAppCode)
                                    : await this.rbacService.getUserPermissions(token.accountId);
                                jwt.payload.permissions = permissions;
                                jwt.payload['https://angkorgate.com/permissions'] = permissions;
                            }
                        }
                    },
                },
            },

            pkce: {
                required: (_ctx: KoaContextWithOIDC, client: any) => {
                    const authMethod =
                        client?.clientAuthMethod ??
                        (typeof client?.metadata === 'function'
                            ? client.metadata()?.token_endpoint_auth_method
                            : client?.token_endpoint_auth_method);
                    return authMethod === 'none' || Boolean(client?.require_pkce);
                },
            },

            issueRefreshToken: (ctx: KoaContextWithOIDC, client: any) => {
                return client.grantTypes.includes('refresh_token');
            },

            ttl: {
                AccessToken: () =>
                    this.getOidcTtl('OIDC_ACCESS_TOKEN_TTL', 3600, 60, 86400),
                RefreshToken: () =>
                    this.getOidcTtl('OIDC_REFRESH_TOKEN_TTL', 15552000, 300, 31536000),
                IdToken: () =>
                    this.getOidcTtl('OIDC_ID_TOKEN_TTL', 3600, 60, 86400),
                ClientCredentials: () =>
                    this.getOidcTtl('OIDC_ACCESS_TOKEN_TTL', 3600, 60, 86400),
            },

            interactions: {
                policy: this.buildInteractionPolicy(),
                url(ctx: KoaContextWithOIDC, interaction: any) {
                    return `/oidc/interaction/${interaction.uid}`;
                },
            },

            routes: {
                authorization: '/auth',
                token: '/token',
                jwks: '/jwks',
                userinfo: '/me',
                end_session: '/session/end',
                introspection: '/introspect',
                revocation: '/revoke',
            },

            clientBasedCORS(_ctx: any, origin: string, client: any) {
                if (!origin) return false;
                let normalizedOrigin: string;
                try {
                    normalizedOrigin = new URL(origin).origin;
                } catch {
                    return false;
                }

                const allowedOrigins = new Set<string>();
                const meta = typeof client?.metadata === 'function' ? client.metadata() : client;
                const candidates: unknown[] = [
                    ...(Array.isArray(client?.redirectUris) ? client.redirectUris : []),
                    ...(Array.isArray(meta?.redirect_uris) ? meta.redirect_uris : []),
                    ...(Array.isArray(client?.postLogoutRedirectUris)
                        ? client.postLogoutRedirectUris
                        : []),
                    ...(Array.isArray(meta?.post_logout_redirect_uris)
                        ? meta.post_logout_redirect_uris
                        : []),
                    ...(Array.isArray(meta?.web_origins) ? meta.web_origins : []),
                    ...(Array.isArray(client?.webOrigins) ? client.webOrigins : []),
                ];
                for (const entry of candidates) {
                    if (typeof entry !== 'string') continue;
                    try {
                        allowedOrigins.add(new URL(entry).origin);
                    } catch {
                        // Ignore malformed origin/URI
                    }
                }
                return allowedOrigins.has(normalizedOrigin);
            },
        };

        this.savedConfiguration = configuration;
        this.oidc = new Provider(issuer, configuration);
        this.oidc.proxy = true;
        this.patchSecondaryClientSecretCheck(this.oidc);

        this.logger.log(`OIDC Provider initialized at ${issuer}`);
        await this.cacheService?.subscribe('oidc-settings:reload', () => this.reloadSettingsFromDb());
    }

    /**
     * Extend oidc-provider Client.compareClientSecret to accept `secondary_client_secret`
     * during active rotation grace windows using constant-time comparison.
     */
    private patchSecondaryClientSecretCheck(provider: Provider): void {
        const clientProto = provider?.Client?.prototype as
            | {
                  compareClientSecret?: (this: any, actual: string) => boolean;
                  _agSecondarySecretPatched?: boolean;
              }
            | undefined;
        if (!clientProto || clientProto._agSecondarySecretPatched || typeof clientProto.compareClientSecret !== 'function') {
            return;
        }
        const origCompare = clientProto.compareClientSecret;
        clientProto.compareClientSecret = function (this: any, actual: string): boolean {
            if (origCompare.call(this, actual)) {
                return true;
            }
            const meta = typeof this.metadata === 'function' ? this.metadata() : this;
            const secondary = meta?.secondary_client_secret;
            const expiresAt = meta?.secondary_secret_expires_at;
            if (typeof secondary !== 'string' || !secondary || typeof actual !== 'string') {
                return false;
            }
            if (!expiresAt) {
                return false;
            }
            const expMs = new Date(expiresAt).getTime();
            if (!Number.isFinite(expMs) || expMs <= Date.now()) {
                return false;
            }
            const a = Buffer.from(secondary, 'utf8');
            const b = Buffer.from(actual, 'utf8');
            return a.length === b.length && crypto.timingSafeEqual(a, b);
        };
        clientProto._agSecondarySecretPatched = true;
    }

    async reloadSettingsFromDb(): Promise<void> {
        try {
            const repo = this.dataSource?.getRepository(OauthProvider);
            const row = await repo?.findOne({ where: { code: OIDC_SETTINGS_CODE } });
            if (!row?.extraConfig) return;
            const nextIssuer =
                typeof row.extraConfig.issuer === 'string' && row.extraConfig.issuer.trim()
                    ? row.extraConfig.issuer.trim().replace(/\/+$/, '')
                    : this.oidc?.issuer;
            const nextConsoleUrl =
                typeof row.extraConfig.consoleUrl === 'string' && row.extraConfig.consoleUrl.trim()
                    ? row.extraConfig.consoleUrl.trim().replace(/\/+$/, '')
                    : null;
            this.consoleUrlOverride = nextConsoleUrl;
            if (nextIssuer && this.savedConfiguration && nextIssuer !== this.oidc.issuer) {
                this.oidc = new Provider(nextIssuer, this.savedConfiguration);
                this.oidc.proxy = true;
                this.patchSecondaryClientSecretCheck(this.oidc);
                this.logger.log(`OIDC Provider reloaded from DB at ${nextIssuer}`);
            }
        } catch (err) {
            this.logger.warn(`Failed to reload OIDC settings from DB: ${(err as Error).message}`);
        }
    }

    private buildInteractionPolicy() {
        const policy = interactionPolicy.base();
        const loginPrompt = policy.get('login');
        if (loginPrompt) {
            loginPrompt.checks.add(
                new interactionPolicy.Check(
                    'app_access_denied',
                    'Your account is not assigned to this application.',
                    'access_denied',
                    async (ctx: KoaContextWithOIDC) => {
                        const accountId = ctx.oidc.session?.accountId;
                        const clientId = ctx.oidc.client?.clientId;
                        if (!accountId || !clientId) {
                            return interactionPolicy.Check.NO_NEED_TO_PROMPT;
                        }
                        const allowed = await this.appsService.canUserAccessApp(clientId, accountId);
                        return allowed
                            ? interactionPolicy.Check.NO_NEED_TO_PROMPT
                            : interactionPolicy.Check.REQUEST_PROMPT;
                    },
                ),
            );
        }

        const selectAccountPrompt = new interactionPolicy.Prompt(
            { name: 'select_account', requestable: true },
            new interactionPolicy.Check(
                'multiple_accounts',
                'Multiple signed-in accounts exist in the browser',
                'account_selection_required',
                (ctx: KoaContextWithOIDC) => {
                    if (ctx.oidc.prompts?.has('none')) {
                        return interactionPolicy.Check.NO_NEED_TO_PROMPT;
                    }
                    if (
                        ctx.oidc.result?.login ||
                        ctx.oidc.result?.select_account ||
                        ctx.oidc.result?.consent
                    ) {
                        return interactionPolicy.Check.NO_NEED_TO_PROMPT;
                    }
                    const rawCount = ctx.cookies?.get?.('angkorgate_account_count');
                    const count = rawCount ? Number.parseInt(rawCount, 10) : 0;
                    if (Number.isFinite(count) && count > 1 && ctx.oidc.session?.accountId) {
                        return interactionPolicy.Check.REQUEST_PROMPT;
                    }
                    return interactionPolicy.Check.NO_NEED_TO_PROMPT;
                },
            ),
        );
        policy.add(selectAccountPrompt, 1);

        return policy;
    }

    buildLoginInteractionResult(
        details: { prompt?: { name?: string }; params?: { prompt?: unknown } } | null | undefined,
        accountId: string,
    ): { login: { accountId: string; remember: boolean }; select_account?: Record<string, never> } {
        const promptList = String(details?.params?.prompt || '')
            .toLowerCase()
            .split(/\s+/)
            .filter(Boolean);
        const includeSelectAccount =
            details?.prompt?.name === 'select_account' ||
            promptList.includes('select_account');

        return {
            ...(includeSelectAccount ? { select_account: {} } : {}),
            login: {
                accountId,
                remember: true,
            },
        };
    }

    async resolveClientRbacMode(clientId?: string): Promise<AppRbacMode> {
        if (!clientId || typeof this.appsService?.findByCode !== 'function') {
            return 'APP_LOCAL';
        }
        try {
            const app = await this.appsService.findByCode(clientId);
            return app?.rbacMode === 'CENTRALIZED' ? 'CENTRALIZED' : 'APP_LOCAL';
        } catch {
            return 'APP_LOCAL';
        }
    }

    async checkUserAccessForInteraction(
        interactionUid: string,
        userId: string,
    ): Promise<{ allowed: boolean; clientId?: string }> {
        try {
            const interaction = await this.oidc?.Interaction?.find(interactionUid);
            const clientId = interaction?.params?.client_id as string | undefined;
            if (!clientId) {
                return { allowed: true };
            }
            const allowed = await this.appsService.canUserAccessApp(clientId, userId);
            return { allowed, clientId };
        } catch {
            return { allowed: true };
        }
    }

    async getPublicInteractionContext(interactionUid: string): Promise<{
        uid: string;
        clientId: string | null;
        promptName: string | null;
        screenHint: string | null;
        app: {
            appCode: string;
            name: string;
            description: string | null;
            homeUrl: string | null;
            passwordLoginEnabled: boolean;
            registrationEnabled: boolean;
            emailVerificationRequired: boolean;
            oauthEnabled: boolean;
            enabledProviders: string[];
            autoAssignOnRegister: boolean;
        } | null;
    } | null> {
        try {
            const interaction = await this.oidc?.Interaction?.find(interactionUid);
            if (!interaction) return null;
            const clientId = (interaction.params?.client_id as string | undefined) || null;
            const promptName = (interaction.prompt?.name as string | undefined) || null;
            const screenHint = (interaction.params?.screen_hint as string | undefined) || null;
            const app = clientId ? await this.appsService.findByCode(clientId) : null;
            return {
                uid: interactionUid,
                clientId,
                promptName,
                screenHint,
                app: app
                    ? {
                          appCode: app.appCode,
                          name: app.name,
                          description: app.description ?? null,
                          homeUrl: app.homeUrl ?? app.rootUrl ?? null,
                          passwordLoginEnabled: app.passwordLoginEnabled,
                          registrationEnabled: app.registrationEnabled,
                          emailVerificationRequired: app.emailVerificationRequired,
                          oauthEnabled: app.oauthEnabled,
                          enabledProviders: app.enabledProviders ?? [],
                          autoAssignOnRegister: app.autoAssignOnRegister ?? true,
                      }
                    : null,
            };
        } catch {
            return null;
        }
    }

    getConsoleUrl(): string {
        if (this.consoleUrlOverride) {
            return this.consoleUrlOverride;
        }
        return (
            this.config.get<string>('CONSOLE_URL') ||
            this.config.get<string>('APP_WEB_URL') ||
            'http://localhost:4000'
        ).replace(/\/+$/, '');
    }

    /**
     * Hosted Sign-In / Sign-Up origin for OIDC interactions (falls back to Console URL).
     */
    getSigninUrl(): string {
        const configured = this.config.get<string>('SIGNIN_URL')?.trim();
        if (configured) {
            return configured.replace(/\/+$/, '');
        }
        return this.getConsoleUrl();
    }

    getOidcTtl(
        key: 'OIDC_ACCESS_TOKEN_TTL' | 'OIDC_REFRESH_TOKEN_TTL' | 'OIDC_ID_TOKEN_TTL',
        fallback: number,
        min: number,
        max: number,
    ): number {
        const fromRuntime = this.runtimeConfig?.getNumber(key, fallback);
        const fromEnv = parseInt(this.config.get<string>(key) ?? '', 10);
        const raw =
            fromRuntime !== undefined && Number.isFinite(fromRuntime)
                ? fromRuntime
                : Number.isFinite(fromEnv)
                  ? fromEnv
                  : fallback;
        return Math.min(max, Math.max(min, Math.floor(raw)));
    }

    getSettings(): { issuer: string; consoleUrl: string } {
        return {
            issuer: this.oidc?.issuer ?? (this.config.get<string>('OIDC_ISSUER') || 'http://localhost:8080/oidc'),
            consoleUrl: this.getConsoleUrl(),
        };
    }

    async updateSettings(patch: {
        issuer?: string;
        consoleUrl?: string;
    }): Promise<{ issuer: string; consoleUrl: string }> {
        const nextIssuer = patch.issuer
            ? patch.issuer.trim().replace(/\/+$/, '')
            : this.oidc.issuer;
        const nextConsoleUrl = patch.consoleUrl
            ? patch.consoleUrl.trim().replace(/\/+$/, '')
            : this.getConsoleUrl();

        try {
            const repo = this.dataSource?.getRepository(OauthProvider);
            if (repo) {
                const existing = await repo.findOne({ where: { code: OIDC_SETTINGS_CODE } });
                const record = existing
                    ? Object.assign(existing, {
                          extraConfig: {
                              ...(existing.extraConfig ?? {}),
                              issuer: nextIssuer,
                              consoleUrl: nextConsoleUrl,
                          },
                      })
                    : repo.create({
                          code: OIDC_SETTINGS_CODE,
                          name: 'OIDC Settings',
                          isActive: false,
                          clientId: null,
                          clientSecret: null,
                          scopes: null,
                          extraConfig: {
                              issuer: nextIssuer,
                              consoleUrl: nextConsoleUrl,
                          },
                      });
                await repo.save(record);
            }
        } catch (err) {
            this.logger.warn(`Failed to persist OIDC settings to DB: ${(err as Error).message}`);
        }

        this.consoleUrlOverride = nextConsoleUrl;
        if (patch.issuer && this.savedConfiguration && nextIssuer !== this.oidc.issuer) {
            this.oidc = new Provider(nextIssuer, this.savedConfiguration);
            this.oidc.proxy = true;
            this.patchSecondaryClientSecretCheck(this.oidc);
            this.logger.log(`OIDC Provider dynamically reinitialized at ${nextIssuer}`);
        }
        void this.cacheService?.publish('oidc-settings:reload');

        return this.getSettings();
    }

    public callback() {
        const cb = this.oidc.callback();
        const issuerUrl = new URL(this.oidc.issuer);
        const issuerPath = issuerUrl.pathname.replace(/\/$/, '');

        return (req: any, res: any) => {
            if (issuerPath && req.url.startsWith(issuerPath)) {
                const originalUrl = req.url;
                const strippedUrl = req.url.slice(issuerPath.length) || '/';
                req.url = strippedUrl;
                if (!req.baseUrl) {
                    req.baseUrl = issuerPath;
                }
                return cb(req, res);
            }
            return cb(req, res);
        };
    }

    private async resolveJwks(): Promise<JWK[]> {
        // 1. Direct JWKS in env
        const envJwks = this.config.get<string>('OIDC_JWKS');
        if (envJwks) {
            try {
                const parsed = JSON.parse(envJwks);
                return parsed.keys ?? [parsed];
            } catch (e) {
                this.logger.warn(`Failed to parse OIDC_JWKS from env: ${(e as Error).message}`);
            }
        }

        // 2. Private key from env
        const envPrivateKey = this.config.get<string>('OIDC_PRIVATE_KEY');
        const configuredKid = this.config.get<string>('OIDC_KEY_ID')?.trim();
        if (envPrivateKey) {
            const privateKey = await importPKCS8(envPrivateKey.replace(/\\n/g, '\n'), 'RS256', { extractable: true });
            const jwk = await exportJWK(privateKey);
            const kid =
                configuredKid === 'thumbprint'
                    ? await calculateJwkThumbprint(jwk)
                    : configuredKid || 'angkorgate-key-1';
            return [{ ...jwk, use: 'sig', alg: 'RS256', kid } as JWK];
        }

        // 3. Private key from disk (single-node/dev fallback — warn in prod, fail fast if required)
        if (process.env.OIDC_REQUIRE_EXPLICIT_KEYS === 'true') {
            throw new Error(
                'OIDC_REQUIRE_EXPLICIT_KEYS=true requires OIDC_JWKS or OIDC_PRIVATE_KEY to be configured for multi-pod deployments.',
            );
        }
        if (process.env.NODE_ENV === 'production') {
            this.logger.warn(
                'OIDC_JWKS / OIDC_PRIVATE_KEY not set in production; using local disk oidc-keys/private.pem (NOT safe for multi-pod replicas unless shared/mounted). Set OIDC_REQUIRE_EXPLICIT_KEYS=true to fail fast.',
            );
        }
        const keyDir = path.join(process.cwd(), 'oidc-keys');
        const keyPath = path.join(keyDir, 'private.pem');

        if (!fs.existsSync(keyPath)) {
            this.logger.log('No OIDC private key found. Generating new 2048-bit RSA key pair...');
            if (!fs.existsSync(keyDir)) {
                fs.mkdirSync(keyDir, { recursive: true });
            }

            const { privateKey } = crypto.generateKeyPairSync('rsa', {
                modulusLength: 2048,
                publicKeyEncoding: { type: 'spki', format: 'pem' },
                privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
            });

            fs.writeFileSync(keyPath, privateKey, { mode: 0o600 });
            this.logger.log(`Saved new RSA private key to ${keyPath}`);
        }

        const privateKeyPem = fs.readFileSync(keyPath, 'utf8');
        const privateKey = await importPKCS8(privateKeyPem, 'RS256', { extractable: true });
        const jwk = await exportJWK(privateKey);
        const kid =
            configuredKid === 'thumbprint'
                ? await calculateJwkThumbprint(jwk)
                : configuredKid || 'angkorgate-key-1';

        return [
            {
                ...jwk,
                use: 'sig',
                alg: 'RS256',
                kid,
            } as JWK,
        ];
    }
}
