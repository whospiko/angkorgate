import { IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class TransferRbacWorkspaceDto {
    @ApiProperty({
        description: 'Target workspace UUID or slug to transfer this RBAC item to',
        example: 'sokha-labs',
    })
    @IsString()
    @IsNotEmpty()
    targetTenantId: string;

    @ApiPropertyOptional({
        description:
            'Optional target appCode inside target workspace (pass null or "_global" to detach to workspace-global; omit to keep existing appCode)',
        nullable: true,
        example: null,
    })
    @IsOptional()
    @IsString()
    appCode?: string | null;
}
