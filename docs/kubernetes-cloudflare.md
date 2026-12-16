# Deploying AngkorGate IAM on Kubernetes (K3s / K8s) + Cloudflare

This guide provides complete, tested deployment topologies for **AngkorGate IAM** on Kubernetes (bare-metal VPS **K3s + Traefik** or standard **Ingress-NGINX**) behind **Cloudflare**, covering:

1. **UAT / Staging (`SQLite` + `/data` PVC)** — fast, lightweight, single-PVC deployment with zero external database dependency.
2. **Production (`PostgreSQL 16` + `Redis 7`)**:
   - **Option A (Zero-Env `/setup` + `/data` PVC, `replicas: 1`)** — configure DB/Redis visually in `/setup` with zero `DB_*` secrets in YAML.
   - **Option B (Multi-Replica HA, `replicas >= 2`)** — stateless horizontal scaling with shared `OIDC_PRIVATE_KEY` and a pre-deploy migration `Job`.

---

## Architecture & Environment Matrix

| Mode | Environment | Database & Cache | Replicas | Storage | YAML DB Env Required? |
| :--- | :--- | :--- | :---: | :--- | :---: |
| **UAT (`/setup` SQLite)** | UAT / QA | SQLite (`/data/angkorgate.sqlite`) + In-Memory | `1` (`Recreate`) | `local-path` RWO PVC (`/data`) | No (`DB_TYPE=sqlite` optional) |
| **UAT (`start-dev` Seeded)** | QA Sandbox | SQLite + seeded 8 RBAC accounts | `1` (`Recreate`) | `local-path` RWO PVC (`/data`) | `DB_TYPE=sqlite` auto-set |
| **Prod Zero-Env (`/setup`)** | Single-Node VPS K3s | PostgreSQL 16 + Redis 7 | `1` (`Recreate`) | `/data` PVC + `pgdata` PVC | No (configured in `/setup`) |
| **Prod Multi-Replica HA** | HA Cluster | PostgreSQL 16 + Redis 7 | `2+` (`RollingUpdate`) | `pgdata` PVC only | Yes (`DB_*`, `AG_SKIP_MIGRATIONS=true`, `OIDC_PRIVATE_KEY`) |

---

## 1. Cloudflare & Proxy Prerequisites (Required for Both UAT & Prod)

1. **Cloudflare SSL/TLS Encryption Mode**:
   - Go to **Cloudflare Dashboard → SSL/TLS → Overview** and set mode to **Full (Strict)**.
   - Never use **Flexible** (it sends plain HTTP `:80` to the origin while Traefik/Ingress redirects HTTP → HTTPS, causing `ERR_TOO_MANY_REDIRECTS`).
2. **`TRUST_PROXY` Hop Count**:
   - **Cloudflare Proxy ON (Orange Cloud)**: `TRUST_PROXY="3"` (Cloudflare → K3s Traefik / Ingress → internal container Nginx → Core `:8081`).
   - **Cloudflare DNS-Only (Grey Cloud)**: `TRUST_PROXY="2"` (Traefik / Ingress → internal container Nginx → Core `:8081`).
3. **`COOKIE_SECURE="true"` & HTTPS Origin URLs**:
   - Set both `AG_PUBLIC_URL=https://auth.yourdomain.com` and `OIDC_ISSUER=https://auth.yourdomain.com/oidc` (use `https://uat-auth.yourdomain.com` for UAT).
4. **K3s Traefik `forwardedHeaders` (`HelmChartConfig`)**:
   Traefik drops `X-Forwarded-Proto` from upstream proxies unless Cloudflare + RFC1918 CIDRs are trusted. Apply `/var/lib/rancher/k3s/server/manifests/traefik-config.yaml`:

```yaml
apiVersion: helm.cattle.io/v1
kind: HelmChartConfig
metadata:
  name: traefik
  namespace: kube-system
spec:
  valuesContent: |-
    ports:
      web:
        forwardedHeaders:
          trustedIPs:
            - "10.0.0.0/8"
            - "172.16.0.0/12"
            - "192.168.0.0/16"
            - "173.245.48.0/20"
            - "103.21.244.0/22"
            - "103.22.200.0/22"
            - "103.31.4.0/22"
            - "141.101.64.0/18"
            - "108.162.192.0/18"
            - "190.93.240.0/20"
            - "188.114.96.0/20"
            - "197.234.240.0/22"
            - "198.41.128.0/17"
            - "162.158.0.0/15"
            - "104.16.0.0/13"
            - "104.24.0.0/14"
            - "172.64.0.0/13"
            - "131.0.72.0/22"
            - "2400:cb00::/32"
            - "2606:4700::/32"
            - "2803:f800::/32"
            - "2405:b500::/32"
            - "2405:8100::/32"
            - "2a06:98c0::/29"
            - "2c0f:f248::/32"
      websecure:
        forwardedHeaders:
          trustedIPs:
            - "10.0.0.0/8"
            - "172.16.0.0/12"
            - "192.168.0.0/16"
            - "173.245.48.0/20"
            - "103.21.244.0/22"
            - "103.22.200.0/22"
            - "103.31.4.0/22"
            - "141.101.64.0/18"
            - "108.162.192.0/18"
            - "190.93.240.0/20"
            - "188.114.96.0/20"
            - "197.234.240.0/22"
            - "198.41.128.0/17"
            - "162.158.0.0/15"
            - "104.16.0.0/13"
            - "104.24.0.0/14"
            - "172.64.0.0/13"
            - "131.0.72.0/22"
            - "2400:cb00::/32"
            - "2606:4700::/32"
            - "2803:f800::/32"
            - "2405:b500::/32"
            - "2405:8100::/32"
            - "2a06:98c0::/29"
            - "2c0f:f248::/32"
    additionalArguments:
      - "--serversTransport.forwardingTimeouts.responseHeaderTimeout=90s"
```

---

## 2. TLS Setup with `cert-manager` DNS-01 (Recommended)

A cluster-wide `ClusterIssuer` works for **both** `uat-auth.yourdomain.com` and `auth.yourdomain.com` namespaces automatically.

> [!CAUTION]
> **Never commit live Cloudflare API tokens to Git.** Create the secret imperatively using `kubectl create secret` so the token never touches a tracked YAML file.

```bash
# 1. Install cert-manager
kubectl apply -f https://github.com/cert-manager/cert-manager/releases/latest/download/cert-manager.yaml
kubectl -n cert-manager rollout status deployment/cert-manager-webhook

# 2. Create a scoped Cloudflare API Token (Edit zone DNS -> Specific zone: yourdomain.com)
kubectl -n cert-manager create secret generic cloudflare-api-token \
  --from-literal=api-token='<YOUR_CLOUDFLARE_DNS_EDIT_TOKEN>'

# 3. Verify no trailing whitespace or newline in stored token
kubectl get secret cloudflare-api-token -n cert-manager \
  -o jsonpath='{.data.api-token}' | base64 -d | cat -A; echo
```

Apply `clusterissuer-letsencrypt.yaml` (contains **zero** secrets):

```yaml
apiVersion: cert-manager.io/v1
kind: ClusterIssuer
metadata:
  name: letsencrypt-prod
spec:
  acme:
    email: ops@yourdomain.com
    server: https://acme-v02.api.letsencrypt.org/directory
    privateKeySecretRef:
      name: letsencrypt-prod-account-key
    solvers:
      - dns01:
          cloudflare:
            apiTokenSecretRef:
              name: cloudflare-api-token
              key: api-token
```

*(Alternative: generate a 15-year Cloudflare Origin Certificate and run `kubectl -n <namespace> create secret tls angkorgate-tls --cert=origin.pem --key=origin.key`.)*

---

## 3. UAT Deployment with SQLite (`angkorgate-uat`)

Ideal for QA/UAT verification without provisioning PostgreSQL or Redis. Uses a single `ReadWriteOnce` (`local-path`) PVC at `/data` and `strategy: Recreate`.

Choose either:
- **`args: ["start"]` (Production-Parity UAT)**: Boots `/setup`, choose **SQLite** (`/data/angkorgate.sqlite`) + **In-Memory Cache**, test real admin onboarding, and `/setup` permanently locks with `403`.
- **`args: ["start-dev"]` (Pre-Seeded QA UAT)**: Automatically seeds SQLite (`/data/angkorgate.sqlite`) with all 8 RBAC roles (`admin@angkorgate.local`, `developer@angkorgate.local`, `customer@angkorgate.local`, etc.) — always override `AG_BOOTSTRAP_ADMIN_PASSWORD` when exposed on HTTPS!

```yaml
# angkorgate-uat-sqlite.yaml
apiVersion: v1
kind: Namespace
metadata:
  name: angkorgate-uat
---
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: angkorgate-uat-data
  namespace: angkorgate-uat
spec:
  accessModes: ["ReadWriteOnce"]
  storageClassName: local-path
  resources:
    requests:
      storage: 2Gi
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: angkorgate
  namespace: angkorgate-uat
spec:
  replicas: 1
  strategy:
    type: Recreate
  selector:
    matchLabels:
      app: angkorgate
  template:
    metadata:
      labels:
        app: angkorgate
    spec:
      containers:
        - name: angkorgate
          image: ghcr.io/whospiko/angkorgate:latest
          imagePullPolicy: Always
          # Use ["start"] for production-like /setup UAT, or ["start-dev"] for pre-seeded 8 QA accounts
          args: ["start"]
          ports:
            - containerPort: 8080
              name: http
          env:
            - name: AG_PUBLIC_URL
              value: https://uat-auth.yourdomain.com
            - name: OIDC_ISSUER
              value: https://uat-auth.yourdomain.com/oidc
            - name: TRUST_PROXY
              value: "3"
            - name: COOKIE_SECURE
              value: "true"
            # Optional for start-dev QA mode only (store in Secret in shared clusters):
            # - name: AG_BOOTSTRAP_ADMIN_PASSWORD
            #   value: "ChangeMeStrongUatPassword!"
          volumeMounts:
            - name: data
              mountPath: /data
          readinessProbe:
            httpGet:
              path: /system/setup-status
              port: 8080
            initialDelaySeconds: 15
            periodSeconds: 10
          livenessProbe:
            httpGet:
              path: /system/setup-status
              port: 8080
            initialDelaySeconds: 30
            periodSeconds: 20
      volumes:
        - name: data
          persistentVolumeClaim:
            claimName: angkorgate-uat-data
---
apiVersion: v1
kind: Service
metadata:
  name: angkorgate
  namespace: angkorgate-uat
spec:
  selector:
    app: angkorgate
  ports:
    - name: http
      port: 8080
      targetPort: 8080
---
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: angkorgate
  namespace: angkorgate-uat
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt-prod
    # If using Ingress-NGINX instead of K3s Traefik, uncomment:
    # nginx.ingress.kubernetes.io/proxy-buffer-size: "16k"
spec:
  ingressClassName: traefik
  tls:
    - hosts:
        - uat-auth.yourdomain.com
      secretName: angkorgate-uat-tls
  rules:
    - host: uat-auth.yourdomain.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: angkorgate
                port:
                  number: 8080
```

Apply and verify UAT:

```bash
kubectl apply -f angkorgate-uat-sqlite.yaml
kubectl -n angkorgate-uat rollout status deployment/angkorgate
# Open https://uat-auth.yourdomain.com/setup -> select SQLite (/data/angkorgate.sqlite) & In-Memory Cache
```

> **Snapshot or Reset UAT cleanly**: Run `kubectl -n angkorgate-uat cp <pod>:/data/angkorgate.sqlite ./uat-backup.sqlite` to snapshot UAT state, or delete `pvc/angkorgate-uat-data` and restart the pod for a clean UAT cycle.

---

## 4. Production Deployment with PostgreSQL 16 + Redis 7 (`angkorgate`)

### Option A: Zero-Env `/setup` Mode (`replicas: 1` + `/data` PVC — Easiest on K3s VPS)

Mount `/data` on a `local-path` PVC (`strategy: Recreate`). You **do not** pass `DB_*`, `REDIS_*`, `JWT_*`, `MFA_ENCRYPTION_KEY`, `OIDC_PRIVATE_KEY`, or a migration `Job` in AngkorGate's Deployment YAML — `postgres-secret` is used solely by PostgreSQL:

```yaml
# postgres-redis-prod.yaml
apiVersion: v1
kind: Namespace
metadata:
  name: angkorgate
---
apiVersion: v1
kind: Secret
metadata:
  name: postgres-secret
  namespace: angkorgate
type: Opaque
stringData:
  POSTGRES_USER: angkorgate
  POSTGRES_DB: angkorgate
  POSTGRES_PASSWORD: replace-with-strong-postgres-password
---
apiVersion: v1
kind: Service
metadata:
  name: postgres
  namespace: angkorgate
spec:
  selector:
    app: postgres
  ports:
    - port: 5432
      targetPort: 5432
---
apiVersion: apps/v1
kind: StatefulSet
metadata:
  name: postgres
  namespace: angkorgate
spec:
  serviceName: postgres
  replicas: 1
  selector:
    matchLabels:
      app: postgres
  template:
    metadata:
      labels:
        app: postgres
    spec:
      containers:
        - name: postgres
          image: postgres:16-alpine
          ports:
            - containerPort: 5432
          envFrom:
            - secretRef:
                name: postgres-secret
          volumeMounts:
            - name: pgdata
              mountPath: /var/lib/postgresql/data
  volumeClaimTemplates:
    - metadata:
        name: pgdata
      spec:
        accessModes: ["ReadWriteOnce"]
        storageClassName: local-path
        resources:
          requests:
            storage: 10Gi
---
apiVersion: v1
kind: Service
metadata:
  name: redis
  namespace: angkorgate
spec:
  selector:
    app: redis
  ports:
    - port: 6379
      targetPort: 6379
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: redis
  namespace: angkorgate
spec:
  replicas: 1
  selector:
    matchLabels:
      app: redis
  template:
    metadata:
      labels:
        app: redis
    spec:
      containers:
        - name: redis
          image: redis:7-alpine
          ports:
            - containerPort: 6379
```

Deploy `angkorgate` with `/data` PVC (zero DB env vars) and Traefik Ingress:

```yaml
# angkorgate-prod-setup.yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: angkorgate-data
  namespace: angkorgate
spec:
  accessModes: ["ReadWriteOnce"]
  storageClassName: local-path
  resources:
    requests:
      storage: 5Gi
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: angkorgate
  namespace: angkorgate
spec:
  replicas: 1
  strategy:
    type: Recreate
  selector:
    matchLabels:
      app: angkorgate
  template:
    metadata:
      labels:
        app: angkorgate
    spec:
      containers:
        - name: angkorgate
          image: ghcr.io/whospiko/angkorgate:latest
          imagePullPolicy: Always
          args: ["start"]
          ports:
            - containerPort: 8080
              name: http
          env:
            - name: AG_PUBLIC_URL
              value: https://auth.yourdomain.com
            - name: OIDC_ISSUER
              value: https://auth.yourdomain.com/oidc
            - name: TRUST_PROXY
              value: "3"
            - name: COOKIE_SECURE
              value: "true"
          volumeMounts:
            - name: data
              mountPath: /data
          readinessProbe:
            httpGet:
              path: /system/setup-status
              port: 8080
            initialDelaySeconds: 15
            periodSeconds: 10
          livenessProbe:
            httpGet:
              path: /system/setup-status
              port: 8080
            initialDelaySeconds: 30
            periodSeconds: 20
      volumes:
        - name: data
          persistentVolumeClaim:
            claimName: angkorgate-data
---
apiVersion: v1
kind: Service
metadata:
  name: angkorgate
  namespace: angkorgate
spec:
  selector:
    app: angkorgate
  ports:
    - name: http
      port: 8080
      targetPort: 8080
---
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: angkorgate
  namespace: angkorgate
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt-prod
spec:
  ingressClassName: traefik
  tls:
    - hosts:
        - auth.yourdomain.com
      secretName: angkorgate-tls
  rules:
    - host: auth.yourdomain.com
      http:
        paths:
          - path: /
            pathType: Prefix
            backend:
              service:
                name: angkorgate
                port:
                  number: 8080
```

Then open `https://auth.yourdomain.com/setup`, enter PostgreSQL (`postgres.angkorgate.svc.cluster.local`, port `5432`) and Redis (`redis.angkorgate.svc.cluster.local`, port `6379`), click **Test Connection**, create your Root Admin, and save.

### Linking a Kubernetes Secret from `/setup` & Settings (Optional)

In **0. Kubernetes Secret Link** on `/setup` (and **Settings → Environment → System** after setup), you can link a Kubernetes `Secret` (e.g. `angkorgate-uat-secrets`) so database passwords, Redis passwords, JWT/MFA keys, and SMTP/Telegram credentials resolve straight from Kubernetes instead of being stored inside `config.json`:

- **Kubernetes API (`k8s_api`)**: Fetch directly via Pod ServiceAccount (`Role` granting `get` on `secrets` with `resourceNames: ["angkorgate-uat-secrets"]`):

```yaml
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: angkorgate-uat-secrets-reader
  namespace: angkorgate-uat
rules:
  - apiGroups: [""]
    resources: ["secrets"]
    resourceNames: ["angkorgate-uat-secrets"]
    verbs: ["get"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: angkorgate-uat-secrets-reader-binding
  namespace: angkorgate-uat
subjects:
  - kind: ServiceAccount
    name: default
    namespace: angkorgate-uat
roleRef:
  kind: Role
  name: angkorgate-uat-secrets-reader
  apiGroup: rbac.authorization.k8s.io
```

- **Mounted Volume (`mounted_dir`)**: Read from `/etc/secrets` (`volumeMounts[].readOnly: true`) with zero RBAC required.
- **Pod `envFrom` (`pod_env`)**: Inspect keys already injected via `envFrom: [{ secretRef: { name: angkorgate-uat-secrets } }]` and click **Sync Now** after rotating secrets with `kubectl`.

### Option B: Multi-Replica Stateless HA (`replicas: 2+`)

When scaling to `2+` pods without shared `RWX` storage:
1. Supply `DB_TYPE=postgres`, `DB_HOST`, `DB_USERNAME`, `DB_PASSWORD`, `DB_NAME`, `REDIS_ENABLED=true`, `REDIS_HOST`, `JWT_*`, `MFA_ENCRYPTION_KEY`, and a shared PKCS#8 `OIDC_PRIVATE_KEY` Secret across all pods.
2. Run a one-off migration `Job` (`typeorm migration:run -d dist/database/data-source.js`) before rolling out `Deployment` pods with `AG_SKIP_MIGRATIONS="true"`.

---

## 5. Verification & Troubleshooting Behind Cloudflare

### Quick End-to-End Verification Checklist
```bash
# 1. Check TLS issuance (READY must be True)
kubectl get certificate,certificaterequest,order,challenge -n angkorgate

# 2. Check Origin TLS directly against K3s node (bypass Cloudflare edge)
curl -vkI --resolve auth.yourdomain.com:443:<NODE_IP> https://auth.yourdomain.com/system/setup-status

# 3. Verify public Cloudflare endpoint + HTTPS OIDC discovery endpoints
curl -I https://auth.yourdomain.com/login
curl -fsS https://auth.yourdomain.com/oidc/.well-known/openid-configuration | grep -E '"issuer"|"authorization_endpoint"|"jwks_uri"'
```

Ensure every URL inside `.well-known/openid-configuration` uses `https://` (not `http://`).

### Common Issues & Fixes

| Symptom | Cause | Fix |
| :--- | :--- | :--- |
| **Cloudflare Error 526** (`CN=TRAEFIK DEFAULT CERT`) | `cloudflare-api-token` in `cert-manager` had placeholder text, whitespace, or lacked `Zone:DNS:Edit`, leaving `angkorgate-tls` unissued (`READY: False`) | Recreate secret via `kubectl create secret generic`, delete failed `CertificateRequest` (`kubectl delete certificaterequest angkorgate-tls-1 -n angkorgate`), and re-verify `kubectl get certificate -A` |
| **ERR_TOO_MANY_REDIRECTS** | Cloudflare SSL/TLS is set to **Flexible** while Traefik redirects `:80` → `:443` | Set Cloudflare **SSL/TLS → Overview** to **Full (Strict)** |
| **OIDC discovery shows `http://` behind HTTPS** | Traefik `HelmChartConfig` is missing `forwardedHeaders.trustedIPs` for Cloudflare/RFC1918 CIDRs | Apply `traefik-config.yaml` (`HelmChartConfig`), wait for Traefik rollout, and confirm `AG_PUBLIC_URL` & `OIDC_ISSUER` start with `https://` |
| **Client IP shows Traefik/Cloudflare IP or wrong cookie Secure** | Mismatched `TRUST_PROXY` hop count | Set `TRUST_PROXY="3"` behind Cloudflare Orange Cloud + Traefik/Ingress, and `COOKIE_SECURE="true"` |
