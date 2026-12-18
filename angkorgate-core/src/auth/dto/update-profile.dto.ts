import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, MaxLength, ValidateIf } from 'class-validator';

export class UpdateProfileDto {
    @ApiPropertyOptional({
        description: 'Updated full name of the user',
        example: 'Dara Sok',
        maxLength: 150,
    })
    @IsOptional()
    @IsString()
    @MaxLength(150)
    fullName?: string;

    @ApiPropertyOptional({
        description: 'Updated phone number in international format',
        example: '+85512345678',
    })
    @IsOptional()
    @IsString()
    @Matches(/^\+?[0-9]{8,20}$/, { message: 'phone must be a valid international phone number' })
    phone?: string;

    @ApiPropertyOptional({
        description: 'Updated profile avatar URL (pass null or empty string to generate a new cute default avatar)',
        example: '/auth/avatars/cute/cute-a1b2c3d4.svg',
        nullable: true,
    })
    @IsOptional()
    @ValidateIf((o) => o.avatarUrl !== undefined && o.avatarUrl !== null && o.avatarUrl !== '')
    @IsString()
    @MaxLength(2048)
    avatarUrl?: string | null;
}
