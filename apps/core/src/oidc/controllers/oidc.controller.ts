import {
    Controller,
    Get,
    Post,
    All,
    Req,
    Res,
    Body,
    Param,
    Logger,
    HttpStatus,
    HttpCode,
    UseGuards,
} from '@nestjs/common';
import {
    ApiOperation,
    ApiParam,
    ApiResponse,
    ApiTags,
} from '@nestjs/swagger';
import { type Request, type Response } from 'express';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { OidcService } from '../services/oidc.service';
import { AuthService } from '../../auth/services/auth.service';
import { UsersService } from '../../users/services/users.service';
import { MfaService } from '../../auth/services/mfa.service';
import { AppsService } from '../../apps/apps.service';
import { SkipTransform } from '../../common/decorators/skip-transform.decorator';
import { OidcLoginDto } from '../dto/oidc-login.dto';
import { RegisterCustomerDto } from '../../auth/dto/register-customer.dto';
import { extractClientContext } from '../../auth/utils/client-context.util';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../../auth/decorators/current-user.decorator';

@ApiTags('OIDC')
@SkipTransform()
@Controller('oidc')
export class OidcController {
    private readonly logger = new Logger(OidcController.name);

    constructor(
        private readonly oidcService: OidcService,
        private readonly authService: AuthService,
        private readonly usersService: UsersService,
        private readonly mfaService: MfaService,
        private readonly appsService: AppsService,
        private readonly config: ConfigService,
    ) { }

    private async checkAppAccess(
        clientId: string | undefined,
        userId: string | undefined,
    ): Promise<boolean> {
        if (!clientId || !userId) return true;
        return this.appsService.canUserAccessApp(clientId, userId);
    }

    /** Standard OIDC Discovery & Keys */
    @Get('.well-known/openid-configuration')
    @ApiOperation({ summary: 'OpenID Connect Discovery Configuration Document' })
    @ApiResponse({ status: 200, description: 'OIDC Provider metadata' })
    async discovery(@Req() req: Request, @Res() res: Response) {
        return this.oidcService.callback()(req, res);
    }

    @Get('jwks')
    @ApiOperation({ summary: 'OpenID Connect JSON Web Key Set (JWKS)' })
    @ApiResponse({ status: 200, description: 'Public keys for verifying tokens' })
    async jwks(@Req() req: Request, @Res() res: Response) {
        return this.oidcService.callback()(req, res);
    }

    /** Authorization Endpoints */
    @All('auth')
    @ApiOperation({ summary: 'OpenID Connect Authorization Endpoint' })
    @ApiResponse({ status: 302, description: 'Redirect to login/consent or client redirect_uri' })
    async authorize(@Req() req: Request, @Res() res: Response) {
        return this.oidcService.callback()(req, res);
    }

    @All('auth/:uid')
    @ApiOperation({ summary: 'OpenID Connect Resume Authorization Endpoint' })
    @ApiParam({ name: 'uid', description: 'Interaction session UID' })
    @ApiResponse({ status: 302, description: 'Resume authorization flow' })
    async authorizeResume(@Req() req: Request, @Res() res: Response) {
        return this.oidcService.callback()(req, res);
    }

    /** Token & UserInfo Endpoints */
    @Post('token')
    @ApiOperation({ summary: 'OpenID Connect Token Endpoint' })
    @ApiResponse({ status: 200, description: 'OIDC tokens issued (access_token, id_token, refresh_token)' })
    @ApiResponse({ status: 400, description: 'Invalid grant or client credentials' })
    async token(@Req() req: Request, @Res() res: Response) {
        return this.oidcService.callback()(req, res);
    }

    @All('me')
    @ApiOperation({ summary: 'OpenID Connect UserInfo Endpoint' })
    @ApiResponse({ status: 200, description: 'Claims of the authenticated user' })
    @ApiResponse({ status: 401, description: 'Invalid or missing Bearer access token' })
    async userinfo(@Req() req: Request, @Res() res: Response) {
        return this.oidcService.callback()(req, res);
    }

    @Get('clients/:code/rbac-mode')
    @ApiOperation({ summary: 'Get active RBAC permission mode configured for a registered client app' })
    @ApiParam({ name: 'code', description: 'Application / OIDC client code' })
    @ApiResponse({ status: 200, description: 'Returns { appCode, rbacMode }' })
    async getClientRbacMode(@Param('code') code: string) {
        const app = await this.appsService.findByCodeOrFail(code);
        return {
            appCode: app.appCode,
            rbacMode: app.rbacMode ?? 'APP_LOCAL',
        };
    }

    /** Session & Token Management */
    @All('session/end')
    @ApiOperation({ summary: 'OpenID Connect End Session / Logout Endpoint' })
    @ApiResponse({ status: 200, description: 'Session ended' })
    @ApiResponse({ status: 302, description: 'Redirect to post_logout_redirect_uri' })
    async endSession(@Req() req: Request, @Res() res: Response) {
        return this.oidcService.callback()(req, res);
    }

    @All('session/end/confirm')
    @ApiOperation({ summary: 'OpenID Connect End Session Confirmation Endpoint' })
    @ApiResponse({ status: 302, description: 'Redirect to post_logout_redirect_uri' })
    async endSessionConfirm(@Req() req: Request, @Res() res: Response) {
        return this.oidcService.callback()(req, res);
    }

    @Get('session/clear')
    @ApiOperation({ summary: 'Clear browser OIDC session cookie and redirect to Sign-In' })
    @ApiResponse({ status: 302, description: 'OIDC session cleared and redirected to /login' })
    async clearBrowserSession(@Req() req: Request, @Res() res: Response) {
        const cookieDomain = this.config.get<string>('COOKIE_DOMAIN')?.trim() || undefined;
        const clearOpts = {
            path: '/',
            ...(cookieDomain ? { domain: cookieDomain } : {}),
        };
        const rawSessionId = (req as Request & { cookies?: Record<string, string> }).cookies?._session;
        if (rawSessionId) {
            try {
                const session = await this.oidcService.oidc.Session?.find?.(rawSessionId);
                await session?.destroy?.();
            } catch {
                // Ignore expired or already destroyed OIDC session
            }
        }
        res.clearCookie?.('_session', clearOpts);
        res.clearCookie?.('_session.sig', clearOpts);
        const signinUrl =
            this.oidcService.getSigninUrl?.() ||
            this.oidcService.getConsoleUrl?.() ||
            this.config.get<string>('SIGNIN_URL')?.trim() ||
            this.config.get<string>('CONSOLE_URL')?.trim() ||
            'http://localhost:4000';
        return res.redirect(`${signinUrl.replace(/\/+$/, '')}/login`);
    }

    @Post(['introspect', 'token/introspection'])
    @ApiOperation({ summary: 'OAuth 2.0 Token Introspection Endpoint (RFC 7662)' })
    @ApiResponse({ status: 200, description: 'Active status and metadata of token' })
    async introspect(@Req() req: Request, @Res() res: Response) {
        return this.oidcService.callback()(req, res);
    }

    @Post(['revoke', 'token/revocation'])
    @ApiOperation({ summary: 'OAuth 2.0 Token Revocation Endpoint (RFC 7009)' })
    @ApiResponse({ status: 200, description: 'Token revoked' })
    async revoke(@Req() req: Request, @Res() res: Response) {
        return this.oidcService.callback()(req, res);
    }

    @Post('sso-session')
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Exchange a valid OIDC access token for Core session tokens' })
    @ApiResponse({ status: 200, description: 'Core session tokens issued' })
    @ApiResponse({ status: 401, description: 'Invalid or expired OIDC access token' })
    async ssoSession(
        @Body() body: { accessToken?: string },
        @Req() req: Request,
        @Res() res: Response,
    ) {
        const rawToken = body?.accessToken?.trim();
        if (!rawToken) {
            return res.status(HttpStatus.BAD_REQUEST).json({ message: 'accessToken is required' });
        }

        const oidcToken = await this.oidcService.oidc.AccessToken.find(rawToken);
        if (!oidcToken || oidcToken.isExpired || !oidcToken.accountId) {
            return res.status(HttpStatus.UNAUTHORIZED).json({ message: 'Invalid or expired OIDC access token' });
        }

        const consoleClientId =
            this.config.get<string>('OIDC_CONSOLE_CLIENT_ID')?.trim() ||
            process.env.OIDC_CONSOLE_CLIENT_ID?.trim() ||
            'angkorgate-console';
        if (!oidcToken.clientId || oidcToken.clientId !== consoleClientId) {
            return res.status(HttpStatus.FORBIDDEN).json({
                error: 'CLIENT_NOT_ALLOWED',
                message: 'SSO session exchange is only permitted for the first-party Console client.',
            });
        }

        const user = await this.usersService.findById(oidcToken.accountId);
        if (!user || !user.isActive) {
            return res.status(HttpStatus.UNAUTHORIZED).json({ message: 'User account not found or inactive' });
        }

        if (!(await this.checkAppAccess(oidcToken.clientId, user.id))) {
            return res.status(HttpStatus.FORBIDDEN).json({
                error: 'APP_ACCESS_DENIED',
                message: 'Your account is not assigned to this application.',
            });
        }

        const tokens = await this.authService.issueTokensForUser(
            user.id,
            user.email ?? null,
            user.phone ?? null,
            extractClientContext(req),
        );
        return res.status(HttpStatus.OK).json(tokens);
    }

    /** Interaction Endpoints */
    @Get('interaction/:uid')
    @ApiOperation({ summary: 'Retrieve details for pending OIDC login or consent interaction' })
    @ApiParam({ name: 'uid', description: 'Interaction session UID' })
    @ApiResponse({ status: 200, description: 'Interaction details' })
    @ApiResponse({ status: 302, description: 'Redirect to login page' })
    async interaction(@Param('uid') uid: string, @Req() req: Request, @Res() res: Response) {
        let details: any;
        try {
            details = await this.oidcService.oidc.interactionDetails(req, res);
        } catch (err) {
            this.logger.error(`Interaction lookup failed for ${uid}`, err);
            return res.status(HttpStatus.BAD_REQUEST).json({ error: 'Interaction expired or invalid' });
        }

        const promptName = details.prompt?.name;

        // Auto-grant consent if prompt is consent
        if (promptName === 'consent') {
            const clientId = details.params?.client_id as string | undefined;
            const accountId = details.session?.accountId as string | undefined;
            if (!(await this.checkAppAccess(clientId, accountId))) {
                if (req.accepts('json') && !req.accepts('html')) {
                    return res.status(HttpStatus.FORBIDDEN).json({
                        error: 'APP_ACCESS_DENIED',
                        message: 'Your account is not assigned to this application.',
                    });
                }
                return await this.oidcService.oidc.interactionFinished(
                    req,
                    res,
                    {
                        error: 'access_denied',
                        error_description: 'Your account is not assigned to this application.',
                    },
                    { mergeWithLastSubmission: false },
                );
            }

            try {
                let grant: any;
                if (details.grantId) {
                    grant = await this.oidcService.oidc.Grant.find(details.grantId);
                } else {
                    grant = new this.oidcService.oidc.Grant({
                        accountId: details.session?.accountId,
                        clientId: details.params?.client_id as string,
                    });
                }

                if (details.prompt.details?.missingOIDCScope) {
                    grant.addOIDCScope((details.prompt.details.missingOIDCScope as string[]).join(' '));
                }
                if (details.prompt.details?.missingOIDCClaims) {
                    grant.addOIDCClaims(details.prompt.details.missingOIDCClaims as string[]);
                }
                if (details.prompt.details?.missingResourceScopes) {
                    for (const [indicator, scopes] of Object.entries(details.prompt.details.missingResourceScopes)) {
                        grant.addResourceScope(indicator, (scopes as string[]).join(' '));
                    }
                }

                const grantId = await grant.save();
                const result = { consent: { grantId } };
                return await this.oidcService.oidc.interactionFinished(req, res, result, {
                    mergeWithLastSubmission: true,
                });
            } catch (err) {
                this.logger.error('Consent interaction failed', err);
                return res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ error: 'Consent resolution failed' });
            }
        }

        // Login & Account Selection prompts
        if (promptName === 'login' || promptName === 'select_account') {
            const signinUrl =
                this.oidcService.getSigninUrl?.() ||
                this.config.get<string>('SIGNIN_URL')?.trim() ||
                this.oidcService.getConsoleUrl?.() ||
                this.config.get<string>('CONSOLE_URL') ||
                this.config.get<string>('APP_WEB_URL') ||
                'http://localhost:4000';
            const normalizedSigninUrl = signinUrl.replace(/\/+$/, '');

            // Support JSON clients requesting interaction details
            if (req.accepts('json') && !req.accepts('html')) {
                return res.json({
                    uid: details.uid,
                    prompt: details.prompt,
                    params: details.params,
                });
            }

            if (promptName === 'select_account') {
                return res.redirect(
                    `${normalizedSigninUrl}/login?interaction=${encodeURIComponent(details.uid)}&prompt=select_account`,
                );
            }

            const reasons = Array.isArray(details.prompt?.reasons) ? details.prompt.reasons : [];
            if (reasons.includes('app_access_denied')) {
                return res.redirect(
                    `${normalizedSigninUrl}/login?interaction=${encodeURIComponent(details.uid)}&error=access_denied&error_description=${encodeURIComponent('Your account is not assigned to this application.')}`,
                );
            }

            const screenHint = String(details.params?.screen_hint || '').toLowerCase();
            const promptParam = String(details.params?.prompt || '').toLowerCase();
            if (screenHint === 'signup' || promptParam === 'create') {
                return res.redirect(`${normalizedSigninUrl}/register?interaction=${encodeURIComponent(details.uid)}`);
            }

            return res.redirect(`${normalizedSigninUrl}/login?interaction=${details.uid}`);
        }

        return res.status(HttpStatus.BAD_REQUEST).json({
            error: `Unsupported interaction prompt: ${promptName}`,
        });
    }

    @Get('interaction/:uid/public')
    @ApiOperation({ summary: 'Retrieve public application metadata for an OIDC interaction UID (safe for Hosted Login/Register UI)' })
    @ApiParam({ name: 'uid', description: 'Interaction session UID' })
    @ApiResponse({ status: 200, description: 'Public interaction context returned' })
    @ApiResponse({ status: 404, description: 'Interaction expired or not found' })
    async publicInteractionContext(@Param('uid') uid: string, @Res() res: Response) {
        const context = await this.oidcService.getPublicInteractionContext?.(uid);
        if (!context) {
            return res.status(HttpStatus.NOT_FOUND).json({ error: 'Interaction expired or invalid' });
        }
        return res.status(HttpStatus.OK).json(context);
    }

    @Post('interaction/:uid/register')
    @HttpCode(HttpStatus.CREATED)
    @ApiOperation({ summary: 'Self-register a new account within an OIDC interaction for the target application' })
    @ApiParam({ name: 'uid', description: 'Interaction session UID' })
    @ApiResponse({ status: 201, description: 'User registered (and auto-authenticated back to application if email verification is disabled)' })
    @ApiResponse({ status: 400, description: 'Validation error or expired interaction' })
    @ApiResponse({ status: 403, description: 'Self-registration disabled for this application' })
    @ApiResponse({ status: 409, description: 'Email or phone already registered' })
    async registerForInteraction(
        @Param('uid') uid: string,
        @Body() body: RegisterCustomerDto,
        @Req() req: Request,
        @Res() res: Response,
    ) {
        let details: any;
        try {
            details = await this.oidcService.oidc.interactionDetails(req, res);
        } catch (err) {
            this.logger.error(`Register interaction verification failed for ${uid}`, err);
            return res.status(HttpStatus.BAD_REQUEST).json({ error: 'Interaction expired or invalid' });
        }

        const clientId = (details?.params?.client_id as string | undefined) || undefined;
        const result = await this.authService.registerCustomer(
            {
                ...body,
                appCode: clientId,
            },
            extractClientContext(req),
        );

        if (result.verificationRequired) {
            return res.status(HttpStatus.CREATED).json({
                success: true,
                verificationRequired: true,
                userId: result.userId,
                message: result.message,
                appCode: result.appCode,
                assignedRoles: result.assignedRoles,
            });
        }

        const interactionResult =
            typeof this.oidcService.buildLoginInteractionResult === 'function'
                ? this.oidcService.buildLoginInteractionResult(details, result.userId)
                : { login: { accountId: result.userId, remember: true } };

        if (req.accepts('json') && !req.accepts('html')) {
            const redirectTo = await this.oidcService.oidc.interactionResult(req, res, interactionResult, {
                mergeWithLastSubmission: false,
            });
            return res.status(HttpStatus.CREATED).json({
                success: true,
                verificationRequired: false,
                userId: result.userId,
                message: result.message,
                appCode: result.appCode,
                assignedRoles: result.assignedRoles,
                redirectTo,
            });
        }

        await this.oidcService.oidc.interactionFinished(req, res, interactionResult, {
            mergeWithLastSubmission: false,
        });
    }

    @Post('interaction/:uid/login')
    @Throttle({ default: { limit: 5, ttl: 60_000 } })
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Submit user credentials to satisfy OIDC login prompt' })
    @ApiParam({ name: 'uid', description: 'Interaction session UID' })
    @ApiResponse({ status: 200, description: 'Interaction finished, returns redirect target' })
    @ApiResponse({ status: 400, description: 'Missing credentials or MFA required' })
    @ApiResponse({ status: 401, description: 'Invalid credentials or MFA code' })
    @ApiResponse({ status: 403, description: 'Account locked or disabled' })
    async login(
        @Param('uid') uid: string,
        @Body() body: OidcLoginDto,
        @Req() req: Request,
        @Res() res: Response,
    ) {
        let details: any;
        try {
            details = await this.oidcService.oidc.interactionDetails(req, res);
        } catch (err) {
            this.logger.error(`Login interaction verification failed for ${uid}`, err);
            return res.status(HttpStatus.BAD_REQUEST).json({ error: 'Interaction expired or invalid' });
        }

        const rawIdentifier = body.email || body.username;
        const identifier = rawIdentifier?.trim().toLowerCase();
        if (!identifier || !body.password) {
            return res.status(HttpStatus.BAD_REQUEST).json({ error: 'Email and password are required' });
        }

        const clientCtx = extractClientContext(req);
        const user = await this.usersService.findAuthRecordByEmail(identifier);
        if (!user) {
            await this.authService.recordLoginAttempt(identifier, false, null, 'Account not found', clientCtx);
            return res.status(HttpStatus.UNAUTHORIZED).json({ error: 'Invalid credentials' });
        }

        if (!user.isActive) {
            await this.authService.recordLoginAttempt(identifier, false, user.id, 'Account disabled', clientCtx);
            return res.status(HttpStatus.FORBIDDEN).json({ error: 'Account disabled' });
        }

        if (user.lockedUntil && user.lockedUntil > new Date()) {
            await this.authService.recordLoginAttempt(
                identifier,
                false,
                user.id,
                `Account locked until ${user.lockedUntil.toISOString()}`,
                clientCtx,
            );
            return res.status(HttpStatus.FORBIDDEN).json({
                error: `Account locked until ${user.lockedUntil.toISOString()}`,
            });
        }

        const isPasswordValid = await this.authService.verifyPassword(body.password, user.passwordHash);
        if (!isPasswordValid) {
            await this.authService.recordFailedLoginAttempt(user, identifier, 'OIDC invalid password', clientCtx);
            return res.status(HttpStatus.UNAUTHORIZED).json({ error: 'Invalid credentials' });
        }

        const mfaEnabled = await this.mfaService.isEnabled(user.id);
        if (mfaEnabled) {
            if (!body.mfaCode) {
                return res.status(HttpStatus.BAD_REQUEST).json({
                    error: 'MFA_REQUIRED',
                    message: 'MFA code is required',
                });
            }
            const mfaResult = await this.mfaService.verifyCodeOrBackup(user.id, body.mfaCode);
            if (!mfaResult.valid) {
                await this.authService.recordFailedLoginAttempt(user, identifier, 'OIDC invalid MFA code', clientCtx);
                return res.status(HttpStatus.UNAUTHORIZED).json({
                    error: 'INVALID_MFA_CODE',
                    message: 'Invalid MFA code',
                });
            }
        }

        if (!(await this.checkAppAccess(details?.params?.client_id as string | undefined, user.id))) {
            await this.authService.recordLoginAttempt(identifier, false, user.id, 'APP_ACCESS_DENIED', clientCtx);
            return res.status(HttpStatus.FORBIDDEN).json({
                error: 'APP_ACCESS_DENIED',
                message: 'Your account is not assigned to this application.',
            });
        }

        if (typeof this.usersService.setLastLogin === 'function') {
            await this.usersService.setLastLogin(user.id);
        }
        await this.authService.recordLoginAttempt(identifier, true, user.id, undefined, clientCtx);

        const result =
            typeof this.oidcService.buildLoginInteractionResult === 'function'
                ? this.oidcService.buildLoginInteractionResult(details, user.id)
                : {
                      login: {
                          accountId: user.id,
                          remember: true,
                      },
                  };

        if (req.accepts('json') && !req.accepts('html')) {
            const redirectTo = await this.oidcService.oidc.interactionResult(req, res, result, {
                mergeWithLastSubmission: false,
            });
            return res.json({ success: true, redirectTo });
        }

        await this.oidcService.oidc.interactionFinished(req, res, result, {
            mergeWithLastSubmission: false,
        });
    }

    @Post('interaction/:uid/token-login')
    @UseGuards(JwtAuthGuard)
    @HttpCode(HttpStatus.OK)
    @ApiOperation({ summary: 'Complete an OIDC login interaction using a verified Core JWT (Passkey / Magic Link / OTP)' })
    @ApiParam({ name: 'uid', description: 'Interaction session UID' })
    @ApiResponse({ status: 200, description: 'Interaction finished, returns redirect target' })
    @ApiResponse({ status: 400, description: 'Interaction expired or invalid' })
    @ApiResponse({ status: 401, description: 'Unauthorized' })
    async tokenLogin(
        @Param('uid') uid: string,
        @CurrentUser('id') userId: string,
        @Req() req: Request,
        @Res() res: Response,
    ) {
        let details: any;
        try {
            details = await this.oidcService.oidc.interactionDetails(req, res);
        } catch (err) {
            this.logger.error(`Token login interaction verification failed for ${uid}`, err);
            return res.status(HttpStatus.BAD_REQUEST).json({ error: 'Interaction expired or invalid' });
        }

        if (!(await this.checkAppAccess(details?.params?.client_id as string | undefined, userId))) {
            return res.status(HttpStatus.FORBIDDEN).json({
                error: 'APP_ACCESS_DENIED',
                message: 'Your account is not assigned to this application.',
            });
        }

        const interactionResult =
            typeof this.oidcService.buildLoginInteractionResult === 'function'
                ? this.oidcService.buildLoginInteractionResult(details, userId)
                : {
                      login: {
                          accountId: userId,
                          remember: true,
                      },
                  };

        const redirectTo = await this.oidcService.oidc.interactionResult(
            req,
            res,
            interactionResult,
            { mergeWithLastSubmission: false },
        );

        return res.json({ success: true, redirectTo });
    }

    @Post('interaction/:uid/confirm')
    @ApiOperation({ summary: 'Confirm consent for requested OIDC scopes and claims' })
    @ApiParam({ name: 'uid', description: 'Interaction session UID' })
    @ApiResponse({ status: 200, description: 'Consent granted and interaction finalized' })
    async confirm(
        @Param('uid') uid: string,
        @Req() req: Request,
        @Res() res: Response,
    ) {
        let details: any;
        try {
            details = await this.oidcService.oidc.interactionDetails(req, res);
        } catch (err) {
            this.logger.error(`Confirm interaction verification failed for ${uid}`, err);
            return res.status(HttpStatus.BAD_REQUEST).json({ error: 'Interaction expired or invalid' });
        }

        const clientId = details.params?.client_id as string | undefined;
        const accountId = details.session?.accountId as string | undefined;
        if (!(await this.checkAppAccess(clientId, accountId))) {
            if (req.accepts('json') && !req.accepts('html')) {
                return res.status(HttpStatus.FORBIDDEN).json({
                    error: 'APP_ACCESS_DENIED',
                    message: 'Your account is not assigned to this application.',
                });
            }
            return await this.oidcService.oidc.interactionFinished(
                req,
                res,
                {
                    error: 'access_denied',
                    error_description: 'Your account is not assigned to this application.',
                },
                { mergeWithLastSubmission: false },
            );
        }

        let grant: any;
        if (details.grantId) {
            grant = await this.oidcService.oidc.Grant.find(details.grantId);
        } else {
            grant = new this.oidcService.oidc.Grant({
                accountId: details.session?.accountId,
                clientId: details.params?.client_id as string,
            });
        }

        if (details.prompt.details?.missingOIDCScope) {
            grant.addOIDCScope((details.prompt.details.missingOIDCScope as string[]).join(' '));
        }
        if (details.prompt.details?.missingOIDCClaims) {
            grant.addOIDCClaims(details.prompt.details.missingOIDCClaims as string[]);
        }
        if (details.prompt.details?.missingResourceScopes) {
            for (const [indicator, scopes] of Object.entries(details.prompt.details.missingResourceScopes)) {
                grant.addResourceScope(indicator, (scopes as string[]).join(' '));
            }
        }

        const grantId = await grant.save();
        const result = { consent: { grantId } };

        if (req.accepts('json') && !req.accepts('html')) {
            const redirectTo = await this.oidcService.oidc.interactionResult(req, res, result, {
                mergeWithLastSubmission: true,
            });
            return res.json({ success: true, redirectTo });
        }

        await this.oidcService.oidc.interactionFinished(req, res, result, {
            mergeWithLastSubmission: true,
        });
    }

    @Post('interaction/:uid/abort')
    @ApiOperation({ summary: 'Abort active OIDC interaction session' })
    @ApiParam({ name: 'uid', description: 'Interaction session UID' })
    @ApiResponse({ status: 200, description: 'Interaction aborted' })
    async abort(
        @Param('uid') uid: string,
        @Req() req: Request,
        @Res() res: Response,
    ) {
        const result = {
            error: 'access_denied',
            error_description: 'End-user aborted interaction',
        };

        if (req.accepts('json') && !req.accepts('html')) {
            const redirectTo = await this.oidcService.oidc.interactionResult(req, res, result, {
                mergeWithLastSubmission: false,
            });
            return res.json({ success: false, redirectTo });
        }

        await this.oidcService.oidc.interactionFinished(req, res, result, {
            mergeWithLastSubmission: false,
        });
    }
}
