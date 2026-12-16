import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppSetting } from './entities/app-setting.entity';
import { UserAppAccess } from './entities/user-app-access.entity';
import { Scope } from '../scopes/entities/scope.entity';
import { AppsService } from './apps.service';
import { AppsController } from './apps.controller';
import { AppAccessModule } from './app-access.module';
import { RbacModule } from '../rbac/rbac.module';
import { ScopesModule } from '../scopes/scopes.module';
import { AuthModule } from '../auth/auth.module';

@Module({
    imports: [
        TypeOrmModule.forFeature([AppSetting, Scope, UserAppAccess]),
        AppAccessModule,
        RbacModule, // for PermissionsGuard
        ScopesModule,
        AuthModule,
    ],
    controllers: [AppsController],
    providers: [AppsService],
    exports: [AppsService, AppAccessModule], // OAuth + Auth + OIDC use it
})
export class AppsModule { }
