import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsObject, IsOptional, IsString } from 'class-validator';

export class SetupKubernetesSecretDto {
    @ApiProperty({ default: false })
    @IsBoolean()
    enabled: boolean;

    @ApiProperty({ enum: ['k8s_api', 'mounted_dir', 'pod_env'], default: 'k8s_api' })
    @IsIn(['k8s_api', 'mounted_dir', 'pod_env'])
    source: 'k8s_api' | 'mounted_dir' | 'pod_env';

    @ApiPropertyOptional({ example: 'angkorgate-secrets' })
    @IsOptional()
    @IsString()
    secretName?: string;

    @ApiPropertyOptional({ example: 'angkorgate' })
    @IsOptional()
    @IsString()
    namespace?: string;

    @ApiPropertyOptional({ example: '/etc/secrets' })
    @IsOptional()
    @IsString()
    mountPath?: string;

    @ApiPropertyOptional({ example: 'https://kubernetes.default.svc:443' })
    @IsOptional()
    @IsString()
    apiServerUrl?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @IsString()
    bearerToken?: string;

    @ApiPropertyOptional()
    @IsOptional()
    @IsBoolean()
    keepExistingBearerToken?: boolean;

    @ApiPropertyOptional()
    @IsOptional()
    @IsBoolean()
    insecureSkipTlsVerify?: boolean;

    @ApiPropertyOptional({ type: Object })
    @IsOptional()
    @IsObject()
    keyMap?: Record<string, string>;
}
