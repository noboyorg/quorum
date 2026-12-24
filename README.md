# QUORUM — Autonomous Kalshi 15m Crypto Quant Terminal

[![Live App](https://img.shields.io/badge/Live-quorums.ai.studio-10B981?style=flat-square)](https://quorums.ai.studio/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![Node.js](https://img.shields.io/badge/Node.js-Express-339933?style=flat-square&logo=node.js&logoColor=white)](https://expressjs.com/)
[![Android](https://img.shields.io/badge/Android-Kotlin%20%2B%20Compose-3DDC84?style=flat-square&logo=android&logoColor=white)](https://developer.android.com/compose)

**QUORUM** is a full-stack, multi-tenant fintech web application and native Android companion built for disciplined **15-minute Kalshi binary crypto markets** (`KXBTC15M`, `KXETH15M`, `KXSOL15M`, `KXDOGE15M`, `KXXRP15M`). It combines real-time order-book telemetry, a 6-agent consensus engine, strict post-fee risk guardrails, server-side RSA-PSS execution, and PWA/mobile packaging.

> **Live Demo:** [https://quorums.ai.studio/](https://quorums.ai.studio/) *(defaults to risk-free Paper Simulation)*

---

## Key Engineering Highlights

- **Single-Source-of-Truth Financial Math (`shared/kalshiMath.ts`):**
  - Exact Kalshi parabolic taker fee: `ceil(0.07 * count * p * (1 - p) * 100) / 100`
  - Binary settlement P&L and net post-fee edge (`>= +3.5¢` inside `25¢–68¢` band)
  - Hard Risk Guard equity floor (`$0.50`), `82¢+` early take-profit trigger, Pause, and Global Kill Switch
- **Security-First Backend (`server.ts`, `server/`):**
  - Server-side RSA-PSS signing proxy (`/api/kalshi/*`) — private `.pem` keys and tokens are **never** stored in browser storage or client bundles
  - Hardened CSP (`connect-src`, `frame-src`, `script-src`), HSTS, `X-Content-Type-Options: nosniff`, `Permissions-Policy`, rate limiting, and dotfile/backup `404` guards
  - Fail-closed Firebase Auth / Firestore security rules (`firestore.rules`) preventing client privilege or credit escalation
  - Webhook raw-body HMAC signature verification & idempotent event deduplication (`server/saasBackend.ts`)
- **Frontend & 3D Visualization (`src/`):**
  - React 19, TypeScript, Vite 6, Tailwind CSS v4, Framer Motion, Recharts, D3, and Three.js / `cannon-es`
  - Full **Dark + Light Mode** WCAG AA contrast parity across 17+ terminal views
  - Responsive mobile-first layout (`390px`–`1440px+`, `100dvh`, `env(safe-area-inset-*)`, `0px` horizontal overflow)
  - Offline-ready **PWA** (`public/manifest.json`, Workbox `NetworkOnly` for `/api/*` and live JSON feeds) + pure-TS ISO/IEC 18004 local SVG QR code generator
- **Native Android Companion (`com.quorum.terminal`):**
  - Kotlin + Jetpack Compose + Material 3 with hardware-backed **Android Keystore AES-256-GCM** credential storage
  - `allowBackup="false"`, HTTPS-only (`usesCleartextTraffic="false"`), `FLAG_SECURE` screen-capture protection, and R8/ProGuard release minification
  - Release packaging & signing docs in [`MOBILE_RELEASE.md`](./MOBILE_RELEASE.md)

---

## Architecture Overview

```text
├── src/
│   ├── components/         # Launch Hero, Dashboard, Terminal, My Book, Signals, Pricing, Download Modal
│   ├── context/            # TelemetryContext (unified ledger & live sync), SaaSContext (auth & entitlements)
│   ├── simulation/         # Paper trading engine, guardrails, 6-agent Council, SaaS billing helpers
│   ├── three/              # 3D Agent Hub (Three.js + cannon-es)
│   └── utils/              # Pure financial, QR, PWA, responsive, and security helpers + tests
├── server/
│   ├── kalshiApiV2.ts      # Kalshi Trade API v2 client & fixed-point market/order normalization
│   ├── saasBackend.ts      # Multi-tenant auth, billing webhooks, referral config, atomic persistence
│   ├── securityMiddleware.ts # CSP, CORS, rate-limiting, validation, XSS/NoSQL/SQL guards
│   └── androidProjectZip.ts # Confined PKZIP bundler excluding secrets/keystores
├── android/                # Android Gradle wrapper shell (com.quorum.terminal)
├── shared/kalshiMath.ts    # Shared parabolic fee & binary settlement math
├── firestore.rules         # Hardened Firestore security rules
└── server.ts               # Express entry point (/api/health, /api/kalshi/*, /api/billing/*)
```

---

## Local Development & Verification

```bash
# Install dependencies
npm install

# Copy env template (never commit real secrets)
cp .env.example .env.local

# Type-check, run full test suite, and build production bundle
npm run lint
npm test
npm run build

# Start production server
npm start
```

| Check | Status |
| --- | --- |
| TypeScript (`tsc --noEmit`) | Passing (`0` errors) |
| Unit & Server Tests (`npm test`) | `408/408` passing |
| Kalshi API v2 & Proxy Tests | `17/17` passing |
| Production Build (`vite build`) | Clean (`1,060` modules) |

---

## Disclaimer

QUORUM is an informational trading terminal and paper-simulation platform. Prediction-market trading involves risk of loss. Nothing in this repository constitutes financial or investment advice.
