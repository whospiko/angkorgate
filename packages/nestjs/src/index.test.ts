import "reflect-metadata";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it } from "node:test";
import { Reflector } from "@nestjs/core";
import { ROUTE_ARGS_METADATA } from "@nestjs/common/constants";
import {
  BadGatewayException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  type ExecutionContext,
  type FactoryProvider,
} from "@nestjs/common";
import {
  ANGKORGATE_OPTIONS,
  AngkorGateAuthGuard,
  AngkorGateClient,
  AngkorGateError,
  AngkorGateModule,
  AngkorGatePermissionsGuard,
  AngkorGateRolesGuard,
  AngkorGateService,
  AngkorGateWebhook,
  AngkorGateWebhookGuard,
  CurrentAuthUser,
  OptionalAuth,
  Public,
  RequireAllPermissions,
  RequireAllRoles,
  RequirePermissions,
  Roles,
  hasAllPermissions,
  hasAllRoles,
  hasAnyPermission,
  hasAnyRole,
  hasPermission,
  hasRole,
  isMfaChallenge,
  verifyWebhookSignature,
  type AngkorGateOptionsFactory,
  type AngkorGateUser,
} from "./index";

function createHttpContext(
  handler: (...args: never[]) => unknown,
  options: {
    headers?: Record<string, string>;
    authUser?: AngkorGateUser;
    rawBody?: string | Uint8Array;
    body?: unknown;
    controllerClass?: new (...args: never[]) => unknown;
  } = {}
): ExecutionContext {
  class DefaultDummyController {}
  const req: Record<string, unknown> = {
    headers: options.headers ?? {},
    authUser: options.authUser,
  };
  if (options.rawBody !== undefined) req.rawBody = options.rawBody;
  if (options.body !== undefined) req.body = options.body;

  return {
    getHandler: () => handler,
    getClass: () => options.controllerClass ?? DefaultDummyController,
    switchToHttp: () => ({
      getRequest: () => req,
    }),
  } as unknown as ExecutionContext;
}

function signWebhookPayload(rawBody: string, secret: string): string {
  const hex = createHmac("sha256", secret).update(rawBody).digest("hex");
  return `sha256=${hex}`;
}

describe("@angkorgate/nestjs", () => {
  it("re-exports SDK errors, RBAC helpers, and webhook utilities", () => {
    const err = new AngkorGateError("boom", 502);
    assert.equal(err.status, 502);
    assert.equal(typeof verifyWebhookSignature, "function");
    assert.equal(typeof AngkorGateClient, "function");

    const user: AngkorGateUser = {
      id: "u1",
      sub: "u1",
      email: "a@b.com",
      name: "Test",
      roles: ["DOCTOR", "ADMIN"],
      permissions: ["customer:read", "customer:write"],
      claims: {},
    };
    assert.equal(hasRole(user, "doctor"), true);
    assert.equal(hasAnyRole(user, ["NURSE", "ADMIN"]), true);
    assert.equal(hasAllRoles(user, ["DOCTOR", "ADMIN"]), true);
    assert.equal(hasAllRoles(user, ["DOCTOR", "SURGEON"]), false);
    assert.equal(hasPermission(user, "customer:read"), true);
    assert.equal(hasAnyPermission(user, ["hr:read", "customer:write"]), true);
    assert.equal(
      hasAllPermissions(user, ["customer:read", "customer:write"]),
      true
    );
    assert.equal(
      hasAllPermissions(user, ["customer:read", "hr:write"]),
      false
    );
    assert.equal(
      isMfaChallenge({
        mfaRequired: true,
        mfaToken: "mfa_1",
        backupCodesRemaining: 3,
      }),
      true
    );
  });

  it("authenticates case-insensitive Bearer tokens, x-api-key, and ag_ keys, and respects @Public / @OptionalAuth", async () => {
    const seenHeaders: Array<{ auth?: string; apiKey?: string; url: string }> =
      [];

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const headers = (init?.headers ?? {}) as Record<string, string>;
      seenHeaders.push({
        url,
        auth: headers.Authorization ?? headers.authorization,
        apiKey: headers["x-api-key"],
      });

      if (url.endsWith("/oidc/me")) {
        if (headers.Authorization === "Bearer valid-tok") {
          return new Response(
            JSON.stringify({
              sub: "user-1",
              email: "doctor@clinic.local",
              name: "Dr. Dara",
              roles: ["DOCTOR", "SURGEON"],
              permissions: ["customer:read", "employee:read"],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response("Unauthorized", { status: 401 });
      }

      if (url.endsWith("/auth/me")) {
        return new Response("Unauthorized", { status: 401 });
      }

      if (url.endsWith("/custom/verify")) {
        return headers["x-service-key"] === "ag_live_abc123"
          ? new Response(JSON.stringify({ data: null }), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            })
          : new Response("Unauthorized", { status: 401 });
      }
      if (url.endsWith("/employees/me")) {
        if (
          headers["x-api-key"] === "ag_live_abc123" ||
          headers["x-api-key"] === "ag_custom_key"
        ) {
          return new Response(JSON.stringify({ data: { ok: true } }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response("Unauthorized", { status: 401 });
      }

      return new Response("Not Found", { status: 404 });
    };

    const service = new AngkorGateService({
      baseUrl: "http://localhost:8080",
      fetchImpl: mockFetch,
    });
    const reflector = new Reflector();
    const authGuard = new AngkorGateAuthGuard(service, reflector);

    @Public()
    class PublicController {
      ping() {
        return "pong";
      }
    }

    class ClinicController {
      @Public()
      health() {
        return "ok";
      }

      @OptionalAuth()
      catalog() {
        return [];
      }

      @OptionalAuth(false)
      strictRoute() {
        return {};
      }

      patients() {
        return [];
      }
    }

    const publicCtrl = new PublicController();
    const ctrl = new ClinicController();

    // Class-level @Public()
    assert.equal(
      await authGuard.canActivate(
        createHttpContext(publicCtrl.ping as never, {
          controllerClass: PublicController,
        })
      ),
      true
    );

    // Method-level @Public()
    assert.equal(
      await authGuard.canActivate(
        createHttpContext(ctrl.health as never, {
          controllerClass: ClinicController,
        })
      ),
      true
    );

    // @OptionalAuth() allows missing token with authUser = undefined
    const optNoTokCtx = createHttpContext(ctrl.catalog as never, {
      controllerClass: ClinicController,
    });
    assert.equal(await authGuard.canActivate(optNoTokCtx), true);
    assert.equal(
      (optNoTokCtx.switchToHttp().getRequest() as { authUser?: unknown })
        .authUser,
      undefined
    );

    // @OptionalAuth() still attaches authUser when valid token is supplied
    const optWithTokCtx = createHttpContext(ctrl.catalog as never, {
      controllerClass: ClinicController,
      headers: { Authorization: "bearer valid-tok" },
    });
    assert.equal(await authGuard.canActivate(optWithTokCtx), true);
    assert.equal(
      (optWithTokCtx.switchToHttp().getRequest() as { authUser?: AngkorGateUser })
        .authUser?.sub,
      "user-1"
    );

    // @OptionalAuth(false) overrides module-level optional: true
    const strictGuard = new AngkorGateAuthGuard(service, reflector, {
      baseUrl: "http://localhost:8080",
      optional: true,
    });
    await assert.rejects(
      () =>
        strictGuard.canActivate(
          createHttpContext(ctrl.strictRoute as never, {
            controllerClass: ClinicController,
          })
        ),
      UnauthorizedException
    );

    // Case-insensitive Bearer header ("BEARER valid-tok")
    const bearerCtx = createHttpContext(ctrl.patients as never, {
      controllerClass: ClinicController,
      headers: { Authorization: "BEARER valid-tok" },
    });
    assert.equal(await authGuard.canActivate(bearerCtx), true);

    // x-api-key header parity
    const apiKeyCtx = createHttpContext(ctrl.patients as never, {
      controllerClass: ClinicController,
      headers: { "X-Api-Key": "ag_live_abc123" },
    });
    assert.equal(await authGuard.canActivate(apiKeyCtx), true);
    assert.equal(
      (apiKeyCtx.switchToHttp().getRequest() as { authUser?: AngkorGateUser })
        .authUser?.id,
      "apikey:ag_live_abc1"
    );

    // Authorization: Bearer ag_... API key parity
    const bearerApiKeyCtx = createHttpContext(ctrl.patients as never, {
      controllerClass: ClinicController,
      headers: { authorization: "bearer ag_custom_key" },
    });
    assert.equal(await authGuard.canActivate(bearerApiKeyCtx), true);
    assert.equal(
      (
        bearerApiKeyCtx.switchToHttp().getRequest() as {
          authUser?: AngkorGateUser;
        }
      ).authUser?.id,
      "apikey:ag_custom_ke"
    );

    // acceptApiKey: false rejects x-api-key as missing token
    const noApiKeyGuard = new AngkorGateAuthGuard(service, reflector, {
      baseUrl: "http://localhost:8080",
      acceptApiKey: false,
    });
    await assert.rejects(
      () =>
        noApiKeyGuard.canActivate(
          createHttpContext(ctrl.patients as never, {
            controllerClass: ClinicController,
            headers: { "x-api-key": "ag_live_abc123" },
          })
        ),
      UnauthorizedException
    );

    assert.ok(seenHeaders.some((h) => h.apiKey === "ag_live_abc123"));

    // Custom apiKeyHeader + apiKeyVerifyPath parity
    const customApiKeyGuard = new AngkorGateAuthGuard(service, reflector, {
      baseUrl: "http://localhost:8080",
      apiKeyHeader: "x-service-key",
      apiKeyVerifyPath: "/custom/verify",
    });
    const customApiKeyCtx = createHttpContext(ctrl.patients as never, {
      controllerClass: ClinicController,
      headers: { "x-service-key": "ag_live_abc123" },
    });
    assert.equal(await customApiKeyGuard.canActivate(customApiKeyCtx), true);
  });

  it("throws 401 on invalid tokens and 502 BadGatewayException on upstream 5xx or network errors", async () => {
    let mode: "invalid" | "upstream-503" | "network-down" = "invalid";

    const mockFetch: typeof fetch = async () => {
      if (mode === "network-down") {
        throw new TypeError("fetch failed: ECONNREFUSED");
      }
      if (mode === "upstream-503") {
        return new Response(
          JSON.stringify({ message: "Database temporarily unavailable" }),
          { status: 503, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify({ message: "Unauthorized" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    };

    const service = new AngkorGateService({
      baseUrl: "http://localhost:8080",
      fetchImpl: mockFetch,
    });
    const guard = new AngkorGateAuthGuard(service, new Reflector());

    class ProtectedController {
      index() {
        return true;
      }
    }
    const ctrl = new ProtectedController();

    mode = "invalid";
    await assert.rejects(
      () =>
        guard.canActivate(
          createHttpContext(ctrl.index as never, {
            headers: { authorization: "Bearer bad-tok" },
            controllerClass: ProtectedController,
          })
        ),
      UnauthorizedException
    );

    mode = "upstream-503";
    await assert.rejects(
      () =>
        guard.canActivate(
          createHttpContext(ctrl.index as never, {
            headers: { authorization: "Bearer tok-503" },
            controllerClass: ProtectedController,
          })
        ),
      (err: unknown) =>
        err instanceof BadGatewayException &&
        err.message.includes("Database temporarily unavailable")
    );

    mode = "network-down";
    await assert.rejects(
      () =>
        guard.canActivate(
          createHttpContext(ctrl.index as never, {
            headers: { authorization: "Bearer tok-net" },
            controllerClass: ProtectedController,
          })
        ),
      BadGatewayException
    );
  });

  it("enforces @Roles, @RequireAllRoles, @RequirePermissions, @RequireAllPermissions, and @CurrentAuthUser", () => {
    const reflector = new Reflector();
    const rolesGuard = new AngkorGateRolesGuard(reflector);
    const permsGuard = new AngkorGatePermissionsGuard(reflector);

    class RbacController {
      @Roles("ADMIN", "DOCTOR")
      anyRole() {}

      @RequireAllRoles("DOCTOR", "SURGEON")
      allRoles() {}

      @RequirePermissions("customer:read", "employee:read")
      anyPerm() {}

      @RequireAllPermissions("customer:read", "customer:write")
      allPerms() {}

      profile(@CurrentAuthUser() user?: AngkorGateUser) {
        return user;
      }
    }

    const ctrl = new RbacController();
    const doctorUser: AngkorGateUser = {
      id: "u1",
      sub: "u1",
      email: "doc@clinic.local",
      name: "Dr. Dara",
      roles: ["DOCTOR"],
      permissions: ["customer:read"],
      claims: {},
    };
    const seniorDoctor: AngkorGateUser = {
      ...doctorUser,
      roles: ["DOCTOR", "SURGEON"],
      permissions: ["customer:read", "customer:write"],
    };

    // Unauthenticated requests get 401 on protected RBAC routes
    assert.throws(
      () =>
        rolesGuard.canActivate(
          createHttpContext(ctrl.anyRole as never, {
            controllerClass: RbacController,
          })
        ),
      UnauthorizedException
    );
    assert.throws(
      () =>
        permsGuard.canActivate(
          createHttpContext(ctrl.anyPerm as never, {
            controllerClass: RbacController,
          })
        ),
      UnauthorizedException
    );

    // @Roles (OR) passes for DOCTOR, @RequireAllRoles (AND) fails for single role
    assert.equal(
      rolesGuard.canActivate(
        createHttpContext(ctrl.anyRole as never, {
          controllerClass: RbacController,
          authUser: doctorUser,
        })
      ),
      true
    );
    assert.throws(
      () =>
        rolesGuard.canActivate(
          createHttpContext(ctrl.allRoles as never, {
            controllerClass: RbacController,
            authUser: doctorUser,
          })
        ),
      ForbiddenException
    );
    assert.equal(
      rolesGuard.canActivate(
        createHttpContext(ctrl.allRoles as never, {
          controllerClass: RbacController,
          authUser: seniorDoctor,
        })
      ),
      true
    );

    // @RequirePermissions (OR) passes, @RequireAllPermissions (AND) fails until both held
    assert.equal(
      permsGuard.canActivate(
        createHttpContext(ctrl.anyPerm as never, {
          controllerClass: RbacController,
          authUser: doctorUser,
        })
      ),
      true
    );
    assert.throws(
      () =>
        permsGuard.canActivate(
          createHttpContext(ctrl.allPerms as never, {
            controllerClass: RbacController,
            authUser: doctorUser,
          })
        ),
      ForbiddenException
    );
    assert.equal(
      permsGuard.canActivate(
        createHttpContext(ctrl.allPerms as never, {
          controllerClass: RbacController,
          authUser: seniorDoctor,
        })
      ),
      true
    );

    // @CurrentAuthUser extracts req.authUser
    const routeArgs = Reflect.getMetadata(
      ROUTE_ARGS_METADATA,
      RbacController,
      "profile"
    ) as Record<
      string,
      { factory: (data: unknown, ctx: ExecutionContext) => AngkorGateUser | undefined }
    >;
    const paramMeta = Object.values(routeArgs)[0];
    const extracted = paramMeta.factory(
      undefined,
      createHttpContext(ctrl.profile as never, {
        controllerClass: RbacController,
        authUser: seniorDoctor,
      })
    );
    assert.equal(extracted?.sub, "u1");
    assert.equal(
      paramMeta.factory(
        undefined,
        createHttpContext(ctrl.profile as never, {
          controllerClass: RbacController,
        })
      ),
      undefined
    );
  });

  it("verifies webhook signatures in AngkorGateWebhookGuard using rawBody or JSON fallback", async () => {
    const defaultSecret = "whsec_default_secret";
    const overrideSecret = "whsec_override_secret";

    const service = new AngkorGateService({
      baseUrl: "http://localhost:8080",
      webhookSecret: defaultSecret,
    });
    const webhookGuard = new AngkorGateWebhookGuard(service, new Reflector());

    class WebhookController {
      @AngkorGateWebhook()
      defaultWebhook() {}

      @AngkorGateWebhook(overrideSecret)
      overrideWebhook() {}
    }
    const ctrl = new WebhookController();

    const rawJson = '{"event":"user.created","data":{"id":"u-9"}}';
    const validSig = signWebhookPayload(rawJson, defaultSecret);

    // Missing header -> 401
    await assert.rejects(
      () =>
        webhookGuard.canActivate(
          createHttpContext(ctrl.defaultWebhook as never, {
            controllerClass: WebhookController,
            rawBody: rawJson,
          })
        ),
      UnauthorizedException
    );

    // Invalid signature -> 401
    await assert.rejects(
      () =>
        webhookGuard.canActivate(
          createHttpContext(ctrl.defaultWebhook as never, {
            controllerClass: WebhookController,
            headers: { "x-angkorgate-signature": "sha256=deadbeef" },
            rawBody: rawJson,
          })
        ),
      UnauthorizedException
    );

    // Valid rawBody (Uint8Array / Buffer)
    assert.equal(
      await webhookGuard.canActivate(
        createHttpContext(ctrl.defaultWebhook as never, {
          controllerClass: WebhookController,
          headers: { "X-AngkorGate-Signature": validSig },
          rawBody: new TextEncoder().encode(rawJson),
        })
      ),
      true
    );

    // JSON fallback when rawBody is absent
    const parsedBody = { event: "user.created", data: { id: "u-9" } };
    assert.equal(
      await webhookGuard.canActivate(
        createHttpContext(ctrl.defaultWebhook as never, {
          controllerClass: WebhookController,
          headers: { "x-angkorgate-signature": validSig },
          body: parsedBody,
        })
      ),
      true
    );

    // @AngkorGateWebhook(secret) overrides module webhookSecret
    const overrideSig = signWebhookPayload(rawJson, overrideSecret);
    assert.equal(
      await webhookGuard.canActivate(
        createHttpContext(ctrl.overrideWebhook as never, {
          controllerClass: WebhookController,
          headers: { "x-angkorgate-signature": overrideSig },
          rawBody: rawJson,
        })
      ),
      true
    );
    await assert.rejects(
      () =>
        webhookGuard.canActivate(
          createHttpContext(ctrl.overrideWebhook as never, {
            controllerClass: WebhookController,
            headers: { "x-angkorgate-signature": validSig },
            rawBody: rawJson,
          })
        ),
      UnauthorizedException
    );
  });

  it("supports forRoot and forRootAsync with useFactory, useClass, and useExisting", async () => {
    const syncMod = AngkorGateModule.forRoot({
      baseUrl: "http://localhost:8080",
      apiKey: "ag_sync",
      isGlobal: true,
    });
    assert.equal(syncMod.global, true);
    assert.ok(syncMod.exports?.includes(AngkorGateWebhookGuard));

    // useFactory
    const factoryMod = AngkorGateModule.forRootAsync({
      isGlobal: true,
      inject: ["CONFIG"],
      useFactory: (cfg: { url: string }) => ({
        baseUrl: cfg.url,
        apiKey: "ag_factory",
      }),
    });
    assert.equal(factoryMod.global, true);
    const factoryProvider = factoryMod.providers?.find(
      (p): p is FactoryProvider =>
        typeof p === "object" && "provide" in p && p.provide === ANGKORGATE_OPTIONS
    );
    assert.ok(factoryProvider);
    assert.deepEqual(
      await factoryProvider.useFactory({ url: "http://factory:8080" }),
      { baseUrl: "http://factory:8080", apiKey: "ag_factory" }
    );

    // useClass
    @Injectable()
    class ConfigFactory implements AngkorGateOptionsFactory {
      createAngkorGateOptions() {
        return { baseUrl: "http://class:8080", webhookSecret: "whsec_cls" };
      }
    }
    const classMod = AngkorGateModule.forRootAsync({
      useClass: ConfigFactory,
    });
    const classOptsProvider = classMod.providers?.find(
      (p): p is FactoryProvider =>
        typeof p === "object" && "provide" in p && p.provide === ANGKORGATE_OPTIONS
    );
    assert.ok(classOptsProvider);
    assert.ok(
      classMod.providers?.some(
        (p) => typeof p === "object" && "provide" in p && p.provide === ConfigFactory
      )
    );
    assert.deepEqual(await classOptsProvider.useFactory(new ConfigFactory()), {
      baseUrl: "http://class:8080",
      webhookSecret: "whsec_cls",
    });

    // useExisting
    const existingMod = AngkorGateModule.forRootAsync({
      useExisting: ConfigFactory,
    });
    const existingOptsProvider = existingMod.providers?.find(
      (p): p is FactoryProvider =>
        typeof p === "object" && "provide" in p && p.provide === ANGKORGATE_OPTIONS
    );
    assert.ok(existingOptsProvider);
    assert.deepEqual(
      await existingOptsProvider.useFactory(new ConfigFactory()),
      { baseUrl: "http://class:8080", webhookSecret: "whsec_cls" }
    );

    // Missing async strategy throws
    assert.throws(() => AngkorGateModule.forRootAsync({}), /requires useFactory/);
  });

  it("deduplicates concurrent M2M token fetches and caches tokens per scope", async () => {
    let tokenCalls = 0;
    let shouldFail = false;

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/oidc/token")) {
        tokenCalls += 1;
        await new Promise((r) => setTimeout(r, 15));
        if (shouldFail) {
          return new Response(JSON.stringify({ error: "server_error" }), {
            status: 500,
            headers: { "Content-Type": "application/json" },
          });
        }
        const body = new URLSearchParams(String(init?.body ?? ""));
        const scope = body.get("scope") || "default";
        return new Response(
          JSON.stringify({
            access_token: `m2m_${scope}_${tokenCalls}`,
            expires_in: 300,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const service = new AngkorGateService({
      baseUrl: "http://localhost:8080",
      clientId: "clinic-api",
      clientSecret: "secret-123",
      fetchImpl: mockFetch,
    });

    // Concurrent calls for the same scope share one in-flight request
    const [t1, t2, t3] = await Promise.all([
      service.resolveServiceCredential(),
      service.resolveServiceCredential(),
      service.resolveServiceCredential(),
    ]);
    assert.equal(tokenCalls, 1);
    assert.equal(t1, "m2m_default_1");
    assert.equal(t2, "m2m_default_1");
    assert.equal(t3, "m2m_default_1");

    // Different scopes cache independently
    const [erpTok, hrTok] = await Promise.all([
      service.resolveServiceCredential(undefined, "erp:read"),
      service.resolveServiceCredential(undefined, "hr:read"),
    ]);
    assert.equal(tokenCalls, 3);
    assert.notEqual(erpTok, hrTok);
    assert.equal(
      await service.resolveServiceCredential(undefined, "erp:read"),
      erpTok
    );
    assert.equal(tokenCalls, 3);

    // Failed fetch clears in-flight entry so next attempt retries
    service.clearM2mTokenCache();
    shouldFail = true;
    await assert.rejects(
      () => service.resolveServiceCredential(undefined, "retry:scope"),
      AngkorGateError
    );
    shouldFail = false;
    const recovered = await service.resolveServiceCredential(
      undefined,
      "retry:scope"
    );
    assert.equal(recovered, "m2m_retry:scope_5");
  });

  it("exposes getClient(), SDK resource getters, and new auth/CRM/HR/admin wrappers", async () => {
    const requests: Array<{ method: string; url: string; auth?: string }> = [];

    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";
      const headers = (init?.headers ?? {}) as Record<string, string>;
      requests.push({
        method,
        url,
        auth: headers["x-api-key"] ?? headers.Authorization,
      });

      if (url.endsWith("/auth/login")) {
        return new Response(
          JSON.stringify({
            data: {
              mfaRequired: true,
              mfaToken: "mfa_tok_1",
              backupCodesRemaining: 4,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.endsWith("/auth/login/mfa")) {
        return new Response(
          JSON.stringify({
            data: {
              accessToken: "acc_1",
              refreshToken: "ref_1",
              accessTokenExpiresIn: 900,
              refreshTokenExpiresIn: 86400,
              mfaUsed: "totp",
              backupCodesRemaining: 4,
              user: {
                id: "u1",
                email: "doc@clinic.local",
                phone: null,
                roles: ["DOCTOR"],
                mustChangePassword: false,
              },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.endsWith("/auth/refresh")) {
        return new Response(
          JSON.stringify({
            data: {
              accessToken: "acc_2",
              refreshToken: "ref_2",
              accessTokenExpiresIn: 900,
              refreshTokenExpiresIn: 86400,
              user: {
                id: "u1",
                email: "doc@clinic.local",
                phone: null,
                roles: ["DOCTOR"],
                mustChangePassword: false,
              },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.endsWith("/attribute-schemas/seed")) {
        return new Response(
          JSON.stringify({
            data: [{ id: "sch-1", targetType: "EMPLOYEE_POSITION", domain: "CLINIC", key: "license_no", label: "License", dataType: "string" }],
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.endsWith("/admin/oauth/providers/settings")) {
        return new Response(
          JSON.stringify({
            data: { oauthEnabled: true, callbackBaseUrl: null, webUrl: "http://localhost:4000" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.endsWith("/employees/emp-1/leave-balance")) {
        return new Response(
          JSON.stringify({
            data: {
              year: 2026,
              annualLeaveQuota: 18,
              sickLeaveQuota: 10,
              usedAnnualDays: 2,
              usedSickDays: 0,
              remainingAnnualDays: 16,
              remainingSickDays: 10,
              items: [
                {
                  leaveType: "ANNUAL",
                  allowanceDays: 18,
                  usedDays: 2,
                  pendingDays: 0,
                  remainingDays: 16,
                },
              ],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.endsWith("/employees/documents/expiring?days=30")) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: "doc-1",
                employeeId: "emp-1",
                title: "Medical License",
                docType: "certificate",
                fileName: "license.pdf",
                mimeType: "application/pdf",
                fileSize: 1024,
                expiryDate: "2026-12-20",
                createdAt: "2026-01-01T00:00:00Z",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.endsWith("/users/invite")) {
        return new Response(
          JSON.stringify({
            data: {
              userId: "u-new",
              email: "nurse@clinic.local",
              expiresAt: "2026-12-10T00:00:00Z",
            },
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/users/u-new/apps")) {
        return new Response(
          JSON.stringify({
            data: [
              {
                appId: "app-1",
                appCode: "clinic",
                name: "Clinic Portal",
                description: null,
                requireAppAssignment: true,
                assignedAt: "2026-12-16T10:00:00Z",
                assignedBy: "admin-1",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/users/u-new")) {
        return new Response(
          JSON.stringify({
            data: {
              id: "u-new",
              email: "nurse@clinic.local",
              isActive: true,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/users?")) {
        return new Response(
          JSON.stringify({
            data: {
              data: [
                {
                  id: "u-new",
                  email: "nurse@clinic.local",
                  isActive: true,
                },
              ],
              total: 1,
              page: 1,
              limit: 20,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.endsWith("/")) {
        return new Response(
          JSON.stringify({ status: "ok", uptime: 123 }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/employees/by-code/EMP-0001")) {
        return new Response(
          JSON.stringify({
            data: {
              id: "emp-1",
              employeeCode: "EMP-0001",
              fullName: "Dr. Sokha",
              employmentStatus: "ACTIVE",
              employmentType: "FULL_TIME",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/employees/org-chart")) {
        return new Response(
          JSON.stringify({
            data: [{ id: "emp-1", employeeCode: "EMP-0001", children: [] }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.includes("/departments?")) {
        return new Response(
          JSON.stringify({
            data: [{ id: "d-1", code: "CARDIOLOGY", name: "Cardiology", isActive: true }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.endsWith("/api-json")) {
        return new Response(
          JSON.stringify({
            openapi: "3.0.0",
            info: { title: "AngkorGate IAM Core", version: "1.0" },
            paths: {},
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const service = new AngkorGateService({
      baseUrl: "http://localhost:8080",
      apiKey: "ag_live_clinic_secret",
      fetchImpl: mockFetch,
    });

    // getClient() & resource getters
    assert.ok(service.getClient() instanceof AngkorGateClient);
    assert.equal(service.auth, service.getClient().auth);
    assert.equal(service.oauthProviders, service.getClient().oauthProviders);
    assert.equal(service.employees, service.getClient().employees);
    assert.equal(service.users, service.getClient().users);
    assert.equal(service.rbac, service.getClient().rbac);
    assert.equal(service.webhooks, service.getClient().webhooks);
    assert.equal(service.audit, service.getClient().audit);
    assert.equal(service.apiKeys, service.getClient().apiKeys);
    assert.equal(service.apps, service.getClient().apps);
    assert.equal(service.scopes, service.getClient().scopes);
    assert.equal(service.system, service.getClient().system);

    // Auth / MFA / Refresh wrappers
    const loginRes = await service.login({
      email: "doc@clinic.local",
      password: "secret",
    });
    assert.equal(isMfaChallenge(loginRes), true);
    if (isMfaChallenge(loginRes)) {
      const mfaRes = await service.loginMfa(loginRes.mfaToken, "123456");
      assert.equal(mfaRes.accessToken, "acc_1");
    }
    const refreshed = await service.refresh("ref_1");
    assert.equal(refreshed.accessToken, "acc_2");

    const leaveBalance = await service.getEmployeeLeaveBalance("emp-1");
    assert.equal(leaveBalance.remainingAnnualDays, 16);

    const expiring = await service.getExpiringDocuments(30);
    assert.equal(expiring[0].title, "Medical License");

    const invite = await service.inviteUser({
      email: "nurse@clinic.local",
      roles: ["NURSE"],
    });
    assert.equal(invite.userId, "u-new");

    const usersList = await service.listUsers({
      fields: ["id", "email", "isActive"],
    });
    assert.equal(usersList.data[0].email, "nurse@clinic.local");

    const singleUser = await service.getUser("u-new", ["id", "email"]);
    assert.equal(singleUser.id, "u-new");
    assert.ok(
      requests.some((r) => r.url.includes("/users/u-new?fields=id%2Cemail"))
    );

    const userApps = await service.listUserApps("u-new");
    assert.equal(userApps[0].appCode, "clinic");
    const updatedUserApps = await service.setUserApps("u-new", ["clinic"]);
    assert.equal(updatedUserApps[0].requireAppAssignment, true);

    const health = await service.getSystemHealth();
    assert.equal(health.status, "ok");

    const spec = await service.getOpenApiSpec();
    assert.equal(spec.openapi, "3.0.0");

    const schemas = await service.seedAttributeSchemas();
    assert.equal(schemas[0].targetType, "EMPLOYEE_POSITION");

    const empByCode = await service.getEmployeeByCode("EMP-0001", [
      "id",
      "employeeCode",
      "fullName",
    ]);
    assert.equal(empByCode.id, "emp-1");
    assert.ok(
      requests.some(
        (r) =>
          r.url.includes("/employees/by-code/EMP-0001") &&
          r.url.includes("fields=id%2CemployeeCode%2CfullName")
      )
    );

    const orgChart = await service.getEmployeeOrgChart("clinic");
    assert.equal(orgChart.length, 1);
    assert.ok(
      requests.some(
        (r) => r.url.includes("/employees/org-chart") && r.url.includes("appCode=clinic")
      )
    );

    const depts = await service.listDepartments(undefined, "clinic");
    assert.equal(depts[0].code, "CARDIOLOGY");
    assert.ok(
      requests.some(
        (r) => r.url.includes("/departments") && r.url.includes("appCode=clinic")
      )
    );

    const oauthSettings = await service.oauthProviders.getSettings("jwt-tok");
    assert.equal(oauthSettings.oauthEnabled, true);

    assert.ok(requests.some((r) => r.auth === "ag_live_clinic_secret"));
  });
});
