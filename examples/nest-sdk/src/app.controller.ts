import {
  Body,
  Controller,
  Get,
  Headers,
  Inject,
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
import type { AngkorGateUser, CustomerType } from "@angkorgate/sdk";

@Controller()
@UseGuards(AngkorGateAuthGuard, AngkorGatePermissionsGuard)
export class AppController {
  constructor(
    @Inject(AngkorGateService) private readonly angkorGate: AngkorGateService
  ) {}

  @Get("health")
  @Public()
  health() {
    return { status: "ok", service: "nest-sdk-example" };
  }

  @Get("me")
  getMe(@CurrentAuthUser() user: AngkorGateUser) {
    return user;
  }

  @Get("openapi")
  @Public()
  async getOpenApiSummary() {
    const spec = await this.angkorGate.getOpenApiSpec();
    return {
      title: spec.info.title,
      version: spec.info.version,
      pathsCount: Object.keys(spec.paths).length,
    };
  }

  @Get("customers")
  @RequirePermissions("customer:read")
  listCustomers(
    @Query("type") type?: CustomerType,
    @Query("search") search?: string,
    @Query("page") page?: string
  ) {
    return this.angkorGate.listCustomers({
      type,
      search,
      page: page ? Number(page) : 1,
      limit: 20,
    });
  }

  @Post("customers")
  @RequirePermissions("customer:write")
  createCustomer(
    @Body()
    body: {
      type?: CustomerType;
      fullName: string;
      dateOfBirth: string;
      phone?: string;
      email?: string;
    }
  ) {
    return this.angkorGate.createCustomer(body);
  }

  @Get("employees")
  @RequirePermissions("employee:read")
  listEmployees(
    @Query("departmentCode") departmentCode?: string,
    @Query("search") search?: string
  ) {
    return this.angkorGate.listEmployees({
      status: "ACTIVE",
      departmentCode,
      search,
    });
  }

  @Post("webhooks")
  @Public()
  async handleWebhook(
    @Body() payload: Record<string, unknown>,
    @Headers("x-angkorgate-signature") signature?: string
  ) {
    const valid = await this.angkorGate.verifyWebhookSignature(
      JSON.stringify(payload),
      signature
    );
    if (!valid) {
      throw new UnauthorizedException("Invalid X-AngkorGate-Signature");
    }
    return { received: true, event: payload.event ?? "unknown" };
  }
}
