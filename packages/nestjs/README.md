# @angkorgate/nestjs

Drop-in NestJS integration for **AngkorGate IAM** — authentication guards (Bearer JWT, opaque introspection, and `x-api-key` / `ag_` API keys), RBAC decorators, webhook signature verification guard, OpenAPI/ERP/HR data-sharing client, and full auth/admin resource wrappers.

## Installation

```bash
npm install @angkorgate/nestjs @angkorgate/sdk
```

> `@angkorgate/nestjs` also re-exports `AngkorGateError`, `AngkorGateUser`, RBAC helpers (`hasRole`, `hasAllRoles`, `hasPermission`, `hasAllPermissions`, etc.), `verifyWebhookSignature`, and core SDK types directly.

## Module Registration

### Synchronous (`forRoot`)

```ts
import { Module } from "@nestjs/common";
import { AngkorGateModule } from "@angkorgate/nestjs";

@Module({
  imports: [
    AngkorGateModule.forRoot({
      isGlobal: true,
      baseUrl: process.env.ANGKORGATE_URL!,
      apiKey: process.env.ANGKORGATE_API_KEY, // ag_... for sharing ERP/HR data
      webhookSecret: process.env.ANGKORGATE_WEBHOOK_SECRET,
      useJwks: true,
    }),
  ],
})
export class AppModule {}
```

### Asynchronous (`forRootAsync` with `useFactory`, `useClass`, or `useExisting`)

```ts
import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { AngkorGateModule } from "@angkorgate/nestjs";

@Module({
  imports: [
    AngkorGateModule.forRootAsync({
      isGlobal: true,
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        baseUrl: config.getOrThrow("ANGKORGATE_URL"),
        clientId: config.get("ANGKORGATE_CLIENT_ID"),
        clientSecret: config.get("ANGKORGATE_CLIENT_SECRET"),
        webhookSecret: config.get("ANGKORGATE_WEBHOOK_SECRET"),
        useJwks: true,
      }),
    }),
  ],
})
export class AppModule {}
```

## Guards & Decorators

- **`AngkorGateAuthGuard`**: Verifies `Authorization: Bearer <token>` (case-insensitive) and `x-api-key` / `ag_` API keys (unless `acceptApiKey: false`), attaching `req.authUser`. Upstream 5xx/network failures throw `BadGatewayException` (HTTP 502); invalid/missing credentials throw `UnauthorizedException` (HTTP 401).
- **`@Public()`**: Bypass `AngkorGateAuthGuard` on a controller or route.
- **`@OptionalAuth(optional = true)`**: Allow unauthenticated requests through with `req.authUser = undefined` (can also pass `@OptionalAuth(false)` to enforce auth when module `optional: true` is enabled).
- **`AngkorGateRolesGuard` + `@Roles(...roles)` / `@RequireAllRoles(...roles)`**: Enforce OR (`hasAnyRole`) or AND (`hasAllRoles`) role checks.
- **`AngkorGatePermissionsGuard` + `@RequirePermissions(...perms)` / `@RequireAllPermissions(...perms)`**: Enforce OR (`hasAnyPermission`) or AND (`hasAllPermissions`) permission checks.
- **`@CurrentAuthUser()`**: Extract `req.authUser` in route handlers.
- **`AngkorGateWebhookGuard` / `@AngkorGateWebhook(secret?)`**: Verify `X-AngkorGate-Signature` using `req.rawBody` (when NestJS `rawBody: true` is enabled) with `JSON.stringify(req.body)` fallback.

```ts
import { Body, Controller, Get, Post, UseGuards } from "@nestjs/common";
import {
  AngkorGateAuthGuard,
  AngkorGatePermissionsGuard,
  AngkorGateRolesGuard,
  AngkorGateService,
  AngkorGateWebhook,
  CurrentAuthUser,
  OptionalAuth,
  Public,
  RequireAllPermissions,
  RequireAllRoles,
  RequirePermissions,
  type AngkorGateUser,
} from "@angkorgate/nestjs";

@Controller("directory")
@UseGuards(AngkorGateAuthGuard, AngkorGateRolesGuard, AngkorGatePermissionsGuard)
export class DirectoryController {
  constructor(private readonly angkorGate: AngkorGateService) {}

  @Get("public-catalog")
  @OptionalAuth()
  getCatalog(@CurrentAuthUser() user?: AngkorGateUser) {
    return { authenticated: Boolean(user) };
  }

  @Get("employees")
  @RequirePermissions("employee:read")
  listEmployees(@CurrentAuthUser() user: AngkorGateUser) {
    return this.angkorGate.listEmployees({
      status: "ACTIVE",
      fields: ["id", "employeeCode", "fullName", "employmentStatus"],
    });
  }

  @Post("users")
  @RequireAllRoles("ADMIN", "HR")
  @RequireAllPermissions("user:read", "user:write")
  createUser(@Body() body: { email: string; password: string }) {
    return this.angkorGate.createUser(body);
  }

  @Post("webhooks")
  @Public()
  @AngkorGateWebhook()
  handleWebhook(@Body() payload: Record<string, unknown>) {
    return { received: true, event: payload.event };
  }
}
```

## Accessing Full SDK Resources & Service Credentials

`AngkorGateService` automatically resolves and caches M2M `client_credentials` tokens per scope (with in-flight request deduplication) when `apiKey` is not configured, and exposes:

- `angkorGate.getClient()` — underlying `AngkorGateClient`
- Resource namespaces: `.auth`, `.oidc`, `.oauthProviders`, `.employees`, `.users`, `.rbac`, `.webhooks`, `.audit`, `.apiKeys`, `.apps`, `.scopes`, `.system`
- Auth & session wrappers: `login()`, `loginMfa()`, `register()`, `refresh()`, `logout()`, `logoutAll()`, `getMe()`, `updateMe()`, `getMyPermissions()`, `changePassword()`, `listSessions()`, `revokeSession()`, `revokeOtherSessions()`
- HR & Users Open API wrappers: full Employees Open API (`listEmployees`, `getEmployee`, `getEmployeeByUser`, `getEmployeeByCode`, `getEmployeeDirectReports`, `getEmployeeOrgChart`, `exportEmployeesCsv`, `importEmployeesBulk`, `createEmployee`, `updateEmployee`, `deleteEmployee`, `linkEmployeeUser`, `setEmployeeStatus`, positions/schedules/overrides, departments/job titles CRUD, attendance logs/timesheets/clock-in/out/policies, leave requests/balances/policies, public holidays, employee documents, and attribute schemas with `appCode` and `?fields=` projection) and Users Open API (`listUsers`, `getUser`, `createUser`, `inviteUser`, `updateUser`, `deleteUser`, `getUserRoles`, `unlockUser`, `resetUserPassword`, `activateUser`, `deactivateUser`, and session/app management) via `x-api-key` or M2M tokens.
