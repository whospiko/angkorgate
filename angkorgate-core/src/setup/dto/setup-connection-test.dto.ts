import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
    IsIn,
    IsInt,
    IsOptional,
    IsString,
    Max,
    MaxLength,
    Min,
    ValidateIf,
    ValidateNested,
} from 'class-validator';
import { SetupDatabaseConfigDto } from '../../system/dto/initial-setup.dto';
import { SetupKubernetesSecretDto } from './kubernetes-secret.dto';

export class SetupRedisTestConfigDto {
    @ApiPropertyOptional({ description: 'Redis host', example: 'angkorgate-redis' })
    @IsOptional()
    @ValidateIf((o) => Boolean(o.host))
    @IsString()
    @MaxLength(255)
    host?: string;

    @ApiPropertyOptional({ description: 'Redis port', example: 6379 })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(1)
    @Max(65535)
    port?: number;

    @ApiPropertyOptional({ description: 'Redis password' })
    @IsOptional()
    @IsString()
    @MaxLength(512)
    password?: string;

    @ApiPropertyOptional({ description: 'Redis DB index (0-15)', example: 0 })
    @IsOptional()
    @Type(() => Number)
    @IsInt()
    @Min(0)
    @Max(15)
    db?: number;
}

export class SetupConnectionTestDto {
    @ApiProperty({ description: 'Connection target to probe', enum: ['database', 'redis'] })
    @IsIn(['database', 'redis'])
    target: 'database' | 'redis';

    @ApiPropertyOptional({ description: 'Database settings to test', type: () => SetupDatabaseConfigDto })
    @IsOptional()
    @ValidateNested()
    @Type(() => SetupDatabaseConfigDto)
    database?: SetupDatabaseConfigDto;

    @ApiPropertyOptional({ description: 'Redis settings to test', type: () => SetupRedisTestConfigDto })
    @IsOptional()
    @ValidateNested()
    @Type(() => SetupRedisTestConfigDto)
    redis?: SetupRedisTestConfigDto;

    @ApiPropertyOptional({
        description: 'Optional Kubernetes Secret link used to resolve DB/Redis credentials',
        type: () => SetupKubernetesSecretDto,
    })
    @IsOptional()
    @ValidateNested()
    @Type(() => SetupKubernetesSecretDto)
    kubernetesSecret?: SetupKubernetesSecretDto;
}

export interface SetupConnectionTestResult {
    ok: boolean;
    target: 'database' | 'redis';
    message: string;
    latencyMs: number;
    version?: string;
}
