import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import Redis, { Redis as RedisClient } from 'ioredis';
import { CacheStatus } from './interfaces/cache.interface';

interface MemoryCacheEntry {
    value: string;
    expiresAt: number | null;
}

@Injectable()
export class CacheService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(CacheService.name);
    private readonly instanceId = randomUUID();
    private redisClient: RedisClient | null = null;
    private subscriberClient: RedisClient | null = null;
    private readonly pubSubHandlers = new Map<string, Set<(message: string) => void | Promise<void>>>();
    private readonly memoryCache = new Map<string, MemoryCacheEntry>();
    private readonly memoryCounters = new Map<string, { count: number; expiresAt: number }>();
    private cleanupTimer: NodeJS.Timeout | null = null;

    private readonly isEnabled: boolean;
    private readonly prefix: string;
    private readonly defaultTtl: number;
    private isRedisConnected = false;

    constructor(private readonly config: ConfigService) {
        this.isEnabled = this.config.get<boolean>('redis.enabled', false);
        this.prefix = this.config.get<string>('redis.keyPrefix', 'angkorgate:');
        this.defaultTtl = this.config.get<number>('redis.defaultTtl', 300);
    }

    async onModuleInit(): Promise<void> {
        this.initMemoryCleanup();

        if (!this.isEnabled) {
            this.logger.log('Redis cache disabled by configuration (using in-memory cache engine)');
            return;
        }

        try {
            const host = this.config.get<string>('redis.host', 'localhost');
            const port = this.config.get<number>('redis.port', 6379);
            const password = this.config.get<string>('redis.password');
            const db = this.config.get<number>('redis.db', 0);

            this.redisClient = new Redis({
                host,
                port,
                password: password || undefined,
                db,
                lazyConnect: true,
                maxRetriesPerRequest: 1,
                connectTimeout: 3000,
                retryStrategy: (times) => {
                    if (times > 5) {
                        return null; // Stop reconnecting after 5 consecutive failures
                    }
                    return Math.min(times * 200, 2000);
                },
            });

            this.redisClient.on('connect', () => {
                this.isRedisConnected = true;
                this.logger.log(`Redis connected to ${host}:${port}/${db}`);
            });

            this.redisClient.on('ready', () => {
                this.isRedisConnected = true;
                if (this.pubSubHandlers.size > 0) {
                    void this.ensureSubscriberConnectedAndSubscribed();
                }
            });

            this.redisClient.on('error', (err) => {
                this.isRedisConnected = false;
                this.logger.warn(`Redis connection error: ${err.message}. Operating in memory fallback mode.`);
            });

            this.redisClient.on('close', () => {
                this.isRedisConnected = false;
            });

            await this.redisClient.connect().catch((err) => {
                this.isRedisConnected = false;
                this.logger.warn(`Failed initial Redis connection: ${err.message}. Using in-memory fallback.`);
            });
        } catch (err) {
            this.isRedisConnected = false;
            this.logger.warn(`Failed to initialize Redis client: ${(err as Error).message}. Using in-memory fallback.`);
        }
    }

    async onModuleDestroy(): Promise<void> {
        if (this.cleanupTimer) {
            clearInterval(this.cleanupTimer);
            this.cleanupTimer = null;
        }

        if (this.subscriberClient) {
            try {
                this.subscriberClient.disconnect();
            } catch {
                // Ignore disconnect errors on shutdown
            }
            this.subscriberClient = null;
        }
        this.pubSubHandlers.clear();

        if (this.redisClient) {
            try {
                this.redisClient.disconnect();
            } catch {
                // Ignore disconnect errors on shutdown
            }
            this.redisClient = null;
        }

        this.memoryCache.clear();
        this.memoryCounters.clear();
    }

    /**
     * Get a cached value by key.
     */
    async get<T>(key: string): Promise<T | null> {
        const fullKey = this.formatKey(key);

        if (this.isRedisConnected && this.redisClient) {
            try {
                const data = await this.redisClient.get(fullKey);
                if (data === null || data === undefined) return null;
                return JSON.parse(data) as T;
            } catch (err) {
                this.logger.warn(`Redis GET error for "${key}": ${(err as Error).message}`);
            }
        }

        // In-Memory Fallback
        const entry = this.memoryCache.get(fullKey);
        if (!entry) return null;

        if (entry.expiresAt !== null && Date.now() > entry.expiresAt) {
            this.memoryCache.delete(fullKey);
            return null;
        }

        try {
            return JSON.parse(entry.value) as T;
        } catch {
            return null;
        }
    }

    /**
     * Set a cached value with TTL in seconds.
     */
    async set<T>(key: string, value: T, ttlSeconds?: number): Promise<void> {
        const fullKey = this.formatKey(key);
        const ttl = ttlSeconds !== undefined ? ttlSeconds : this.defaultTtl;
        const serialized = JSON.stringify(value);

        // Always update in-memory cache as resilient backup
        this.memoryCache.set(fullKey, {
            value: serialized,
            expiresAt: ttl > 0 ? Date.now() + ttl * 1000 : null,
        });

        if (this.isRedisConnected && this.redisClient) {
            try {
                if (ttl > 0) {
                    await this.redisClient.set(fullKey, serialized, 'EX', ttl);
                } else {
                    await this.redisClient.set(fullKey, serialized);
                }
                return;
            } catch (err) {
                this.logger.warn(`Redis SET error for "${key}": ${(err as Error).message}`);
            }
        }
    }

    /**
     * Atomically set a value only if the key does not currently exist (Redis SET ... EX ... NX).
     * Returns true if the key was newly created, false if it already existed.
     */
    async setIfNotExists<T>(key: string, value: T, ttlSeconds?: number): Promise<boolean> {
        const fullKey = this.formatKey(key);
        const ttl = ttlSeconds !== undefined ? ttlSeconds : this.defaultTtl;
        const serialized = JSON.stringify(value);
        const expiresAt = ttl > 0 ? Date.now() + ttl * 1000 : null;

        if (this.isRedisConnected && this.redisClient) {
            try {
                const res =
                    ttl > 0
                        ? await this.redisClient.set(fullKey, serialized, 'EX', ttl, 'NX')
                        : await this.redisClient.set(fullKey, serialized, 'NX');
                if (res === 'OK') {
                    this.memoryCache.set(fullKey, { value: serialized, expiresAt });
                    return true;
                }
                return false;
            } catch (err) {
                this.logger.warn(`Redis SET NX error for "${key}": ${(err as Error).message}`);
            }
        }

        // In-memory atomic check-and-set fallback
        const existing = this.memoryCache.get(fullKey);
        if (existing && (existing.expiresAt === null || Date.now() <= existing.expiresAt)) {
            return false;
        }
        this.memoryCache.set(fullKey, { value: serialized, expiresAt });
        return true;
    }

    /**
     * Atomically increment a numeric counter with a fixed window TTL in milliseconds.
     * Uses a Redis Lua script when connected, falling back to an atomic single-threaded memory map.
     */
    async incrementWithExpiry(
        key: string,
        ttlMs: number,
    ): Promise<{ count: number; ttlMs: number }> {
        const fullKey = this.formatKey(key);
        const safeTtlMs = Math.max(1000, Math.floor(ttlMs));

        if (this.isRedisConnected && this.redisClient) {
            try {
                const lua = `
                    local current = redis.call('INCR', KEYS[1])
                    local ttl = redis.call('PTTL', KEYS[1])
                    if current == 1 or ttl < 0 then
                        redis.call('PEXPIRE', KEYS[1], ARGV[1])
                        ttl = tonumber(ARGV[1])
                    end
                    return { current, ttl }
                `;
                const result = (await this.redisClient.eval(lua, 1, fullKey, String(safeTtlMs))) as [
                    number,
                    number,
                ];
                return {
                    count: Number(result[0] ?? 1),
                    ttlMs: Math.max(0, Number(result[1] ?? safeTtlMs)),
                };
            } catch (err) {
                this.logger.warn(`Redis INCR error for "${key}": ${(err as Error).message}`);
            }
        }

        const now = Date.now();
        const existing = this.memoryCounters.get(fullKey);
        if (!existing || now >= existing.expiresAt) {
            this.memoryCounters.set(fullKey, { count: 1, expiresAt: now + safeTtlMs });
            return { count: 1, ttlMs: safeTtlMs };
        }
        existing.count += 1;
        return { count: existing.count, ttlMs: Math.max(0, existing.expiresAt - now) };
    }

    /**
     * Return remaining TTL in milliseconds (0 if missing or expired).
     */
    async getRemainingTtlMs(key: string): Promise<number> {
        const fullKey = this.formatKey(key);
        if (this.isRedisConnected && this.redisClient) {
            try {
                const pttl = await this.redisClient.pttl(fullKey);
                return pttl > 0 ? pttl : 0;
            } catch (err) {
                this.logger.warn(`Redis PTTL error for "${key}": ${(err as Error).message}`);
            }
        }

        const entry = this.memoryCache.get(fullKey);
        if (entry && entry.expiresAt !== null) {
            const remaining = entry.expiresAt - Date.now();
            if (remaining <= 0) {
                this.memoryCache.delete(fullKey);
                return 0;
            }
            return remaining;
        }
        const counter = this.memoryCounters.get(fullKey);
        if (counter) {
            const remaining = counter.expiresAt - Date.now();
            if (remaining <= 0) {
                this.memoryCounters.delete(fullKey);
                return 0;
            }
            return remaining;
        }
        return 0;
    }

    /**
     * Active Redis connectivity check for readiness probes.
     */
    async ping(): Promise<boolean> {
        if (!this.isEnabled) return true;
        if (!this.redisClient) return false;
        try {
            const reply = await this.redisClient.ping();
            return reply === 'PONG';
        } catch {
            return false;
        }
    }

    /**
     * Publish a cross-pod event on Redis Pub/Sub (tagged with instanceId so the sender ignores its own echo).
     */
    async publish(channel: string, payload: Record<string, unknown> = {}): Promise<void> {
        if (!this.isRedisConnected || !this.redisClient) return;
        const fullChannel = this.formatKey(`pubsub:${channel}`);
        try {
            const envelope = JSON.stringify({
                ...payload,
                _sender: this.instanceId,
                _ts: Date.now(),
            });
            await this.redisClient.publish(fullChannel, envelope);
        } catch (err) {
            this.logger.warn(`Redis PUBLISH error for "${channel}": ${(err as Error).message}`);
        }
    }

    /**
     * Subscribe to a cross-pod Redis Pub/Sub event channel (no-op when Redis is disabled/disconnected).
     */
    async subscribe(
        channel: string,
        handler: (message: string) => void | Promise<void>,
    ): Promise<void> {
        const fullChannel = this.formatKey(`pubsub:${channel}`);
        let handlers = this.pubSubHandlers.get(fullChannel);
        if (!handlers) {
            handlers = new Set();
            this.pubSubHandlers.set(fullChannel, handlers);
        }
        handlers.add(handler);

        if (!this.isRedisConnected || !this.redisClient) return;
        await this.ensureSubscriberConnectedAndSubscribed([fullChannel]);
    }

    private async ensureSubscriberConnectedAndSubscribed(channels?: string[]): Promise<void> {
        if (!this.isRedisConnected || !this.redisClient) return;
        const targetChannels = channels ?? Array.from(this.pubSubHandlers.keys());
        if (targetChannels.length === 0) return;

        try {
            if (!this.subscriberClient) {
                const sub = this.redisClient.duplicate();
                sub.on('error', (err) => {
                    this.logger.warn(`Redis subscriber error: ${err.message}`);
                });
                sub.on('message', (ch, msg) => {
                    try {
                        const parsed = JSON.parse(msg) as { _sender?: string };
                        if (parsed?._sender === this.instanceId) return;
                    } catch {
                        // Deliver raw message if non-JSON
                    }
                    const listeners = this.pubSubHandlers.get(ch);
                    if (!listeners) return;
                    for (const fn of listeners) {
                        Promise.resolve(fn(msg)).catch((err) => {
                            this.logger.warn(
                                `Pub/Sub handler error on "${ch}": ${(err as Error).message}`,
                            );
                        });
                    }
                });
                this.subscriberClient = sub;
                await sub.connect();
            }
            await this.subscriberClient.subscribe(...targetChannels);
        } catch (err) {
            this.logger.warn(`Redis SUBSCRIBE error: ${(err as Error).message}`);
            if (this.subscriberClient) {
                try {
                    this.subscriberClient.disconnect();
                } catch {
                    // Ignore disconnect errors
                }
                this.subscriberClient = null;
            }
        }
    }

    /**
     * Delete a cached value by key.
     */
    async del(key: string): Promise<void> {
        const fullKey = this.formatKey(key);

        this.memoryCache.delete(fullKey);

        if (this.isRedisConnected && this.redisClient) {
            try {
                await this.redisClient.del(fullKey);
            } catch (err) {
                this.logger.warn(`Redis DEL error for "${key}": ${(err as Error).message}`);
            }
        }
    }

    /**
     * Delete keys matching a glob pattern (e.g. "rbac:*").
     * Uses non-blocking SCAN in Redis.
     */
    async delByPattern(pattern: string): Promise<void> {
        const fullPattern = this.formatKey(pattern);

        // In-Memory deletion
        const regex = this.globToRegex(fullPattern);
        for (const k of this.memoryCache.keys()) {
            if (regex.test(k)) {
                this.memoryCache.delete(k);
            }
        }

        // Redis deletion via SCAN
        if (this.isRedisConnected && this.redisClient) {
            try {
                let cursor = '0';
                do {
                    const [nextCursor, keys] = await this.redisClient.scan(
                        cursor,
                        'MATCH',
                        fullPattern,
                        'COUNT',
                        100,
                    );
                    cursor = nextCursor;
                    if (keys.length > 0) {
                        await this.redisClient.unlink(...keys);
                    }
                } while (cursor !== '0');
            } catch (err) {
                this.logger.warn(`Redis delByPattern error for "${pattern}": ${(err as Error).message}`);
            }
        }
    }

    /**
     * Cache-aside wrapper: reads from cache or executes fn and caches result.
     */
    async wrap<T>(key: string, fn: () => Promise<T>, ttlSeconds?: number): Promise<T> {
        const cached = await this.get<T>(key);
        if (cached !== null) {
            return cached;
        }

        const fresh = await fn();
        if (fresh !== undefined && fresh !== null) {
            await this.set(key, fresh, ttlSeconds);
        }
        return fresh;
    }

    /**
     * Check if a key exists in cache.
     */
    async has(key: string): Promise<boolean> {
        const fullKey = this.formatKey(key);

        if (this.isRedisConnected && this.redisClient) {
            try {
                const count = await this.redisClient.exists(fullKey);
                return count > 0;
            } catch (err) {
                this.logger.warn(`Redis EXISTS error for "${key}": ${(err as Error).message}`);
            }
        }

        return (await this.get(key)) !== null;
    }

    /**
     * Reset / flush all keys belonging to this application prefix.
     */
    async reset(): Promise<void> {
        this.memoryCache.clear();

        if (this.isRedisConnected && this.redisClient) {
            try {
                await this.delByPattern('*');
            } catch (err) {
                this.logger.warn(`Redis reset error: ${(err as Error).message}`);
            }
        }
    }

    /**
     * Get operational status and health of the cache engine.
     */
    getStatus(): CacheStatus {
        return {
            provider: this.isRedisConnected ? 'redis' : 'memory',
            connected: this.isRedisConnected,
            enabled: this.isEnabled,
            prefix: this.prefix,
            itemCount: this.isRedisConnected ? undefined : this.memoryCache.size,
        };
    }

    /**
     * Get raw Redis client instance if connected.
     */
    getClient(): RedisClient | null {
        return this.redisClient;
    }

    private formatKey(key: string): string {
        if (key.startsWith(this.prefix)) {
            return key;
        }
        return `${this.prefix}${key}`;
    }

    private initMemoryCleanup(): void {
        // Run cleanup every 60 seconds
        this.cleanupTimer = setInterval(() => {
            const now = Date.now();
            for (const [key, entry] of this.memoryCache.entries()) {
                if (entry.expiresAt !== null && now > entry.expiresAt) {
                    this.memoryCache.delete(key);
                }
            }
            for (const [key, counter] of this.memoryCounters.entries()) {
                if (now >= counter.expiresAt) {
                    this.memoryCounters.delete(key);
                }
            }
        }, 60_000);

        if (this.cleanupTimer.unref) {
            this.cleanupTimer.unref(); // Do not prevent process termination
        }
    }

    private globToRegex(glob: string): RegExp {
        const escaped = glob
            .replace(/[.+^${}()|[\]\\]/g, '\\$&')
            .replace(/\*/g, '.*')
            .replace(/\?/g, '.');
        return new RegExp(`^${escaped}$`);
    }
}
