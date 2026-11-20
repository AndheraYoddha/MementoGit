# Memento — Google Cloud Run & Firebase Deployment Runbook

> **Service Name:** `memento-api`  
> **Region:** `asia-south1` (Mumbai)  
> **Project ID:** `memento-7d7c1`  
> **Live Web App:** `https://memento-7d7c1.web.app`  
> **Tagline:** *"Re-live your memories through a different lens"*  

---

## 1. Prerequisites & Tooling
Before deploying, ensure you have the following CLI tools authenticated:
- **Google Cloud SDK (`gcloud`):** Authenticated with permissions to Cloud Build, Artifact Registry, Secret Manager, and Cloud Run.
- **Firebase CLI (`firebase`):** Authenticated with permissions to Firebase Hosting and Cloud Firestore rules.
- **Node.js 20+ & npm:** For local builds and testing.

```bash
# Verify active Google Cloud project
gcloud config set project memento-7d7c1

# Verify active Firebase project
firebase use memento-7d7c1
```

---

## 2. Pre-Deployment Verification Checklist
Run these 3 checks locally to guarantee zero regressions before shipping:

```bash
# 1. Typecheck & Lint
npm run lint

# 2. Automated Test Suite (31/31 Pass)
npx tsx src/lib/personaLogic.test.ts

# 3. Production Frontend Build
npm run build
```

---

## 3. Container Verification & `Dockerfile` Structure
Cloud Run builds and runs Memento using the multi-stage `Dockerfile`. Ensure `server/providerGateway.ts` is explicitly copied into the production container image:

```dockerfile
# Production Stage excerpt from Dockerfile
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json* ./
RUN npm ci --omit=dev --ignore-scripts --legacy-peer-deps
COPY --from=builder /app/dist ./dist
COPY server.ts ./
COPY server/ ./server/
COPY src/lib/personaLogic.ts ./src/lib/personaLogic.ts
COPY src/types/ ./src/types/
COPY tsconfig.json ./
EXPOSE 8080
CMD ["npx", "tsx", "server.ts"]
```

---

## 4. Google Cloud Run Deployment

### Step A: Build & Push Container via Cloud Build
```bash
gcloud builds submit --tag asia-south1-docker.pkg.dev/memento-7d7c1/memento-repo/memento-api:latest
```

### Step B: Deploy to Cloud Run (asia-south1)
Deploy with **`--max-instances=2`** to protect against unexpected traffic surges, configure memory/CPU, and mount Secret Manager secrets:

```bash
gcloud run deploy memento-api \
  --image asia-south1-docker.pkg.dev/memento-7d7c1/memento-repo/memento-api:latest \
  --region asia-south1 \
  --platform managed \
  --allow-unauthenticated \
  --set-env-vars NODE_ENV=production,MAX_DEMO_MESSAGES=50 \
  --set-secrets GEMINI_API_KEY=GEMINI_API_KEY:latest \
  --max-instances 2 \
  --memory 512Mi \
  --cpu 1
```

*Notes:*
- `GEMINI_API_KEY`: Sourced securely from Google Cloud Secret Manager (`GEMINI_API_KEY:latest`). Zero plaintext API keys are baked into the container or environment variables.
- `--max-instances 2`: Caps concurrent container instances for cost safety while providing ample capacity for demo traffic.
- Health Check: Cloud Run probes `/healthz` automatically to verify container readiness.

---

## 5. Firebase Hosting & Firestore Rules Deployment

Deploy the pre-compiled frontend assets and production Firestore owner-isolation rules:

```bash
# 1. Build optimized client bundle
npm run build

# 2. Deploy hosting and firestore rules exclusively
firebase deploy --only hosting,firestore:rules --project memento-7d7c1
```

### Firebase Hosting Integration Architecture
In `firebase.json`, Firebase Hosting rewrites `/api/**` traffic directly to Cloud Run:
```json
{
  "hosting": {
    "public": "dist",
    "ignore": ["firebase.json", "**/.*", "**/node_modules/**"],
    "rewrites": [
      {
        "source": "/api/**",
        "run": {
          "serviceId": "memento-api",
          "region": "asia-south1"
        }
      },
      {
        "source": "**",
        "destination": "/index.html"
      }
    ]
  },
  "firestore": {
    "rules": "firestore.rules"
  }
}
```

---

## 6. Post-Deployment Verification Commands

Once deployed, run these health probes against production:

```bash
# 1. Health check probe
curl -s -o /dev/null -w "%{http_code}\n" https://memento-7d7c1.web.app/healthz
# Expected: 200

# 2. Server status & Gemini key readiness
curl -s https://memento-7d7c1.web.app/api/status
# Expected: {"status":"ok","hasServerApiKey":true,...}

# 3. Open Web App in Browser
# Navigate to: https://memento-7d7c1.web.app
```
