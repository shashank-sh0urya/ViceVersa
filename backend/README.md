# VICEVERSE Production Backend

Modular NestJS + TypeScript + PostgreSQL + Redis + Socket.IO backend for the VICEVERSE open-world multiplayer social and dating game.

## Core Modules

- **AuthModule (`/api/v1/auth`)**: `scrypt` per-user salted password hashing, Firebase OIDC exchange, mandatory `18+` age gate, JWT access tokens + rotating SHA-256 hashed refresh tokens with reuse detection.
- **UsersModule (`/api/v1/users`)**: Public profile retrieval (zero PII, Redis cached), privacy controls (`privacyAllowInvites`, `privacyShowOnline`), outfit ownership verification, and mobile quality preset persistence.
- **EconomyModule (`/api/v1/economy`)**: Redis-cached catalog, ACID `FOR UPDATE` ViceCoin purchases, `Idempotency-Key` ledger deduplication, deadlock-safe sorted-UUID gift transfers, and RBAC-gated admin grants.
- **SocialModule (`/api/v1/social`)**: Privacy-aware nearby player discovery, consent-gated friend/chat/date/relationship-upgrade invites, mutual relationship stages (`friends -> getting_closer -> dating -> virtual_couple`), virtual couple activities & memories, bidirectional blocks, and safety reporting with automated threshold escalation.
- **ChatModule (`/api/v1/chat` & `/ws/v1/social`)**: Unlocked-only private conversations, deterministic + Gemini moderation hooks, contextual Gemini conversation icebreakers, Redis per-user burst rate limiting, and Redis-backed Socket.IO presence & typing events.
- **VehiclesModule (`/api/v1/vehicles`)**: Owned garage listing, equip validation, and paint/rim/underglow/plate customization.
- **PropertiesModule (`/api/v1/properties`)**: Apartment ownership, partner access controls, interior theme settings, and room-bounded furniture placement.
- **WorldModule (`/api/v1/world`)**: 8 Vice City Bay districts, Redis shard orchestration, HMAC-SHA256 Photon Fusion 2 join tickets, district migration, and S2S dedicated server interaction validation (`X-Fusion-Server-Secret`).

## Quick Start (Docker)

```bash
cd backend
cp .env.example .env
docker compose up --build
```

Services started:
- PostgreSQL 16 (`localhost:5432`)
- Redis 7 (`localhost:6379`)
- NestJS API (`http://localhost:4000`)
- OpenAPI / Swagger UI (`http://localhost:4000/api/docs`)

## Local Development (Without Containerized API)

```bash
cd backend
npm install
npm run migrate
npm run start:dev
```

## Verification & Tests

```bash
cd backend
npm run lint       # TypeScript strict check
npm run build      # Nest production build -> dist/
npm test           # Unit test suites
npm run test:e2e   # HTTP integration & guard pipeline tests
```
