import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    IsBoolean,
    IsEmail,
    IsIn,
    IsInt,
    IsNotEmpty,
    IsOptional,
    IsString,
    IsUrl,
    Max,
    MaxLength,
    Min,
    MinLength,
    ValidateIf,
    ValidateNested,
} from 'class-validator';
import {
    LOGO_SIZE_MAX,
    LOGO_SIZE_MIN,
    SIDEBAR_LOGO_SIZE_MAX,
    SIDEBAR_LOGO_SIZE_MIN,
} from '../branding.constants';
import { SetupKubernetesSecretDto } from '../../setup/dto/kubernetes-secret.dto';

export class SetupDatabaseConfigDto {
    @ApiProperty({ description: 'Database engine type', enum: ['postgres', 'sqlite'] })
    @IsIn(['postgres', 'sqlite'])
    type: 'postgres' | 'sqlite';

    @ApiPropertyOptional({ description: 'PostgreSQL host', example: 'angkorgate-db' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.host))
    @IsString()
    @MaxLength(255)
    host?: string;

    @ApiPropertyOptional({ description: 'PostgreSQL port', example: 5432 })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(65535)
    port?: number;

    @ApiPropertyOptional({ description: 'PostgreSQL username', example: 'angkorgate' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.username))
    @IsString()
    @MaxLength(128)
    username?: string;

    @ApiPropertyOptional({ description: 'PostgreSQL password' })
    @IsOptional()
    @IsString()
    @MaxLength(512)
    password?: string;

    @ApiPropertyOptional({ description: 'PostgreSQL database name', example: 'angkorgate' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.name))
    @IsString()
    @MaxLength(128)
    name?: string;

    @ApiPropertyOptional({ description: 'Enable PostgreSQL SSL/TLS', default: false })
    @IsOptional()
    @IsBoolean()
    ssl?: boolean;

    @ApiPropertyOptional({ description: 'SQLite file path', example: '/data/angkorgate.sqlite' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.sqlitePath))
    @IsString()
    @MaxLength(512)
    sqlitePath?: string;
}

export class SetupCacheConfigDto {
    @ApiProperty({ description: 'Cache provider', enum: ['memory', 'redis'] })
    @IsIn(['memory', 'redis'])
    provider: 'memory' | 'redis';

    @ApiPropertyOptional({ description: 'Redis host', example: 'angkorgate-redis' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.host))
    @IsString()
    @MaxLength(255)
    host?: string;

    @ApiPropertyOptional({ description: 'Redis port', example: 6379 })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(65535)
    port?: number;

    @ApiPropertyOptional({ description: 'Redis password' })
    @IsOptional()
    @IsString()
    @MaxLength(512)
    password?: string;

    @ApiPropertyOptional({ description: 'Redis DB index (0-15)', example: 0 })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    @Max(15)
    db?: number;

    @ApiPropertyOptional({ description: 'Redis key prefix', example: 'angkorgate:' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.keyPrefix))
    @IsString()
    @MaxLength(64)
    keyPrefix?: string;
}

export class InitialSetupDto {
    @ApiProperty({ description: 'Primary Super Administrator email address', example: 'admin@angkorgate.local' })
    @IsEmail({}, { message: 'A valid email address is required for administrator' })
    @IsNotEmpty()
    adminEmail: string;

    @ApiProperty({ description: 'Primary Super Administrator password (min 8 characters)', minLength: 8 })
    @IsString()
    @MinLength(8, { message: 'Password must be at least 8 characters long' })
    adminPassword: string;

    @ApiPropertyOptional({ description: 'Confirmation password for client validation' })
    @IsOptional()
    @IsString()
    confirmPassword?: string;

    @ApiPropertyOptional({ description: 'Administrator full display name', example: 'System Administrator' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.adminName))
    @IsString()
    @MaxLength(100)
    adminName?: string;

    @ApiPropertyOptional({ description: 'Administrator phone number', example: '+85512345678' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.adminPhone))
    @IsString()
    @MaxLength(20)
    adminPhone?: string;

    // Branding / Content Management fields
    @ApiProperty({ description: 'Application display name', example: 'AngkorGate' })
    @IsString()
    @IsNotEmpty()
    @MinLength(2)
    @MaxLength(100)
    appName: string;

    @ApiPropertyOptional({ description: 'Application tagline / subtitle', example: 'Enterprise Identity & Access Management' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.appDescription))
    @IsString()
    @MaxLength(255)
    appDescription?: string;

    @ApiPropertyOptional({ description: 'Application Logo image URL or data URI' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.logoUrl))
    @IsString()
    logoUrl?: string;

    @ApiPropertyOptional({
        description: `Custom login logo size in pixels (${LOGO_SIZE_MIN}..${LOGO_SIZE_MAX}), or null for default`,
        minimum: LOGO_SIZE_MIN,
        maximum: LOGO_SIZE_MAX,
        nullable: true,
        example: null,
    })
    @IsOptional()
    @IsInt({ message: 'logoSize must be an integer number of pixels' })
    @Min(LOGO_SIZE_MIN, { message: `logoSize must be at least ${LOGO_SIZE_MIN}px` })
    @Max(LOGO_SIZE_MAX, { message: `logoSize must be at most ${LOGO_SIZE_MAX}px` })
    logoSize?: number | null;

    @ApiPropertyOptional({
        description: `Custom sidebar & header logo size in pixels (${SIDEBAR_LOGO_SIZE_MIN}..${SIDEBAR_LOGO_SIZE_MAX}), or null for default`,
        minimum: SIDEBAR_LOGO_SIZE_MIN,
        maximum: SIDEBAR_LOGO_SIZE_MAX,
        nullable: true,
        example: null,
    })
    @IsOptional()
    @IsInt({ message: 'sidebarLogoSize must be an integer number of pixels' })
    @Min(SIDEBAR_LOGO_SIZE_MIN, { message: `sidebarLogoSize must be at least ${SIDEBAR_LOGO_SIZE_MIN}px` })
    @Max(SIDEBAR_LOGO_SIZE_MAX, { message: `sidebarLogoSize must be at most ${SIDEBAR_LOGO_SIZE_MAX}px` })
    sidebarLogoSize?: number | null;

    @ApiPropertyOptional({ description: 'Application Favicon image URL or data URI' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.faviconUrl))
    @IsString()
    faviconUrl?: string;

    @ApiPropertyOptional({ description: 'Organization or Company name', example: 'AngkorGate Team' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.organizationName))
    @IsString()
    @MaxLength(150)
    organizationName?: string;

    @ApiPropertyOptional({ description: 'Support email address', example: 'support@angkorgate.local' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.supportEmail))
    @IsEmail({}, { message: 'Please provide a valid support email address' })
    supportEmail?: string;

    @ApiPropertyOptional({ description: 'Footer copyright or note', example: '© 2026 AngkorGate Open Source' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.footerText))
    @IsString()
    @MaxLength(255)
    footerText?: string;

    @ApiPropertyOptional({ description: 'Public Server Base URL (e.g. https://auth.example.com)', example: 'https://auth.example.com' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.serverUrl))
    @IsUrl(
        { require_tld: false, protocols: ['http', 'https'], require_protocol: true },
        { message: 'Server Base URL must be a valid http:// or https:// URL' },
    )
    @MaxLength(512)
    serverUrl?: string;

    @ApiPropertyOptional({ description: 'Database configuration (used in zero-env Setup Mode)', type: () => SetupDatabaseConfigDto })
    @IsOptional()
    @ValidateNested()
    @Type(() => SetupDatabaseConfigDto)
    database?: SetupDatabaseConfigDto;

    @ApiPropertyOptional({ description: 'Cache configuration (used in zero-env Setup Mode)', type: () => SetupCacheConfigDto })
    @IsOptional()
    @ValidateNested()
    @Type(() => SetupCacheConfigDto)
    cache?: SetupCacheConfigDto;

    @ApiPropertyOptional({
        description: 'Optional Kubernetes Secret link to hydrate credentials on startup',
        type: () => SetupKubernetesSecretDto,
    })
    @IsOptional()
    @ValidateNested()
    @Type(() => SetupKubernetesSecretDto)
    kubernetesSecret?: SetupKubernetesSecretDto;
}
