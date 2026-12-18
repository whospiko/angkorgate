import {
    BadRequestException,
    Controller,
    Get,
    Param,
    Res,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { SkipTransform } from '../../common/decorators/skip-transform.decorator';
import {
    normalizeCuteAvatarSeed,
    renderCuteAvatarSvg,
} from '../../common/utils/cute-avatar.util';

@ApiTags('Auth')
@SkipTransform()
@SkipThrottle()
@Controller('auth/avatars')
export class AvatarController {
    @Get('cute/:seed')
    @ApiOperation({ summary: 'Render a cute deterministic SVG default avatar for a seed' })
    @ApiParam({ name: 'seed', description: 'Avatar seed (with optional .svg extension)' })
    @ApiResponse({ status: 200, description: 'SVG avatar image' })
    @ApiResponse({ status: 400, description: 'Invalid avatar seed' })
    getCuteAvatar(@Param('seed') seed: string, @Res() res: Response): void {
        const normalized = normalizeCuteAvatarSeed(seed);
        if (!normalized) {
            throw new BadRequestException('Invalid avatar seed');
        }

        const svg = renderCuteAvatarSvg(normalized);
        res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
        res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'");
        res.status(200).send(svg);
    }
}
