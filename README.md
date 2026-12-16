# CBeats — Zero-Knowledge Encrypted Vault Monorepo

CBeats is a zero-knowledge encrypted cloud vault and audio streaming platform designed for music producers. All cryptographic operations (key derivation, chunking, file & metadata encryption) execute strictly client-side in Rust/WASM (`zk-veil`), so the backend and storage layer only ever handle ciphertext.

---

## Architecture & Modules

```text
cbeats/
├── packages/
│   ├── crypto/       # Rust core (`zk-veil`) + WebAssembly bindings (`zk-veil-wasm`)
│   ├── platform/     # Go modular monolith API gateway (Auth proxy, Vault CRUD, R2 presigning)
│   ├── web/          # React 19 + Vite + TypeScript Zero-Knowledge Vault App + Service Worker
│   └── landing/      # Marketing & waitlist landing page (Vite + React + Tailwind)
├── scripts/          # Standalone admin/maintenance scripts (e.g., reset_db)
├── env/              # Local environment templates (.env.example)
└── .github/workflows # Multi-package CI pipeline
```

### Cryptography & Security Design

- **Key Derivation:** Argon2id (`zk-veil`) with domain separation splitting 64 bytes into `auth_hash` (32 bytes sent to auth proxy) and `crypto_key` (32 bytes kept local to unwrap the Master Key).
- **Master Key & Recovery:** Random 256-bit Master Key wrapped dual-way: via password-derived `crypto_key` and via a 24-word BIP39 mnemonic recovery phrase. Stored strictly in memory during an active session (never persisted to `localStorage`).
- **Content-Defined Chunking & Streaming:** FastCDC splits files (`streaming` profile for audio tracks, `versioning` profile for projects/kits) and derives per-chunk DEKs and opaque locators via HKDF + BLAKE3. A Service Worker (`/stream.worker.js`) performs O(log n) binary-search byte-range requests directly against Cloudflare R2 presigned URLs and decrypts via hardware-accelerated Web Crypto AES-256-GCM.
- **Hybrid Post-Quantum Sharing Primitives:** X25519 + ML-KEM-768 key encapsulation in `zk-veil`.

---

## Local Development Setup

### Prerequisites
- **Rust** (stable) + `wasm32-unknown-unknown` target + `wasm-pack`
- **Go** (1.22+)
- **Node.js** (20+ / 22+) & `npm`

### 1. Environment Configuration
Copy the example templates and fill in your credentials (never commit `.env` files):

```bash
cp env/.env.example env/.env
cp packages/web/.env.example packages/web/.env
```

### 2. Build Rust/WASM Crypto Core
```bash
cd packages/crypto
cargo test --workspace
cd crates/zk-veil-wasm
wasm-pack build --target web
```

### 3. Run Go Platform API
```bash
cd packages/platform
go vet ./...
go run ./cmd/server
```

### 4. Run Web Vault Frontend
```bash
cd packages/web
npm install
npm run dev
```

### 5. Run Landing Page
```bash
cd packages/landing
npm install
npm run dev
```

---

## Git Branching Model

- `main` — Production-ready baseline
- `develop` — Active integration branch
- `module/*` — Long-lived module integration branches (`module/crypto`, `module/platform`, `module/web`, `module/landing`)
- `feat/*` — Feature branches forked from their respective `module/*` branch:
  - `feat/crypto-sdk-zeroize` (`module/crypto`)
  - `feat/platform-chunk-gc` (`module/platform`)
  - `feat/platform-file-versioning` (`module/platform`)
  - `feat/web-mek-sharing` (`module/web`)
