import { Injectable, Logger, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { OidcAdapterService } from '../../oidc/adapters/oidc.adapter';

const DEFAULT_PURGE_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours

function positiveIntEnv(key: string, fallback: number): number {
    const parsed = parseInt(process.env[key] || '', 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

@Injectable()
export class MaintenancePurgeService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(MaintenancePurgeService.name);
    private timer: NodeJS.Timeout | null = null;
    private running = false;

    constructor(
        @Optional()
        @InjectDataSource()
        private readonly dataSource?: DataSource,
        @Optional()
        private readonly oidcAdapter?: OidcAdapterService,
    ) {}

    onModuleInit(): void {
        if (process.env.NODE_ENV === 'test') return;
        const intervalMs = positiveIntEnv('PURGE_INTERVAL_MS', DEFAULT_PURGE_INTERVAL_MS);
        this.timer = setInterval(() => {
            void this.runPurgeOnce();
        }, intervalMs);
        this.timer.unref?.();
    }

    onModuleDestroy(): void {
        if (this.timer) {
            clearInterval(this.timer);
            this.timer = null;
        }
    }

    async runPurgeOnce(now = new Date()): Promise<{
        oidcPurged: boolean;
        refreshTokensDeleted: number;
        loginAttemptsDeleted: number;
        webhookDeliveriesDeleted: number;
    }> {
        if (this.running) {
            return {
                oidcPurged: false,
                refreshTokensDeleted: 0,
                loginAttemptsDeleted: 0,
                webhookDeliveriesDeleted: 0,
            };
        }
        this.running = true;

        let oidcPurged = false;
        let refreshTokensDeleted = 0;
        let loginAttemptsDeleted = 0;
        let webhookDeliveriesDeleted = 0;

        try {
            if (this.oidcAdapter) {
                await this.oidcAdapter.purgeExpired();
                oidcPurged = true;
            } else if (this.dataSource) {
                await this.dataSource
                    .createQueryBuilder()
                    .delete()
                    .from('oidc_sessions')
                    .where('expires_at < :now', { now })
                    .execute();
                oidcPurged = true;
            }

            if (this.dataSource) {
                const loginRetentionDays = positiveIntEnv('LOGIN_ATTEMPTS_RETENTION_DAYS', 90);
                const webhookRetentionDays = positiveIntEnv('WEBHOOK_DELIVERIES_RETENTION_DAYS', 30);
                const loginCutoff = new Date(now.getTime() - loginRetentionDays * 86_400_000);
                const webhookCutoff = new Date(now.getTime() - webhookRetentionDays * 86_400_000);

                const rtRes = await this.dataSource
                    .createQueryBuilder()
                    .delete()
                    .from('refresh_tokens')
                    .where('expires_at < :now', { now })
                    .execute();
                refreshTokensDeleted = rtRes.affected ?? 0;

                const laRes = await this.dataSource
                    .createQueryBuilder()
                    .delete()
                    .from('login_attempts')
                    .where('created_at < :cutoff', { cutoff: loginCutoff })
                    .execute();
                loginAttemptsDeleted = laRes.affected ?? 0;

                const wdRes = await this.dataSource
                    .createQueryBuilder()
                    .delete()
                    .from('webhook_deliveries')
                    .where('created_at < :cutoff', { cutoff: webhookCutoff })
                    .execute();
                webhookDeliveriesDeleted = wdRes.affected ?? 0;
            }

            if (
                refreshTokensDeleted > 0 ||
                loginAttemptsDeleted > 0 ||
                webhookDeliveriesDeleted > 0
            ) {
                this.logger.log(
                    `Maintenance purge completed: refresh_tokens=${refreshTokensDeleted}, login_attempts=${loginAttemptsDeleted}, webhook_deliveries=${webhookDeliveriesDeleted}`,
                );
            }
        } catch (err) {
            this.logger.warn(`Maintenance purge error: ${(err as Error).message}`);
        } finally {
            this.running = false;
        }

        return {
            oidcPurged,
            refreshTokensDeleted,
            loginAttemptsDeleted,
            webhookDeliveriesDeleted,
        };
    }
}
