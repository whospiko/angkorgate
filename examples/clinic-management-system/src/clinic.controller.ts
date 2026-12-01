import {
  Body,
  Controller,
  Get,
  Headers,
  Inject,
  Param,
  Post,
  Query,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import {
  AngkorGateAuthGuard,
  AngkorGatePermissionsGuard,
  AngkorGateService,
  CurrentAuthUser,
  Public,
  RequirePermissions,
} from "@angkorgate/nestjs";
import type { AngkorGateUser } from "@angkorgate/sdk";

@Controller("clinic")
@UseGuards(AngkorGateAuthGuard, AngkorGatePermissionsGuard)
export class ClinicController {
  constructor(
    @Inject(AngkorGateService) private readonly angkorGate: AngkorGateService
  ) {}

  @Get("health")
  @Public()
  health() {
    return { status: "ok", service: "clinic-management-system" };
  }

  /**
   * Demonstrates OpenAPI schema discovery from AngkorGate (`/api-json`).
   */
  @Get("openapi-sync")
  @Public()
  async getSharedOpenApiSummary() {
    const spec = await this.angkorGate.getOpenApiSpec();
    return {
      title: spec.info.title,
      version: spec.info.version,
      sharedEndpointsCount: Object.keys(spec.paths).length,
      samplePaths: Object.keys(spec.paths).slice(0, 15),
    };
  }

  /**
   * Lists shared PATIENT records from AngkorGate CRM with field projection.
   */
  @Get("patients")
  @RequirePermissions("customer:read")
  async listPatients(
    @CurrentAuthUser() user: AngkorGateUser,
    @Query("search") search?: string,
    @Query("page") page?: string
  ) {
    const patients = await this.angkorGate.listCustomers({
      type: "PATIENT",
      search,
      page: page ? Number(page) : 1,
      limit: 20,
      fields: ["id", "customerCode", "fullName", "gender", "dateOfBirth", "phone", "status"],
    });
    return {
      requestedBy: user.email ?? user.sub,
      ...patients,
    };
  }

  /**
   * Registers a new PATIENT directly into AngkorGate's shared CRM directory.
   */
  @Post("patients")
  @RequirePermissions("customer:write")
  createPatient(
    @Body()
    body: {
      fullName: string;
      dateOfBirth: string;
      gender?: string;
      phone?: string;
      email?: string;
    }
  ) {
    return this.angkorGate.createCustomer({
      ...body,
      type: "PATIENT",
    });
  }

  /**
   * Lists Clinic Doctors & Staff from AngkorGate HR directory.
   */
  @Get("doctors")
  @RequirePermissions("employee:read")
  listDoctors(
    @Query("departmentCode") departmentCode?: string,
    @Query("search") search?: string
  ) {
    return this.angkorGate.listEmployees({
      status: "ACTIVE",
      departmentCode,
      search,
      fields: ["id", "employeeCode", "fullName", "employmentStatus", "positions"],
    });
  }

  /**
   * Checks whether a Doctor is available on a given date & time (shifts + leave).
   */
  @Get("doctors/:id/availability")
  @RequirePermissions("employee:read")
  checkDoctorAvailability(
    @Param("id") doctorId: string,
    @Query("date") date: string,
    @Query("time") time: string
  ) {
    return this.angkorGate.getEmployeeAvailability(doctorId, date, time);
  }

  /**
   * Receives signed AngkorGate Outbox Webhooks (customer.created, employee.onboarded, leave.approved).
   */
  @Post("webhooks/angkorgate")
  @Public()
  async handleWebhook(
    @Body() payload: Record<string, unknown>,
    @Headers("x-angkorgate-signature") signature?: string
  ) {
    const rawBody = JSON.stringify(payload);
    const valid = await this.angkorGate.verifyWebhookSignature(rawBody, signature);
    if (!valid) {
      throw new UnauthorizedException("Invalid X-AngkorGate-Signature");
    }
    return {
      received: true,
      event: payload.event ?? "unknown",
    };
  }
}
