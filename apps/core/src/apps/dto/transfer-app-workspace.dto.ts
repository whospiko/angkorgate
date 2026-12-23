import { IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class TransferAppWorkspaceDto {
    @ApiProperty({
        description: 'Target workspace UUID or slug to transfer this application to',
        example: 'sokha-labs',
    })
    @IsString()
    @IsNotEmpty()
    targetTenantId: string;
}
