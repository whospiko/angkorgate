import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { createHmac } from 'node:crypto';
import { AuditService } from '../audit/services/audit.service';
import { createMockRepository } from '../../test/mocks/repository.mock';
import { WebhookDelivery } from './entities/webhook-delivery.entity';
import { WebhookEndpoint } from './entities/webhook-endpoint.entity';
import { WebhooksService } from './webhooks.service';

describe('WebhooksService', () => {
    let service: WebhooksService;
    let endpointRepo: ReturnType<typeof createMockRepository>;
    let deliveryRepo: ReturnType<typeof createMockRepository>;

    beforeEach(async () => {
        endpointRepo = createMockRepository<WebhookEndpoint>();
        deliveryRepo = createMockRepository<WebhookDelivery>();

        const module = await Test.createTestingModule({
            providers: [
                WebhooksService,
                { provide: getRepositoryToken(WebhookEndpoint), useValue: endpointRepo },
                { provide: getRepositoryToken(WebhookDelivery), useValue: deliveryRepo },
                { provide: AuditService, useValue: { log: jest.fn().mockResolvedValue(undefined) } },
            ],
        }).compile();

        service = module.get(WebhooksService);
    });

    it('signs payloads with sha256 HMAC', () => {
        const body = JSON.stringify({ event: 'user.created' });
        const expected = `sha256=${createHmac('sha256', 'whsec_test').update(body).digest('hex')}`;
        expect(service.signPayload('whsec_test', body)).toBe(expected);
    });

    it('creates outbox delivery rows only for subscribed active endpoints', async () => {
        endpointRepo.find.mockResolvedValue([
            {
                id: 'ep1',
                url: 'http://127.0.0.1:9/hook',
                secret: 'sec1',
                events: ['user.created'],
                isActive: true,
            },
            {
                id: 'ep2',
                url: 'http://127.0.0.1:9/other',
                secret: 'sec2',
                events: ['role.assigned'],
                isActive: true,
            },
        ] as never);
        deliveryRepo.create.mockImplementation((d) => d);
        deliveryRepo.save.mockImplementation(async (d) => ({ id: 'del1', ...d }));

        const deliveries = await service.emitEvent('user.created', { userId: 'u-1' });
        expect(deliveries).toHaveLength(1);
        expect(deliveries[0].endpointId).toBe('ep1');
        expect(deliveries[0].signature).toMatch(/^sha256=[0-9a-f]{64}$/);
    });

    it('blocks SSRF metadata URLs on createEndpoint and masks secret on list/update', async () => {
        await expect(
            service.createEndpoint({
                name: 'IMDS probe',
                url: 'http://169.254.169.254/latest/meta-data/',
                events: ['user.created'],
            }),
        ).rejects.toThrow(BadRequestException);

        endpointRepo.create.mockImplementation((d) => d);
        endpointRepo.save.mockImplementation(async (d) => ({ id: 'ep-1', ...d }));

        const created = await service.createEndpoint({
            name: 'Valid Hook',
            url: 'https://hooks.example.com/events',
            secret: 'whsec_supersecretvalue1234',
            events: ['user.created'],
        });
        expect(created.secret).toBe('whsec_supersecretvalue1234');

        endpointRepo.find.mockResolvedValue([created] as never);
        const listed = await service.listEndpoints();
        expect(listed[0].secret).toBe('••••••••1234');

        endpointRepo.findOne.mockResolvedValue({ ...created } as never);
        const updated = await service.updateEndpoint('ep-1', { name: 'Renamed' });
        expect(updated.secret).toBe('••••••••1234');
    });

    it('sanitizes 3xx redirect responses and fetch errors in delivery.responseBody', async () => {
        const fetchSpy = jest.spyOn(global, 'fetch');
        deliveryRepo.create.mockImplementation((d) => d);
        deliveryRepo.save.mockImplementation(async (d) => ({ id: 'del-sec', ...d }));
        endpointRepo.findOne.mockResolvedValue({
            id: 'ep-1',
            url: 'https://hooks.example.com/events',
            secret: 'whsec_test',
            events: ['webhook.test'],
            isActive: true,
        } as never);

        fetchSpy.mockResolvedValueOnce(
            new Response('internal redirect target secret', { status: 302 }),
        );
        const redirDelivery = await service.testEndpoint('ep-1');
        expect(redirDelivery.status).toBe('FAILED');
        expect(redirDelivery.statusCode).toBe(302);
        expect(redirDelivery.responseBody).toBe('Redirect response blocked');

        fetchSpy.mockRejectedValueOnce(new Error('getaddrinfo ENOTFOUND internal.db.local'));
        const errDelivery = await service.testEndpoint('ep-1');
        expect(errDelivery.status).toBe('FAILED');
        expect(errDelivery.responseBody).toBe('Webhook delivery failed');
        expect(errDelivery.responseBody).not.toContain('internal.db.local');

        fetchSpy.mockRestore();
    });

    it('retries eligible failed deliveries via processRetryQueue respecting backoff', async () => {
        const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValueOnce(
            new Response('ok', { status: 200 }),
        );
        const now = new Date('2026-12-30T00:10:00Z');
        deliveryRepo.find.mockResolvedValueOnce([
            {
                id: 'del-old',
                endpointId: 'ep-1',
                event: 'user.created',
                payload: { event: 'user.created' },
                signature: 'sha256=abc',
                status: 'FAILED',
                attempts: 1,
                createdAt: new Date(now.getTime() - 60_000), // > 30s backoff
            },
            {
                id: 'del-fresh',
                endpointId: 'ep-1',
                event: 'user.created',
                payload: { event: 'user.created' },
                signature: 'sha256=def',
                status: 'FAILED',
                attempts: 1,
                createdAt: new Date(now.getTime() - 5_000), // < 30s backoff -> skip
            },
        ] as never);
        endpointRepo.find.mockResolvedValueOnce([
            {
                id: 'ep-1',
                url: 'https://hooks.example.com/events',
                secret: 'whsec_test',
                events: ['user.created'],
                isActive: true,
            },
        ] as never);
        deliveryRepo.save.mockImplementation(async (d) => d);

        const retried = await service.processRetryQueue(now);
        expect(retried).toBe(1);
        expect(fetchSpy).toHaveBeenCalledTimes(1);

        // Attempt 2 created 150s ago (wait 30s+120s=150s minimum; 140s must skip!)
        deliveryRepo.find.mockResolvedValueOnce([
            {
                id: 'del-attempt2-early',
                endpointId: 'ep-1',
                event: 'user.created',
                payload: { event: 'user.created' },
                signature: 'sha256=ghi',
                status: 'FAILED',
                attempts: 2,
                createdAt: new Date(now.getTime() - 140_000),
            },
        ] as never);
        const earlyRetried = await service.processRetryQueue(now);
        expect(earlyRetried).toBe(0);
        expect(fetchSpy).toHaveBeenCalledTimes(1);

        fetchSpy.mockRestore();
    });
});
