import { ApiProperty } from '@nestjs/swagger';
import { IsArray, IsString, IsUUID } from 'class-validator';

export class SetAppUsersDto {
    @ApiProperty({
        description: 'List of user UUIDs assigned to this application (replaces existing assignments)',
        type: [String],
        example: ['550e8400-e29b-41d4-a716-446655440000'],
    })
    @IsArray()
    @IsUUID('all', { each: true })
    userIds: string[];
}

export class SetUserAppsDto {
    @ApiProperty({
        description: 'List of application codes assigned to this user (replaces existing assignments)',
        type: [String],
        example: ['clinic-prod', 'shortcourse'],
    })
    @IsArray()
    @IsString({ each: true })
    appCodes: string[];
}
