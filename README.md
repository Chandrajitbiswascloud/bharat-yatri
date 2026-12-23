# 🇮🇳 Bharat Yatri Card — Backend Platform API

> **Universal NCMC-Based Smart Tourism & Transport Infrastructure**  
> *Smart India Hackathon (Travel & Tourism Theme)*

[![Node.js](https://img.shields.io/badge/Node.js-20%20LTS-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.3-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Prisma](https://img.shields.io/badge/Prisma-5-2D3748?logo=prisma&logoColor=white)](https://www.prisma.io/)
[![FastAPI](https://img.shields.io/badge/FastAPI-Gateway-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)](https://www.docker.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

Bharat Yatri Backend is a privacy-first backend platform powering the **Bharat Yatri Card** ecosystem. It includes both a **Node.js + TypeScript + Express + PostgreSQL (Prisma)** microservice and a **FastAPI + SQLite** enterprise portal gateway prototype (`main.py`).

It integrates:
- 💳 **Transit Fare Wallet & NCMC Smart Card**: Automatic fare deduction for Metros, State Buses, Indian Railways, Toll Plazas, and City Parking.
- 🏛️ **Smart Tourism Ticketing**: Single-tap ticketing for ASI Heritage Monuments across India.
- 💰 **Travel Credit & EMI Layer**: Instant travel loans split into 30-day EMI schedules with wallet disbursement.
- 🛡️ **Privacy-First Digital Safety Module**: Emergency SOS alerts, opt-in family geo-fence tracking, and authority access control.
- 🔐 **Tamper-Evident Hash-Chained Audit Ledger**: Cryptographic SHA-256 chained logs ensuring transparent auditability whenever user PII or travel data is accessed.

---

## 🏗️ Architecture

```mermaid
flowchart LR
  CLI["Client / Postman / Web UI"]

  subgraph NodeAPI["Node.js + TypeScript API (server.ts / app.ts :4000)"]
    MW["helmet, cors, rateLimit, auth, zod"]
    MOD["11 Routers (auth, users, cards, wallet, travel, passes, credit, tourism, safety, audit, admin)"]
    SIO["Socket.io (sosSocket.ts)"]
    HASH["SHA-256 Chain (hashChain.ts)"]
  end

  subgraph Stores["Data & Cache"]
    PG[("PostgreSQL (Prisma)")]
    RD[("Redis (or Memory Fallback)")]
  end

  subgraph PyGW["FastAPI Prototype (main.py)"]
    FA["FastAPI Gateway"]
    SQ[("SQLite (bharat_yatri.db)")]
  end

  CLI -->|"REST / HTTPS"| MW --> MOD
  CLI <-->|"SOS Alerts"| SIO
  MOD --> PG
  MOD --> RD
  MOD --> HASH --> PG
  CLI -->|"Optional"| FA --> SQ
```

---

## 🛠️ Tech Stack

### Node.js / TypeScript Backend
- **Runtime:** Node.js 20 LTS + TypeScript 5.3
- **Framework:** Express.js with Helmet, CORS & Rate Limiting
- **Database & ORM:** PostgreSQL 16 + Prisma ORM 5
- **Caching:** Redis 7 (with in-memory fallback adapter)
- **Real-Time Communication:** Socket.io for SOS emergency alerts & geo-fencing
- **Authentication:** JWT (Access + Refresh Tokens) & RBAC (`user`, `authority`, `admin`)
- **Validation & Logging:** Zod + Winston structured JSON logging
- **Containerization:** Docker & Docker Compose

### Python FastAPI Gateway Prototype
- **Framework:** FastAPI + Uvicorn + Pydantic (`main.py`, `requirements.txt`)
- **Storage:** SQLite (`bharat_yatri.db`) with SHA-256 hash-chained `audit_logs`

---

## 📂 Key Modules (Repository Root)

| Component | Files |
|---|---|
| Server & App Entrypoints | `server.ts`, `app.ts`, `main.py` (FastAPI gateway) |
| Config & Infrastructure | `db.ts`, `redis.ts`, `logger.ts`, `schema.prisma`, `seed.ts` |
| Middleware | `auth.ts`, `validate.ts`, `rateLimit.ts`, `error.ts` |
| Feature Controllers & Routers | `auth`, `users`, `cards`, `wallet`, `travel`, `passes`, `credit`, `tourism`, `safety`, `audit`, `admin` |
| Services & Utilities | `fareCalculator.ts`, `hashChain.ts`, `sosSocket.ts` |
| Deployment & API Testing | `Dockerfile`, `docker-compose.yml`, `vercel.json`, `Postman_Collection.json` |
| Frontend Prototypes | `index.html`, `Ui.html` |

---

## 🔐 Hash-Chained Audit Ledger (`hashChain.ts`)

Every access to private travel history or sensitive PII creates an immutable, append-only row in the `AuditLog` table. Each row's cryptographic hash is calculated as:

$$\text{hash} = \text{SHA256}(\text{prevHash} + \text{actorId} + \text{action} + \text{resourceId} + \text{timestamp})$$

- **Tamper-Evident**: Modifying any historical log breaks the cryptographic chain of all subsequent rows.
- **Blockchain-Upgradeable**: Can be anchored onto a permissioned or public ledger without altering application architecture.
- **User Transparency**: Users can view access records regarding their data via `GET /audit/access-log/:userId`.

---

## ⚡ Quick Start & Installation

### Option A: Node.js + TypeScript API

1. **Clone & Install**
   ```bash
   git clone https://github.com/Chandrajitbiswascloud/bharat-yatri.git
   cd bharat-yatri
   npm install
   ```

2. **Configure Environment Variables**  
   Create a `.env` file with your PostgreSQL URL, Redis URL (optional), and JWT secrets.

3. **Database Setup & Seed**
   ```bash
   npx prisma generate
   npx prisma db push
   npm run seed
   ```

4. **Run Development Server**
   ```bash
   npm run dev
   ```
   API starts at `http://localhost:4000` (health check: `GET /health`).

### Option B: Docker Compose

```bash
docker-compose up --build -d
```

### Option C: Python FastAPI Gateway (`main.py`)

```bash
pip install -r requirements.txt
uvicorn main:app --reload
```

---

## 🗺️ Key API Routes

### 🔑 Auth & Identity
- `POST /auth/register` — Register user / authority / admin
- `POST /auth/login` — Login with mobile / password / demo OTP
- `POST /auth/refresh` — Refresh JWT access token

### 👤 Users & e-KYC
- `GET /users/me` — Fetch user profile, linked card & wallet
- `POST /users/kyc` — Submit 12-digit Aadhaar (hashed via SHA-256; raw number never stored)

### 💳 NCMC Yatri Cards & Wallet
- `POST /cards/issue` — Issue 16-digit NCMC Yatri Card
- `GET /cards/:id` — Get card details
- `PATCH /cards/:id/block` — Block lost/stolen card
- `GET /wallet` — View wallet balance & recent transactions
- `POST /wallet/topup` — Credit funds into wallet via UPI/Gateway
- `GET /wallet/transactions` — View full transaction history

### 🚆 Travel, Passes & Credit
- `POST /travel/tap-in` / `POST /travel/tap-out` — Transit entry/exit and multi-modal fare deduction
- `GET /travel/history` — Travel ledger history
- `POST /passes/purchase` / `GET /passes/active` — Unlimited 1-day, 3-day, or circuit passes
- `POST /credit/apply` / `GET /credit/emi-schedule` / `POST /credit/emi/:id/pay` — Travel credit & 30-day EMI repayments

### 🏛️ Tourism, Safety & Audit
- `GET /tourism/monuments` — Browse ASI Heritage Monuments
- `POST /tourism/monuments/:id/book` — Book instant digital entry pass
- `POST /safety/sos/trigger` / `POST /safety/sos/:id/resolve` — Emergency SOS via Socket.io
- `GET /safety/geo-zones` — Fetch safe & danger geo-fence zones
- `POST /safety/family-groups` / `POST /safety/family-groups/:id/members` — Opt-in family safety groups
- `GET /audit/access-log/:userId` — User transparency access log
- `POST /admin/access-grant` — Authority access grant creation (logged to `AuditLog`)
- `GET /admin/dashboard/transport` & `GET /admin/dashboard/tourism` — Anonymized analytics

---

## 📮 Postman Collection

Import [`Postman_Collection.json`](Postman_Collection.json) into Postman or Thunder Client to test endpoints with pre-built request bodies and environment variables (`{{baseUrl}}`, `{{token}}`).

---

## Contributing

Contributions, issues, and feature requests are welcome. Feel free to open an issue or submit a pull request.

---

## License

This project is licensed under the MIT License — see the [LICENSE](LICENSE) file for details.
