# Security Policy

## Supported Versions

Security fixes and advisories are actively maintained for the latest minor release line:

| Version | Supported |
| :--- | :--- |
| `0.6.x` | Yes |
| `< 0.6.0` | No (please upgrade to `0.6.x`) |

---

## Reporting a Vulnerability

Because AngkorGate is an Identity & Access Management (IAM) platform, we treat all authentication, authorization, cryptography, and token-handling reports with high priority.

**Please do NOT open a public GitHub issue for suspected security vulnerabilities.**

Instead, please report vulnerabilities privately via GitHub Private Vulnerability Reporting (Security tab → **Report a vulnerability**) or contact the maintainer directly with:
- A clear description of the vulnerability and affected component (`apps/core`, `apps/console`, `packages/*`, or `docker/`).
- Step-by-step reproduction instructions or a minimal proof-of-concept.
- Potential impact and any suggested remediation.

You can expect an initial acknowledgment within **48 hours** and status updates as we investigate and ship a fix.

---

## Security Architecture Highlights

- **OIDC & Tokens**: Asymmetric RS256 OIDC ID/access tokens with JWKS discovery, refresh token rotation, and reuse/replay detection (full family revocation).
- **Step-Up Authentication**: Sensitive operations (revealing client secrets, API keys, OAuth secrets, and runtime credentials) require a 5-minute step-up verification window via Passkey, Password, TOTP, or Email OTP.
- **Secret Hygiene**: Runtime configuration and Kubernetes Secret links store encrypted payloads (AES-256-GCM) and never return raw passwords or signing keys to browser clients.
- **Static & Container Scanning**: CI enforces Gitleaks secret scanning, Semgrep SAST, and Trivy filesystem/image vulnerability checks.
