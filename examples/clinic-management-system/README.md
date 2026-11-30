# Clinic Management System (NestJS + AngkorGate OpenAPI Example)

This example demonstrates how an external NestJS backend (such as a Clinic HIS/EMR, Hotel PMS, or POS system) integrates with **AngkorGate** using `@angkorgate/nestjs` and `@angkorgate/sdk`:

1. **SSO & RBAC Guards**: Protects NestJS routes with `AngkorGateAuthGuard`, `AngkorGatePermissionsGuard`, `@RequirePermissions(...)`, and `@Public()`.
2. **OpenAPI & Shared Data (`AngkorGateService`)**:
   - `GET /clinic/openapi-sync` — fetches AngkorGate's live OpenAPI spec (`/api-json`).
   - `GET /clinic/patients` & `POST /clinic/patients` — reads/creates `PATIENT` records in AngkorGate CRM using your API Key (`ag_...`) or M2M `client_credentials`.
   - `GET /clinic/doctors` & `GET /clinic/doctors/:id/availability` — checks doctor directory, shifts, and approved leave in real time.
3. **Signed Webhooks**: `POST /clinic/webhooks/angkorgate` verifies `X-AngkorGate-Signature` (`sha256=...`) for real-time sync (`customer.created`, `employee.onboarded`, `leave.approved`).

## Run Locally

```bash
cp .env.example .env
npm install
npm run typecheck
npm run dev
```
