# `@angkorgate/express`

Drop-in Express.js middleware for **AngkorGate** SSO authentication, API key verification, RBAC role/permission guards, and webhook signature verification, built on `@angkorgate/sdk`.

## Installation

```bash
npm install @angkorgate/express
```

## Quick Start

### Using `createAngkorGateExpress` (Recommended)

```ts
import express from "express";
import { createAngkorGateExpress } from "@angkorgate/express";

const app = express();
app.use(
  express.json({
    verify: (req, _res, buf) => {
      // Preserve raw request bytes for exact HMAC webhook verification
      (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
    },
  })
);

const ag = createAngkorGateExpress({
  baseUrl: "http://localhost:8080",
  useJwks: true,
  webhookSecret: process.env.ANGKORGATE_WEBHOOK_SECRET,
});

app.get("/me", ag.auth, (req, res) => {
  res.json({ user: req.authUser });
});

app.get("/admin", ag.auth, ag.requireRole("ADMIN"), (req, res) => {
  res.json({ ok: true });
});

app.get(
  "/audit/export",
  ag.auth,
  ag.requireAllRoles(["ADMIN", "AUDITOR"]),
  ag.requireAllPermissions(["audit:read", "audit:export"]),
  async (_req, res) => {
    const logs = await ag.client.audit.listLogs();
    res.json(logs);
  }
);

app.post(
  "/webhooks/angkorgate",
  ag.webhook({
    onEvent: async (event, _req, res) => {
      console.log("Verified AngkorGate webhook:", event.event);
      res.json({ received: true, event: event.event });
    },
  })
);
```

### Standalone Middleware Usage (Backwards-Compatible)

```ts
import express from "express";
import {
  angkorgateAuth,
  angkorgateWebhook,
  requireRole,
  requireAllRoles,
  requirePermission,
  requireAllPermissions,
  requireRoleOrPermission,
} from "@angkorgate/express";

const app = express();
const auth = angkorgateAuth({ baseUrl: "http://localhost:8080" });

app.get("/me", auth, (req, res) => {
  res.json({ user: req.authUser });
});

// Underlying AngkorGateClient is also exposed on `auth.client`
app.post("/cache/clear", auth, requireRole("ADMIN"), (_req, res) => {
  auth.client.clearTokenCache();
  res.json({ cleared: true });
});

app.get(
  "/todos/all",
  auth,
  requireRoleOrPermission({
    roles: ["ADMIN"],
    permissions: ["todos:read:all"],
  }),
  (_req, res) => {
    res.json({ todos: [] });
  }
);
```

## Webhook Raw Body Setup

`angkorgateWebhook({ secret, onEvent? })` verifies `X-AngkorGate-Signature` (`sha256=<hex>`) using constant-time HMAC-SHA256 via `verifyWebhookSignature`. Because HMAC signatures are computed over the exact raw payload bytes, prefer preserving the raw body before `angkorgateWebhook` runs:

1. **Dedicated raw body parser on the webhook route**:
   ```ts
   app.post(
     "/webhooks/angkorgate",
     express.raw({ type: "application/json" }),
     angkorgateWebhook({ secret: process.env.ANGKORGATE_WEBHOOK_SECRET! }),
     (req, res) => {
       res.json({ received: true, event: req.webhookEvent?.event });
     }
   );
   ```
2. **Global `express.json` with `verify` hook** (populates `req.rawBody` alongside parsed `req.body`):
   ```ts
   app.use(
     express.json({
       verify: (req, _res, buf) => {
         (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
       },
     })
   );
   ```

If neither `req.rawBody` nor a raw `Buffer`/`string` `req.body` is present, `angkorgateWebhook` falls back to `JSON.stringify(req.body)` when `req.body` is already a parsed object. Missing or invalid signatures respond with `401` (customizable via `onUnauthorized`).

## API

- `createAngkorGateExpress(options)`: Returns `{ client, auth, requireRole, requireAllRoles, requirePermission, requireAllPermissions, requireRoleOrPermission, webhook }`, sharing one `AngkorGateClient` and optional `onUnauthorized`, `onForbidden`, `onError`, and `webhookSecret` settings.
- `angkorgateAuth(options)`:
  - Parses `Authorization: Bearer <token>` case-insensitively and supports `x-api-key` headers plus `ag_live_`/`ag_test_` API keys (disable via `allowApiKey: false`, customize header via `apiKeyHeader`, or customize verification path via `apiKeyVerifyPath`).
  - Supports all `AngkorGateClientConfig` options (`useJwks`, `issuer`, `audience`, `tokenCacheTtlMs`, `introspectOpaqueTokens`, etc.), plus `optional`, `client`, `onUnauthorized`, `onForbidden`, and `onError`.
  - Propagates upstream 5xx errors (`AngkorGateError`) and network failures as HTTP `502` unless handled by `onError`.
  - Exposes `auth.client` (`AngkorGateClient`).
- `requireRole(role | roles[], options?)`: Requires at least one matching role (case-insensitive); returns `401` if unauthenticated or `403` if missing.
- `requireAllRoles(role | roles[], options?)`: Requires **all** specified roles (case-insensitive).
- `requirePermission(permission | permissions[], options?)`: Requires at least one matching permission.
- `requireAllPermissions(permission | permissions[], options?)`: Requires **all** specified permissions.
- `requireRoleOrPermission({ roles?, permissions?, onUnauthorized?, onForbidden? })`: Allows access if any specified role **or** permission matches.
- `angkorgateWebhook({ secret, signatureHeader?, onEvent?, onUnauthorized?, onError? })`: Verifies `X-AngkorGate-Signature`, attaches `req.webhookEvent`, and invokes `onEvent` if provided.
- **Re-exports from `@angkorgate/sdk`**: `AngkorGateClient`, `AngkorGateError`, `verifyWebhookSignature`, `hasRole`, `hasAnyRole`, `hasAllRoles`, `hasPermission`, `hasAnyPermission`, `hasAllPermissions`, OIDC helpers (`buildAuthorizationUrl`, `buildEndSessionUrl`, `createPkceChallenge`, `decodeJwtPayload`, `exchangeAuthorizationCode`, `isJwtUnexpired`, `refreshAccessToken`), and TypeScript types (`AngkorGateUser`, `WebhookPayload`, `VerifyTokenOptions`, etc.).
