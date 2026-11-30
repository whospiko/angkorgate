Why 127.0.0.1 Was Blocked

When running AngkorGate locally (localhost:3000 → localhost:8080), your browser connects over loopback (127.0.0.1), so the backend sees 127.0.0.1 instead of your Mac's Wi-Fi LAN IP (192.168.0.246). Because your policy only listed 192.168.0.1/24, 127.0.0.1 was blocked.

(In production behind Nginx/Caddy/Cloudflare or when staff access your LAN server from their phones at http://192.168.0.x:3000, the backend sees their real client/public IP.)

What Was Fixed (f9a41a0)
Backend (GET /attendance-policies/client-ip): Added a client-ip endpoint in attendance-policies.controller.ts that returns the exact normalized IP the backend sees for your session.
Console (/attendance Policy Builder): Added a Detect Current IP button in attendance-manager.tsx (using getAttendanceClientIpAction in employees-actions.ts) plus a localhost/proxy note under the Wi-Fi IP field.
To test locally right now: open /attendance → Edit your policy → click Detect Current IP (adds 127.0.0.1 alongside 192.168.0.1/24) → Update Policy.