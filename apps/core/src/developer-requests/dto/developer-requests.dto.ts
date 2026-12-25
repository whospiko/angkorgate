import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
    IsIn,
    IsOptional,
    IsString,
    MaxLength,
    MinLength,
} from 'class-validator';
import {
    DEVELOPER_REQUEST_STATUSES,
    type DeveloperRequestStatus,
} from '../entities/developer-request.entity';

export class SubmitDeveloperRequestDto {
    @ApiProperty({
        description: 'Why the user needs developer account access',
        example: 'Building OIDC integration and API keys for clinic-app',
    })
    @IsString()
    @MinLength(10)
    @MaxLength(1000)
    reason: string;

    @ApiPropertyOptional({
        description: 'Organization or team name',
        example: 'KrongDevs',
    })
    @IsOptional()
    @IsString()
    @MaxLength(120)
    organizationName?: string;

    @ApiPropertyOptional({
        description: 'Target application or API integration',
        example: 'clinic-app',
    })
    @IsOptional()
    @IsString()
    @MaxLength(120)
    intendedApp?: string;
}

export class ReviewDeveloperRequestDto {
    @ApiPropertyOptional({
        description: 'Optional review note or rejection reason sent to the user',
        example: 'Approved for OIDC sandbox development.',
    })
    @IsOptional()
    @IsString()
    @MaxLength(500)
    reviewNote?: string;
}

export class ListDeveloperRequestsQueryDto {
    @ApiPropertyOptional({ enum: DEVELOPER_REQUEST_STATUSES })
    @IsOptional()
    @IsIn(DEVELOPER_REQUEST_STATUSES)
    status?: DeveloperRequestStatus;
}
