import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SetupStatusDefaultsDto {
    @ApiPropertyOptional({ description: 'Default public Server Base URL', example: 'http://localhost:8080' })
    serverUrl?: string;

    @ApiPropertyOptional({ description: 'Default database engine', enum: ['postgres', 'sqlite'] })
    dbType?: 'postgres' | 'sqlite';

    @ApiPropertyOptional({ description: 'Default SQLite storage path', example: '/data/angkorgate.sqlite' })
    sqlitePath?: string;

    @ApiPropertyOptional({ description: 'Default cache provider', enum: ['memory', 'redis'] })
    cacheProvider?: 'memory' | 'redis';
}

export class SetupStatusResponseDto {
    @ApiProperty({ description: 'Indicates if system initial setup has already been completed' })
    isInitialized: boolean;

    @ApiProperty({ description: 'Indicates if a Super Administrator account needs to be created' })
    requiresAdmin: boolean;

    @ApiProperty({ description: 'Configured application name', example: 'AngkorGate' })
    appName: string;

    @ApiPropertyOptional({ description: 'Configured application logo URL or base64 data URI' })
    logoUrl?: string | null;

    @ApiPropertyOptional({ description: 'True when Core is running in zero-env Setup Mode awaiting DB/Cache/Admin setup' })
    setupMode?: boolean;

    @ApiPropertyOptional({ description: 'Pre-filled defaults for the Setup Mode installer', type: () => SetupStatusDefaultsDto })
    defaults?: SetupStatusDefaultsDto;
}
