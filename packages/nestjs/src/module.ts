import {
  type DynamicModule,
  Module,
  type ModuleMetadata,
  type Provider,
} from "@nestjs/common";
import { ANGKORGATE_OPTIONS } from "./constants";
import {
  AngkorGateAuthGuard,
  AngkorGatePermissionsGuard,
  AngkorGateRolesGuard,
} from "./guards";
import { AngkorGateService, type AngkorGateModuleOptions } from "./service";

export interface AngkorGateModuleAsyncOptions
  extends Pick<ModuleMetadata, "imports"> {
  isGlobal?: boolean;
  inject?: unknown[];
  useFactory: (
    ...args: never[]
  ) => Promise<AngkorGateModuleOptions> | AngkorGateModuleOptions;
}

@Module({})
export class AngkorGateModule {
  static forRoot(options: AngkorGateModuleOptions): DynamicModule {
    return {
      module: AngkorGateModule,
      global: options.isGlobal ?? false,
      providers: [
        { provide: ANGKORGATE_OPTIONS, useValue: options },
        AngkorGateService,
        AngkorGateAuthGuard,
        AngkorGateRolesGuard,
        AngkorGatePermissionsGuard,
      ],
      exports: [
        ANGKORGATE_OPTIONS,
        AngkorGateService,
        AngkorGateAuthGuard,
        AngkorGateRolesGuard,
        AngkorGatePermissionsGuard,
      ],
    };
  }

  static forRootAsync(options: AngkorGateModuleAsyncOptions): DynamicModule {
    const asyncOptionsProvider: Provider = {
      provide: ANGKORGATE_OPTIONS,
      useFactory: options.useFactory,
      inject: (options.inject ?? []) as never[],
    };

    return {
      module: AngkorGateModule,
      global: options.isGlobal ?? false,
      imports: options.imports ?? [],
      providers: [
        asyncOptionsProvider,
        AngkorGateService,
        AngkorGateAuthGuard,
        AngkorGateRolesGuard,
        AngkorGatePermissionsGuard,
      ],
      exports: [
        ANGKORGATE_OPTIONS,
        AngkorGateService,
        AngkorGateAuthGuard,
        AngkorGateRolesGuard,
        AngkorGatePermissionsGuard,
      ],
    };
  }
}
