import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { PublicHolidaysService } from './public-holidays.service';
import { PublicHoliday } from '../entities/public-holiday.entity';
import { AuditService } from '../../audit/services/audit.service';
import { createMockRepository } from '../../../test/mocks/repository.mock';

describe('PublicHolidaysService', () => {
    let service: PublicHolidaysService;
    let repo: ReturnType<typeof createMockRepository>;
    let audit: { log: jest.Mock };

    beforeEach(async () => {
        repo = createMockRepository<PublicHoliday>();
        audit = { log: jest.fn().mockResolvedValue(undefined) };

        const module = await Test.createTestingModule({
            providers: [
                PublicHolidaysService,
                { provide: getRepositoryToken(PublicHoliday), useValue: repo },
                { provide: AuditService, useValue: audit },
            ],
        }).compile();

        service = module.get(PublicHolidaysService);
    });

    it('creates a public holiday and logs audit event', async () => {
        repo.create.mockImplementation((d) => d);
        repo.save.mockImplementation(async (d) => ({ id: 'h1', ...d }));

        const res = await service.create(
            {
                date: '2026-04-14',
                name: 'Khmer New Year',
                description: 'Day 1',
                isRecurring: true,
            },
            'admin1',
        );

        expect(res.id).toBe('h1');
        expect(res.name).toBe('Khmer New Year');
        expect(res.isRecurring).toBe(true);
        expect(audit.log).toHaveBeenCalled();
    });

    it('filters holidays by year while keeping recurring holidays', async () => {
        repo.find.mockResolvedValue([
            { id: 'h1', date: '2025-01-01', name: 'New Year', isRecurring: true },
            { id: 'h2', date: '2025-11-09', name: 'One-off 2025', isRecurring: false },
            { id: 'h3', date: '2026-04-14', name: 'KNY 2026', isRecurring: false },
        ]);

        const res = await service.findAll(2026);
        expect(res.map((h) => h.id)).toEqual(['h1', 'h3']);
    });

    it('expands recurring holidays in getHolidayDateSet across date range', async () => {
        repo.find.mockResolvedValue([
            { id: 'h1', date: '2024-01-01', name: 'New Year', isRecurring: true },
            { id: 'h2', date: '2026-12-30', name: 'Special Day', isRecurring: false },
        ]);

        const set = await service.getHolidayDateSet('2026-12-29', '2027-01-02');
        expect(set.has('2026-12-30')).toBe(true);
        expect(set.has('2027-01-01')).toBe(true);
        expect(set.has('2026-12-31')).toBe(false);
    });

    it('throws NotFoundException when deleting unknown holiday', async () => {
        repo.findOne.mockResolvedValue(null);
        await expect(service.remove('missing')).rejects.toThrow(NotFoundException);
    });

    it('filters holiday listing strictly by appCode while combining global + app holidays in getHolidayDateSet', async () => {
        repo.find.mockResolvedValue([
            { id: 'h1', date: '2026-04-14', name: 'KNY Global', appCode: null, isRecurring: false },
            { id: 'h2', date: '2026-05-01', name: 'Clinic Training Day', appCode: 'clinic-app', isRecurring: false },
            { id: 'h3', date: '2026-06-01', name: 'Hotel Inventory Day', appCode: 'hotel-app', isRecurring: false },
        ] as never);

        const clinicListed = await service.findAll(undefined, 'clinic-app');
        expect(clinicListed.map((h) => h.id)).toEqual(['h2']);

        const clinicDateSet = await service.getHolidayDateSet('2026-04-01', '2026-06-30', 'clinic-app');
        expect(clinicDateSet.has('2026-04-14')).toBe(true);
        expect(clinicDateSet.has('2026-05-01')).toBe(true);
        expect(clinicDateSet.has('2026-06-01')).toBe(false);
    });
});
