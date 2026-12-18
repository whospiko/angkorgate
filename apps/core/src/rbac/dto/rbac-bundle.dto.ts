import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    IsArray,
    IsBoolean,
    IsOptional,
    IsString,
    Matches,
    MaxLength,
    ValidateIf,
    ValidateNested,
} from 'class-validator';
import { CreatePermissionDto } from './create-permission.dto';

export class ImportRoleDto {
    @ApiProperty({
        description: 'Unique role code in UPPER_SNAKE_CASE',
        example: 'CLINIC_MANAGER',
    })
    @IsString()
    @MaxLength(50)
    @Matches(/^[A-Z][A-Z0-9_]{1,49}$/, {
        message: 'Role code must be UPPER_SNAKE_CASE (e.g. CLINIC_MANAGER)',
    })
    code: string;

    @ApiProperty({
        description: 'Human-readable role name',
        example: 'Clinic Manager',
    })
    @IsString()
    @MaxLength(100)
    name: string;

    @ApiPropertyOptional({
        description: 'Application scope code (null or omitted for Platform Global)',
        example: 'clinic-app',
        nullable: true,
    })
    @ValidateIf((_, value) => value !== null && value !== undefined && value !== '')
    @IsString()
    @Matches(/^[a-z][a-z0-9-]{1,49}$/, {
        message: 'appCode must be lowercase kebab-case (e.g. clinic-app)',
    })
    appCode?: string | null;

    @ApiPropertyOptional({
        description: 'Role description',
        nullable: true,
    })
    @IsOptional()
    @IsString()
    @MaxLength(255)
    description?: string | null;

    @ApiPropertyOptional({
        description: 'Permission codes assigned to this role',
        type: [String],
        example: ['clinic:patients:read', 'clinic:patients:write'],
    })
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    permissions?: string[];
}

export class ImportRbacBundleDto {
    @ApiPropertyOptional({
        description: 'Permissions to create idempotently',
        type: [CreatePermissionDto],
    })
    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => CreatePermissionDto)
    permissions?: CreatePermissionDto[];

    @ApiPropertyOptional({
        description: 'Custom roles to create or update with permission bindings',
        type: [ImportRoleDto],
    })
    @IsOptional()
    @IsArray()
    @ValidateNested({ each: true })
    @Type(() => ImportRoleDto)
    roles?: ImportRoleDto[];

    @ApiPropertyOptional({
        description: 'Update name, description, and appCode on existing non-system roles',
        default: true,
    })
    @IsOptional()
    @IsBoolean()
    updateExistingRoles?: boolean;
}
