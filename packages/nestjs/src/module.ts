import {
  type DynamicModule,
  Module,
  type ModuleMetadata,
  type Provider,
  type Type,
} from "@nestjs/common";
import { ANGKORGATE_OPTIONS } from "./constants";
import {
  AngkorGateAuthGuard,
  AngkorGatePermissionsGuard,
  AngkorGateRolesGuard,
  AngkorGateWebhookGuard,
} from "./guards";
import { AngkorGateService, type AngkorGateModuleOptions } from "./service";

export interface AngkorGateOptionsFactory {
  createAngkorGateOptions():
    | Promise<AngkorGateModuleOptions>
    | AngkorGateModuleOptions;
}

export interface AngkorGateModuleAsyncOptions
  extends Pick<ModuleMetadata, "imports"> {
  isGlobal?: boolean;
  inject?: unknown[];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  useFactory?: (
    ...args: any[]
  ) => Promise<AngkorGateModuleOptions> | AngkorGateModuleOptions;
  useClass?: Type<AngkorGateOptionsFactory>;
  useExisting?: Type<AngkorGateOptionsFactory>;
}

const CORE_PROVIDERS: Provider[] = [
  AngkorGateService,
  AngkorGateAuthGuard,
  AngkorGateRolesGuard,
  AngkorGatePermissionsGuard,
  AngkorGateWebhookGuard,
];

function createAsyncOptionsProviders(
  options: AngkorGateModuleAsyncOptions
): Provider[] {
  if (options.useFactory) {
    return [
      {
        provide: ANGKORGATE_OPTIONS,
        useFactory: options.useFactory,
        inject: (options.inject ?? []) as never[],
      },
    ];
  }

  if (options.useExisting) {
    return [
      {
        provide: ANGKORGATE_OPTIONS,
        useFactory: (factory: AngkorGateOptionsFactory) =>
          factory.createAngkorGateOptions(),
        inject: [options.useExisting],
      },
    ];
  }

  if (options.useClass) {
    return [
      {
        provide: ANGKORGATE_OPTIONS,
        useFactory: (factory: AngkorGateOptionsFactory) =>
          factory.createAngkorGateOptions(),
        inject: [options.useClass],
      },
      {
        provide: options.useClass,
        useClass: options.useClass,
      },
    ];
  }

  throw new Error(
    "AngkorGateModule.forRootAsync requires useFactory, useClass, or useExisting"
  );
}

@Module({})
export class AngkorGateModule {
  static forRoot(options: AngkorGateModuleOptions): DynamicModule {
    return {
      module: AngkorGateModule,
      global: options.isGlobal ?? false,
      providers: [
        { provide: ANGKORGATE_OPTIONS, useValue: options },
        ...CORE_PROVIDERS,
      ],
      exports: [ANGKORGATE_OPTIONS, ...CORE_PROVIDERS],
    };
  }

  static forRootAsync(options: AngkorGateModuleAsyncOptions): DynamicModule {
    const asyncProviders = createAsyncOptionsProviders(options);

    return {
      module: AngkorGateModule,
      global: options.isGlobal ?? false,
      imports: options.imports ?? [],
      providers: [...asyncProviders, ...CORE_PROVIDERS],
      exports: [ANGKORGATE_OPTIONS, ...CORE_PROVIDERS],
    };
  }
}
