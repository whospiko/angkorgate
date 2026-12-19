import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsBoolean,
    IsNotEmpty,
    IsOptional,
    IsString,
    Matches,
    MaxLength,
    ValidateIf,
} from 'class-validator';

export class CreatePublicHolidayDto {
    @ApiProperty({ description: 'Holiday date (YYYY-MM-DD)', example: '2026-04-14' })
    @IsString()
    @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date must be in YYYY-MM-DD format' })
    date: string;

    @ApiProperty({ description: 'Holiday name', example: 'Khmer New Year' })
    @IsString()
    @IsNotEmpty()
    @MaxLength(150)
    name: string;

    @ApiPropertyOptional({ description: 'Optional description' })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    description?: string;

    @ApiPropertyOptional({ description: 'Whether the holiday recurs annually on the same month/day', default: false })
    @IsOptional()
    @IsBoolean()
    isRecurring?: boolean;

    @ApiPropertyOptional({
        description: 'Optional application client code this holiday applies to (null for global/all apps)',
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
