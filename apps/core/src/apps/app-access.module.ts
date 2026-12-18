import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Employee } from '../employees/entities/employee.entity';
import { User } from '../users/entities/user.entity';
import { AppSetting } from './entities/app-setting.entity';
import { UserAppAccess } from './entities/user-app-access.entity';
import { UserAppAccessService } from './user-app-access.service';

@Module({
    imports: [
        TypeOrmModule.forFeature([UserAppAccess, AppSetting, User, Employee]),
    ],
    providers: [UserAppAccessService],
    exports: [UserAppAccessService],
})
export class AppAccessModule {}
