# AngkorGate Release & CI/CD Guide

Quick reference for bumping versions, publishing `@angkorgate/*` SDK packages to **npm**, and pushing multi-arch Docker images (`linux/amd64`, `linux/arm64`) to **GitHub Container Registry (GHCR)**.

---

## 1. How CI/CD Is Triggered

| Event | Workflow | What Runs |
| :--- | :--- | :--- |
| Push / PR to `main` (code changes) | [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) | Path-filtered CI (`core`, `console`, `packages` + dry-run pack, `docker-smoke`). Skips `**.md`, `docs/**`, `examples/**`. |
| Push tag `vX.Y.Z` (e.g. `v0.0.2`, `v0.1.0`) | `docker-ghcr.yml`, `publish-packages.yml`, `sync-site.yml` | Builds & pushes multi-arch Docker image to `ghcr.io/whospiko/angkorgate`, publishes all 5 `@angkorgate/*` packages to npm, and dispatches a version bump to `whospiko/angkorgate-site`. |
| Push tag `sdk-vX.Y.Z` (e.g. `sdk-v0.0.3`) | [`publish-packages.yml`](../.github/workflows/publish-packages.yml) + [`sync-site.yml`](../.github/workflows/sync-site.yml) | Publishes **only** the 5 `@angkorgate/*` npm packages (skips Docker GHCR build) and updates the SDK version on `whospiko/angkorgate-site`. |
| GitHub UI `Run workflow` | `docker-ghcr.yml`, `publish-packages.yml`, or `sync-site.yml` | Manual Docker push (optional `multi_arch` / `tag`), npm publish (defaults to `dry_run: true`), or manual site version sync (`tag`). |

---

## 2. One-Time Setup (Already Configured)

1. **npm Organization**: Create public org `@angkorgate` at `https://www.npmjs.com/org/create`.
2. **npm Token (`NPM_TOKEN`)**: Create a Granular Access Token on npmjs.com with:
   - **Bypass two-factor authentication (2FA)**: checked (for CI/CD)
   - **Packages and scopes**: **Read and write (publish and stage)** for `@angkorgate` / all packages
   - **Organizations**: `angkorgate` (**Read and write**)
   - Save into GitHub repo secrets: `gh secret set NPM_TOKEN` (or `Settings -> Secrets and variables -> Actions -> NPM_TOKEN`).
   - *Note*: Regenerate before the 90-day expiration, or configure npm Trusted Publishing (OIDC) after the initial publish.
3. **GitHub Actions Permissions**: `Settings -> Actions -> General -> Workflow permissions` set to **Read and write permissions** (required for `packages: write` on GHCR).
4. **Site Auto-Sync Token (`SITE_SYNC_TOKEN`)**: Fine-grained or classic GitHub PAT saved in `whospiko/angkorgate` secrets (`gh secret set SITE_SYNC_TOKEN`) with **Contents: Read and write** access on `whospiko/angkorgate-site` so [`sync-site.yml`](../.github/workflows/sync-site.yml) can trigger `repository_dispatch` (`angkorgate-release`) -> [`angkorgate-site/.github/workflows/sync-version.yml`](https://github.com/whospiko/angkorgate-site/blob/main/.github/workflows/sync-version.yml). If `SITE_SYNC_TOKEN` is unset, `sync-site.yml` logs a warning and skips without failing the release.

---

## 3. Standard Release Steps (e.g. `0.0.1` -> `0.0.2` -> `0.1.0`)

### Step 1: Bump Version Across All Modules

Never edit `package.json` versions by hand one-by-one. Run from the repository root:

```bash
# Patch release (bug fixes: 0.0.1 -> 0.0.2)
npm run version:packages -- patch

# Minor release (new backwards-compatible features: 0.0.2 -> 0.1.0)
npm run version:packages -- minor

# Major release (breaking / stable v1: 0.1.x -> 1.0.0)
npm run version:packages -- major

# Or pass an exact SemVer string:
npm run version:packages -- 0.0.2
```

This runs [`scripts/bump-version.mjs`](../scripts/bump-version.mjs) and updates `"version"` in all 8 manifests:
- `package.json`
- `angkorgate-core/package.json`
- `angkorgate-console/package.json`
- `packages/sdk/package.json`
- `packages/react/package.json`
- `packages/next/package.json`
- `packages/express/package.json`
- `packages/nestjs/package.json`

> [!NOTE]
> Leave `"@angkorgate/sdk": "file:../sdk"` and `"@angkorgate/react": "file:../react"` untouched in `packages/*/package.json`. At publish time, [`scripts/publish-packages.mjs`](../scripts/publish-packages.mjs) automatically rewrites local `file:../` links to `"^<version>"` and restores them afterward.

### Step 2: Dry-Run Locally (Optional Safety Check)

```bash
npm run build:packages
npm run publish:packages:dry-run
```

### Step 3: Commit & Push Release Tag

**Full Release (Docker GHCR + all 5 npm packages):**
```bash
git add -A
git commit -m "chore(release): v0.0.2"
git tag v0.0.2
git push origin main v0.0.2
```

**SDK-Only Release (npm packages only, no Docker build):**
```bash
git add -A
git commit -m "chore(release): sdk-v0.0.2"
git tag sdk-v0.0.2
git push origin main sdk-v0.0.2
```

---

## 4. SemVer & Pre-Release Convention

| Version Pattern | When to Use | npm Dist-Tag | Docker Tags |
| :--- | :--- | :--- | :--- |
| `0.0.1`, `0.0.2` | Early alpha / initial iterations | `latest` | `0.0.1`, `0.0`, `latest` |
| `0.1.0`, `0.2.0` | New features / minor milestones | `latest` | `0.1.0`, `0.1`, `latest` |
| `1.0.0+` | Stable production API | `latest` | `1.0.0`, `1.0`, `1`, `latest` |
| `0.1.0-beta.1` / `rc.1` | Pre-release testing | `next` (auto) | `0.1.0-beta.1` (does **not** overwrite `:latest`) |

---

## 5. Publish Order & Idempotency

[`scripts/publish-packages.mjs`](../scripts/publish-packages.mjs) publishes packages in topological dependency order:
1. `@angkorgate/sdk` (`packages/sdk`)
2. `@angkorgate/react` (`packages/react`)
3. `@angkorgate/nextjs` (`packages/next`)
4. `@angkorgate/express` (`packages/express`)
5. `@angkorgate/nestjs` (`packages/nestjs`)

If a workflow fails halfway and you re-run it, the script checks `npm view <pkg>@<version>` and skips any package already published at that exact version.

---

## 6. Quick Troubleshooting

- **Push rejected touching `.github/workflows/*.yml`**: Your HTTPS PAT needs the `workflow` scope (`gh auth refresh -h github.com -s workflow`).
- **`npm publish` 403/404 on scoped `@angkorgate/*`**: Verify `NPM_TOKEN` has **Read and write (publish and stage)** under *Packages and scopes* and the `@angkorgate` org exists on npmjs.com.
- **Checking CI/Release status from terminal**:
  ```bash
  gh run list -L 5
  gh run watch <run-id> --exit-status
  ```
