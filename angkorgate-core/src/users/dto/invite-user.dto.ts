import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsArray,
    IsEmail,
    IsInt,
    IsOptional,
    IsString,
    Max,
    Min,
} from 'class-validator';

export class InviteUserDto {
    @ApiProperty({
        description: 'Email address of the user to invite',
        example: 'new.staff@angkorgate.local',
    })
    @IsEmail()
    email: string;

    @ApiPropertyOptional({
        description: 'Role codes to assign to the invited user',
        example: ['DOCTOR'],
        type: [String],
    })
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    roles?: string[];

    @ApiPropertyOptional({
        description: 'Application codes to assign to the invited user',
        example: ['clinic-prod'],
        type: [String],
    })
    @IsOptional()
    @IsArray()
    @IsString({ each: true })
    appCodes?: string[];

    @ApiPropertyOptional({
        description: 'Invitation link expiration in hours (1–168)',
        default: 72,
        example: 72,
    })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Max(168)
    expiresInHours?: number;
}
