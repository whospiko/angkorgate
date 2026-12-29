import { Injectable } from '@nestjs/common';
import type { ThrottlerStorage } from '@nestjs/throttler';
import type { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface';
import { CacheService } from '../../cache/cache.service';

@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage {
    constructor(private readonly cacheService: CacheService) {}

    async increment(
        key: string,
        ttl: number,
        limit: number,
        blockDuration: number,
        throttlerName: string,
    ): Promise<ThrottlerStorageRecord> {
        const safeTtlMs = Math.max(1000, Math.floor(ttl));
        const hitKey = `throttle:${throttlerName}:${key}`;
        const blockKey = `throttle:block:${throttlerName}:${key}`;

        const blockedTtlMs = await this.cacheService.getRemainingTtlMs(blockKey);
        if (blockedTtlMs > 0) {
            return {
                totalHits: limit + 1,
                timeToExpire: Math.ceil(safeTtlMs / 1000),
                isBlocked: true,
                timeToBlockExpire: Math.ceil(blockedTtlMs / 1000),
            };
        }

        const { count, ttlMs } = await this.cacheService.incrementWithExpiry(hitKey, safeTtlMs);
        let isBlocked = false;
        let timeToBlockExpire = 0;

        if (count > limit && blockDuration > 0) {
            const safeBlockMs = Math.max(1000, Math.floor(blockDuration));
            await this.cacheService.set(blockKey, true, Math.ceil(safeBlockMs / 1000));
            isBlocked = true;
            timeToBlockExpire = Math.ceil(safeBlockMs / 1000);
        }

        return {
            totalHits: count,
            timeToExpire: Math.ceil(ttlMs / 1000),
            isBlocked,
            timeToBlockExpire,
        };
    }
}
