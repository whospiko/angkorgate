import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './entities/user.entity';
import { UserInvitationToken } from '../auth/entities/user-invitation-token.entity';
import { UsersService } from './services/users.service';
import { UserInvitationService } from './services/user-invitation.service';
import { UsersController } from './controllers/users.controller';
import { RbacModule } from '../rbac/rbac.module';
import { ApiKeysModule } from '../api-keys/api-keys.module';
import { AppAccessModule } from '../apps/app-access.module';

@Module({
    imports: [
        TypeOrmModule.forFeature([User, UserInvitationToken]),
        RbacModule,
        ApiKeysModule,
        AppAccessModule,
    ],
    controllers: [
        UsersController
    ],
    providers: [
        UsersService,
        UserInvitationService
    ],
    exports: [
        UsersService,
        UserInvitationService
    ]
})
export class UsersModule { }