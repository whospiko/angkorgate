// AngkorGate IAM — Declarative Jenkins CI/CD Pipeline
// Replaces GitHub Actions CI, GHCR Docker builds, and site version sync while keeping GitHub & GHCR as source/registry.
// Zero host Node.js dependency on Jenkins agent: all checks, tests, builds, and sync run inside Docker.

pipeline {
    agent { label 'docker-agent' }

    options {
        buildDiscarder(logRotator(numToKeepStr: '20', artifactNumToKeepStr: '5'))
        timestamps()
        timeout(time: 40, unit: 'MINUTES')
    }

    parameters {
        booleanParam(
            name: 'PUSH_TO_GHCR',
            defaultValue: true,
            description: 'Push built AngkorGate single-container image to GitHub Container Registry (ghcr.io)'
        )
        string(
            name: 'IMAGE_TAG',
            defaultValue: '',
            description: 'Optional custom image tag override (e.g. 0.4.2 or edge)'
        )
        booleanParam(
            name: 'MULTI_ARCH',
            defaultValue: true,
            description: 'Build and push multi-arch (linux/amd64,linux/arm64) using native host compilation + BuildKit cache'
        )
        booleanParam(
            name: 'RUN_SDK_TESTS',
            defaultValue: true,
            description: 'Run typecheck, tests, build, and npm pack dry-run for @angkorgate/* SDK packages'
        )
        booleanParam(
            name: 'RUN_SMOKE_TEST',
            defaultValue: true,
            description: 'Boot start-dev single-container stack and verify /system/setup-status, OIDC, Swagger & /login'
        )
        booleanParam(
            name: 'RUN_DEVSECOPS',
            defaultValue: true,
            description: 'Run lean open-source DevSecOps gates (Gitleaks, Semgrep, Trivy FS/Image + SBOM, DAST)'
        )
        booleanParam(
            name: 'DEVSECOPS_STRICT',
            defaultValue: false,
            description: 'Fail build on High/Critical SAST, CVE, or DAST findings (Secrets via Gitleaks always fail)'
        )
        choice(
            name: 'DAST_TOOL',
            choices: ['nuclei', 'zap', 'both', 'skip'],
            description: 'Live DAST scanner against running single-container stack (nuclei is lightweight for 4GB RAM)'
        )
        booleanParam(
            name: 'SIGN_IMAGE_COSIGN',
            defaultValue: false,
            description: 'Sign pushed GHCR image digest with Cosign (requires Jenkins Secret file credential cosign-private-key)'
        )
        booleanParam(
            name: 'SYNC_SITE_TO_GITHUB',
            defaultValue: false,
            description: 'Sync release version manifests & docs directly to whospiko/angkorgate-site on GitHub (also auto-runs on v*.*.* / sdk-v*.*.* tag builds)'
        )
        booleanParam(
            name: 'PUBLISH_TO_NPM',
            defaultValue: false,
            description: 'Publish @angkorgate/* SDK packages to npm using Jenkins credential npm-token (also auto-runs on v*.*.* / sdk-v*.*.* tag builds)'
        )
        string(
            name: 'NPM_DIST_TAG',
            defaultValue: '',
            description: 'Optional npm dist-tag override (defaults to latest, or next for prereleases)'
        )
    }

    environment {
        REGISTRY           = 'ghcr.io'
        APP_IMAGE          = 'ghcr.io/whospiko/angkorgate'
        SITE_REPO          = 'https://github.com/whospiko/angkorgate-site.git'
        DOCKER_BUILDKIT    = '1'

        // Per-build identifiers so concurrent Jenkins builds never collide
        CI_NET             = "angkorgate-ci-${env.BUILD_NUMBER}"
        CI_CONTAINER       = "angkorgate-ci-${env.BUILD_NUMBER}"
        CI_CORE_TEST       = "angkorgate-core-test:ci-${env.BUILD_NUMBER}"
        CI_CONSOLE_BUILDER = "angkorgate-console-builder:ci-${env.BUILD_NUMBER}"
        CI_SDK_TEST        = "angkorgate-sdk-test:ci-${env.BUILD_NUMBER}"
        CI_IMAGE_SMOKE     = "angkorgate:ci-${env.BUILD_NUMBER}"
        CI_BUILDX          = "angkorgate-multiarch"
    }

    stages {
        stage('Prepare Metadata') {
            steps {
                script {
                    def shortSha = sh(script: 'git rev-parse --short=7 HEAD', returnStdout: true).trim()
                    def fullSha  = sh(script: 'git rev-parse HEAD', returnStdout: true).trim()
                    def rawBranch = (env.BRANCH_NAME ?: env.GIT_BRANCH ?: sh(
                        script: 'git rev-parse --abbrev-ref HEAD',
                        returnStdout: true
                    ).trim()).replaceFirst(/^origin\//, '')

                    def rawTag = (env.TAG_NAME ?: env.GIT_TAG ?: sh(
                        script: 'git describe --tags --exact-match HEAD 2>/dev/null || true',
                        returnStdout: true
                    ).trim())

                    def customTag = (params.IMAGE_TAG ?: '').trim()
                    if (customTag && !(customTag ==~ /^[A-Za-z0-9_.-]+$/)) {
                        error("Invalid IMAGE_TAG '${customTag}'. Allowed characters: [A-Za-z0-9_.-]")
                    }

                    def customNpmTag = (params.NPM_DIST_TAG ?: '').trim()
                    if (customNpmTag && !(customNpmTag ==~ /^[A-Za-z0-9_.-]+$/)) {
                        error("Invalid NPM_DIST_TAG '${customNpmTag}'. Allowed characters: [A-Za-z0-9_.-]")
                    }

                    def pkgVersion = sh(
                        script: "grep -m1 '\"version\"' angkorgate-core/package.json | sed -E 's/.*\"version\"[[:space:]]*:[[:space:]]*\"([^\"]+)\".*/\\1/'",
                        returnStdout: true
                    ).trim()

                    def tags = ["sha-${shortSha}"]
                    def isReleaseTag = false
                    def releaseType = 'full'
                    def syncVersion = pkgVersion

                    if (rawBranch == 'main') {
                        tags << 'latest'
                    }

                    def semverMatch = (rawTag =~ /^v(\d+)\.(\d+)\.(\d+)(-[A-Za-z0-9.-]+)?$/)
                    def sdkTagMatch = (rawTag =~ /^sdk-v(\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?)$/)

                    if (semverMatch.matches()) {
                        isReleaseTag = true
                        releaseType = 'full'
                        def major = semverMatch[0][1]
                        def minor = semverMatch[0][2]
                        def patch = semverMatch[0][3]
                        def pre   = semverMatch[0][4]
                        syncVersion = "${major}.${minor}.${patch}${pre ?: ''}"
                        tags << syncVersion
                        if (!pre) {
                            tags << "${major}.${minor}"
                            if (major != '0') {
                                tags << "${major}"
                            }
                            if (!tags.contains('latest')) {
                                tags << 'latest'
                            }
                        }
                    } else if (sdkTagMatch.matches()) {
                        isReleaseTag = true
                        releaseType = 'sdk'
                        syncVersion = sdkTagMatch[0][1]
                    } else if (rawTag ==~ /^v[A-Za-z0-9_.-]+$/) {
                        tags << rawTag.substring(1)
                    }
                    semverMatch = null
                    sdkTagMatch = null

                    if (customTag) {
                        tags << customTag
                    }

                    env.GIT_SHORT_SHA      = shortSha
                    env.GIT_FULL_SHA       = fullSha
                    env.GIT_REF_CLEAN      = rawTag ?: rawBranch
                    env.IS_RELEASE_TAG     = isReleaseTag ? 'true' : 'false'
                    env.IS_SDK_ONLY_TAG    = (releaseType == 'sdk') ? 'true' : 'false'
                    env.RELEASE_TYPE       = releaseType
                    env.SYNC_VERSION       = syncVersion
                    env.SYNC_TAG           = rawTag ?: (releaseType == 'sdk' ? "sdk-v${syncVersion}" : "v${syncVersion}")
                    env.EFFECTIVE_NPM_TAG  = customNpmTag ?: (syncVersion.contains('-') ? 'next' : 'latest')
                    env.IMAGE_TAGS         = tags.unique().join(' ')

                    echo "Commit: ${fullSha} (${env.GIT_REF_CLEAN})"
                    echo "Package Version: ${pkgVersion} | Release Tag: ${env.IS_RELEASE_TAG} (${env.RELEASE_TYPE})"
                    echo "Computed Docker tags: ${env.IMAGE_TAGS}"
                }
                sh '''
                    set +e
                    docker container prune -f >/dev/null 2>&1 || true
                    docker image prune -f >/dev/null 2>&1 || true
                    docker builder prune -f --keep-storage=2GB >/dev/null 2>&1 || true
                    rm -rf reports && mkdir -p reports
                '''
            }
        }

        stage('DevSecOps — Secrets, SAST & FS/IaC') {
            when {
                expression { return params.RUN_DEVSECOPS }
            }
            steps {
                sh '''
                    set -eu
                    mkdir -p reports

                    echo "=== [1/3] Gitleaks: Secret Scanning ==="
                    GITLEAKS_CID="angkorgate-gitleaks-${BUILD_NUMBER}"
                    docker rm -f "$GITLEAKS_CID" >/dev/null 2>&1 || true
                    docker create --name "$GITLEAKS_CID" --entrypoint sh zricethezav/gitleaks:latest -c '
                        mkdir -p /reports && cd /src
                        gitleaks detect --source . --no-git --config /src/.gitleaks.toml --redact \
                          --report-format sarif --report-path /reports/gitleaks.sarif --exit-code 1
                    ' >/dev/null
                    docker cp . "$GITLEAKS_CID":/src
                    GITLEAKS_RC=0
                    docker start -a "$GITLEAKS_CID" || GITLEAKS_RC=$?
                    docker cp "$GITLEAKS_CID":/reports/gitleaks.sarif reports/gitleaks.sarif 2>/dev/null || true
                    docker rm -f "$GITLEAKS_CID" >/dev/null 2>&1 || true
                    if [ "$GITLEAKS_RC" -ne 0 ]; then
                        echo "ERROR: Gitleaks detected potential hardcoded secrets. Inspect reports/gitleaks.sarif."
                        exit 1
                    fi

                    echo "=== [2/3] Semgrep: SAST Code Analysis ==="
                    SEMGREP_CID="angkorgate-semgrep-${BUILD_NUMBER}"
                    docker rm -f "$SEMGREP_CID" >/dev/null 2>&1 || true
                    STRICT_FLAG=""
                    if [ "${DEVSECOPS_STRICT:-false}" = "true" ]; then
                        STRICT_FLAG="--error"
                    fi
                    docker create --name "$SEMGREP_CID" \
                      -e SEMGREP_SEND_METRICS=off \
                      --entrypoint sh semgrep/semgrep:latest -c "
                        mkdir -p /reports && cd /src
                        semgrep scan \
                          --config p/owasp-top-ten \
                          --config p/typescript \
                          --config p/nodejs \
                          --config p/react \
                          --jobs 2 \
                          --metrics=off \
                          --exclude='*.spec.ts' \
                          --exclude='*.test.ts' \
                          --exclude='reports' \
                          --exclude-rule=dockerfile.security.missing-user-entrypoint.missing-user-entrypoint \
                          --exclude-rule=dockerfile.security.missing-user.missing-user \
                          --exclude-rule=generic.nginx.security.request-host-used.request-host-used \
                          --text --sarif-output=/reports/semgrep.sarif \
                          ${STRICT_FLAG} .
                      " >/dev/null
                    docker cp . "$SEMGREP_CID":/src
                    SEMGREP_RC=0
                    docker start -a "$SEMGREP_CID" || SEMGREP_RC=$?
                    docker cp "$SEMGREP_CID":/reports/semgrep.sarif reports/semgrep.sarif 2>/dev/null || true
                    docker rm -f "$SEMGREP_CID" >/dev/null 2>&1 || true
                    if [ "$SEMGREP_RC" -ne 0 ] && [ "${DEVSECOPS_STRICT:-false}" = "true" ]; then
                        echo "ERROR: Semgrep SAST failed in DEVSECOPS_STRICT=true mode. Inspect reports/semgrep.sarif."
                        exit 1
                    fi

                    echo "=== [3/3] Trivy: Dependencies & Dockerfile/Config ==="
                    TRIVY_FS_CID="angkorgate-trivy-fs-${BUILD_NUMBER}"
                    docker rm -f "$TRIVY_FS_CID" >/dev/null 2>&1 || true
                    TRIVY_EXIT=0
                    if [ "${DEVSECOPS_STRICT:-false}" = "true" ]; then
                        TRIVY_EXIT=1
                    fi
                    docker create --name "$TRIVY_FS_CID" \
                      -v trivy-cache:/root/.cache \
                      --entrypoint sh aquasec/trivy:latest -c "
                        mkdir -p /reports && cd /src
                        trivy fs --scanners vuln,misconfig --severity HIGH,CRITICAL --ignore-unfixed \
                          --skip-dirs node_modules --skip-dirs dist --skip-dirs reports --skip-dirs .git --ignorefile /src/.trivyignore \
                          --format sarif --output /reports/trivy-fs.sarif --exit-code 0 .
                        trivy fs --skip-db-update --scanners vuln,misconfig --severity HIGH,CRITICAL --ignore-unfixed \
                          --skip-dirs node_modules --skip-dirs dist --skip-dirs reports --skip-dirs .git --ignorefile /src/.trivyignore \
                          --format table --exit-code ${TRIVY_EXIT} .
                      " >/dev/null
                    docker cp . "$TRIVY_FS_CID":/src
                    TRIVY_RC=0
                    docker start -a "$TRIVY_FS_CID" || TRIVY_RC=$?
                    docker cp "$TRIVY_FS_CID":/reports/trivy-fs.sarif reports/trivy-fs.sarif 2>/dev/null || true
                    docker rm -f "$TRIVY_FS_CID" >/dev/null 2>&1 || true
                    if [ "$TRIVY_RC" -ne 0 ] && [ "${DEVSECOPS_STRICT:-false}" = "true" ]; then
                        echo "ERROR: Trivy FS/Config found fixable HIGH/CRITICAL issues in DEVSECOPS_STRICT=true mode."
                        exit 1
                    fi
                '''
            }
        }

        stage('Core (Lint, Jest, Build, SQLite Smoke)') {
            steps {
                sh '''
                    set -eu
                    docker build -t "$CI_CORE_TEST" -f - ./angkorgate-core <<'EOF'
FROM node:24-trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
EOF
                    docker run --rm -i \
                      -e NODE_OPTIONS="--max-old-space-size=2048" \
                      "$CI_CORE_TEST" sh <<'CORE_EOF'
set -eu
npm run lint
npm test -- --maxWorkers=2
npm run build
NODE_ENV=development \
DB_TYPE=sqlite \
DB_SQLITE_DATABASE=:memory: \
REDIS_ENABLED=false \
JWT_ACCESS_SECRET=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef \
JWT_REFRESH_SECRET=fedcba9876543210fedcba9876543210fedcba9876543210fedcba9876543210 \
MFA_ENCRYPTION_KEY=00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff \
OIDC_ISSUER=http://localhost:8080/oidc \
APP_WEB_URL=http://localhost:4000 \
CONSOLE_URL=http://localhost:4000 \
npm run smoke:sqlite
CORE_EOF
                    docker rmi -f "$CI_CORE_TEST" >/dev/null 2>&1 || true
                '''
            }
        }

        stage('Console (Build, Typecheck, Tests)') {
            steps {
                sh '''
                    set -eu
                    docker build --target console-builder -t "$CI_CONSOLE_BUILDER" .
                    docker run --rm \
                      -e NODE_OPTIONS="--max-old-space-size=2048" \
                      "$CI_CONSOLE_BUILDER" sh -c "npm run typecheck && npm test"
                '''
            }
        }

        stage('SDK Packages (Typecheck, Test, Build)') {
            when {
                expression { return params.RUN_SDK_TESTS || params.PUBLISH_TO_NPM || env.IS_RELEASE_TAG == 'true' }
            }
            steps {
                sh '''
                    set -eu
                    SDK_CTX="/tmp/angkorgate-sdk-ctx-${BUILD_NUMBER}"
                    rm -rf "$SDK_CTX"
                    mkdir -p "$SDK_CTX/scripts"
                    cp -R ./packages "$SDK_CTX/packages"
                    cp ./scripts/publish-packages.mjs "$SDK_CTX/scripts/publish-packages.mjs"
                    cat <<'IGNORE' > "$SDK_CTX/.dockerignore"
**/node_modules
**/dist
**/.DS_Store
IGNORE
                    cat <<'EOF' > "$SDK_CTX/Dockerfile"
FROM node:24-trixie-slim
WORKDIR /repo
COPY packages ./packages
COPY scripts/publish-packages.mjs ./scripts/publish-packages.mjs
RUN set -eu; \
    for dir in packages/sdk packages/react packages/next packages/express packages/nestjs; do \
        npm --prefix "$dir" ci --no-audit --no-fund; \
        npm --prefix "$dir" run typecheck; \
        npm --prefix "$dir" test; \
        npm --prefix "$dir" run build; \
    done
EOF
                    docker build -t "$CI_SDK_TEST" "$SDK_CTX"
                    rm -rf "$SDK_CTX"
                    docker run --rm "$CI_SDK_TEST" node scripts/publish-packages.mjs --dry-run
                    if [ "${PUBLISH_TO_NPM:-false}" != "true" ] && [ "${IS_RELEASE_TAG:-false}" != "true" ]; then
                        docker rmi -f "$CI_SDK_TEST" >/dev/null 2>&1 || true
                    fi
                '''
            }
        }

        stage('Build Production Container') {
            when {
                expression { return env.IS_SDK_ONLY_TAG != 'true' }
            }
            steps {
                sh '''
                    set -eu
                    docker rmi -f "$CI_CORE_TEST" "$CI_CONSOLE_BUILDER" >/dev/null 2>&1 || true
                    docker image prune -f >/dev/null 2>&1 || true
                    docker builder prune -f --keep-storage=2GB >/dev/null 2>&1 || true
                    docker build \
                      --label "org.opencontainers.image.revision=${GIT_FULL_SHA}" \
                      --label "org.opencontainers.image.source=https://github.com/whospiko/angkorgate" \
                      -t "$CI_IMAGE_SMOKE" \
                      .
                '''
            }
        }

        stage('DevSecOps — Image CVEs & SBOM (Trivy)') {
            when {
                expression { return params.RUN_DEVSECOPS && env.IS_SDK_ONLY_TAG != 'true' }
            }
            steps {
                sh '''
                    set -eu
                    mkdir -p reports
                    TRIVY_IMG_CID="angkorgate-trivy-img-${BUILD_NUMBER}"
                    docker rm -f "$TRIVY_IMG_CID" >/dev/null 2>&1 || true
                    TRIVY_EXIT=0
                    if [ "${DEVSECOPS_STRICT:-false}" = "true" ]; then
                        TRIVY_EXIT=1
                    fi
                    docker create --name "$TRIVY_IMG_CID" \
                      -v trivy-cache:/root/.cache \
                      -v /var/run/docker.sock:/var/run/docker.sock \
                      --entrypoint sh aquasec/trivy:latest -c "
                        mkdir -p /reports
                        trivy image --format cyclonedx --output /reports/sbom-angkorgate.cdx.json --exit-code 0 '${CI_IMAGE_SMOKE}'
                        trivy image --skip-db-update --severity HIGH,CRITICAL --ignore-unfixed \
                          --ignorefile /tmp/.trivyignore \
                          --format sarif --output /reports/trivy-image.sarif --exit-code 0 '${CI_IMAGE_SMOKE}'
                        trivy image --skip-db-update --severity HIGH,CRITICAL --ignore-unfixed \
                          --ignorefile /tmp/.trivyignore \
                          --format table --exit-code ${TRIVY_EXIT} '${CI_IMAGE_SMOKE}'
                      " >/dev/null
                    docker cp .trivyignore "$TRIVY_IMG_CID":/tmp/.trivyignore 2>/dev/null || true
                    TRIVY_RC=0
                    docker start -a "$TRIVY_IMG_CID" || TRIVY_RC=$?
                    docker cp "$TRIVY_IMG_CID":/reports/sbom-angkorgate.cdx.json reports/sbom-angkorgate.cdx.json 2>/dev/null || true
                    docker cp "$TRIVY_IMG_CID":/reports/trivy-image.sarif reports/trivy-image.sarif 2>/dev/null || true
                    docker rm -f "$TRIVY_IMG_CID" >/dev/null 2>&1 || true
                    if [ "$TRIVY_RC" -ne 0 ] && [ "${DEVSECOPS_STRICT:-false}" = "true" ]; then
                        echo "ERROR: Trivy Image found fixable HIGH/CRITICAL CVEs in DEVSECOPS_STRICT=true mode."
                        exit 1
                    fi
                '''
            }
        }

        stage('Smoke Test (Single Container)') {
            when {
                expression { return params.RUN_SMOKE_TEST && env.IS_SDK_ONLY_TAG != 'true' }
            }
            steps {
                sh '''
                    set -eu
                    docker network create "$CI_NET"
                    docker run -d \
                      --name "$CI_CONTAINER" \
                      --network "$CI_NET" \
                      "$CI_IMAGE_SMOKE" \
                      start-dev

                    WAIT_PASS=0
                    for i in $(seq 1 45); do
                        if docker exec "$CI_CONTAINER" curl -fsS http://127.0.0.1:8080/system/setup-status >/dev/null 2>&1; then
                            WAIT_PASS=1
                            break
                        fi
                        sleep 2
                    done

                    if [ "$WAIT_PASS" -ne 1 ]; then
                        docker logs "$CI_CONTAINER" || true
                        exit 1
                    fi

                    if ! docker exec -i "$CI_CONTAINER" sh <<'SMOKE_EOF'; then
set -eu
curl -fsS http://127.0.0.1:8080/oidc/.well-known/openid-configuration | grep -Fq '"jwks_uri"'
curl -fsS http://127.0.0.1:8080/oidc/jwks | grep -Fq '"RS256"'
curl -fsS http://127.0.0.1:8080/api-json | grep -Fq '"AngkorGate IAM API"'
curl -fsS -o /dev/null -w "%{http_code}" http://127.0.0.1:8080/login | grep -Eq '^200$'
SMOKE_EOF
                        docker logs "$CI_CONTAINER" || true
                        exit 1
                    fi
                    echo "Smoke checks passed: /system/setup-status, OIDC discovery & JWKS, Swagger /api-json, and Console /login (200)."
                '''
            }
        }

        stage('DevSecOps — Live DAST (Nuclei / OWASP ZAP)') {
            when {
                expression { return params.RUN_DEVSECOPS && params.RUN_SMOKE_TEST && params.DAST_TOOL != 'skip' && env.IS_SDK_ONLY_TAG != 'true' }
            }
            steps {
                sh '''
                    set -eu
                    mkdir -p reports
                    TARGET_URL="http://${CI_CONTAINER}:8080"

                    if [ "$DAST_TOOL" = "nuclei" ] || [ "$DAST_TOOL" = "both" ]; then
                        echo "=== DAST: Nuclei (${TARGET_URL}) ==="
                        NUCLEI_RC=0
                        docker run --rm --network "$CI_NET" \
                          -v nuclei-templates:/root/nuclei-templates \
                          projectdiscovery/nuclei:latest \
                          -u "$TARGET_URL" \
                          -tags misconfig,exposure,headers,cve \
                          -severity medium,high,critical \
                          -silent -nc -jsonl > reports/nuclei-dast.jsonl || NUCLEI_RC=$?
                        if [ -s reports/nuclei-dast.jsonl ]; then
                            echo "Nuclei findings summary:"
                            cat reports/nuclei-dast.jsonl
                            if [ "${DEVSECOPS_STRICT:-false}" = "true" ] && grep -Eq '"severity":"(high|critical)"' reports/nuclei-dast.jsonl; then
                                echo "ERROR: Nuclei found high/critical DAST findings in DEVSECOPS_STRICT=true mode."
                                exit 1
                            fi
                        else
                            echo "Nuclei DAST passed with 0 medium/high/critical findings."
                        fi
                    fi

                    if [ "$DAST_TOOL" = "zap" ] || [ "$DAST_TOOL" = "both" ]; then
                        echo "=== DAST: OWASP ZAP Baseline (${TARGET_URL}) ==="
                        ZAP_CID="angkorgate-zap-${BUILD_NUMBER}"
                        docker rm -f "$ZAP_CID" >/dev/null 2>&1 || true
                        docker create --name "$ZAP_CID" --user root --network "$CI_NET" \
                          --entrypoint sh ghcr.io/zaproxy/zaproxy:stable -c "
                            mkdir -p /zap/wrk
                            zap-baseline.py -t '${TARGET_URL}' -m 2 -J zap-baseline.json -r zap-baseline.html
                          " >/dev/null
                        ZAP_RC=0
                        docker start -a "$ZAP_CID" || ZAP_RC=$?
                        docker cp "$ZAP_CID":/zap/wrk/zap-baseline.json reports/zap-baseline.json 2>/dev/null || true
                        docker cp "$ZAP_CID":/zap/wrk/zap-baseline.html reports/zap-baseline.html 2>/dev/null || true
                        docker rm -f "$ZAP_CID" >/dev/null 2>&1 || true
                        if [ "$ZAP_RC" -ne 0 ] && [ "$ZAP_RC" -ne 2 ] && [ "${DEVSECOPS_STRICT:-false}" = "true" ]; then
                            echo "ERROR: OWASP ZAP Baseline failed (exit ${ZAP_RC}) in DEVSECOPS_STRICT=true mode."
                            exit 1
                        fi
                    fi
                '''
            }
        }

        stage('Push Image to GHCR') {
            when {
                expression { return params.PUSH_TO_GHCR && env.IS_SDK_ONLY_TAG != 'true' }
            }
            steps {
                withCredentials([usernamePassword(
                    credentialsId: 'ghcr-credentials',
                    usernameVariable: 'GHCR_USER',
                    passwordVariable: 'GHCR_TOKEN'
                )]) {
                    withEnv(["IS_MULTI_ARCH=${params.MULTI_ARCH ? 'true' : 'false'}"]) {
                        sh '''
                            set -eu
                            printf '%s' "$GHCR_TOKEN" | docker login "$REGISTRY" -u "$GHCR_USER" --password-stdin

                            if [ "$IS_MULTI_ARCH" = "true" ]; then
                                # Reclaim memory/disk from single-arch smoke/DAST stages before multi-arch push
                                docker rm -f "$CI_CONTAINER" >/dev/null 2>&1 || true
                                docker network rm "$CI_NET" >/dev/null 2>&1 || true
                                docker rmi -f "$CI_IMAGE_SMOKE" >/dev/null 2>&1 || true

                                if ! docker buildx inspect "$CI_BUILDX" >/dev/null 2>&1; then
                                    docker buildx create --name "$CI_BUILDX" --driver docker-container
                                fi
                                docker buildx use "$CI_BUILDX"
                                if ! docker buildx inspect --bootstrap | grep -Fq "linux/arm64"; then
                                    docker run --privileged --rm tonistiigi/binfmt --install arm64 >/dev/null 2>&1 || true
                                    docker buildx inspect --bootstrap
                                fi

                                TAG_ARGS=""
                                for tag in $IMAGE_TAGS; do
                                    TAG_ARGS="$TAG_ARGS -t ${APP_IMAGE}:${tag}"
                                done

                                mkdir -p reports
                                # shellcheck disable=SC2086
                                docker buildx build \
                                  --platform linux/amd64,linux/arm64 \
                                  --provenance=false \
                                  --metadata-file reports/buildx-metadata.json \
                                  --label "org.opencontainers.image.revision=${GIT_FULL_SHA}" \
                                  --label "org.opencontainers.image.source=https://github.com/whospiko/angkorgate" \
                                  --push \
                                  $TAG_ARGS \
                                  .
                            else
                                for tag in $IMAGE_TAGS; do
                                    docker tag "$CI_IMAGE_SMOKE" "${APP_IMAGE}:${tag}"
                                    docker push "${APP_IMAGE}:${tag}"
                                done
                            fi
                        '''
                    }
                }
            }
        }

        stage('DevSecOps — Cosign Sign Image') {
            when {
                expression { return params.PUSH_TO_GHCR && params.RUN_DEVSECOPS && params.SIGN_IMAGE_COSIGN && env.IS_SDK_ONLY_TAG != 'true' }
            }
            steps {
                withCredentials([
                    usernamePassword(
                        credentialsId: 'ghcr-credentials',
                        usernameVariable: 'GHCR_USER',
                        passwordVariable: 'GHCR_TOKEN'
                    ),
                    file(
                        credentialsId: 'cosign-private-key',
                        variable: 'COSIGN_KEY_FILE'
                    )
                ]) {
                    sh '''
                        set -eu
                        PRIMARY_TAG="$(printf '%s' "$IMAGE_TAGS" | awk '{print $1}')"
                        SIGN_DIGEST=""
                        if [ -f reports/buildx-metadata.json ]; then
                            SIGN_DIGEST=$(grep -oE '"containerimage[.]digest"[[:space:]]*:[[:space:]]*"sha256:[^"]+"' reports/buildx-metadata.json | head -n1 | cut -d'"' -f4 || true)
                        fi
                        if [ -n "$SIGN_DIGEST" ]; then
                            SIGN_TARGET="${APP_IMAGE}@${SIGN_DIGEST}"
                        else
                            SIGN_TARGET=$(docker inspect --format='{{index .RepoDigests 0}}' "${APP_IMAGE}:${PRIMARY_TAG}" 2>/dev/null || true)
                            if [ -z "$SIGN_TARGET" ]; then
                                SIGN_TARGET="${APP_IMAGE}:${PRIMARY_TAG}"
                            fi
                        fi

                        COSIGN_CID="angkorgate-cosign-${BUILD_NUMBER}"
                        docker rm -f "$COSIGN_CID" >/dev/null 2>&1 || true
                        docker create --name "$COSIGN_CID" \
                          -e COSIGN_YES=true \
                          -e COSIGN_PASSWORD="" \
                          -e REGISTRY="$REGISTRY" \
                          -e GHCR_USER="$GHCR_USER" \
                          -e GHCR_TOKEN="$GHCR_TOKEN" \
                          -e SIGN_TARGET="$SIGN_TARGET" \
                          --entrypoint sh ghcr.io/sigstore/cosign/cosign:v2.4.1 -c '
                            set -eu
                            cosign login "$REGISTRY" -u "$GHCR_USER" -p "$GHCR_TOKEN"
                            cosign sign --key /tmp/cosign.key "$SIGN_TARGET"
                            echo "Signed image reference: $SIGN_TARGET"
                          ' >/dev/null
                        docker cp "$COSIGN_KEY_FILE" "$COSIGN_CID":/tmp/cosign.key
                        docker start -a "$COSIGN_CID"
                        docker rm -f "$COSIGN_CID" >/dev/null 2>&1 || true
                    '''
                }
            }
        }

        stage('Sync Version to GitHub (angkorgate-site)') {
            when {
                expression { return params.SYNC_SITE_TO_GITHUB || env.IS_RELEASE_TAG == 'true' }
            }
            steps {
                withCredentials([usernamePassword(
                    credentialsId: 'ghcr-credentials',
                    usernameVariable: 'GH_USER',
                    passwordVariable: 'GH_TOKEN'
                )]) {
                    sh '''
                        set -eu
                        docker run --rm -i \
                          -e GH_USER="$GH_USER" \
                          -e GH_TOKEN="$GH_TOKEN" \
                          -e SITE_REPO="$SITE_REPO" \
                          -e SYNC_VERSION="$SYNC_VERSION" \
                          -e SYNC_TAG="$SYNC_TAG" \
                          -e RELEASE_TYPE="$RELEASE_TYPE" \
                          node:24-trixie-slim sh <<'SYNC_EOF'
set -eu
apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
cat <<'ASKPASS' > /tmp/git-askpass.sh
#!/bin/sh
case "$1" in
  *Username*) echo "$GH_USER" ;;
  *) echo "$GH_TOKEN" ;;
esac
ASKPASS
chmod 700 /tmp/git-askpass.sh
export GIT_TERMINAL_PROMPT=0
export GIT_ASKPASS=/tmp/git-askpass.sh

git clone --depth 1 --branch main "$SITE_REPO" /tmp/angkorgate-site
cd /tmp/angkorgate-site
node scripts/sync-version.mjs --version "$SYNC_VERSION" --tag "$SYNC_TAG" --release-type "$RELEASE_TYPE"
if git diff --quiet; then
    echo "angkorgate-site is already synced to ${SYNC_TAG}."
    exit 0
fi
git config user.name "${GH_USER}"
git config user.email "${GH_USER}@users.noreply.github.com"
git add -A
git commit -m "chore(version): sync AngkorGate v${SYNC_VERSION}"
git push origin main
SYNC_EOF
                    '''
                }
            }
        }

        stage('Publish SDK Packages to npm') {
            when {
                expression { return params.PUBLISH_TO_NPM || env.IS_RELEASE_TAG == 'true' }
            }
            steps {
                withCredentials([string(
                    credentialsId: 'npm-token',
                    variable: 'NPM_TOKEN'
                )]) {
                    sh '''
                        set -eu
                        docker run --rm -i \
                          -e NPM_TOKEN="$NPM_TOKEN" \
                          -e SYNC_VERSION="$SYNC_VERSION" \
                          -e EFFECTIVE_NPM_TAG="$EFFECTIVE_NPM_TAG" \
                          "$CI_SDK_TEST" sh <<'NPM_EOF'
set -eu
echo "//registry.npmjs.org/:_authToken=${NPM_TOKEN}" > /root/.npmrc
chmod 600 /root/.npmrc
npm whoami >/dev/null
node scripts/publish-packages.mjs --version "$SYNC_VERSION" --tag "$EFFECTIVE_NPM_TAG"
NPM_EOF
                    '''
                }
            }
        }
    }

    post {
        always {
            archiveArtifacts artifacts: 'reports/**', allowEmptyArchive: true, fingerprint: true
            sh '''
                set +e
                rm -rf "/tmp/angkorgate-sdk-ctx-${BUILD_NUMBER}" >/dev/null 2>&1 || true
                docker rm -f \
                  "angkorgate-gitleaks-${BUILD_NUMBER}" \
                  "angkorgate-semgrep-${BUILD_NUMBER}" \
                  "angkorgate-trivy-fs-${BUILD_NUMBER}" \
                  "angkorgate-trivy-img-${BUILD_NUMBER}" \
                  "angkorgate-zap-${BUILD_NUMBER}" \
                  "angkorgate-cosign-${BUILD_NUMBER}" \
                  "$CI_CONTAINER" >/dev/null 2>&1 || true
                docker logout "$REGISTRY" >/dev/null 2>&1 || true
                docker network rm "$CI_NET" >/dev/null 2>&1 || true
                docker buildx prune --builder "$CI_BUILDX" -f --keep-storage=3GB >/dev/null 2>&1 || true
                docker rmi -f "$CI_CORE_TEST" "$CI_CONSOLE_BUILDER" "$CI_SDK_TEST" "$CI_IMAGE_SMOKE" >/dev/null 2>&1 || true
                for tag in ${IMAGE_TAGS:-}; do
                    docker rmi "${APP_IMAGE}:${tag}" >/dev/null 2>&1 || true
                done
                docker image prune -f >/dev/null 2>&1 || true
                docker builder prune -f --keep-storage=3GB >/dev/null 2>&1 || true
            '''
        }
    }
}
