# Local Crew DEMO E2E roster & contact flows

Use this roster to verify customer ↔ partner journeys. All identities are invented and marked **`[DEMO] — NOT REAL`**. Phones are in the reserved Indian test range **`+919999900000`–`+919999900099`**.

Load data:

```bash
cd apps/api
npm run migrate
npm run seed
```

Search location for discovery: **Sircilla** (Rajanna Sircilla, Telangana) ≈ `18.38, 78.83`.

OTP: use whatever stub/SMS path your local auth uses for these numbers.

---

## 1. Customers (Customer App login)

| Phone | Name | Suggested use |
|-------|------|----------------|
| `+919999900001` | Customer A | Electrical / plumbing / cleaning lead → booking → confirm |
| `+919999900002` | Customer B | Car driver / ambulance **contact → accept → booking** |
| `+919999900003` | Customer C | Hospital directory query + in-app support |

---

## 2. Partners & public contacts (Partner App login = phone)

| Category | Partner login / contact | Listing title (search) | Flow |
|----------|-------------------------|------------------------|------|
| Electrical | `+919999900011` | Electrical — Sircilla | Lead / booking |
| Plumbing | `+919999900012` | Plumbing — Sircilla | Lead / booking |
| Cleaning | `+919999900014` | Cleaning — Sircilla | Lead / booking |
| Car drivers | `+919999900021` | Car Driver — Sircilla | **Contact then booking** |
| Ambulance | `+919999900031` | Ambulance — Sircilla | **Contact then booking** (+ show 112 / 108) |
| Hospital | `+919999900041` | Lotus Hospital — Sircilla Main | **Directory / query only** |
| Hospital | `+919999900042` | Greenfield Hospital — Vemulawada Road | **Directory / query only** |
| Artists | `+919999900051` | Artists — Sircilla | Quote / contact |
| *(control)* | `+919999900013` | *(no listing)* | Must **not** appear in search |

Canonical source: `apps/api/src/seeds/demo-roster.ts`.

Public contact for tap-to-call testing is also embedded in each listing **description** as  
`Demo public contact (tap-to-call testing): +91…`.

---

## 3. Flow types to test

### A. Home services (electrical, plumbing, cleaning) — `lead_booking`

1. Customer browses anonymously → opens listing → **Create lead** (OTP if needed).  
2. Partner (`011` / `012` / `014`) opens Lead feed → **Accept** (or quote).  
3. Customer sees realtime status; both open **Chat**.  
4. Customer **Make booking** (or partner converts) → timeline.  
5. Partner job: arrive / complete / **Mark paid (cash)**.  
6. Customer timeline shows **`declared_paid`** (not gateway-confirmed) → **Confirm completion**.

GPS tracking must **not** activate for these categories.

### B. Car driver / ambulance — `contact_then_booking`

1. Customer finds listing near location (GPS / city-area / profile). For ambulance, **112 / 108** emergency banner must stay visible (including logged out).  
2. **Direct Call** is first preference (contact reveal → `tel:`); **Request callback** is secondary.  
3. Dial or callback alone must **not** mark booking `CONFIRMED` / `EN_ROUTE` / “dispatch available”. Case stays pending confirmation.  
4. After timed nudge, Customer or Partner **confirms in-app** → booking linked (`customer_id` ↔ partner) → optional status updates and Partner feedback.  
5. If booking is started but not closed past SLA, both parties get a status-update reminder.  
6. Live map tracking for car/ambulance remains **HELD** (Tasks 63 / 79); full ambulance booking lifecycle stays behind `ambulance_full_booking_lifecycle` until enabled.

Do **not** treat ambulance contact as a fake “dispatch confirmed / beds available” state.

### C. Hospital — `directory_query`

1. Customer searches **Hospital** → sees Lotus + Greenfield demo facilities.  
2. Customer uses **contact / enquiry** only (department query in lead questionnaire is fine).  
3. Guide emergency questions to hospital support contact — **no** live beds / ICU / “best hospital” claims.  
4. **OPD booking is future** — out of scope for current E2E; do not require full booking lifecycle here.

### D. Cross-cutting

| Check | How |
|-------|-----|
| Support chat | Account → Contact support (customer `003` or any partner) |
| Partner↔customer chat | After lead routed / booking open |
| Redis multi-instance | `npm test -- test/redis-socket-adapter.spec.ts` (needs Redis) |
| Phone privacy in chat | Chat payloads must not leak customer `phone_e164` unless typed in message |

---

## 4. Suggested paired sessions

| Session | Customer | Partner | Pass criteria |
|---------|----------|---------|---------------|
| S1 Home | `…001` | Electrical `…011` | Lead accept → chat → booking → declared_paid → confirm |
| S2 Contact driver | `…002` | Driver `…021` | Contact visible → lead accept → booking confirmed |
| S3 Ambulance | `…002` | Ambulance `…031` | Direct Call first + 112/108 → pending confirm → in-app confirm → booking; no fake capacity/dispatch |
| S4 Hospital | `…003` | Hospital `…041` | List + contact/query only; no OPD booking required |
| S5 Negative | any | Unlisted `…013` | Partner never in published search |

---

## 5. Re-seed

`npm run seed` is idempotent on phones/listings. Re-running refreshes listing titles, contact copy, and `offered_contact_methods` from `demo-roster.ts`.
