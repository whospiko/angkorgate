import { Module } from "@nestjs/common";
import { TypeOrmModule } from "@nestjs/typeorm";
import { Department } from "./entities/department.entity";
import { JobTitle } from "./entities/job-title.entity";
import { Employee } from "./entities/employee.entity";
import { EmployeePosition } from "./entities/employee-position.entity";
import { EmployeeAttribute } from "./entities/employee-attribute.entity";
import { WorkSchedule } from "./entities/work-schedule.entity";
import { ScheduleOverride } from "./entities/schedule-override.entity";
import { LeaveRequest } from "./entities/leave-request.entity";
import { LeavePolicy } from "./entities/leave-policy.entity";
import { PublicHoliday } from "./entities/public-holiday.entity";
import { AttendanceLog } from "./entities/attendance-log.entity";
import { AttendancePolicy } from "./entities/attendance-policy.entity";
import { EmployeeDocument } from "./entities/employee-document.entity";
import { AttributeSchema } from "./entities/attribute-schema.entity";
import { User } from "../users/entities/user.entity";
import { UsersModule } from "../users/users.module";
import { RbacModule } from "../rbac/rbac.module";
import { ApiKeysModule } from "../api-keys/api-keys.module";
import { AppAccessModule } from "../apps/app-access.module";
import { DepartmentsController } from "./controllers/departments.controller";
import { JobTitlesController } from "./controllers/job-titles.controller";
import { EmployeeSelfServiceController } from "./controllers/employee-self-service.controller";
import { RosterController } from "./controllers/roster.controller";
import { AttendancePoliciesController } from "./controllers/attendance-policies.controller";
import { EmployeesController } from "./controllers/employees.controller";
import { PositionsController } from "./controllers/positions.controller";
import { SchedulesController } from "./controllers/schedules.controller";
import { LeaveRequestsController } from "./controllers/leave-requests.controller";
import { PublicHolidaysController } from "./controllers/public-holidays.controller";
import { EmployeeDocumentsController } from "./controllers/employee-documents.controller";
import { AttributeSchemasController } from "./controllers/attribute-schemas.controller";
import { DepartmentsService } from "./services/departments.service";
import { JobTitlesService } from "./services/job-titles.service";
import { EmployeesService } from "./services/employees.service";
import { PositionsService } from "./services/positions.service";
import { SchedulesService } from "./services/schedules.service";
import { LeaveRequestsService } from "./services/leave-requests.service";
import { PublicHolidaysService } from "./services/public-holidays.service";
import { EmployeeDocumentsService } from "./services/employee-documents.service";
import { AttributeSchemasService } from "./services/attribute-schemas.service";

@Module({
    imports: [
        TypeOrmModule.forFeature([
            Department,
            JobTitle,
            Employee,
            EmployeePosition,
            EmployeeAttribute,
            WorkSchedule,
            ScheduleOverride,
            LeaveRequest,
            LeavePolicy,
            PublicHoliday,
            AttendanceLog,
            AttendancePolicy,
            EmployeeDocument,
            AttributeSchema,
            User, // ← for FK on employee.userId
        ]),
        UsersModule, // ✅ for UsersService.exists() / getEmail() in employees.service
        RbacModule,  // ✅ for PermissionsGuard in controllers
        ApiKeysModule, // ✅ for UnifiedAuthGuard in controllers
        AppAccessModule, // ✅ for validating appCode & syncing user_app_access
    ],
    controllers: [
        DepartmentsController,
        JobTitlesController,
        EmployeeSelfServiceController,
        RosterController,
        AttendancePoliciesController,
        PublicHolidaysController,
        EmployeeDocumentsController,
        AttributeSchemasController,
        EmployeesController,
        PositionsController,
        SchedulesController,
        LeaveRequestsController,
    ],
    providers: [
        DepartmentsService,
        JobTitlesService,
        EmployeesService,
        PositionsService,
        SchedulesService,
        LeaveRequestsService,
        PublicHolidaysService,
        EmployeeDocumentsService,
        AttributeSchemasService,
    ],
    exports: [
        EmployeesService,
        SchedulesService,
        LeaveRequestsService,
        PublicHolidaysService,
        EmployeeDocumentsService,
        AttributeSchemasService,
        DepartmentsService,
        JobTitlesService,
    ],
})
export class EmployeesModule { }
