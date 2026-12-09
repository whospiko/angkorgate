import { MigrationInterface, QueryRunner } from 'typeorm';

export class RemoveCustomerFeature1700000033000 implements MigrationInterface {
    public async up(q: QueryRunner): Promise<void> {
        await q.query(`DELETE FROM scopes WHERE name = 'erp:customer';`);
        await q.query(`DELETE FROM permissions WHERE resource = 'customer';`);
        await q.query(`DROP TABLE IF EXISTS contact_attributes;`);
        await q.query(`DROP TABLE IF EXISTS customer_attributes;`);
        await q.query(`DROP TABLE IF EXISTS customer_contacts;`);
        await q.query(`DROP TABLE IF EXISTS customers;`);
    }

    public async down(): Promise<void> {
        // Customer CRM module was intentionally removed.
    }
}
