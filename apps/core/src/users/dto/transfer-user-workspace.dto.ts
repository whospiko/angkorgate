import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class TransferUserWorkspaceDto {
    @ApiProperty({
        description: 'Target workspace UUID or slug to transfer this user to',
        example: 'sokha-labs',
    })
    @IsString()
    @IsNotEmpty()
    targetTenantId: string;

    @ApiPropertyOptional({
        description:
            'Optional source workspace UUID or slug to remove membership from (defaults to active workspace or primaryTenantId)',
        example: 'default',
    })
    @IsOptional()
    @IsString()
    sourceTenantId?: string;
}
