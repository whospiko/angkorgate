import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsDateString,
    IsIn,
    IsOptional,
    IsString,
    IsUUID,
    Matches,
    MaxLength,
    ValidateIf,
} from 'class-validator';

export class CreateEmployeeDto {
    @ApiPropertyOptional({
        description: 'UUID of associated user account',
        example: '123e4567-e89b-12d3-a456-426614174000',
    })
    @IsOptional()
    @IsUUID()
    userId?: string;

    @ApiPropertyOptional({
        description: 'Unique employee ID code (auto-generated as EMP-0001 if omitted)',
        example: 'EMP-001',
        maxLength: 30,
    })
    @IsOptional()
    @IsString()
    @MaxLength(30)
    employeeCode?: string;

    @ApiProperty({
        description: 'Employee full legal or display name',
        example: 'Jane Smith',
        maxLength: 150,
    })
    @IsString()
    @MaxLength(150)
    fullName: string;

    @ApiPropertyOptional({
        description: 'Gender identity',
        enum: ['MALE', 'FEMALE', 'OTHER'],
        example: 'FEMALE',
    })
    @IsOptional()
    @IsIn(['MALE', 'FEMALE', 'OTHER'])
    gender?: 'MALE' | 'FEMALE' | 'OTHER';

    @ApiPropertyOptional({
        description: 'Date of birth in YYYY-MM-DD format',
        example: '1992-05-20',
    })
    @IsOptional()
    @IsDateString()
    dateOfBirth?: string;

    @ApiPropertyOptional({
        description: 'National identification or passport number',
        example: 'NID987654321',
        maxLength: 50,
    })
    @IsOptional()
    @IsString()
    @MaxLength(50)
    nationalId?: string;

    @ApiPropertyOptional({
        description: 'Contact phone number',
        example: '+85512345678',
        maxLength: 20,
    })
    @IsOptional()
    @IsString()
    @MaxLength(20)
    phone?: string;

    @ApiPropertyOptional({
        description: 'Residential address',
        example: 'Phnom Penh, Cambodia',
    })
    @IsOptional()
    @IsString()
    address?: string;

    @ApiPropertyOptional({
        description: 'Employee avatar image URL',
        example: 'https://cdn.example.com/avatars/emp1.jpg',
    })
    @IsOptional()
    @IsString()
    avatarUrl?: string;

    @ApiPropertyOptional({
        description: 'Employment start / hire date in YYYY-MM-DD format',
        example: '2024-01-01',
    })
    @IsOptional()
    @IsDateString()
    hireDate?: string;

    @ApiPropertyOptional({
        description: 'Employment contract type',
        enum: ['FULL_TIME', 'PART_TIME', 'CONTRACTOR', 'INTERN'],
        default: 'FULL_TIME',
    })
    @IsOptional()
    @IsIn(['FULL_TIME', 'PART_TIME', 'CONTRACTOR', 'INTERN'])
    employmentType?: 'FULL_TIME' | 'PART_TIME' | 'CONTRACTOR' | 'INTERN';

    @ApiPropertyOptional({
        description: 'Direct reporting manager Employee UUID',
        nullable: true,
    })
    @IsOptional()
    @IsUUID()
    managerId?: string | null;

    @ApiPropertyOptional({
        description: 'Optional application client code this staff member belongs to (null for shared/global)',
        example: 'clinic-app',
        nullable: true,
    })
    @IsOptional()
    @ValidateIf((_, v) => v !== null && v !== undefined && v !== '')
    @IsString()
    @Matches(/^[a-z][a-z0-9-]{1,49}$/, {
        message: 'appCode must be lowercase kebab-case (e.g. clinic-app)',
    })
    appCode?: string | null;
}
