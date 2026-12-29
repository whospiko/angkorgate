import {
    BadRequestException,
    ForbiddenException,
    Injectable,
    Logger,
    NotFoundException,
    OnModuleDestroy,
    OnModuleInit,
    Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHmac, randomBytes } from 'node:crypto';
import { In, LessThan, Repository } from 'typeorm';
import { AuditService } from '../audit/services/audit.service';
import {
    assertSafeResolvedHost,
    validateSafeOutboundUrl,
} from '../common/utils/url-security.util';
import type { ActorRequestContext } from '../tenants/decorators/actor-scope.decorator';
import { TenantScopeService } from '../tenants/tenant-scope.service';
import { WebhookDelivery } from './entities/webhook-delivery.entity';
import { WebhookEndpoint } from './entities/webhook-endpoint.entity';
import { CreateWebhookEndpointDto, UpdateWebhookEndpointDto } from './dto/webhooks.dto';

const MAX_WEBHOOK_ATTEMPTS = 3;
const WEBHOOK_RETRY_DELAYS_MS = [30_000, 120_000, 600_000] as const;
const WEBHOOK_WORKER_INTERVAL_MS = 30_000;

@Injectable()
export class WebhooksService implements OnModuleInit, OnModuleDestroy {
    private readonly logger = new Logger(WebhooksService.name);
    private retryTimer: NodeJS.Timeout | null = null;
    private workerBusy = false;
    private readonly inFlightDispatches = new Set<Promise<unknown>>();
    private readonly retryAfterByDeliveryId = new Map<string, number>();

    constructor(
        @InjectRepository(WebhookEndpoint)
        private readonly endpointRepo: Repository<WebhookEndpoint>,
        @InjectRepository(WebhookDelivery)
        private readonly deliveryRepo: Repository<WebhookDelivery>,
        private readonly audit: AuditService,
        @Optional()
        private readonly tenantScope?: TenantScopeService,
    ) {}

    onModuleInit(): void {
        if (process.env.NODE_ENV === 'test') return;
        this.retryTimer = setInterval(() => {
            void this.processRetryQueue();
        }, WEBHOOK_WORKER_INTERVAL_MS);
        this.retryTimer.unref?.();
    }

    async onModuleDestroy(): Promise<void> {
        if (this.retryTimer) {
            clearInterval(this.retryTimer);
            this.retryTimer = null;
        }
        if (this.inFlightDispatches.size > 0) {
            await Promise.allSettled(Array.from(this.inFlightDispatches));
        }
        this.retryAfterByDeliveryId.clear();
    }

    /**
     * Background outbox retry worker with exponential backoff (30s -> 2m -> 10m, max 3 attempts).
     * Uses atomic conditional claim (attempts match) to avoid multi-pod double-delivery.
     */
    async processRetryQueue(now = new Date()): Promise<number> {
        if (this.workerBusy) return 0;
        this.workerBusy = true;
        let retried = 0;
        try {
            const candidates = await this.deliveryRepo.find({
                where: {
                    status: In(['PENDING', 'FAILED']),
                    attempts: LessThan(MAX_WEBHOOK_ATTEMPTS),
                },
                order: { createdAt: 'ASC' },
                take: 25,
            });
            if (candidates.length === 0) return 0;

            const endpointIds = Array.from(new Set(candidates.map((c) => c.endpointId)));
            const endpoints = await this.endpointRepo.find({
                where: { id: In(endpointIds), isActive: true },
            });
            const endpointMap = new Map(endpoints.map((ep) => [ep.id, ep]));

            for (const delivery of candidates) {
                const ep = endpointMap.get(delivery.endpointId);
                if (!ep) continue;
                const createdMs = delivery.createdAt ? new Date(delivery.createdAt).getTime() : 0;
                if (delivery.status === 'PENDING' && delivery.attempts === 0) {
                    // Leave freshly created PENDING rows alone so setImmediate dispatch owns them first
                    if (now.getTime() - createdMs < WEBHOOK_RETRY_DELAYS_MS[0]) {
                        continue;
                    }
                } else if (delivery.attempts > 0) {
                    const retryAfter = this.retryAfterByDeliveryId.get(delivery.id);
                    if (retryAfter !== undefined) {
                        if (now.getTime() < retryAfter) {
                            continue;
                        }
                    } else {
                        // Cumulative backoff fallback after restart (e.g., 30s, 30s+2m, 30s+2m+10m)
                        let cumulativeDelay = 0;
                        for (let i = 0; i < Math.min(delivery.attempts, WEBHOOK_RETRY_DELAYS_MS.length); i++) {
                            cumulativeDelay += WEBHOOK_RETRY_DELAYS_MS[i];
                        }
                        if (now.getTime() - createdMs < cumulativeDelay) {
                            continue;
                        }
                    }
                }

                // Atomic claim so two pods cannot dispatch the same attempt concurrently
                if (typeof this.deliveryRepo.update === 'function') {
                    const claim = await this.deliveryRepo.update(
                        { id: delivery.id, status: delivery.status, attempts: delivery.attempts },
                        { attempts: delivery.attempts + 1 },
                    );
                    if (claim && typeof claim.affected === 'number' && claim.affected === 0) {
                        continue;
                    }
                    delivery.attempts += 1;
                    await this.dispatchDelivery(delivery, ep, true);
                } else {
                    await this.dispatchDelivery(delivery, ep);
                }
                retried += 1;
            }
        } catch (err) {
            this.logger.warn(`Webhook retry worker error: ${(err as Error).message}`);
        } finally {
            this.workerBusy = false;
        }
        return retried;
    }

    private async assertEndpointAccess(
        endpoint: WebhookEndpoint,
        actor?: ActorRequestContext,
    ): Promise<void> {
        if (!actor || !this.tenantScope) return;
        const scope = await this.tenantScope.resolveScope(actor);
        if (scope.isPlatformAdmin) {
            if (scope.tenant && endpoint.tenantId && endpoint.tenantId !== scope.tenant.id) {
                throw new ForbiddenException('Webhook endpoint belongs to another workspace');
            }
            return;
        }
        if (!scope.tenant || endpoint.tenantId !== scope.tenant.id) {
            throw new ForbiddenException('Webhook endpoint belongs to another workspace');
        }
    }

    private validateWebhookUrl(raw: string): URL {
        try {
            return validateSafeOutboundUrl(raw, {
                label: 'Webhook URL',
                requireHttpsInProd: true,
                blockLoopbackInProd: true,
            });
        } catch (err) {
            throw new BadRequestException(
                err instanceof Error ? err.message : 'Invalid webhook URL',
            );
        }
    }

    private maskSecret(secret: string): string {
        if (!secret) return '••••••••';
        const tail = secret.length > 4 ? secret.slice(-4) : '';
        return tail ? `••••••••${tail}` : '••••••••';
    }

    private toMaskedEndpoint(endpoint: WebhookEndpoint): WebhookEndpoint {
        return {
            ...endpoint,
            secret: this.maskSecret(endpoint.secret),
        };
    }

    signPayload(secret: string, body: string): string {
        return `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
    }

    async listEndpoints(actor?: ActorRequestContext): Promise<WebhookEndpoint[]> {
        let rows: WebhookEndpoint[];
        if (actor && this.tenantScope) {
            const scope = await this.tenantScope.resolveScope(actor);
            if (scope.isPlatformAdmin && !scope.tenant) {
                rows = await this.endpointRepo.find({ order: { createdAt: 'DESC' } });
            } else if (!scope.tenant) {
                return [];
            } else {
                rows = await this.endpointRepo.find({
                    where: { tenantId: scope.tenant.id },
                    order: { createdAt: 'DESC' },
                });
            }
        } else {
            rows = await this.endpointRepo.find({ order: { createdAt: 'DESC' } });
        }
        return rows.map((ep) => this.toMaskedEndpoint(ep));
    }

    async createEndpoint(
        dto: CreateWebhookEndpointDto,
        actorId?: string,
        actor?: ActorRequestContext,
    ): Promise<WebhookEndpoint> {
        this.validateWebhookUrl(dto.url);
        const scope = actor && this.tenantScope
            ? await this.tenantScope.resolveScope(actor)
            : null;
        const tenantId =
            scope && this.tenantScope
                ? await this.tenantScope.resolveWritableTenantId(scope)
                : null;
        const secret = dto.secret?.trim() || `whsec_${randomBytes(24).toString('hex')}`;
        const saved = await this.endpointRepo.save(
            this.endpointRepo.create({
                name: dto.name.trim(),
                url: dto.url.trim(),
                secret,
                events: dto.events,
                isActive: dto.isActive ?? true,
                tenantId,
            }),
        );

        void this.audit.log({
            actorId: actorId ?? null,
            action: 'webhook.endpoint.create',
            entity: 'webhook_endpoint',
            entityId: saved.id,
            newValue: { name: saved.name, url: saved.url, events: saved.events },
        });

        return saved;
    }

    async updateEndpoint(
        id: string,
        dto: UpdateWebhookEndpointDto,
        actorId?: string,
        actor?: ActorRequestContext,
    ): Promise<WebhookEndpoint> {
        const endpoint = await this.endpointRepo.findOne({ where: { id } });
        if (!endpoint) throw new NotFoundException(`Webhook endpoint ${id} not found`);
        await this.assertEndpointAccess(endpoint, actor);

        if (dto.name !== undefined) endpoint.name = dto.name.trim();
        if (dto.url !== undefined) {
            this.validateWebhookUrl(dto.url);
            endpoint.url = dto.url.trim();
        }
        if (dto.events !== undefined) endpoint.events = dto.events;
        if (dto.isActive !== undefined) endpoint.isActive = dto.isActive;

        const saved = await this.endpointRepo.save(endpoint);
        void this.audit.log({
            actorId: actorId ?? null,
            action: 'webhook.endpoint.update',
            entity: 'webhook_endpoint',
            entityId: saved.id,
            newValue: { name: saved.name, url: saved.url, events: saved.events, isActive: saved.isActive },
        });
        return this.toMaskedEndpoint(saved);
    }

    async deleteEndpoint(
        id: string,
        actorId?: string,
        actor?: ActorRequestContext,
    ): Promise<void> {
        const endpoint = await this.endpointRepo.findOne({ where: { id } });
        if (!endpoint) throw new NotFoundException(`Webhook endpoint ${id} not found`);
        await this.assertEndpointAccess(endpoint, actor);
        await this.endpointRepo.delete(id);
        void this.audit.log({
            actorId: actorId ?? null,
            action: 'webhook.endpoint.delete',
            entity: 'webhook_endpoint',
            entityId: id,
        });
    }

    async listDeliveries(
        endpointId: string,
        limit = 30,
        actor?: ActorRequestContext,
    ): Promise<WebhookDelivery[]> {
        if (actor && this.tenantScope) {
            const ep = await this.endpointRepo.findOne({ where: { id: endpointId } });
            if (!ep) throw new NotFoundException(`Webhook endpoint ${endpointId} not found`);
            await this.assertEndpointAccess(ep, actor);
        }
        return this.deliveryRepo.find({
            where: { endpointId },
            order: { createdAt: 'DESC' },
            take: Math.min(Math.max(limit, 1), 100),
        });
    }

    async emitEvent(event: string, data: Record<string, unknown>): Promise<WebhookDelivery[]> {
        const endpoints = await this.endpointRepo.find({ where: { isActive: true } });
        const matched = endpoints.filter(
            (ep) => Array.isArray(ep.events) && ep.events.includes(event),
        );
        if (matched.length === 0) return [];

        const deliveries: WebhookDelivery[] = [];
        for (const ep of matched) {
            const payload = {
                event,
                timestamp: new Date().toISOString(),
                data,
            };
            const signature = this.signPayload(ep.secret, JSON.stringify(payload));
            const delivery = await this.deliveryRepo.save(
                this.deliveryRepo.create({
                    endpointId: ep.id,
                    event,
                    payload,
                    signature,
                    status: 'PENDING',
                    attempts: 0,
                }),
            );
            if (process.env.NODE_ENV === 'test') {
                deliveries.push(await this.dispatchDelivery(delivery, ep));
            } else {
                // Non-blocking async dispatch so slow external webhook targets never stall IAM requests
                setImmediate(() => {
                    const p = this.dispatchDelivery(delivery, ep).catch((err) => {
                        this.logger.warn(
                            `Async webhook delivery ${delivery.id} failed: ${(err as Error).message}`,
                        );
                    });
                    this.inFlightDispatches.add(p);
                    void p.finally(() => this.inFlightDispatches.delete(p));
                });
                deliveries.push(delivery);
            }
        }

        return deliveries;
    }

    async testEndpoint(id: string, actor?: ActorRequestContext): Promise<WebhookDelivery> {
        const ep = await this.endpointRepo.findOne({ where: { id } });
        if (!ep) throw new NotFoundException(`Webhook endpoint ${id} not found`);
        await this.assertEndpointAccess(ep, actor);

        const payload = {
            event: 'webhook.test',
            timestamp: new Date().toISOString(),
            data: { message: 'AngkorGate webhook connectivity test' },
        };
        const signature = this.signPayload(ep.secret, JSON.stringify(payload));
        const delivery = await this.deliveryRepo.save(
            this.deliveryRepo.create({
                endpointId: ep.id,
                event: 'webhook.test',
                payload,
                signature,
                status: 'PENDING',
                attempts: 0,
            }),
        );
        return this.dispatchDelivery(delivery, ep);
    }

    async retryDelivery(deliveryId: string, actor?: ActorRequestContext): Promise<WebhookDelivery> {
        const delivery = await this.deliveryRepo.findOne({ where: { id: deliveryId } });
        if (!delivery) throw new NotFoundException(`Webhook delivery ${deliveryId} not found`);
        const ep = await this.endpointRepo.findOne({ where: { id: delivery.endpointId } });
        if (!ep) throw new NotFoundException(`Webhook endpoint ${delivery.endpointId} not found`);
        await this.assertEndpointAccess(ep, actor);
        return this.dispatchDelivery(delivery, ep);
    }

    private async dispatchDelivery(
        delivery: WebhookDelivery,
        endpoint: WebhookEndpoint,
        alreadyClaimed = false,
    ): Promise<WebhookDelivery> {
        if (!alreadyClaimed) {
            delivery.attempts += 1;
        }
        const body = JSON.stringify(delivery.payload);
        try {
            const targetUrl = validateSafeOutboundUrl(endpoint.url, {
                label: 'Webhook URL',
                requireHttpsInProd: true,
                blockLoopbackInProd: true,
            });
            await assertSafeResolvedHost(targetUrl, {
                label: 'Webhook URL',
                blockLoopbackInProd: true,
            });
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 5000);
            let res: Response;
            try {
                res = await fetch(targetUrl.toString(), {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-AngkorGate-Event': delivery.event,
                        'X-AngkorGate-Delivery': delivery.id,
                        'X-AngkorGate-Signature': delivery.signature,
                    },
                    body,
                    redirect: 'manual',
                    signal: controller.signal,
                });
            } finally {
                clearTimeout(timer);
            }

            const isRedirect = res.status >= 300 && res.status < 400;
            delivery.statusCode = res.status;
            if (isRedirect) {
                delivery.status = 'FAILED';
                delivery.deliveredAt = null;
                delivery.responseBody = 'Redirect response blocked';
            } else {
                const text = await res.text().catch(() => '');
                delivery.responseBody =
                    process.env.NODE_ENV === 'production'
                        ? res.ok
                            ? 'Delivered'
                            : `HTTP ${res.status}`
                        : text.slice(0, 200);
                delivery.status = res.ok ? 'DELIVERED' : 'FAILED';
                delivery.deliveredAt = res.ok ? new Date() : null;
            }
        } catch (err) {
            const isPolicyBlock =
                err instanceof Error &&
                (err.message.includes('blocked') ||
                    err.message.includes('loopback') ||
                    err.message.includes('https://') ||
                    err.message.includes('credentials'));
            delivery.status = 'FAILED';
            delivery.statusCode = null;
            delivery.responseBody = isPolicyBlock
                ? 'Webhook URL blocked by security policy'
                : 'Webhook delivery failed';
        }

        if (delivery.status === 'DELIVERED' || delivery.attempts >= MAX_WEBHOOK_ATTEMPTS) {
            this.retryAfterByDeliveryId.delete(delivery.id);
        } else {
            const delayMs =
                WEBHOOK_RETRY_DELAYS_MS[
                    Math.min(Math.max(0, delivery.attempts - 1), WEBHOOK_RETRY_DELAYS_MS.length - 1)
                ];
            this.retryAfterByDeliveryId.set(delivery.id, Date.now() + delayMs);
        }

        return this.deliveryRepo.save(delivery);
    }
}
