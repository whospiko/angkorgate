import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    LOGO_SIZE_MAX,
    LOGO_SIZE_MIN,
    SIDEBAR_LOGO_SIZE_MAX,
    SIDEBAR_LOGO_SIZE_MIN,
} from '../branding.constants';
import type { KubernetesEnvironmentHint } from '../../bootstrap/k8s-secret-resolver';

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

    @ApiPropertyOptional({
        description: `Configured login logo size in pixels (${LOGO_SIZE_MIN}..${LOGO_SIZE_MAX}) or null when unset`,
        minimum: LOGO_SIZE_MIN,
        maximum: LOGO_SIZE_MAX,
        nullable: true,
        example: null,
    })
    logoSize?: number | null;

    @ApiPropertyOptional({
        description: `Configured sidebar logo size in pixels (${SIDEBAR_LOGO_SIZE_MIN}..${SIDEBAR_LOGO_SIZE_MAX}) or null when unset`,
        minimum: SIDEBAR_LOGO_SIZE_MIN,
        maximum: SIDEBAR_LOGO_SIZE_MAX,
        nullable: true,
        example: null,
    })
    sidebarLogoSize?: number | null;

    @ApiPropertyOptional({ description: 'True when Core is running in zero-env Setup Mode awaiting DB/Cache/Admin setup' })
    setupMode?: boolean;

    @ApiPropertyOptional({ description: 'Pre-filled defaults for the Setup Mode installer', type: () => SetupStatusDefaultsDto })
    defaults?: SetupStatusDefaultsDto;

    @ApiPropertyOptional({ description: 'Detected in-cluster Kubernetes runtime hints during Setup Mode' })
    kubernetes?: KubernetesEnvironmentHint;
}
