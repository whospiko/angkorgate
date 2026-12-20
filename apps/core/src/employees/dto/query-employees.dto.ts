import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class QueryEmployeesDto {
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
        description: 'Filter by employment status',
        enum: ['ACTIVE', 'ON_LEAVE', 'RESIGNED', 'TERMINATED'],
        example: 'ACTIVE',
    })
    @IsOptional()
    @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
    @IsIn(['ACTIVE', 'ON_LEAVE', 'RESIGNED', 'TERMINATED'])
    status?: string;

    @ApiPropertyOptional({
        description: 'Filter by employment contract type',
        enum: ['FULL_TIME', 'PART_TIME', 'CONTRACTOR', 'INTERN'],
        example: 'FULL_TIME',
    })
    @IsOptional()
    @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
    @IsIn(['FULL_TIME', 'PART_TIME', 'CONTRACTOR', 'INTERN'])
    employmentType?: string;

    @ApiPropertyOptional({
        description: 'Filter by department code',
        example: 'CARDIOLOGY',
    })
    @IsOptional()
    @IsString()
    departmentCode?: string;

    @ApiPropertyOptional({
        description: 'Filter by job title code',
        example: 'CHIEF_PHYSICIAN',
    })
    @IsOptional()
    @IsString()
    jobTitleCode?: string;

    @ApiPropertyOptional({
        description: 'Filter by application client code (_global for shared/platform-wide)',
        example: 'clinic-app',
    })
    @IsOptional()
    @IsString()
    appCode?: string;

    @ApiPropertyOptional({
        description: 'Search by full name, employeeCode, or phone number',
        example: 'Dara',
    })
    @IsOptional()
    @IsString()
    search?: string;

    @ApiPropertyOptional({
        description: 'Comma-separated list of fields to include in response projection',
        example: 'id,employeeCode,fullName,employmentStatus,employmentType,appCode',
    })
    @IsOptional()
    @IsString()
    fields?: string;
}
