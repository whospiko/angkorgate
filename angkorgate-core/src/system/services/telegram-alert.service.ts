import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { RuntimeConfigService } from './runtime-config.service';

export type TelegramAlertChannel = 'login' | 'audit';

export interface TelegramLoginAlertPayload {
    outcome: 'success' | 'failure';
    method: string;
    identifier?: string | null;
    userId?: string | null;
    reason?: string | null;
    ipAddress?: string | null;
    userAgent?: string | null;
    provider?: string | null;
    timestamp?: Date;
}

export interface TelegramAuditAlertPayload {
    action: string;
    entity: string;
    entityId?: string | null;
    actorId?: string | null;
    ipAddress?: string | null;
    newValue?: Record<string, unknown> | null;
    timestamp?: Date;
}

export type MutationKind = 'CREATE' | 'UPDATE' | 'DELETE';

const SENSITIVE_KEY_RE =
    /(password|secret|token|apiKey|privateKey|mfaSecret|hash|rawKey|backupCodes)/i;

const AUDIT_EXCLUSION_RE =
    /(^auth\.login|^auth\.passwordless\.|^auth\.oauth\.[^.]+\.login$|^step_up\.|secret_revealed$|\.requested$)/i;

const CREATE_RE =
    /(^|[._])(create|created|register|registered|invite|invited|setup|completed|assign|assigned|assigned_bulk|onboard|onboarded|added|add|enable|enabled)$/i;

const DELETE_RE =
    /(^|[._])(delete|deleted|remove|removed|revoke|revoked|revoke_all|revoke_others|unassign|unassigned|cancel|cancelled|purge|purged|terminate|terminated|disable|disabled|deactivate|deactivated|revoke_sessions)$/i;

const UPDATE_RE =
    /(^|[._])(update|updated|toggle|toggled|set|unlock|unlocked|activate|activated|reset|reset_password|approve|approved|reject|rejected|correct|corrected|regenerate|regenerated|linked|clock|clocked|change|changed|confirm|confirmed|override)$/i;

/**
 * Classifies an audit action string into CREATE / UPDATE / DELETE, or null when the action
 * is a read, login event, or challenge that should not notify the System Changes bot.
 */
export function classifyMutationAction(action: string): MutationKind | null {
    const normalized = (action || '').trim();
    if (!normalized || AUDIT_EXCLUSION_RE.test(normalized)) {
        return null;
    }
    if (DELETE_RE.test(normalized)) return 'DELETE';
    if (CREATE_RE.test(normalized)) return 'CREATE';
    if (UPDATE_RE.test(normalized)) return 'UPDATE';
    // Treat action verbs like user.update / employee.clock_in / schedule.approve cleanly
    const lower = normalized.toLowerCase();
    if (lower.includes('create') || lower.includes('invite') || lower.includes('register')) {
        return 'CREATE';
    }
    if (lower.includes('delete') || lower.includes('remove') || lower.includes('revoke')) {
        return 'DELETE';
    }
    if (lower.includes('update') || lower.includes('change') || lower.includes('toggle')) {
        return 'UPDATE';
    }
    return null;
}

export function escapeTelegramHtml(raw: string): string {
    return raw
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

export function sanitizeTelegramDetails(
    obj: Record<string, unknown> | null | undefined,
): Record<string, string> {
    if (!obj || typeof obj !== 'object') return {};
    const safe: Record<string, string> = {};
    for (const [key, val] of Object.entries(obj)) {
        if (val === undefined || val === null) continue;
        if (SENSITIVE_KEY_RE.test(key)) continue;
        if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
            const text = String(val).trim();
            if (text) safe[key] = text.slice(0, 120);
        } else if (Array.isArray(val) && val.length > 0 && val.length <= 8) {
            const preview = val.map((v) => String(v)).join(', ');
            if (preview) safe[key] = preview.slice(0, 120);
        }
        if (Object.keys(safe).length >= 6) break;
    }
    return safe;
}

@Injectable()
export class TelegramAlertService {
    private readonly logger = new Logger(TelegramAlertService.name);

    constructor(private readonly runtimeConfig: RuntimeConfigService) {}

    private readBotConfig(channel: TelegramAlertChannel) {
        if (channel === 'login') {
            return {
                enabled: this.runtimeConfig.getBoolean('TELEGRAM_LOGIN_BOT_ENABLED', false),
                token: (this.runtimeConfig.get('TELEGRAM_LOGIN_BOT_TOKEN', '') ?? '').trim(),
                chatId: (this.runtimeConfig.get('TELEGRAM_LOGIN_CHAT_ID', '') ?? '').trim(),
                threadId: this.parseThreadId(
                    this.runtimeConfig.get('TELEGRAM_LOGIN_THREAD_ID', '') ?? '',
                ),
            };
        }
        return {
            enabled: this.runtimeConfig.getBoolean('TELEGRAM_AUDIT_BOT_ENABLED', false),
            token: (this.runtimeConfig.get('TELEGRAM_AUDIT_BOT_TOKEN', '') ?? '').trim(),
            chatId: (this.runtimeConfig.get('TELEGRAM_AUDIT_CHAT_ID', '') ?? '').trim(),
            threadId: this.parseThreadId(
                this.runtimeConfig.get('TELEGRAM_AUDIT_THREAD_ID', '') ?? '',
            ),
        };
    }

    private parseThreadId(raw: string): number | undefined {
        const trimmed = raw.trim();
        if (!trimmed) return undefined;
        const parsed = Number.parseInt(trimmed, 10);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
    }

    /**
     * Format & dispatch a login attempt alert asynchronously (never throws or blocks auth flows).
     */
    notifyLogin(payload: TelegramLoginAlertPayload): void {
        const cfg = this.readBotConfig('login');
        if (!cfg.enabled || !cfg.token || !cfg.chatId) return;

        if (payload.outcome === 'success') {
            if (!this.runtimeConfig.getBoolean('TELEGRAM_LOGIN_ALERT_SUCCESS', true)) return;
        } else {
            if (!this.runtimeConfig.getBoolean('TELEGRAM_LOGIN_ALERT_FAILURE', true)) return;
        }

        const text = this.formatLoginMessage(payload);
        this.dispatchFireAndForget('login', cfg.token, cfg.chatId, cfg.threadId, text);
    }

    /**
     * Format & dispatch a system Create / Update / Delete alert asynchronously (never throws).
     */
    notifyAuditMutation(payload: TelegramAuditAlertPayload): void {
        const kind = classifyMutationAction(payload.action);
        if (!kind) return;

        const cfg = this.readBotConfig('audit');
        if (!cfg.enabled || !cfg.token || !cfg.chatId) return;

        if (
            kind === 'DELETE' &&
            !this.runtimeConfig.getBoolean('TELEGRAM_AUDIT_INCLUDE_DELETE', true)
        ) {
            return;
        }

        const text = this.formatAuditMessage(kind, payload);
        this.dispatchFireAndForget('audit', cfg.token, cfg.chatId, cfg.threadId, text);
    }

    /**
     * Send an interactive test message from Settings -> Telegram Alerts and return Telegram API feedback.
     */
    async sendTestAlert(channel: TelegramAlertChannel): Promise<{ message: string }> {
        const cfg = this.readBotConfig(channel);
        const channelLabel = channel === 'login' ? 'Login Alert Bot' : 'System Changes Bot';

        if (!cfg.token) {
            throw new BadRequestException(
                `${channelLabel} Token is not configured yet. Save the bot token first.`,
            );
        }
        if (!cfg.chatId) {
            throw new BadRequestException(
                `${channelLabel} Chat ID is not configured yet. Save a target chat/group ID first.`,
            );
        }

        const now = new Date().toISOString();
        const text =
            channel === 'login'
                ? [
                      '<b>🔔 AngkorGate Test — Login Alert Bot</b>',
                      '<b>Status:</b> Connected &amp; Ready',
                      '<b>Events:</b> Login Success &amp; Failure Tracking',
                      `<b>Time:</b> <code>${escapeTelegramHtml(now)}</code>`,
                  ].join('\n')
                : [
                      '<b>🛠️ AngkorGate Test — System Changes Bot</b>',
                      '<b>Status:</b> Connected &amp; Ready',
                      '<b>Events:</b> System Create / Update / Delete Alerts',
                      `<b>Time:</b> <code>${escapeTelegramHtml(now)}</code>`,
                  ].join('\n');

        await this.postTelegramMessage(cfg.token, cfg.chatId, cfg.threadId, text);
        return {
            message: `Test alert sent to Telegram chat ${cfg.chatId} via ${channelLabel}.`,
        };
    }

    formatLoginMessage(payload: TelegramLoginAlertPayload): string {
        const isSuccess = payload.outcome === 'success';
        const header = isSuccess
            ? '<b>🟢 AngkorGate Login Success</b>'
            : '<b>🔴 AngkorGate Login Failed</b>';
        const when = (payload.timestamp ?? new Date()).toISOString();

        const lines = [
            header,
            `<b>Method:</b> ${escapeTelegramHtml(payload.method)}`,
        ];
        if (payload.provider) {
            lines.push(`<b>Provider:</b> ${escapeTelegramHtml(payload.provider)}`);
        }
        if (payload.identifier) {
            lines.push(`<b>Account:</b> <code>${escapeTelegramHtml(payload.identifier)}</code>`);
        }
        if (payload.userId) {
            lines.push(`<b>User ID:</b> <code>${escapeTelegramHtml(payload.userId)}</code>`);
        }
        if (!isSuccess && payload.reason) {
            lines.push(`<b>Reason:</b> ${escapeTelegramHtml(payload.reason)}`);
        }
        if (payload.ipAddress) {
            lines.push(`<b>IP:</b> <code>${escapeTelegramHtml(payload.ipAddress)}</code>`);
        }
        if (payload.userAgent) {
            lines.push(
                `<b>Device:</b> ${escapeTelegramHtml(payload.userAgent.slice(0, 140))}`,
            );
        }
        lines.push(`<b>Time:</b> <code>${escapeTelegramHtml(when)}</code>`);
        return lines.join('\n');
    }

    formatAuditMessage(kind: MutationKind, payload: TelegramAuditAlertPayload): string {
        const badge =
            kind === 'CREATE'
                ? '🟢 CREATE'
                : kind === 'DELETE'
                  ? '🗑️ DELETE'
                  : '🟡 UPDATE';
        const when = (payload.timestamp ?? new Date()).toISOString();
        const details = sanitizeTelegramDetails(payload.newValue);

        const lines = [
            `<b>${badge} — AngkorGate System Change</b>`,
            `<b>Action:</b> <code>${escapeTelegramHtml(payload.action)}</code>`,
            `<b>Entity:</b> <code>${escapeTelegramHtml(payload.entity)}</code>`,
        ];
        if (payload.entityId) {
            lines.push(`<b>Target ID:</b> <code>${escapeTelegramHtml(payload.entityId)}</code>`);
        }
        if (payload.actorId) {
            lines.push(`<b>Actor ID:</b> <code>${escapeTelegramHtml(payload.actorId)}</code>`);
        }
        if (payload.ipAddress) {
            lines.push(`<b>IP:</b> <code>${escapeTelegramHtml(payload.ipAddress)}</code>`);
        }
        const detailPairs = Object.entries(details);
        if (detailPairs.length > 0) {
            const summary = detailPairs
                .map(([k, v]) => `${escapeTelegramHtml(k)}=<code>${escapeTelegramHtml(v)}</code>`)
                .join(' · ');
            lines.push(`<b>Details:</b> ${summary}`);
        }
        lines.push(`<b>Time:</b> <code>${escapeTelegramHtml(when)}</code>`);
        return lines.join('\n');
    }

    private dispatchFireAndForget(
        channel: TelegramAlertChannel,
        token: string,
        chatId: string,
        threadId: number | undefined,
        htmlText: string,
    ): void {
        if (process.env.NODE_ENV === 'test') {
            return;
        }
        void this.postTelegramMessage(token, chatId, threadId, htmlText).catch((err: unknown) => {
            this.logger.warn(
                `Telegram "${channel}" alert failed: ${err instanceof Error ? err.message : String(err)}`,
            );
        });
    }

    async postTelegramMessage(
        token: string,
        chatId: string,
        threadId: number | undefined,
        htmlText: string,
    ): Promise<void> {
        const body: Record<string, unknown> = {
            chat_id: chatId,
            text: htmlText,
            parse_mode: 'HTML',
            disable_web_page_preview: true,
        };
        if (threadId !== undefined) {
            body.message_thread_id = threadId;
        }

        const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(5000),
        });

        let parsed: { ok?: boolean; description?: string } | null = null;
        try {
            parsed = (await res.json()) as { ok?: boolean; description?: string };
        } catch {
            parsed = null;
        }

        if (!res.ok || !parsed?.ok) {
            const reason = parsed?.description || `HTTP ${res.status}`;
            throw new BadRequestException(`Telegram API rejected message: ${reason}`);
        }
    }
}
