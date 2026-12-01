# NestJS SDK Example (`nest-sdk`)

Simple NestJS API demonstrating **AngkorGate IAM** integration using `@angkorgate/nestjs` and `@angkorgate/sdk`:

- `GET /health` — Public health check (`@Public()`)
- `GET /me` — Returns authenticated AngkorGate user (`@CurrentAuthUser()`)
- `GET /openapi` — Reads AngkorGate's `/api-json` OpenAPI spec
- `GET /customers` & `POST /customers` — Shared CRM directory (`@RequirePermissions("customer:read" | "customer:write")`)
- `GET /employees` — Shared HR directory (`@RequirePermissions("employee:read")`)
- `POST /webhooks` — Verifies `X-AngkorGate-Signature` (`sha256=...`)

## Run Locally

```bash
cp .env.example .env
npm install
npm run typecheck
npm run dev
```
