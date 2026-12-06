import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';
import { IsStrongPassword } from '../validators/is-strong-password.validator';

export class AcceptInviteDto {
    @ApiProperty({
        description: 'Invitation token received via email',
        example: 'a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6',
    })
    @IsString()
    @MinLength(20)
    token: string;

    @ApiProperty({
        description: 'New password meeting strong password policy (min 10 chars, upper, lower, digit, symbol)',
        example: 'StrongPass!2026',
    })
    @IsString()
    @IsStrongPassword()
    password: string;
}
