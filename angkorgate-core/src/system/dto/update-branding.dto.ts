import { ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsBoolean,
    IsEmail,
    IsObject,
    IsOptional,
    IsString,
    MaxLength,
    MinLength,
    ValidateIf,
} from 'class-validator';

export class UpdateBrandingDto {
    @ApiPropertyOptional({ description: 'Application display name', example: 'AngkorGate' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.appName))
    @IsString()
    @MinLength(2)
    @MaxLength(100)
    appName?: string;

    @ApiPropertyOptional({ description: 'Application tagline or subtitle' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.appDescription))
    @IsString()
    @MaxLength(255)
    appDescription?: string;

    @ApiPropertyOptional({ description: 'Application logo image URL or base64 data URI' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.logoUrl))
    @IsString()
    logoUrl?: string;

    @ApiPropertyOptional({ description: 'Application favicon URL or base64 data URI' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.faviconUrl))
    @IsString()
    faviconUrl?: string;

    @ApiPropertyOptional({ description: 'Organization or Company name' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.organizationName))
    @IsString()
    @MaxLength(150)
    organizationName?: string;

    @ApiPropertyOptional({ description: 'Support contact email' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.supportEmail))
    @IsEmail({}, { message: 'Please provide a valid support email address' })
    supportEmail?: string;

    @ApiPropertyOptional({ description: 'Footer copyright or credit text' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.footerText))
    @IsString()
    @MaxLength(255)
    footerText?: string;

    @ApiPropertyOptional({ description: 'Allowed role codes permitted to access the administrative dashboard', example: ['ADMIN'], isArray: true })
    @IsOptional()
    @IsString({ each: true })
    allowedDashboardRoles?: string[];

    @ApiPropertyOptional({ description: 'Enable ERP & HR modules (Directory, Customers CRM, Attendance, Leave Queue) in the console', default: true })
    @IsOptional()
    @IsBoolean()
    enableErpHrModules?: boolean;

    @ApiPropertyOptional({
        description: 'Optional per-section role allowlist controlling which roles see each console sidebar group',
        example: { identity: ['SUPER_ADMIN', 'ADMIN'], hr: ['SUPER_ADMIN', 'ADMIN', 'HR', 'MANAGER'] },
    })
    @IsOptional()
    @IsObject()
    sidebarGroupRoles?: Record<string, string[]>;
}
