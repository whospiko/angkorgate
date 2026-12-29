import {
    BadRequestException,
    ForbiddenException,
    Injectable,
    NotFoundException,
    Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { createHmac, randomBytes } from 'node:crypto';
import { Repository } from 'typeorm';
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

@Injectable()
export class WebhooksService {
    constructor(
        @InjectRepository(WebhookEndpoint)
        private readonly endpointRepo: Repository<WebhookEndpoint>,
        @InjectRepository(WebhookDelivery)
        private readonly deliveryRepo: Repository<WebhookDelivery>,
        private readonly audit: AuditService,
        @Optional()
        private readonly tenantScope?: TenantScopeService,
    ) {}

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
            deliveries.push(await this.dispatchDelivery(delivery, ep));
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
    ): Promise<WebhookDelivery> {
        delivery.attempts += 1;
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

        return this.deliveryRepo.save(delivery);
    }
}
