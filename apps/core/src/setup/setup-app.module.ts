import { DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER, APP_INTERCEPTOR } from '@nestjs/core';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { TransformInterceptor } from '../common/interceptors/transform.interceptor';
import { SetupController } from './setup.controller';
import {
    SETUP_RUNTIME_BRIDGE,
    SetupModeService,
    type SetupRuntimeBridge,
} from './setup-mode.service';

@Module({
    controllers: [SetupController],
    providers: [
        SetupModeService,
        { provide: APP_FILTER, useClass: AllExceptionsFilter },
        { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
    ],
})
export class SetupAppModule {
    static forRoot(bridge?: SetupRuntimeBridge): DynamicModule {
        return {
            module: SetupAppModule,
            controllers: [SetupController],
            providers: [
                SetupModeService,
                ...(bridge ? [{ provide: SETUP_RUNTIME_BRIDGE, useValue: bridge }] : []),
                { provide: APP_FILTER, useClass: AllExceptionsFilter },
                { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
            ],
        };
    }
}
