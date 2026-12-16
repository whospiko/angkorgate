import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    ArrayNotEmpty,
    IsArray,
    IsOptional,
    IsString,
    Matches,
    MaxLength,
    ValidateNested,
} from 'class-validator';

export class CreatePermissionDto {
    @ApiProperty({
        description: 'Unique permission code in format resource:action or app:resource:action',
        example: 'clinic:patients:read',
        pattern: '^[a-z][a-z0-9_-]*:[a-z][a-z0-9_]*(:[a-z][a-z0-9_]*)?$',
    })
    @IsString()
    @MaxLength(100)
    @Matches(/^[a-z][a-z0-9_-]*:[a-z][a-z0-9_]*(:[a-z][a-z0-9_]*)?$/, {
        message: 'code must be resource:action or app:resource:action (e.g. clinic:patients:read)',
    })
    code: string;

    @ApiPropertyOptional({
        description: 'Optional application code this permission is scoped to (null for global platform permissions)',
        example: 'angkorsmile-web',
    })
    @IsOptional()
    @IsString()
    @Matches(/^[a-z][a-z0-9-]{1,49}$/, {
        message: 'appCode must be lowercase kebab-case (e.g. angkorsmile-web)',
    })
    appCode?: string;

    @ApiProperty({
        description: 'The resource this permission applies to',
        example: 'patients',
        maxLength: 50,
    })
    @IsString()
    @MaxLength(50)
    resource: string;

    @ApiProperty({
        description: 'The action allowed on the resource',
        example: 'read',
        maxLength: 50,
    })
    @IsString()
    @MaxLength(50)
    action: string;

    @ApiPropertyOptional({
        description: 'A human-readable description of the permission',
        example: 'Allows reading patient records',
    })
    @IsOptional()
    @IsString()
    description?: string;
}

export class BulkCreatePermissionsDto {
    @ApiProperty({ type: [CreatePermissionDto] })
    @IsArray()
    @ArrayNotEmpty()
    @ValidateNested({ each: true })
    @Type(() => CreatePermissionDto)
    permissions: CreatePermissionDto[];
}