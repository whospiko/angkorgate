import 'reflect-metadata';
import { DataSource } from 'typeorm';
import * as dotenv from 'dotenv';
import { loadRuntimeEnv } from '../bootstrap/runtime-env';

dotenv.config();
loadRuntimeEnv();

const sslEnabled = process.env.DB_SSL === 'true';

function positiveIntEnv(key: string, fallback: number): number {
    const parsed = parseInt(process.env[key] || '', 10);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export const AppDataSource = new DataSource({
    type: 'postgres',
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '5432', 10),
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    extra: {
        max: positiveIntEnv('DB_POOL_MAX', 20),
        min: positiveIntEnv('DB_POOL_MIN', 2),
        idleTimeoutMillis: positiveIntEnv('DB_POOL_IDLE_TIMEOUT_MS', 30_000),
        connectionTimeoutMillis: positiveIntEnv('DB_CONNECTION_TIMEOUT_MS', 10_000),
        statement_timeout: positiveIntEnv('DB_STATEMENT_TIMEOUT_MS', 30_000),
    },
    ...(sslEnabled
        ? { ssl: { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' } }
        : {}),
    entities: [__dirname + '/../**/*.entity{.ts,.js}'],
    migrations: [__dirname + '/migrations/*{.ts,.js}'],
});
