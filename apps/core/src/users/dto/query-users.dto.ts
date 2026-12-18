import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class QueryUsersDto {
    @ApiPropertyOptional({
        description: 'Page number for pagination',
        default: 1,
        example: 1,
    })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    page?: number = 1;

    @ApiPropertyOptional({
        description: 'Number of items per page',
        default: 20,
        example: 20,
    })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(100)
    limit?: number = 20;

    @ApiPropertyOptional({
        description: 'Search substring matching email or phone number',
        example: 'john',
    })
    @IsOptional()
    @IsString()
    search?: string;

    @ApiPropertyOptional({
        description: 'Filter by user active status',
        example: true,
    })
    @IsOptional()
    @Type(() => Boolean)
    @IsBoolean()
    isActive?: boolean;

    @ApiPropertyOptional({
        description: 'Filter by email verification status',
        example: true,
    })
    @IsOptional()
    @Type(() => Boolean)
    @IsBoolean()
    isEmailVerified?: boolean;

    @ApiPropertyOptional({
        description: 'Filter by assigned application code (use "_global" for users with no explicit app assignments)',
        example: 'clinic-app',
    })
    @IsOptional()
    @IsString()
    appCode?: string;

    @ApiPropertyOptional({
        description: 'Comma-separated list of fields to include in response projection',
        example: 'id,email,fullName,roles,isActive',
    })
    @IsOptional()
    @IsString()
    fields?: string;
}
