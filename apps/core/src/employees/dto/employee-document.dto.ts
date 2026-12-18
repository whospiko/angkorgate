import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
    IsIn,
    IsNotEmpty,
    IsOptional,
    IsString,
    Matches,
    MaxLength,
} from 'class-validator';
import type { EmployeeDocumentType } from '../entities/employee-document.entity';

export class UploadEmployeeDocumentDto {
    @ApiProperty({ example: 'Employment Contract 2026', maxLength: 150 })
    @IsString()
    @IsNotEmpty()
    @MaxLength(150)
    title: string;

    @ApiProperty({
        enum: ['contract', 'id_card', 'certificate', 'other'],
        example: 'contract',
    })
    @IsIn(['contract', 'id_card', 'certificate', 'other'])
    docType: EmployeeDocumentType;

    @ApiPropertyOptional({ example: '2027-06-30', description: 'YYYY-MM-DD' })
    @Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value))
    @IsOptional()
    @IsString()
    @Matches(/^\d{4}-\d{2}-\d{2}$/, {
        message: 'expiryDate must be in YYYY-MM-DD format',
    })
    expiryDate?: string;

    @ApiPropertyOptional({ example: 'Signed 1-year contract', maxLength: 2000 })
    @Transform(({ value }) => (typeof value === 'string' && value.trim() === '' ? undefined : value))
    @IsOptional()
    @IsString()
    @MaxLength(2000)
    notes?: string;
}
