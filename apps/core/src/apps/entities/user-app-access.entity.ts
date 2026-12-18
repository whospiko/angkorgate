import { colTimestamptz } from '../../common/utils/db-types.util';
import {
    Column,
    CreateDateColumn,
    Entity,
    JoinColumn,
    ManyToOne,
    PrimaryColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { AppSetting } from './app-setting.entity';

@Entity('user_app_access')
export class UserAppAccess {
    @PrimaryColumn({ name: 'user_id', type: 'uuid' })
    userId: string;

    @PrimaryColumn({ name: 'app_id', type: 'uuid' })
    appId: string;

    @CreateDateColumn({ name: 'assigned_at', type: colTimestamptz() })
    assignedAt: Date;

    @Column({ name: 'assigned_by', type: 'uuid', nullable: true })
    assignedBy: string | null;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'user_id' })
    user: User;

    @ManyToOne(() => AppSetting, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'app_id' })
    app: AppSetting;
}
