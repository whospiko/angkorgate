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
            defaultValue: false,
            description: 'Build and push multi-arch (linux/amd64,linux/arm64) via docker buildx'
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
        CI_BUILDX          = "angkorgate-builder-${env.BUILD_NUMBER}"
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
                '''
            }
        }

        stage('Test & Build (Docker)') {
            parallel {
                stage('Core (Lint, Jest, Build, SQLite Smoke)') {
                    steps {
                        sh '''
                            set -eu
                            docker build -t "$CI_CORE_TEST" -f - ./angkorgate-core <<'EOF'
FROM node:24-trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
EOF
                            docker run --rm -i "$CI_CORE_TEST" sh <<'CORE_EOF'
set -eu
npm run lint
npm test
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
                            docker run --rm "$CI_CONSOLE_BUILDER" sh -c "npm run typecheck && npm test"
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

                    if ! docker exec "$CI_CONTAINER" sh -c '
                        set -eu
                        curl -fsS http://127.0.0.1:8080/oidc/.well-known/openid-configuration | grep -q "\"jwks_uri\""
                        curl -fsS http://127.0.0.1:8080/oidc/jwks | grep -q "\"RS256\""
                        curl -fsS http://127.0.0.1:8080/api-json | grep -q "\"AngkorGate IAM API\""
                        curl -fsS -o /dev/null -w "%{http_code}" http://127.0.0.1:8080/login | grep -q "^200$"
                    '; then
                        docker logs "$CI_CONTAINER" || true
                        exit 1
                    fi
                    echo "Smoke checks passed: /system/setup-status, OIDC discovery & JWKS, Swagger /api-json, and Console /login (200)."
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
                                docker buildx create --name "$CI_BUILDX" --driver docker-container --use
                                docker buildx inspect --bootstrap

                                TAG_ARGS=""
                                for tag in $IMAGE_TAGS; do
                                    TAG_ARGS="$TAG_ARGS -t ${APP_IMAGE}:${tag}"
                                done

                                # shellcheck disable=SC2086
                                docker buildx build \
                                  --platform linux/amd64,linux/arm64 \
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
            sh '''
                set +e
                rm -rf "/tmp/angkorgate-sdk-ctx-${BUILD_NUMBER}" >/dev/null 2>&1 || true
                docker logout "$REGISTRY" >/dev/null 2>&1 || true
                docker rm -f "$CI_CONTAINER" >/dev/null 2>&1 || true
                docker network rm "$CI_NET" >/dev/null 2>&1 || true
                docker buildx rm "$CI_BUILDX" >/dev/null 2>&1 || true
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
