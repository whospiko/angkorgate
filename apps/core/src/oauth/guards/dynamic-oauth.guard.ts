import crypto from 'node:crypto';
import {
    CanActivate,
    ExecutionContext,
    Injectable,
    NotFoundException,
    Optional,
    UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request, Response } from 'express';
import passport from 'passport';
import { AppSetting } from '../../apps/entities/app-setting.entity';
import { isSupportedProviderCode } from '../oauth-providers.constants';
import { OauthConfigService } from '../services/oauth-config.service';
import { OauthRedirectService } from '../services/oauth-redirect.service';
import { OauthStrategyRegistry } from '../services/oauth-strategy.registry';

export const OAUTH_STATE_COOKIE_NAME = 'ag_oauth_state';
const OAUTH_STATE_COOKIE_MAX_AGE_SECONDS = 600;

export interface OauthStatePayload {
    nonce?: string;
    interaction?: string;
    redirect?: string;
    appCode?: string;
    ticket?: string;
}

type RequestWithApp = Request & {
    appContext?: AppSetting | null;
    user?: unknown;
    authInfo?: unknown;
    oauthState?: OauthStatePayload;
};

function timingSafeStringEqual(a: string, b: string): boolean {
    const bufA = Buffer.from(a, 'utf8');
    const bufB = Buffer.from(b, 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
}

export function extractOauthCookie(cookieHeader: string | undefined, name: string): string | null {
    if (!cookieHeader) return null;
    for (const part of cookieHeader.split(';')) {
        const idx = part.indexOf('=');
        if (idx <= 0) continue;
        const key = part.slice(0, idx).trim();
        if (key === name) {
            const raw = part.slice(idx + 1).trim();
            try {
                return decodeURIComponent(raw) || null;
            } catch {
                return raw || null;
            }
        }
    }
    return null;
}

export function signOauthStatePayload(
    payload: OauthStatePayload,
    secret?: string | null,
): string {
    const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    if (!secret) {
        return encoded;
    }
    const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
    return `${encoded}.${sig}`;
}

export function parseOauthStatePayload(
    rawState: string,
    secret?: string | null,
): OauthStatePayload | null {
    if (!rawState || typeof rawState !== 'string') return null;

    let encoded = rawState;
    const dotIndex = rawState.indexOf('.');
    if (dotIndex > 0) {
        encoded = rawState.slice(0, dotIndex);
        const sig = rawState.slice(dotIndex + 1);
        if (!sig) return null;
        if (secret) {
            const expectedSig = crypto
                .createHmac('sha256', secret)
                .update(encoded)
                .digest('base64url');
            if (!timingSafeStringEqual(sig, expectedSig)) {
                return null;
            }
        }
    } else if (secret) {
        // Unsigned state is rejected when HMAC signing secret is configured
        return null;
    }

    try {
        const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
        if (!parsed || typeof parsed !== 'object') return null;
        const record = parsed as Record<string, unknown>;
        const appCode =
            typeof record.appCode === 'string' && record.appCode
                ? record.appCode
                : typeof record.app === 'string' && record.app
                  ? record.app
                  : undefined;
        return {
            ...(typeof record.nonce === 'string' && record.nonce ? { nonce: record.nonce } : {}),
            ...(typeof record.interaction === 'string' && record.interaction
                ? { interaction: record.interaction }
                : {}),
            ...(typeof record.redirect === 'string' && record.redirect
                ? { redirect: record.redirect }
                : {}),
            ...(appCode ? { appCode } : {}),
            ...(typeof record.ticket === 'string' && record.ticket ? { ticket: record.ticket } : {}),
        };
    } catch {
        return null;
    }
}

/**
 * Generic Passport OAuth broker guard:
 *  1. Validates `:provider` route parameter against supported providers
 *  2. Verifies global kill switch, per-app allowlist, and DB `isActive`
 *  3. Validates `redirect` query parameter against app whitelist (anti-open-redirect)
 *  4. Dynamically registers/hot-reloads the Passport strategy from DB config
 *  5. Enforces CSPRNG nonce + HttpOnly SameSite=Lax cookie (+ HMAC) state CSRF binding
 *  6. Executes `passport.authenticate` for both initiation and callback phases
 */
@Injectable()
export class DynamicOauthGuard implements CanActivate {
    constructor(
        private readonly config: OauthConfigService,
        private readonly redirect: OauthRedirectService,
        private readonly registry: OauthStrategyRegistry,
        @Optional() private readonly configService?: ConfigService,
    ) { }

    private getStateSecret(): string | null {
        const secret =
            this.configService?.get<string>('JWT_ACCESS_SECRET') ??
            process.env.JWT_ACCESS_SECRET;
        return secret?.trim() || null;
    }

    private isSecureCookieRequest(req: Request): boolean {
        const forwardedProto = req.headers['x-forwarded-proto']
            ?.toString()
            .split(',')[0]
            ?.trim()
            .toLowerCase();
        return (
            Boolean(req.secure) ||
            forwardedProto === 'https' ||
            process.env.COOKIE_SECURE === 'true' ||
            process.env.NODE_ENV === 'production'
        );
    }

    private appendSetCookie(res: Response, cookieValue: string): void {
        if (typeof res.append === 'function') {
            res.append('Set-Cookie', cookieValue);
            return;
        }
        const existing = res.getHeader?.('Set-Cookie');
        if (!existing) {
            res.setHeader?.('Set-Cookie', cookieValue);
        } else if (Array.isArray(existing)) {
            res.setHeader?.('Set-Cookie', [...existing, cookieValue]);
        } else {
            res.setHeader?.('Set-Cookie', [String(existing), cookieValue]);
        }
    }

    private setStateCookie(req: Request, res: Response, nonce: string): void {
        const parts = [
            `${OAUTH_STATE_COOKIE_NAME}=${encodeURIComponent(nonce)}`,
            'Path=/auth/oauth',
            'HttpOnly',
            'SameSite=Lax',
            `Max-Age=${OAUTH_STATE_COOKIE_MAX_AGE_SECONDS}`,
        ];
        if (this.isSecureCookieRequest(req)) {
            parts.push('Secure');
        }
        this.appendSetCookie(res, parts.join('; '));
    }

    private clearStateCookie(req: Request, res: Response): void {
        const parts = [
            `${OAUTH_STATE_COOKIE_NAME}=`,
            'Path=/auth/oauth',
            'HttpOnly',
            'SameSite=Lax',
            'Max-Age=0',
        ];
        if (this.isSecureCookieRequest(req)) {
            parts.push('Secure');
        }
        this.appendSetCookie(res, parts.join('; '));
    }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const http = context.switchToHttp();
        const req = http.getRequest<RequestWithApp>();
        const res = http.getResponse<Response>();

        const rawProvider = String(req.params?.provider ?? '').toLowerCase();
        if (!isSupportedProviderCode(rawProvider)) {
            throw new NotFoundException(`OAuth provider '${rawProvider}' is not supported`);
        }

        const appContext = req.appContext ?? null;
        const enabled = await this.config.isProviderEnabled(rawProvider, appContext);
        if (!enabled) {
            throw new NotFoundException(`${rawProvider} login is not enabled`);
        }

        if (typeof req.query?.redirect === 'string' && req.query.redirect.length > 0) {
            this.redirect.resolve(req.query.redirect, appContext);
        }

        const reqPath = req.path || '';
        const isLink = reqPath.includes('/link');
        const isCallback = reqPath.includes('/callback');
        const mode = isLink ? 'link' : 'login';

        if (isCallback) {
            const rawState = typeof req.query?.state === 'string' ? req.query.state : '';
            const cookieNonce = extractOauthCookie(req.headers.cookie, OAUTH_STATE_COOKIE_NAME);
            this.clearStateCookie(req, res);

            const parsed = parseOauthStatePayload(rawState, this.getStateSecret());
            if (!parsed?.nonce || !cookieNonce || !timingSafeStringEqual(parsed.nonce, cookieNonce)) {
                throw new UnauthorizedException('Invalid or missing OAuth state parameter');
            }
            if (isLink && !parsed.ticket) {
                throw new UnauthorizedException('Invalid or missing OAuth link state parameter');
            }
            req.oauthState = parsed;
        }

        const providerConfig = await this.config.getProviderConfig(rawProvider);
        const baseUrl = this.config.getCallbackBaseUrl(req);
        const rawCustomCallback =
            mode === 'login' &&
            typeof providerConfig.extraConfig?.callbackUrl === 'string' &&
            providerConfig.extraConfig.callbackUrl.trim()
                ? providerConfig.extraConfig.callbackUrl.trim()
                : null;
        let customCallbackUrl: string | null = null;
        if (rawCustomCallback) {
            try {
                const parsed = new URL(rawCustomCallback);
                if (parsed.pathname === '/' || parsed.pathname === '') {
                    parsed.pathname = `/auth/oauth/${rawProvider}/callback`;
                }
                customCallbackUrl = parsed.toString();
            } catch {
                customCallbackUrl = rawCustomCallback;
            }
        }
        const callbackUrl =
            customCallbackUrl ??
            (mode === 'link'
                ? `${baseUrl}/auth/oauth/${rawProvider}/link/callback`
                : `${baseUrl}/auth/oauth/${rawProvider}/callback`);

        const strategyKey = this.registry.ensureStrategy(
            rawProvider,
            providerConfig,
            callbackUrl,
            mode,
        );

        const authenticateOptions = this.buildAuthenticateOptions(
            req,
            res,
            callbackUrl,
            isCallback,
            isLink,
        );

        const user = await this.authenticateWithPassport(
            strategyKey,
            authenticateOptions,
            req,
            res,
        );

        if (user !== undefined && user !== null) {
            req.user = user as Express.User;
        }
        return true;
    }

    private buildAuthenticateOptions(
        req: RequestWithApp,
        res: Response,
        callbackUrl: string,
        isCallback: boolean,
        isLink: boolean,
    ): Record<string, unknown> {
        const options: Record<string, unknown> = {
            session: false,
            callbackURL: callbackUrl,
        };

        if (isLink) {
            if (!isCallback) {
                const ticket = typeof req.query?.state === 'string' ? req.query.state.trim() : '';
                if (!ticket) {
                    throw new UnauthorizedException('Missing link state token');
                }
                const nonce = crypto.randomBytes(24).toString('base64url');
                this.setStateCookie(req, res, nonce);
                options.state = signOauthStatePayload({ nonce, ticket }, this.getStateSecret());
            }
            return options;
        }

        if (!isCallback) {
            const nonce = crypto.randomBytes(24).toString('base64url');
            this.setStateCookie(req, res, nonce);

            const statePayload: OauthStatePayload = { nonce };
            if (typeof req.query?.interaction === 'string' && req.query.interaction) {
                statePayload.interaction = req.query.interaction;
            }
            if (typeof req.query?.redirect === 'string' && req.query.redirect) {
                statePayload.redirect = req.query.redirect;
            }
            const rawAppCode =
                typeof req.query?.appCode === 'string' && req.query.appCode
                    ? req.query.appCode
                    : typeof req.query?.app === 'string' && req.query.app
                      ? req.query.app
                      : undefined;
            if (rawAppCode) {
                statePayload.appCode = rawAppCode;
            }

            options.state = signOauthStatePayload(statePayload, this.getStateSecret());
        }

        return options;
    }

    private authenticateWithPassport(
        strategyKey: string,
        options: Record<string, unknown>,
        req: RequestWithApp,
        res: Response,
    ): Promise<unknown> {
        return new Promise((resolve, reject) => {
            let settled = false;
            const finishOnce = (fn: () => void) => {
                if (settled) return;
                settled = true;
                fn();
            };

            const onFinish = () => finishOnce(() => resolve(undefined));
            res.once('finish', onFinish);

            const middleware = passport.authenticate(
                strategyKey,
                options,
                (err: unknown, user: unknown, info: unknown) => {
                    res.removeListener('finish', onFinish);
                    req.authInfo = info as Express.AuthInfo | undefined;
                    if (err) {
                        finishOnce(() => reject(err));
                        return;
                    }
                    if (!user) {
                        const message =
                            info && typeof info === 'object' && 'message' in info
                                ? String((info as { message: unknown }).message)
                                : 'OAuth authentication failed';
                        finishOnce(() => reject(new UnauthorizedException(message)));
                        return;
                    }
                    finishOnce(() => resolve(user));
                },
            );

            middleware(req, res, (nextErr?: unknown) => {
                res.removeListener('finish', onFinish);
                if (nextErr) {
                    finishOnce(() => reject(nextErr));
                    return;
                }
                finishOnce(() => resolve(undefined));
            });

            // Synchronous redirects / widget HTML responses leave headersSent=true immediately
            if (res.headersSent) {
                res.removeListener('finish', onFinish);
                finishOnce(() => resolve(undefined));
            }
        });
    }
}
