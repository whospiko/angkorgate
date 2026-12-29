import 'reflect-metadata';
import * as http from 'http';
import type { RequestListener } from 'http';
import express from 'express';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { ExpressAdapter } from '@nestjs/platform-express';
import { configureNestApp, shouldEnableSwagger } from './bootstrap/configure-app';
import {
    ensureProductionSecrets,
    hydrateRuntimeConfigWithKubernetesSecret,
    isSetupModeRequired,
    loadRuntimeEnv,
    resolveDataDir,
} from './bootstrap/runtime-env';

async function bootstrap() {
    loadRuntimeEnv();
    ensureProductionSecrets();
    const k8sSync = await hydrateRuntimeConfigWithKubernetesSecret();
    if (k8sSync.error) {
        console.warn(`[AngkorGate] Kubernetes Secret hydration warning: ${k8sSync.error}`);
    } else if (k8sSync.synced) {
        console.log(
            `🔐 [AngkorGate] Hydrated ${k8sSync.linkedKeys.length} runtime key(s) from linked Kubernetes Secret.`,
        );
    }

    let activeHandler: RequestListener = (_req, res) => {
        res.statusCode = 503;
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ status: 'starting', message: 'AngkorGate Core is initializing' }));
    };

    const server = http.createServer((req, res) => activeHandler(req, res));
    const port = Number(process.env.PORT ?? 8080);

    if (isSetupModeRequired()) {
        const setupExpress = express();
        activeHandler = setupExpress;

        let setupApp: INestApplication | null = null;
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const { SetupAppModule } = require('./setup/setup-app.module') as typeof import('./setup/setup-app.module');
        setupApp = await NestFactory.create(
            SetupAppModule.forRoot({
                switchToLive: (liveHandler: RequestListener) => {
                    activeHandler = liveHandler;
                },
                closeSetupApp: async () => {
                    await setupApp?.close();
                },
            }),
            new ExpressAdapter(setupExpress),
        );
        configureNestApp(setupApp, { enableSwagger: false });
        await setupApp.init();

        await new Promise<void>((resolve, reject) => {
            server.once('error', reject);
            server.listen(port, () => resolve());
        });

        console.log(`🛠️  AngkorGate Core running in Setup Mode on http://localhost:${port}`);
        console.log(`📁 Setup data directory: ${resolveDataDir()}`);
        return;
    }

    const liveExpress = express();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { AppModule } = require('./app.module') as typeof import('./app.module');
    const app = await NestFactory.create(AppModule, new ExpressAdapter(liveExpress));
    configureNestApp(app, { enableSwagger: shouldEnableSwagger() });
    await app.init();
    activeHandler = liveExpress;

    let shuttingDown = false;
    const shutdown = (signal: string) => {
        if (shuttingDown) return;
        shuttingDown = true;
        console.log(`🛑 [AngkorGate] Received ${signal}; draining connections and shutting down...`);
        const forceTimer = setTimeout(() => {
            console.error('[AngkorGate] Forced exit after 10s graceful shutdown timeout.');
            process.exit(1);
        }, 10_000);
        forceTimer.unref?.();

        server.close(async () => {
            try {
                await app.close();
                clearTimeout(forceTimer);
                process.exit(0);
            } catch (err) {
                console.error('[AngkorGate] Error during graceful shutdown:', err);
                clearTimeout(forceTimer);
                process.exit(1);
            }
        });
        server.closeIdleConnections?.();
    };
    process.once('SIGTERM', () => shutdown('SIGTERM'));
    process.once('SIGINT', () => shutdown('SIGINT'));

    await new Promise<void>((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, () => resolve());
    });

    console.log(`🚀 AngkorGate Core running on http://localhost:${port}`);
    console.log(`🔑 OIDC Discovery at http://localhost:${port}/oidc/.well-known/openid-configuration`);
}

void bootstrap();
