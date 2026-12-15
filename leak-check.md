# QUORUM · API Key Leak Audit & Bill-Protection Lock

## 1. Frontend & Bundle Leak Audit (`src/**` & `index.html`)
- **Scan Scope**: All TypeScript/TSX modules under `src/` and `index.html`.
- **Blocked Secret Patterns**: `sk-`, `AIza`, `rk_`, `pk_live_`, `-----BEGIN`, `process.env.GEMINI_API_KEY`, and any `VITE_*` or `NEXT_PUBLIC_*` variable containing `SECRET`, `PRIVATE_KEY`, `TOKEN`, `API_KEY`, or `PASSWORD`.
- **Result**: **0 leaked secrets in frontend code or build output.**
  - Note: `firebase-applet-config.json` contains only the standard public Firebase Web client configuration (`projectId`, `authDomain`, public Web SDK `apiKey`) governed by Firestore Security Rules (`firestore.rules`).
- **100% Server-Side Proxy Routing (`server.ts`)**:
  - `Browser -> POST /api/agent-chat` & `POST /api/ground-market -> server.ts -> Gemini / OpenRouter / Anthropic / DeepSeek / OpenAI`
  - `Browser -> POST /api/kalshi/*` & `POST /api/orders -> server.ts (signs with chmod 600 .pem) -> Kalshi API v2`
  - `Browser -> POST /api/billing/* -> server.ts (attaches STRIPE_SECRET_KEY) -> Stripe API`

## 2. Hardened `.gitignore` & Server Key Vault (`chmod 600`)
- `.gitignore` explicitly blocks:
  - `.env`, `.env.*` (except `!.env.example`)
  - `*.pem`, `*.key`, `*.p12`, `*.pfx`, `*.crt`
  - `*secret*`, `*credentials*.json`
  - `user_secrets/`, `runtime_flags.json`, `app_commands.jsonl`, `live_trades.jsonl`
- HTTP middleware blocks `/.env`, `/.git`, `/backup*`, `*.pem`, `*.key`, `*.sha256`, `*.jsonl`, and `user_secrets/` at the top of the Express stack with `404 Not Found`.
- Key rotation & revocation is 1-click accessible via **Settings & Control Center → Security Audit → Rotate & Revoke Stored BYOK Keys** (`POST /api/keys/revoke`).

## 3. API Bill-Protection Lock
- **Auth & CSRF Gate**: Every mutating `/api/*` endpoint requires `X-Krypt-CSRF: 1` + allowlisted `Origin` (`ALLOWED_ORIGINS`), and private routes verify Firebase ID tokens or signed `HttpOnly` session cookies.
- **Sliding-Window Rate Limits**:
  - Auth & Key Vault routes (`/api/auth/*`, `/api/keys/*`, `/api/vault/*`): **max 10 attempts / min / IP** (`HTTP 429`).
  - Order & Control routes (`/api/orders*`, `/api/kalshi/orders*`, `/api/botctl*`, `/api/control/*`): **max 20 submissions / min / IP** (`HTTP 429`).
  - AI Chat & Grounding routes (`/api/agent-chat`, `/api/ground-market`, `/api/council/*`): **max 15 requests / min / IP** (`HTTP 429`).
- **Global Daily AI Compute Cap & Token Bounds**:
  - Server enforces a daily AI call ceiling (`MAX_DAILY_AI_CALLS`, default `400` calls/24h), prompt length limit (`<= 600` chars), and bounded `maxOutputTokens` (`<= 512`) so external LLM billing cannot spike.
- **Authoritative Server Billing Prices**:
  - Checkout amounts are resolved strictly server-side from `AUTHORITATIVE_PLAN_PRICES_CENTS` (`pro: 2900`, `quant: 9900`, `desk: 29900`, `credits_250: 900`, `credits_1000: 2900`). Client-submitted price or role overrides are rejected (`HTTP 400`).
