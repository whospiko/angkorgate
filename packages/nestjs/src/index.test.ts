import "reflect-metadata";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Reflector } from "@nestjs/core";
import {
  ForbiddenException,
  UnauthorizedException,
  type ExecutionContext,
} from "@nestjs/common";
import {
  AngkorGateAuthGuard,
  AngkorGateModule,
  AngkorGatePermissionsGuard,
  AngkorGateRolesGuard,
  AngkorGateService,
  Public,
  RequirePermissions,
  Roles,
} from "./index";

function createHttpContext(
  handler: (...args: never[]) => unknown,
  headers: Record<string, string> = {},
  authUser?: unknown
): ExecutionContext {
  class DummyController {}
  const req = { headers, authUser };
  return {
    getHandler: () => handler,
    getClass: () => DummyController,
    switchToHttp: () => ({
      getRequest: () => req,
    }),
  } as unknown as ExecutionContext;
}

describe("@angkorgate/nestjs", () => {
  it("authenticates Bearer tokens, respects @Public(), and enforces @Roles / @RequirePermissions", async () => {
    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/oidc/me")) {
        return new Response(
          JSON.stringify({
            sub: "user-1",
            email: "doctor@clinic.local",
            name: "Dr. Dara",
            roles: ["DOCTOR"],
            permissions: ["customer:read", "employee:read"],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Unauthorized", { status: 401 });
    };

    const service = new AngkorGateService({
      baseUrl: "http://localhost:8080",
      fetchImpl: mockFetch,
    });
    const reflector = new Reflector();
    const authGuard = new AngkorGateAuthGuard(service, reflector);
    const rolesGuard = new AngkorGateRolesGuard(reflector);
    const permsGuard = new AngkorGatePermissionsGuard(reflector);

    class ClinicController {
      @Public()
      health() {
        return "ok";
      }

      @Roles("DOCTOR")
      @RequirePermissions("customer:read")
      patients() {
        return [];
      }

      @RequirePermissions("customer:write")
      createPatient() {
        return {};
      }
    }

    const ctrl = new ClinicController();

    // @Public() bypasses missing token
    const publicCtx = createHttpContext(ctrl.health as never);
    assert.equal(await authGuard.canActivate(publicCtx), true);

    // Protected route without token throws 401
    await assert.rejects(
      () => authGuard.canActivate(createHttpContext(ctrl.patients as never)),
      UnauthorizedException
    );

    // Valid Bearer token attaches authUser and passes Roles + Permissions
    const authedCtx = createHttpContext(ctrl.patients as never, {
      authorization: "Bearer valid-tok",
    });
    assert.equal(await authGuard.canActivate(authedCtx), true);
    assert.equal(rolesGuard.canActivate(authedCtx), true);
    assert.equal(permsGuard.canActivate(authedCtx), true);

    // Missing permission throws 403
    const deniedCtx = createHttpContext(
      ctrl.createPatient as never,
      { authorization: "Bearer valid-tok" },
      (authedCtx.switchToHttp().getRequest() as { authUser?: unknown }).authUser
    );
    assert.throws(() => permsGuard.canActivate(deniedCtx), ForbiddenException);
  });

  it("shares OpenAPI/ERP data via AngkorGateService and registers dynamic module", async () => {
    const mod = AngkorGateModule.forRoot({
      baseUrl: "http://localhost:8080",
      apiKey: "ag_clinic_secret",
      isGlobal: true,
    });
    assert.equal(mod.global, true);

    const mockFetch: typeof fetch = async (input) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/customers")) {
        return new Response(
          JSON.stringify({
            data: {
              data: [
                {
                  id: "c1",
                  customerCode: "PAT-0001",
                  type: "PATIENT",
                  fullName: "Sophea Chan",
                  dateOfBirth: "1992-04-11",
                  status: "ACTIVE",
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
      if (url.endsWith("/api-json")) {
        return new Response(
          JSON.stringify({
            openapi: "3.0.0",
            info: { title: "AngkorGate IAM Core", version: "1.0" },
            paths: { "/customers": {} },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const service = new AngkorGateService({
      baseUrl: "http://localhost:8080",
      apiKey: "ag_clinic_secret",
      fetchImpl: mockFetch,
    });

    const patients = await service.listCustomers({ type: "PATIENT" });
    assert.equal(patients.data[0].customerCode, "PAT-0001");

    const spec = await service.getOpenApiSpec();
    assert.equal(spec.openapi, "3.0.0");
  });
});
