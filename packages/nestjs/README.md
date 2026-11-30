# @angkorgate/nestjs

Drop-in NestJS integration for **AngkorGate IAM** — authentication guards, RBAC decorators, OpenAPI/ERP/HR data-sharing client, and signed webhook verification.

## Installation

```bash
npm install @angkorgate/nestjs @angkorgate/sdk
```

## Quick Start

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

## Protecting Routes & Sharing OpenAPI Data

```ts
import { Controller, Get, Post, Body, UseGuards } from "@nestjs/common";
import {
  AngkorGateAuthGuard,
  AngkorGatePermissionsGuard,
  AngkorGateService,
  CurrentAuthUser,
  RequirePermissions,
  type AngkorGateUser,
} from "@angkorgate/nestjs";

@Controller("patients")
@UseGuards(AngkorGateAuthGuard, AngkorGatePermissionsGuard)
export class PatientsController {
  constructor(private readonly angkorGate: AngkorGateService) {}

  @Get()
  @RequirePermissions("customer:read")
  listPatients(@CurrentAuthUser() user: AngkorGateUser) {
    return this.angkorGate.listCustomers({
      type: "PATIENT",
      fields: ["id", "customerCode", "fullName", "phone", "dateOfBirth"],
    });
  }

  @Post()
  @RequirePermissions("customer:write")
  createPatient(@Body() body: { fullName: string; dateOfBirth: string; phone?: string }) {
    return this.angkorGate.createCustomer({ ...body, type: "PATIENT" });
  }
}
```
