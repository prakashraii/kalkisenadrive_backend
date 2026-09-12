# Kalki Sena Drive API

NestJS + Prisma + PostgreSQL admin and mobile API for the Kalki Sena Drive dashboard.

## Stack

- NestJS 11, Prisma 6, PostgreSQL 16, Redis 7
- Admin JWT (httpOnly cookie + Bearer)
- App email, OTP, and Google (Firebase) login for the mobile client

## Local setup

```bash
cp .env.example .env
docker compose up -d postgres redis
npm install
npx prisma migrate dev --name init
npx prisma db seed
npm run start:dev
```

API: `http://localhost:3011/api/v1`  
Swagger: `http://localhost:3011/docs`

Seeded admin: `admin@kalki.local` / `KalkiAdmin@123`

If an older `kalkisena-postgres` container already occupies port 5434, this compose file uses **5436** (`kalkisena-pg`) so both can coexist.

## Docker (full API)

```bash
docker compose --profile api up -d --build
```

Host port `3014` maps to the container API.
