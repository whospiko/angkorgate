import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RuntimeSetting } from './entities/runtime-setting.entity';
import { RuntimeConfigService } from './services/runtime-config.service';
import { TelegramAlertService } from './services/telegram-alert.service';

@Global()
@Module({
    imports: [TypeOrmModule.forFeature([RuntimeSetting])],
    providers: [RuntimeConfigService, TelegramAlertService],
    exports: [RuntimeConfigService, TelegramAlertService],
})
export class RuntimeConfigModule { }
