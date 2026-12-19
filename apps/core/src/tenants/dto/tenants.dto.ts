import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsBoolean,
    IsEmail,
    IsIn,
    IsOptional,
    IsString,
    IsUUID,
    Matches,
    MaxLength,
    MinLength,
    ValidateIf,
} from 'class-validator';
import { TENANT_MEMBER_ROLES, type TenantMemberRole } from '../entities/tenant-member.entity';

export class CreateTenantDto {
    @ApiProperty({
        description: 'Unique URL-friendly tenant/workspace slug (lowercase kebab-case)',
        example: 'sokha-labs',
    })
    @IsString()
    @MinLength(2)
    @MaxLength(60)
    @Matches(/^[a-z0-9][a-z0-9-]{1,58}$/, {
        message: 'slug must be lowercase alphanumeric + hyphens, 2-60 chars (e.g. sokha-labs)',
    })
    slug: string;

    @ApiProperty({ description: 'Workspace / organization display name', example: 'Sokha Labs' })
    @IsString()
    @MinLength(2)
    @MaxLength(120)
    name: string;

    @ApiPropertyOptional({ description: 'Optional description' })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    description?: string;

    @ApiPropertyOptional({ description: 'Override owner user ID (platform admin only)' })
    @IsOptional()
    @IsUUID()
    ownerUserId?: string;

    @ApiPropertyOptional({ description: 'Tenant-level self-registration policy override', nullable: true })
    @IsOptional()
    @ValidateIf((_, v) => v !== null && v !== undefined)
    @IsBoolean()
    allowSelfRegistration?: boolean | null;

    @ApiPropertyOptional({ description: 'Tenant-level email verification requirement override', nullable: true })
    @IsOptional()
    @ValidateIf((_, v) => v !== null && v !== undefined)
    @IsBoolean()
    requireEmailVerification?: boolean | null;
}

export class UpdateTenantDto {
    @ApiPropertyOptional({ description: 'Workspace display name' })
    @IsOptional()
    @IsString()
    @MinLength(2)
    @MaxLength(120)
    name?: string;

    @ApiPropertyOptional({ description: 'Optional description', nullable: true })
    @IsOptional()
    @ValidateIf((_, v) => v !== null && v !== undefined)
    @IsString()
    @MaxLength(500)
    description?: string | null;

    @ApiPropertyOptional({ description: 'Whether workspace is active' })
    @IsOptional()
    @IsBoolean()
    isActive?: boolean;

    @ApiPropertyOptional({ description: 'Tenant-level self-registration override', nullable: true })
    @IsOptional()
    @ValidateIf((_, v) => v !== null && v !== undefined)
    @IsBoolean()
    allowSelfRegistration?: boolean | null;

    @ApiPropertyOptional({ description: 'Tenant-level email verification override', nullable: true })
    @IsOptional()
    @ValidateIf((_, v) => v !== null && v !== undefined)
    @IsBoolean()
    requireEmailVerification?: boolean | null;
}

export class AddTenantMemberDto {
    @ApiPropertyOptional({ description: 'Existing user UUID to add' })
    @IsOptional()
    @IsUUID()
    userId?: string;

    @ApiPropertyOptional({ description: 'Existing user email to add' })
    @IsOptional()
    @IsEmail()
    email?: string;

    @ApiPropertyOptional({
        description: 'Workspace membership role',
        enum: TENANT_MEMBER_ROLES,
        default: 'DEVELOPER',
    })
    @IsOptional()
    @IsIn(TENANT_MEMBER_ROLES)
    role?: TenantMemberRole;
}

export class UpdateTenantMemberDto {
    @ApiProperty({ description: 'Updated workspace role', enum: TENANT_MEMBER_ROLES })
    @IsIn(TENANT_MEMBER_ROLES)
    role: TenantMemberRole;
}
