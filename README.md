# 🇮🇳 Bharat Yatri Card — Backend Platform API

> **Universal NCMC-Based Smart Tourism & Transport Infrastructure**
> *Smart India Hackathon (Travel & Tourism Theme)*

Bharat Yatri Backend is a enterprise-grade, privacy-first Node.js + TypeScript + Express + PostgreSQL microservice powering the **Bharat Yatri Card** platform. It integrates:
- 💳 **Transit Fare Wallet & NCMC Smart Card**: Automatic fare deduction for Metros, State Buses, Indian Railways, Toll Plazas, and City Parking.
- 🏛️ **Smart Tourism Ticketing**: Single-tap ticketing for ASI Heritage Monuments across India.
- 💳 **Travel Credit & EMI Layer**: Instant travel loans split into 30-day EMI schedules with wallet disbursement.
- 🛡️ **Privacy-First Digital Safety Module**: Emergency SOS alerts, opt-in family geo-fence tracking, and authority access control.
- 🔐 **Tamper-Evident Hash-Chained Audit Ledger**: Cryptographic SHA-256 chained logs ensuring transparent auditability whenever user PII or travel data is accessed.

---

## 🛠️ Tech Stack

- **Runtime**: Node.js 20 LTS + TypeScript 5.3
- **Framework**: Express.js with Helmet & Rate Limiting
- **Database & ORM**: PostgreSQL 16 + Prisma ORM 5
- **Caching & Rate Limiting**: Redis 7 (with in-memory fallback adapter)
- **Real-Time Communication**: Socket.io for SOS emergency alerts & geo-fencing
- **Authentication**: JWT (Access Token + Refresh Token) & Role-Based Access Control (`user`, `authority`, `admin`)
- **Validation**: Zod Request Schema Validation
- **Logging**: Winston Structured JSON Logging
- **Containerization**: Docker & Docker Compose

---

## 📂 Project Architecture

```
bharat-yatri-backend/
├── prisma/
│   ├── schema.prisma          # PostgreSQL Prisma DDL Schema (16 Models)
│   └── seed.ts                # Database Seeding (Users, Cards, Wallets, Monuments, GeoZones, EMI, Audit Logs)
├── src/
│   ├── config/                # Database (Prisma), Winston Logger, Redis & Env Config
│   ├── middleware/            # JWT Auth, Role Authorization, Zod Validation, Rate Limiter, Error Handler
│   ├── modules/
│   │   ├── auth/              # Registration, Login, Token Refresh
│   │   ├── users/             # User Profile & Aadhaar e-KYC Verification
│   │   ├── cards/             # NCMC Yatri Card Issuance & Card Blocking
│   │   ├── wallet/            # Digital Wallet Balance, Topups & Transaction History
│   │   ├── travel/            # Tap-In/Tap-Out, Multi-Modal Fare Calculation & Travel Ledger
│   │   ├── passes/            # Unlimited City Passes (1-Day, 3-Day, Circuit)
│   │   ├── credit/            # Travel Credit Application, EMI Schedules & Installment Payments
│   │   ├── tourism/           # Heritage Monument Discovery & Digital Ticketing
│   │   ├── safety/            # Emergency SOS Alert Trigger, Geo-Zones & Opt-in Family Groups
│   │   ├── audit/             # User Transparency Access Ledger
│   │   └── admin/             # Authority Access Grants & Anonymized Transport/Tourism Dashboards
│   ├── services/              # Fare Calculator Service
│   ├── utils/                 # SHA-256 Hash-Chained Audit Ledger (hashChain.ts)
│   ├── sockets/               # Socket.io SOS Alert Broadcasting
│   ├── app.ts                 # Express Application Setup
│   └── server.ts              # HTTP & Socket.io Server Entrypoint
├── docker-compose.yml         # Container Orchestration (PostgreSQL, Redis, API)
├── Dockerfile                 # Multi-stage Alpine Docker Container
├── Postman_Collection.json    # Complete API Collection with Environment Variables
├── .env.example               # Environment Configuration Blueprint
└── package.json
```

---

## 🔐 Hash-Chained Audit Ledger (`hashChain.ts`)

Every access to private travel history or sensitive PII creates an immutable, append-only row in the `AuditLog` table. Each row's cryptographic hash is calculated as:

$$\text{hash} = \text{SHA256}(\text{prevHash} + \text{actorId} + \text{action} + \text{resourceId} + \text{timestamp})$$

- **Tamper-Evident**: Modifying any historical log breaks the cryptographic chain of all subsequent rows.
- **Blockchain-Upgradeable**: Can be anchored directly onto a public/permissioned blockchain (such as Hyperledger Fabric or Polygon) without altering application architecture.
- **User Transparency**: Users can view all access records regarding their data via `GET /audit/access-log/:userId`.

---

## ⚡ Quick Start & Installation

### 1. Prerequisites
- Node.js 20+ installed
- PostgreSQL 16 server (or Docker)
- Redis server (optional, falling back to memory)

### 2. Install Dependencies
```bash
cd bharat-yatri-backend
npm install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env`:
```bash
cp .env.example .env
```

### 4. Database Setup & Prisma Migration
```bash
# Generate Prisma Client
npx prisma generate

# Push DB Schema to PostgreSQL
npx prisma db push

# Seed Database with Demo Data
npm run seed
```

### 5. Run Development Server
```bash
npm run dev
```
API will start at `http://localhost:4000`. Health check endpoint: `http://localhost:4000/health`.

---

## 🐳 Docker Compose Deployment

Launch PostgreSQL 16, Redis 7, and the API container in one command:
```bash
docker-compose up --build -d
```

---

## 🗺️ Key API Routes

### 🔑 Auth & Identity
- `POST /auth/register` — Register user / authority / admin.
- `POST /auth/login` — Login with mobile / password / demo OTP.
- `POST /auth/refresh` — Refresh JWT access token.

### 👤 Users & e-KYC
- `GET /users/me` — Fetch user profile, linked card & wallet.
- `POST /users/kyc` — Submit 12-digit Aadhaar (hashed via SHA-256, raw number never stored).

### 💳 NCMC Yatri Cards
- `POST /cards/issue` — Issue 16-digit NCMC Yatri Card.
- `GET /cards/:id` — Get card details.
- `PATCH /cards/:id/block` — Block lost/stolen card.

### 👛 Wallet & Fare Payment
- `GET /wallet` — View wallet balance & recent transactions.
- `POST /wallet/topup` — Credit funds into wallet via UPI/Gateway.
- `GET /wallet/transactions` — View full transaction history.

### 🚆 Travel & Tap-In/Tap-Out Engine
- `POST /travel/tap-in` — Record transit entry, validate balance / pass.
- `POST /travel/tap-out` — Auto-calculate fare based on mode & route, debit wallet (or apply pass), record journey exit.
- `GET /travel/history` — Travel ledger history.

### 🎫 Unlimited Travel Passes
- `POST /passes/purchase` — Purchase 1-day, 3-day, or circuit travel pass.
- `GET /passes/active` — List currently active passes.

### 💳 Travel Credit & EMI
- `POST /credit/apply` — Apply for travel credit loan & disburse funds to wallet.
- `GET /credit/emi-schedule` — View 30-day EMI installment schedule.
- `POST /credit/emi/:id/pay` — Pay pending EMI installment from wallet.

### 🏛️ Smart Tourism
- `GET /tourism/monuments` — Browse ASI Heritage Monuments.
- `POST /tourism/monuments/:id/book` — Book instant digital entry pass.

### 🛡️ Safety & SOS
- `POST /safety/sos/trigger` — Trigger emergency alert, broadcast via Socket.io to `authorities` room, and issue auto-grant access token.
- `POST /safety/sos/:id/resolve` — Resolve open SOS alert.
- `GET /safety/geo-zones` — Fetch safe & danger geo-fence zones.
- `POST /safety/family-groups` — Create opt-in family safety group.
- `POST /safety/family-groups/:id/members` — Add member to family group.

### 📜 Audit Ledger & Governance
- `GET /audit/access-log/:userId` — User transparency access log.
- `POST /admin/access-grant` — Authority access grant creation (logs to `AuditLog`).
- `GET /admin/dashboard/transport` — Anonymized transport analytics.
- `GET /admin/dashboard/tourism` — Anonymized tourism analytics.

---

## 📮 Postman Collection

Import `Postman_Collection.json` into Postman or Thunder Client to test every single endpoint with pre-built request bodies and environment variable parameters (`{{baseUrl}}`, `{{token}}`).
