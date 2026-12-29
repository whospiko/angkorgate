import { ConfigService } from '@nestjs/config';
import { CacheService } from '../../cache/cache.service';
import { RedisThrottlerStorage } from './redis-throttler.storage';

describe('RedisThrottlerStorage', () => {
    it('tracks hits within window and blocks when limit exceeded', async () => {
        const config = { get: (_k: string, fallback?: unknown) => fallback } as ConfigService;
        const cache = new CacheService(config);
        const storage = new RedisThrottlerStorage(cache);

        const r1 = await storage.increment('ip:1.2.3.4', 60_000, 2, 10_000, 'default');
        expect(r1.totalHits).toBe(1);
        expect(r1.isBlocked).toBe(false);

        const r2 = await storage.increment('ip:1.2.3.4', 60_000, 2, 10_000, 'default');
        expect(r2.totalHits).toBe(2);
        expect(r2.isBlocked).toBe(false);

        const r3 = await storage.increment('ip:1.2.3.4', 60_000, 2, 10_000, 'default');
        expect(r3.totalHits).toBe(3);
        expect(r3.isBlocked).toBe(true);
        expect(r3.timeToBlockExpire).toBeGreaterThan(0);

        const r4 = await storage.increment('ip:1.2.3.4', 60_000, 2, 10_000, 'default');
        expect(r4.isBlocked).toBe(true);

        await cache.onModuleDestroy();
    });
});
