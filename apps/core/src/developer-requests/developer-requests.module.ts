import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditModule } from '../audit/audit.module';
import { RbacModule } from '../rbac/rbac.module';
import { UserRole } from '../rbac/entities/user-role.entity';
import { User } from '../users/entities/user.entity';
import { AppNotification } from './entities/app-notification.entity';
import { DeveloperRequest } from './entities/developer-request.entity';
import { DeveloperRequestsController } from './controllers/developer-requests.controller';
import { NotificationsController } from './controllers/notifications.controller';
import { DeveloperRequestsService } from './services/developer-requests.service';
import { InAppNotificationsService } from './services/in-app-notifications.service';

@Module({
    imports: [
        TypeOrmModule.forFeature([DeveloperRequest, AppNotification, UserRole, User]),
        RbacModule,
        AuditModule,
    ],
    controllers: [DeveloperRequestsController, NotificationsController],
    providers: [DeveloperRequestsService, InAppNotificationsService],
    exports: [DeveloperRequestsService, InAppNotificationsService],
})
export class DeveloperRequestsModule {}
