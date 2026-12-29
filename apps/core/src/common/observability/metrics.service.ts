import { Injectable } from '@nestjs/common';

const requestCounts = new Map<string, number>();
let requestDurationSumSeconds = 0;
let requestDurationCount = 0;

function statusClass(statusCode: number): string {
    if (statusCode >= 500) return '5xx';
    if (statusCode >= 400) return '4xx';
    if (statusCode >= 300) return '3xx';
    if (statusCode >= 200) return '2xx';
    return '1xx';
}

export function recordHttpMetric(method: string, statusCode: number, durationMs: number): void {
    const safeMethod = /^[A-Z]+$/.test(method) ? method : 'OTHER';
    const key = `${safeMethod}|${statusClass(statusCode)}`;
    requestCounts.set(key, (requestCounts.get(key) ?? 0) + 1);
    if (Number.isFinite(durationMs) && durationMs >= 0) {
        requestDurationSumSeconds += durationMs / 1000;
        requestDurationCount += 1;
    }
}

export function resetHttpMetrics(): void {
    requestCounts.clear();
    requestDurationSumSeconds = 0;
    requestDurationCount = 0;
}

@Injectable()
export class MetricsService {
    renderPrometheus(): string {
        const lines: string[] = [
            '# HELP angkorgate_http_requests_total Total HTTP requests handled by AngkorGate Core.',
            '# TYPE angkorgate_http_requests_total counter',
        ];
        for (const [key, count] of Array.from(requestCounts.entries()).sort()) {
            const [method, sc] = key.split('|');
            lines.push(
                `angkorgate_http_requests_total{method="${method}",status_class="${sc}"} ${count}`,
            );
        }

        lines.push(
            '# HELP angkorgate_http_request_duration_seconds HTTP request duration summary in seconds.',
            '# TYPE angkorgate_http_request_duration_seconds summary',
            `angkorgate_http_request_duration_seconds_sum ${requestDurationSumSeconds.toFixed(6)}`,
            `angkorgate_http_request_duration_seconds_count ${requestDurationCount}`,
            '# HELP angkorgate_process_uptime_seconds Process uptime in seconds.',
            '# TYPE angkorgate_process_uptime_seconds gauge',
            `angkorgate_process_uptime_seconds ${Math.floor(process.uptime())}`,
            '# HELP angkorgate_process_resident_memory_bytes Process resident set size in bytes.',
            '# TYPE angkorgate_process_resident_memory_bytes gauge',
            `angkorgate_process_resident_memory_bytes ${process.memoryUsage().rss}`,
        );

        return `${lines.join('\n')}\n`;
    }
}
