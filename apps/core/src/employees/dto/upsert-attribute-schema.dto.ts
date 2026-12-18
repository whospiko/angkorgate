import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class UpsertAttributeSchemaDto {
    @ApiProperty({ enum: ['EMPLOYEE_POSITION'], example: 'EMPLOYEE_POSITION' })
    @IsIn(['EMPLOYEE_POSITION'])
    targetType: 'EMPLOYEE_POSITION';

    @ApiProperty({ example: 'CLINIC', maxLength: 30 })
    @IsString()
    @MaxLength(30)
    domain: string;

    @ApiProperty({ example: 'license_number', maxLength: 100 })
    @IsString()
    @MaxLength(100)
    key: string;

    @ApiProperty({ enum: ['string', 'number', 'boolean', 'array<string>', 'object'], example: 'string' })
    @IsIn(['string', 'number', 'boolean', 'array<string>', 'object'])
    valueType: 'string' | 'number' | 'boolean' | 'array<string>' | 'object';

    @ApiPropertyOptional({ default: false })
    @IsOptional()
    @IsBoolean()
    isRequired?: boolean;

    @ApiPropertyOptional({ example: 'Practitioner license identifier' })
    @IsOptional()
    @IsString()
    description?: string;
}
