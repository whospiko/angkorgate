import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Tenant } from './entities/tenant.entity';
import { TenantMember } from './entities/tenant-member.entity';
import { TenantsService } from './tenants.service';
import { TenantScopeService } from './tenant-scope.service';
import { TenantsController } from './tenants.controller';
import { AppSetting } from '../apps/entities/app-setting.entity';
import { UserAppAccess } from '../apps/entities/user-app-access.entity';
import { User } from '../users/entities/user.entity';
import { UserRole } from '../rbac/entities/user-role.entity';

@Global()
@Module({
    imports: [
        TypeOrmModule.forFeature([
            Tenant,
            TenantMember,
            AppSetting,
            UserAppAccess,
            User,
            UserRole,
        ]),
    ],
    controllers: [TenantsController],
    providers: [TenantsService, TenantScopeService],
    exports: [TenantsService, TenantScopeService, TypeOrmModule],
})
export class TenantsModule {}
