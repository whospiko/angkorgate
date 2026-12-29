import { MetricsService, recordHttpMetric, resetHttpMetrics } from './metrics.service';

describe('MetricsService', () => {
    beforeEach(() => resetHttpMetrics());

    it('renders Prometheus text format metrics accurately', () => {
        recordHttpMetric('GET', 200, 12);
        recordHttpMetric('GET', 201, 18);
        recordHttpMetric('POST', 401, 5);
        recordHttpMetric('BAD/METHOD', 503, 10);

        const out = new MetricsService().renderPrometheus();
        expect(out).toContain('angkorgate_http_requests_total{method="GET",status_class="2xx"} 2');
        expect(out).toContain('angkorgate_http_requests_total{method="POST",status_class="4xx"} 1');
        expect(out).toContain('angkorgate_http_requests_total{method="OTHER",status_class="5xx"} 1');
        expect(out).toContain('angkorgate_http_request_duration_seconds_count 4');
        expect(out).toContain('angkorgate_process_uptime_seconds');
        expect(out).toContain('angkorgate_process_resident_memory_bytes');
    });
});
