---
name: senior-commit-flow
description: >-
  Use this skill whenever implementing multi-step features, refactors, bug fixes,
  or multi-package changes and committing work incrementally like a senior engineer.
  Enforces atomic, verifiable Conventional Commits per logical slice, strict secret
  hygiene, dependency-ordered verification, and clean git history across apps and packages.
---

# Senior Engineer Atomic Commit Flow

Ship work in small, self-contained, verified commits—never in one giant catch-all
commit at the end. Every commit on the branch must compile, pass its relevant
tests, and tell a clear engineering story in `git log`.

---

## 1. Core Rules

1. **One Logical Unit = One Commit**: Split work by coherent layer or deliverable
   (for example: API key/tenant guardrails -> controller/DTO Open API alignment ->
   SDK/NestJS wrappers -> Console UI -> E2E/smoke tests & docs -> skills/tooling).
2. **Every Commit Must Be Green**: Run the affected unit tests, typechecks, lint,
   and build *before* creating each commit. Never commit broken code intending to
   "fix it in the next commit".
3. **Explicit Staging Only**: Use `git add <exact-paths>` after inspecting
   `git status -s`. Never blindly `git add -A` when `.env`, `dev.sqlite`, logs, or
   unrelated edits may exist.
4. **Conventional Commits Standard**:
   - Format: `<type>(<scope>): <imperative lowercase summary>` (<= 72 chars, no trailing period).
   - Types: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `perf`, `build`, `ci`.
   - Common scopes in `angkorgate`: `api-keys`, `employees`, `users`, `auth`, `oidc`,
     `rbac`, `tenants`, `sdk`, `nestjs`, `next`, `express`, `react`, `console`, `core`, `skills`.
5. **Secret & Artifact Hygiene**: Verify `git diff --cached` never includes `.env`,
   API secrets, private keys, `dist/`, `.next/`, or SQLite dev database files.
6. **Non-Destructive Git Policy**: Never pass `--no-verify`, never `--amend` or
   rebase commits already pushed, and never force-push without explicit user approval.

---

## 2. Step-by-Step Workflow Per Slice

Repeat this 5-step loop for each logical unit of work:

### Step 1 — Define the Slice
Before writing code, identify the single cohesive unit you are about to build and
which files/tests belong to it. Keep unrelated cleanups out of the slice.

### Step 2 — Implement the Slice + Its Unit Tests
Write the implementation and co-located unit tests (`.spec.ts` / `.test.ts`)
for that slice together so behavior and test coverage land in the same commit.

### Step 3 — Verify the Slice Locally
Run verification for every package or app touched by the slice:

- **Core (`apps/core`)**:
  ```bash
  npm --prefix apps/core test
  npm --prefix apps/core run lint
  npm --prefix apps/core run build
  ```
- **Packages (`packages/*`, build dependencies first)**:
  ```bash
  npm run build:packages
  npm --prefix packages/sdk run typecheck
  npm --prefix packages/nestjs run typecheck
  npm run test:packages
  ```
- **Console (`apps/console`)**:
  ```bash
  npm --prefix apps/console test
  npm --prefix apps/console run typecheck
  ```
- **End-to-End Smoke (`apps/core`, when API/routing/auth flows change)**:
  ```bash
  npm --prefix apps/core run smoke:sqlite
  ```

### Step 4 — Inspect & Stage Intentionally
Check working tree state and staged diff before committing:

```bash
git status -s
git add <file1> <file2> ...
git diff --cached --stat
```

Confirm:
- Only files for this slice are staged.
- No secrets, credentials, or unintended whitespace/reformatting churn are staged.

### Step 5 — Commit & Confirm
Create the commit and verify the resulting commit metadata:

```bash
git commit -m "<type>(<scope>): <imperative summary>"
git log -n 1 --stat
```

---

## 3. Recommended Commit Order for Multi-Layer Features

When a feature spans the monorepo, land commits bottom-up in dependency order:

1. **Core Foundations & Security**: Entities, migrations, guards, interceptors,
   tenant/API-key policies, and their unit specs.
2. **Core Feature API**: DTOs, services, controllers, Swagger/OpenAPI annotations,
   and service/controller unit specs.
3. **Shared Packages**: `@angkorgate/sdk` -> `@angkorgate/react` -> `@angkorgate/next` /
   `@angkorgate/express` / `@angkorgate/nestjs` (rebuild `packages/sdk` before
   typechecking/testing downstream packages).
4. **Console Portal UI**: Feature schemas, server actions, components, and schema/UI tests.
5. **Integration Verification & Docs**: E2E tests (`*.e2e-spec.ts`), `smoke-test.ts`,
   and package/project `README.md` updates.
6. **Agent Tooling / Skills**: `.agents/skills/*` updates committed separately under `chore(skills): ...`.

---

## 4. Final Pre-Handover Audit

After the last slice is committed:
- Run `git status -s` to confirm the working tree is clean.
- Run `git log -n 10 --oneline` to confirm each commit is atomic and readable.
- Run the full workspace test suite (`npm test` / `smoke:sqlite`) so reported
  verification reflects the final committed state.
