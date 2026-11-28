# Local Crew

Open-source, India-first platform for finding nearby home and local services, contacting a partner, and booking a job. Customers browse without an account. Sign-in is required only when they call, request a callback, book, or send an enquiry.

**Services:** Electrical · Plumbing · Cleaning · Car Drivers · Ambulance · Hospital · Paint Artists · Photographers · Interior Designers

Licensed under the [MIT License](LICENSE).

## Requirements

| Tool | Version | Used for |
|------|---------|----------|
| Node.js | 20 or newer | API, web, and mobile |
| npm | 10 or newer | Workspaces (`packageManager` is npm 11) |
| Docker Desktop | Current | PostgreSQL + PostGIS and Redis |
| Android Studio | Current | Android SDK and emulator for the mobile apps |
| JDK | 17 | Android builds (bundled with Android Studio) |

A physical Android phone is optional. USB debugging must be on, and the phone must share Wi‑Fi with the computer.

Use a dev build (`npx expo run:android`). Expo Go does not cover the native modules in these apps.

## Tech

### Frontend

| App | Stack | What it does |
|-----|-------|----------------|
| Customer app | React Native, Expo, TypeScript | Service grid, partner list, call / callback / book sheet |
| Partner app | React Native, Expo, TypeScript | Leads, on-duty status, job screens |
| Admin CRM | Next.js, TypeScript | Operator command center at `http://localhost:3001` |
| Public site | Next.js, TypeScript | SEO site scaffold |

Shared packages live under `packages/`: types, constants, design tokens, UI components, and the API client. The monorepo uses npm workspaces and Turborepo.

### Backend

| Piece | Technology |
|-------|------------|
| API | NestJS modular monolith, `http://localhost:3000`, prefix `/v1` |
| Database | PostgreSQL + PostGIS |
| Cache and queues | Redis + BullMQ |
| Realtime | Socket.io |
| Auth | Phone OTP. Local runs print the code in the API log |
| Payments, KYC, SMS, push | Stubbed in local development |

## Setup

From the repository root:

```bash
npm install
cp .env.example .env
docker compose up -d postgres redis
npm run migrate --workspace=@localcrew/api
npm run seed --workspace=@localcrew/api
npm run build --workspace=@localcrew/api
npm run start:dev --workspace=@localcrew/api
```

`.env.example` is safe to commit. `.env` is gitignored. Leave every `USE_STUB_*` flag set to `true` until you have real SMS, payment, DigiLocker, and push credentials. Change `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `OTP_HASH_SECRET` before any shared deployment.

Seeded partners are sample records. Display names keep a “NOT REAL” marker. They are not real businesses.

### Run the apps

```bash
# Customer, from apps/customer-mobile
npx expo run:android

# Partner, from apps/partner-mobile
npx expo run:android

# Admin CRM
npm run dev --workspace=@localcrew/admin-web

# Public site
npm run dev --workspace=@localcrew/public-web
```

Point each mobile app at the API:

- Android emulator: `EXPO_PUBLIC_API_URL=http://10.0.2.2:3000`
- Physical phone: `EXPO_PUBLIC_API_URL=http://<your-pc-lan-ip>:3000`

Put that line in `apps/customer-mobile/.env` and `apps/partner-mobile/.env`.

### Demo sign-in

OTP is not sent by SMS while `USE_STUB_SMS=true`. Copy the code from the API terminal (`[SMS STUB]`).

| Role | Phone |
|------|--------|
| Customer | `+919999900001` |
| Partner (electrical) | `+919999900011` |

The customer home defaults to Sircilla. Dialing a partner does not mark a booking confirmed. Ambulance shows 112 and 108 and has no Book button.

## Troubleshooting

| What you see | What to do |
|--------------|------------|
| Categories do not load | Start the API. Check `EXPO_PUBLIC_API_URL`. |
| OTP never arrives on the phone | Read the API log. Local mode does not send SMS. |
| Phone cannot reach the API | Same Wi‑Fi, allow TCP port 3000, use the PC LAN IP rather than `localhost`. |
| Expo Go crashes | Install with `npx expo run:android`. |
| Search is empty | Stay on Sircilla and run `npm run seed --workspace=@localcrew/api` again. |
| Docker fails to start | Start Docker Desktop, then `docker compose up -d postgres redis`. |
| Android C++ build fails on Windows with a path-length error | Enable Windows long paths, reboot, and use Ninja 1.12.1 or newer in the Android SDK CMake `bin` folder. If `C:\x` exists, the customer app stages native build output there. |
| EAS or OTA update fails | `app.json` still has a placeholder Expo project id. Run `eas init` in that app before a store build or update. |

## Layout

```
apps/
  api/               NestJS API
  customer-mobile/   Customer app
  partner-mobile/    Partner app
  admin-web/         Admin CRM
  public-web/        Public site
packages/
  shared-types/  shared-constants/  design-tokens/
  ui-components/ api-client/        eslint-config/
```

Product specifications are in `.kiro/specs/localcrew-platform/`.
