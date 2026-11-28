# Implementation Plan: Local Crew Platform

## Overview

This plan implements the Local Crew platform as a Turborepo monorepo containing four applications (Customer App, Partner App, Admin CRM, Public Website) and a shared NestJS backend. Implementation proceeds from foundation to vertical slice to full feature build-out, using TypeScript throughout. Third-party integrations are explicitly stubbed in early phases and replaced with real implementations in later phases.

The design document defines the technical contracts for all modules. This task list references those contracts and the requirement numbers they satisfy.

## Tasks

---

### Phase 0: Foundation & Monorepo Setup

- [x] 1. Scaffold Turborepo monorepo with npm workspaces
  - Initialize root `package.json` with workspaces pointing to `apps/*` and `packages/*`
  - Create `turbo.json` with build, test, lint, and type-check pipeline definitions including caching and dependency edges
  - Create stub `apps/api`, `apps/customer-mobile`, `apps/partner-mobile`, `apps/admin-web`, `apps/public-web` directories with minimal `package.json` files
  - Create stub `packages/shared-types`, `packages/shared-constants`, `packages/design-tokens`, `packages/ui-components`, `packages/api-client`, `packages/eslint-config` directories
  - Add root `.gitignore`, `.env.example`, and `README.md` with setup instructions
  - _Requirements: 1.1, 55.1_

- [x] 2. Set up shared TypeScript config and ESLint
  - Create `packages/eslint-config` with shared ESLint rules for TypeScript, React Native, and Next.js targets
  - Create a root `tsconfig.base.json` with strict mode, path aliases, and composite project settings
  - Extend `tsconfig.json` in each app and package from the base config
  - Add Prettier config at the root with a shared `.prettierrc`
  - _Requirements: 1.1, 55.2_

- [x] 3. Initialize `shared-types` package with core domain DTOs and Zod schemas
  - Add Zod as a dependency; define and export `LeadStateSchema`, `LeadState`, `LeadTransitionSchema` matching the design document exactly
  - Define and export `BookingStateSchema`, `BookingState`, `VerificationStateSchema`, `VerificationState`
  - Define and export `ApiError`, `ApiErrorResponse` interfaces
  - Define and export `AuthTokens`, `Session` interfaces
  - Add a barrel `index.ts`; verify the package compiles with `tsc --noEmit`
  - _Requirements: 1.3, 52.1, 55.2_

- [x] 4. Initialize `shared-constants` package with state machine transition maps
  - Implement `LEAD_TRANSITIONS: TransitionMap<LeadState>` exactly as specified in the design document
  - Implement `BOOKING_TRANSITIONS: TransitionMap<BookingState>` exactly as specified
  - Implement `VERIFICATION_TRANSITIONS: TransitionMap<VerificationState>` exactly as specified
  - Export `SERVICE_CATEGORY_SLUGS` constant array matching the seven defined categories
  - Write unit tests asserting every terminal state has an empty outgoing set
  - _Requirements: 8.1, 10.1, 14.2_

  - [x] 4.1 Write unit tests for transition map completeness
    - Assert every `LeadState` member appears as a key in `LEAD_TRANSITIONS`
    - Assert every `BookingState` member appears as a key in `BOOKING_TRANSITIONS`
    - Assert every `VerificationState` member appears as a key in `VERIFICATION_TRANSITIONS`
    - _Requirements: 8.1, 10.1, 14.2_

- [x] 5. Initialize NestJS backend application skeleton
  - Create `apps/api` with `@nestjs/cli`-generated project structure, configured for the monorepo
  - Install NestJS core, `@nestjs/config`, `@nestjs/swagger`, `class-validator`, `class-transformer`
  - Set up global `ValidationPipe`, `IdempotencyInterceptor` stub, and `LoggingInterceptor` stub
  - Configure Swagger at `/v1/docs` with versioning prefix `/v1`
  - Add health-check endpoint `GET /v1/health` returning `{ status: 'ok' }`
  - _Requirements: 1.3, 52.1_

- [x] 6. Set up PostgreSQL + PostGIS with Docker Compose and migrations
  - Write `docker-compose.yml` with services for `postgres` (image: `postgis/postgis:16-3.4`), `redis` (image: `redis:7-alpine`), and optional `pgAdmin`
  - Install `typeorm` and `pg` in `apps/api`; configure `DataSource` reading connection from env vars
  - Create a `migrations/` directory; write the first migration enabling the `pgcrypto` and `postgis` extensions
  - Add `npm run migrate`, `npm run migrate:revert`, and `npm run seed` scripts
  - Verify `docker compose up` starts cleanly and the health-check passes
  - _Requirements: 1.1, 47.1_

- [x] 7. Set up CI/CD pipeline skeleton
  - Create `.github/workflows/ci.yml` (or equivalent) with jobs: `lint`, `typecheck`, `test`, `build`
  - Use Turborepo's `--filter` and remote caching (Vercel Remote Cache or Turborepo Cloud) to skip unchanged packages
  - Add a `docker-compose -f docker-compose.test.yml up -d` step before integration tests
  - Add a branch protection rule requiring all jobs to pass before merge
  - _Requirements: 1.1_

- [x] 8. Checkpoint — Monorepo foundation complete
  - Ensure `turbo run build` completes without errors across all packages
  - Ensure `turbo run test` runs the shared-constants unit tests and passes
  - Ensure `GET /v1/health` returns 200
  - Ask the user if any structural decisions need adjustment before proceeding.

---

### Phase 1: Authentication & Core Identity

- [x] 9. Implement core user and device entity models with migrations
  - Write TypeORM entities for `users`, `user_profiles`, `devices`, `sessions` matching the SQL schemas in the design document exactly
  - Write the migration to create these four tables with all constraints and indexes
  - Add `created_at`/`updated_at` auto-update hooks via TypeORM `@BeforeUpdate`
  - _Requirements: 2, 47.1_

- [x] 10. Implement OTP request and verify flow with stubbed SMS provider
  - Create `AuthModule` in NestJS with `AuthService`, `AuthController`
  - Implement `SmsProvider` interface with a `StubSmsProvider` that logs OTPs to the console (Phase 1 stub per Req 63.3)
  - Implement `requestOtp`: generate a 6-digit OTP, store a hashed copy in Redis with a 10-minute TTL, call the SMS provider
  - Implement OTP brute-force defense: increment a Redis counter per `phone_e164`; block after 5 attempts within 10 minutes (Req 2.4)
  - Implement `verifyOtp`: compare submitted code against stored hash; on match, create or retrieve `users` row, create `devices` row, issue JWT access token (15 min) + refresh token (30 days) stored as hashed `sessions` row
  - Expose `POST /v1/auth/otp/request` and `POST /v1/auth/otp/verify`
  - _Requirements: 2.1, 2.2, 2.4_

  - [x] 10.1 Write unit tests for OTP brute-force defense
    - Assert that after 5 failed attempts the 6th is rejected with `RATE_LIMITED`
    - Assert that a successful verify before the limit resets the counter
    - _Requirements: 2.4_

- [x] 11. Implement JWT token rotation, session revocation, and device session management
  - Implement `POST /v1/auth/token/refresh`: validate refresh token hash, issue new access + refresh token pair, invalidate old refresh token (rotation)
  - Implement `POST /v1/auth/sessions/revoke`: set `revoked_at` on the `sessions` row; subsequent token use returns 401
  - Add a `JwtAuthGuard` that validates access tokens and checks session `revoked_at`
  - Add a `DeviceContextInterceptor` that extracts device fingerprint from request headers and links it to the session
  - _Requirements: 2.3_

- [x] 12. Implement SNA (Silent Network Authentication) with OTPless — with SMS OTP fallback
  - Add `SnaProvider` interface with `OTPlessSnaProvider` implementation (Phase 1: stub returning `{ supported: false }` to always fall back to SMS OTP)
  - Implement `POST /v1/auth/sna/initiate` and `POST /v1/auth/sna/verify` endpoints
  - Wire fallback: when SNA returns `supported: false` or fails, `AuthService.attemptSna` triggers SMS OTP flow transparently
  - _Requirements: 2.6_

- [x] 13. Implement Admin MFA
  - Add `mfa_verified` flag on `sessions`; set to `false` on initial login for admin-role users
  - Implement TOTP generation and verification using `otplib`
  - Expose `POST /v1/auth/admin/mfa/setup` (returns QR URI) and `POST /v1/auth/admin/mfa/verify`
  - Create `AdminMfaGuard` that blocks admin routes when `mfa_verified = false`
  - _Requirements: 2.5, 49.5_

- [x] 14. Implement Partner and Organization entity models with migrations
  - Write TypeORM entities for `partners`, `organizations`, `partner_service_enrollments`, `organization_memberships`
  - Write migrations for these four tables with all FK constraints
  - _Requirements: 13, 47.1_

- [x] 15. Implement RBAC guards and role-based access control
  - Define roles: `customer`, `partner`, `admin` (with sub-roles: `super_admin`, `kyc_reviewer`, `support`, `ops_manager`, `dispute_reviewer`, `finance_analyst`, `read_only`)
  - Create `@Roles()` decorator and `RolesGuard` that checks `users.role` from the JWT payload
  - Create `@RequiresEnrollment(categorySlug)` guard for partner category-specific actions
  - Add integration tests asserting a customer JWT cannot call `/v1/partner/*` or `/v1/admin/*`
  - _Requirements: 49.1, 49.3_

  - [x] 15.1 Write RBAC boundary tests
    - Assert customer JWT → `/v1/admin/dashboard` returns 403
    - Assert partner JWT → `/v1/admin/dashboard` returns 403
    - Assert admin JWT → `/v1/partner/onboarding` is role-restricted appropriately
    - _Requirements: 49.3_

- [ ] 15.2 Implement Google (Gmail) Sign-In
  - Add `GoogleAuthProvider` that verifies Google ID tokens (Phase 1: stub + real via Google tokeninfo / JWKS)
  - On success: find-or-create `users` + `user_identity_links` (`provider = 'google'`); issue access/refresh tokens with `phoneVerified` flag
  - Expose `POST /v1/auth/google`
  - Customer App: Google sign-in button on auth screens; Partner App: optional link after phone verification only
  - _Requirements: 2.7, 2.10, 2.11, 2.12_

- [ ] 15.3 Implement Sign in with Apple
  - Add `AppleAuthProvider` that verifies Apple identity tokens (Phase 1: stub + real via Apple JWKS)
  - On success: find-or-create `users` + `user_identity_links` (`provider = 'apple'`); issue tokens with `phoneVerified` flag
  - Expose `POST /v1/auth/apple`
  - Customer App: Apple sign-in button (required on iOS when other social logins are shown); Partner App: optional link after phone verification only
  - _Requirements: 2.8, 2.10, 2.11, 2.12_

- [ ] 15.4 Implement Email OTP authentication
  - Create `EmailProvider` interface with `StubEmailProvider` (logs OTP) and pluggable real provider (SES/SendGrid/MSG91 email)
  - Implement `requestEmailOtp` / `verifyEmailOtp` with the same 6-digit OTP, 10-minute TTL, and brute-force defense pattern as phone OTP
  - Migration: make `users.phone_e164` nullable; add unique `users.email`, `email_verified_at`, and `user_identity_links` table
  - Expose `POST /v1/auth/email/otp/request` and `POST /v1/auth/email/otp/verify`
  - _Requirements: 2.9, 2.10, 2.11_

- [ ] 15.5 Implement identity linking and phone gate for progressive auth
  - Implement `POST /v1/auth/phone/link` (authenticated): verify SMS OTP and attach phone identity to the current user; reject if phone already belongs to another account
  - Enforce phone gate on lead create, callback request, and booking create when `phoneVerified = false` (`422 PHONE_REQUIRED`)
  - Partners: keep onboarding phone verification mandatory; Google/Apple/email are link-only after phone
  - Merge/dedupe rule: matching verified email or provider subject must not create a second user
  - _Requirements: 2.10, 2.11, 2.12, 3.2_

- [ ] 15.6 Customer and Partner mobile UI for Google / Apple / Email OTP
  - Customer App auth screens: Phone OTP (existing) + Google + Apple + Email OTP tabs/buttons; phone-link modal when gated action needs phone
  - Partner App: keep phone OTP as primary login; show optional “Link Google / Apple / Email” in Account after phone verified
  - Progressive auth IntentResume: after social/email login, resume pending action or prompt phone link when required
  - _Requirements: 2.7–2.12, 3.2_

- [ ] 16. Checkpoint — Auth complete
  - [ ] Pending: Ensure OTP request, verify, refresh, revoke flow works end-to-end against local Docker Postgres/Redis (infra now available)
  - [ ] Pending: Google / Apple / Email OTP + phone-link gate covered by unit tests and Customer App progressive auth
  - [x] Ensure RBAC guards reject unauthorized access (verified via `rbac.spec.ts` + 18/18 auth tests passing)
  - [x] Ask the user if questions arise before proceeding.

---

### Phase 2: Vertical Slice — Core Flow

- [x] 17. Implement Service Catalog module with category and question schema entities
  - Write TypeORM entities for `service_categories`, `category_policy_versions`
  - Write migration creating these tables
  - Implement `CatalogService.getCategory`, `getCategoryPolicyVersion`, `getQuestionSchema`, `listCategories`
  - Expose `GET /v1/catalog/categories` (unauthenticated, anonymous browsing per Req 3.1) and `GET /v1/catalog/categories/:id`
  - _Requirements: 3.1, 31.1, 31.2_

- [x] 18. Seed seven service categories and their initial policy versions
  - Write a seed script (`npm run seed`) that inserts the service categories: `electrical`, `plumbing`, `cleaning`, `car_drivers`, `ambulance`, `hospital`, `paint_artists`, `photographers`, `interior_designers` (legacy `artists` slug migrates to `paint_artists`)
  - Insert `category_policy_versions` v1 for each with minimal `question_schema` JSON (full schemas are built in Phase 8)
  - Mark all seed records with `display_name` prefixed `[DEMO]` where shown to partners
  - Ensure no real government IDs or personal medical data appear in seeds
  - _Requirements: 63.5, 63.6_

- [x] 19. Implement Service Listing and Service Area entities with PostGIS migrations
  - Write TypeORM entities for `service_listings`, `service_areas`, using `geometry` columns via `typeorm-postgres-extra` or raw SQL for PostGIS types
  - Write migration creating these tables including `CREATE INDEX ... USING GIST (geom)`
  - _Requirements: 4.4, 47.1_

- [x] 20. Implement location-based provider search with PostGIS geospatial filtering
  - Implement `SearchService.searchProviders` using `ST_DWithin` or `ST_Intersects` to filter `service_areas` by customer location
  - Support `LocationInput` variants: GPS coordinates, city name, pincode, free-text address (address geocoding stubbed in Phase 1 — accept lat/lng directly)
  - Apply `is_published = true` filter; never return unpublished listings
  - Implement cursor pagination using an opaque cursor encoding `(rank_score, listing_id)` (Req 52.2)
  - Expose `GET /v1/search/providers` (unauthenticated)
  - Assert `GET /v1/search/providers` responses contain no `phone_e164` and no GPS coordinates
  - _Requirements: 4.1, 4.2, 4.4, 5.1, 52.2_

  - [x]* 20.1 Write property test for search ranking determinism
    - **Property: Search ranking determinism** — for identical provider sets and query inputs, the ranking function produces the same ordered result on repeated calls
    - **Validates: Requirements 5.1**
    - _Requirements: 5.1_

- [x] 21. Implement Lead entity models and migrations
  - Write TypeORM entities for `leads`, `lead_routing`, `lead_responses`, `quotes`, `callback_requests`, `contact_views`
  - Write migration creating these six tables with all FK constraints and unique index on `idempotency_key`
  - _Requirements: 7, 8, 9, 47.1_

- [x] 22. Implement Lead creation with schema-driven questionnaire validation
  - Implement `LeadService.createLead` accepting `CreateLeadInput` and `idempotencyKey`
  - Validate `answers` JSON against the category's current `question_schema` using Zod; reject with `422 INVALID_ANSWER` if invalid
  - On creation, insert `leads` row with `status = 'DRAFT'`; write `activity_event` with `to_state = 'DRAFT'`
  - Support explicit `DRAFT → SUBMITTED` transition; on submit set `submitted_at`, write `activity_event`
  - Implement idempotency: if the same key is submitted with identical payload, return the existing lead; with a different payload, return `409 DUPLICATE_REQUEST`
  - Expose `POST /v1/leads` (requires authentication per Req 3.2)
  - _Requirements: 7.1, 7.2, 7.5, 8.1, 8.4, 52.1_

  - [x]* 22.1 Write property test for Lead state machine validity
    - **Property 1: Lead state machine validity** — generate random transition sequences; assert only legal transitions succeed, every success writes exactly one `activity_event`, illegal attempts leave state unchanged and return `INVALID_TRANSITION`
    - **Validates: Requirements 8.1, 8.4, 8.5**
    - _Requirements: 8.1, 8.4_

- [x] 23. Implement Lead state machine enforcement with activity events
  - Implement `LeadService.transitionLead`: check transition legality against `LEAD_TRANSITIONS`; if illegal, insert `activity_event` with `type = 'transition_rejected'` and return `409 INVALID_TRANSITION`; if legal, update `leads.status` and insert `activity_event` — both in the same DB transaction
  - Implement auto-expiry: when `expires_at < NOW()`, the system actor can transition to `EXPIRED`
  - Expose `POST /v1/leads/:id/respond` for partner accept/decline/quote actions
  - _Requirements: 8.1, 8.2, 8.3, 8.4_

- [x] 24. Implement Lead routing to partner(s) with deduplication
  - Implement `LeadService.routeLead`: find eligible partners for the lead's category and location using the same PostGIS query as search; insert `lead_routing` rows; transition lead to `ROUTED`; write `activity_event`
  - Deduplicate: a partner already in `lead_routing` for the same lead must not be added again
  - Emit a domain event `lead.routed` on the NestJS `EventEmitter2` bus (NotificationModule will consume this in Phase 9)
  - _Requirements: 8.1, 16.4_

- [x] 25. Implement Booking entity models, state machine, and migrations
  - Write TypeORM entities for `bookings`, `booking_assignments`, `booking_status_events`, `work_sessions`, `time_adjustments`, `recurring_booking_plans`
  - Write migration creating these six tables
  - Implement `BookingService.createBooking` with idempotency and rate snapshot (`agreed_rate_paise`, `agreed_terms`, `customer_snapshot`, `partner_snapshot` frozen at creation)
  - Implement `BookingService.transitionBooking` enforcing `BOOKING_TRANSITIONS`; each transition writes an immutable `booking_status_events` row in the same transaction
  - Expose `POST /v1/bookings`, `GET /v1/bookings/:id`, `POST /v1/bookings/:id/transitions`
  - _Requirements: 10.1, 10.3, 10.4, 47.4, 52.1_

  - [x]* 25.1 Write property test for Booking state machine validity
    - **Property 2: Booking state machine validity** — generate random transition sequences; assert `EN_ROUTE` is rejected for home-service categories; assert `SERVICE_MARKED_COMPLETE` is rejected without a completion proof row; assert every legal transition writes exactly one `booking_status_events` row
    - **Validates: Requirements 10.1, 10.4, 10.6, 18.6**
    - _Requirements: 10.1, 10.6, 18.6_

- [x] 26. Implement Admin command center dashboard (vertical slice scope)
  - Create `AdminModule` with a minimal `DashboardController`
  - Expose `GET /v1/admin/dashboard` returning live totals: `pending_kyc_count`, `active_leads_count`, `active_bookings_count`
  - Queries pull directly from the database (no caching in this phase); include a `fetched_at` timestamp in the response
  - Protect with `AdminMfaGuard` + `RolesGuard`
  - _Requirements: 21.1, 21.2_

- [x] 27. Implement Socket.io server attached to NestJS (vertical slice scope)
  - Install `@nestjs/platform-socket.io`, `socket.io`
  - Create a `RealtimeGateway` stub that accepts connections and joins users to a room named `user:{userId}`
  - Emit `lead_routed` event to the partner's room when `lead.routed` domain event fires
  - Emit `lead_status_changed` event to the customer's room on lead state transitions
  - Emit `booking_status_changed` to both customer and partner rooms on booking transitions
  - _Requirements: 1.1, 16.1_

- [x] 28. Write vertical slice seed data
  - Create seed script inserting: 3 DEMO customer users, 3 DEMO partner users, 2 DEMO service listings (electrical, plumbing) each with a service area polygon in Hyderabad
  - All partner display names prefixed `[DEMO] — NOT REAL`; all phone numbers use the Indian reserved test range `+919999900000`–`+919999900099`
  - No real Aadhaar numbers, PAN numbers, or medical data
  - _Requirements: 63.5, 63.6_

- [ ] 29. Checkpoint — Vertical slice complete
  - [x] Run all unit and property-based tests; ensure they pass (`npm test` — API 54 + shared-constants 7)
  - [ ] Pending: Expose HTTP endpoint for `LeadService.routeLead` so the live flow can emit `lead_routed` and partners can accept
  - [ ] Pending: Seed a `[DEMO] — NOT REAL` admin user (and MFA path) so `GET /v1/admin/dashboard` can be exercised in the vertical slice
  - [x] Pending resolved: Run migrations + vertical-slice seed against local Postgres (`localhost:5432`) — done in Checkpoint 40
  - [ ] Pending: Execute the full flow manually: anonymous category browse → provider search → authenticate → create lead → socket.io notification to partner → partner accepts lead → admin dashboard reflects updated counts
  - [ ] Pending: Ask the user if any part of the vertical slice needs adjustment before considering Phase 2 closed

---

### Phase 3: Partner Onboarding & Verification

- [x] 30. Implement Partner onboarding flow in backend
  - Implement `OnboardingService` guiding partners through steps: `phone_verification → individual_or_org → category_selection → address_and_coverage → evidence_upload → consent`
  - Track current step in `partners.onboarding_step`; each step transition validates required fields for that step
  - On consent acceptance, set `partners.consent_accepted_at` and submit for review (status → `pending`)
  - Expose `POST /v1/partner/onboarding` (upserts the partner's current step)
  - Enforce: a partner with status `approved` for one category can be `pending` for another (per `partner_service_enrollments`)
  - _Requirements: 13.1, 13.2, 13.3, 13.5_

- [x] 31. Implement Verification Case entity models and migrations
  - Write TypeORM entities for `verification_cases`, `verification_documents`, `verification_reviews`, `credential_expiries`
  - Write migration creating these four tables
  - _Requirements: 14.1, 47.1_

- [x] 32. Implement Verification Engine state machine
  - Implement `VerificationService.createVerificationCase` and `transitionCase` enforcing `VERIFICATION_TRANSITIONS`
  - Each transition writes an `activity_event` with `entity_type = 'verification'` in the same transaction
  - Implement `runAutomatedPrecheck`: check that required document types for the category exist; set `authenticity_status = 'pending'` on each; transition to `pending_human_review` if basic checks pass
  - Implement per-category independence: approving one category's case does not affect another
  - _Requirements: 14.1, 14.2, 14.3_

  - [x]* 32.1 Write property test for Verification state machine validity
    - **Property 3: Verification state machine validity** — generate random transition sequences; assert only legal transitions succeed; assert every success writes an `activity_event`
    - **Validates: Requirements 14.1, 14.3**
    - _Requirements: 14.2, 14.3_

- [x] 33. Implement mandatory Aadhaar verification via DigiLocker (Phase 1: OCR fallback stub)
  - Create `DigiLockerProvider` interface; implement `StubDigiLockerProvider` that simulates a successful Aadhaar retrieval returning a fixture name and document URI (Phase 1 stub per Req 63.3)
  - Implement the Aadhaar gate condition in `VerificationService`: block `approved` state if no `verification_documents` row with `evidence_type = 'aadhaar'` and `authenticity_status = 'verified'` exists for the partner
  - Implement name-match check (case-insensitive, whitespace-normalized) between Aadhaar name and `partners.display_name`; block approval on mismatch
  - Expose `POST /v1/partner/verification` for document submission
  - _Requirements: 14.6_

  - [x]* 33.1 Write unit tests for Aadhaar gate and name-match logic
    - Assert approval is blocked if no verified Aadhaar document exists
    - Assert approval is blocked if names differ after normalization (e.g., extra spaces, different case)
    - Assert approval proceeds when names match and document is verified
    - _Requirements: 14.6_

- [x] 34. Implement PAN and GSTIN verification for organization partners (stubbed)
  - Create `GstinVerificationProvider` interface; implement a `StubGstinVerificationProvider` returning `{ valid: true }` (Phase 1 stub)
  - In `VerificationService.runAutomatedPrecheck`, for `organization`-type partners, check for PAN/GSTIN document and call the stub provider
  - _Requirements: 14.7_

- [x] 35. Implement driving license verification API integration (stubbed)
  - Create `DrivingLicenseProvider` interface; implement `StubDrivingLicenseProvider` returning fixture `licenseClass`, `validUntil`, `vehicleCategories` (Phase 1 stub)
  - Implement `VerificationService.verifyDrivingLicense` calling the provider and storing result in `verification_documents`
  - Implement re-verification: if `expiry_date < NOW()`, do not treat the existing document as valid; require fresh verification
  - Expose `POST /v1/verification/driving-license/verify`
  - _Requirements: 35.3, 35.4_

- [x] 36. Implement face liveness verification (server-side template matching; on-device ML Kit is a mobile task)
  - Implement `VerificationService.verifyFaceLiveness`: accept a base64 selfie image and a reference document ID; compare using a stub face matcher returning `{ matchScore: 95, verified: true }` (Phase 1 stub)
  - Implement the face liveness gate for high-risk categories (`car_drivers`, `ambulance`): block `approved` unless a `FaceLivenessResult` with `verified = true` exists for the partner
  - Expose `POST /v1/verification/face/liveness`
  - _Requirements: 14.8_

  - [x]* 36.1 Write unit test for high-risk category face liveness gate
    - Assert that a `car_drivers` verification case cannot reach `approved` without a `verified = true` face liveness result
    - Assert that a `cleaning` verification case can reach `approved` without face liveness
    - _Requirements: 14.8_

- [x] 37. Implement bank account penny-drop verification (stubbed)
  - Create `BankVerificationProvider` interface; implement `StubBankVerificationProvider` returning `{ accountHolderName: 'DEMO User', verified: true }` (Phase 1 stub)
  - Implement `FinanceService.verifyBankAccount` calling the provider and setting `bank_account_verified = true` on `payouts` only after a successful match
  - Expose `POST /v1/partner/bank-account/verify`
  - _Requirements: 20.5_

- [x] 38. Implement Verification Review Console in Admin CRM backend
  - Expose `GET /v1/admin/verification-cases` with filters: `status`, `category_id`, `assigned_reviewer_id`
  - Expose `POST /v1/admin/verification-cases/:id/review` accepting `decision`, `notes`, `checklist_results`
  - Implement secondary approver requirement for high-risk categories: `secondary_reviewer_id` must be set before `approved` for `car_drivers` and `ambulance` (Req 24.3)
  - Write immutable `verification_reviews` row and transition the case
  - Emit `admin_audit_events` row for every reviewer decision
  - _Requirements: 24.1, 24.2, 24.3, 30.1_

  - [x]* 38.1 Write integration test for verification review console
    - Submit a `car_drivers` case through the full flow: not_started → approved, asserting secondary approval is required
    - Assert that `service_listing.is_published` becomes eligible only after enrollment status is `approved`
    - _Requirements: 13.4, 24.3_

- [x] 39. Implement listing publication gate
  - In `ServiceListingService.publishListing`, check that a `partner_service_enrollments` row exists for `(partner_id, category_id)` with `status = 'approved'`; reject with a domain error if not
  - This check is enforced in the domain layer, not only in the API controller
  - Add integration test: attempt to publish a listing with `pending` enrollment → expect rejection
  - _Requirements: 13.4, 15.4_

  - [x]* 39.1 Write property test for listing publication invariant
    - **Property 6 (partial): Listing publication requires approved enrollment** — assert `is_published = true` can only be set when enrollment status is `approved`
    - **Validates: Requirements 13.4, 15.4**
    - _Requirements: 13.4, 15.4_

- [x] 40. Checkpoint — Onboarding and verification complete
  - Run the full partner onboarding → document submission → automated precheck → human approval → listing published flow against local Postgres
  - Confirm Aadhaar gate, face liveness gate for high-risk categories, and listing publication gate all enforce correctly
  - Ask the user if questions arise.
  - [x] Gates confirmed via unit/property tests (verification + listing publication + admin review): 35 focused tests green
  - [x] Ran all 12 migrations + catalog/vertical-slice seed against Docker Postgres on `localhost:5432` (7 categories, 3 demo partners, 2 published listings)
  - [x] Vertical-slice seed now creates/upgrades `partner_service_enrollments` to `status = 'approved'` for each published listing (Req 13.4 / 15.4); re-seed applied 2 enrollments
  - [x] Local DB target confirmed: Docker Compose `localcrew-postgres` (+ `localcrew-redis`) on `localhost:5432` / `6379` — use this exclusively
  - [ ] Pending sub-task: Full HTTP E2E against running API — onboarding → Aadhaar/DigiLocker submit → precheck → admin review (secondary for high-risk) → `publishListing`

---

### Phase 4: Availability & Bookings

- [x] 41. Implement Staff, Skills, Work Schedules, and Availability Snapshot entity models
  - Write TypeORM entities for `staff`, `staff_skills`, `work_schedules`, `availability_snapshots`
  - Write migration creating these four tables
  - _Requirements: 11, 12, 19_

- [x] 42. Implement Resource Reservation entity model and transactional locking
  - Write TypeORM entity for `resource_reservations` with the index on `(resource_type, resource_id, start_time, end_time)`
  - Write migration
  - Implement `AvailabilityService.reserveResources` using `SELECT ... FOR UPDATE` within a TypeORM transaction; check for overlapping confirmed reservations; throw `ReservationConflictError` on conflict
  - Implement cross-category capacity decrement atomically within the same transaction (Req 11.5)
  - _Requirements: 11.1, 11.5_

  - [x]* 42.1 Write property test for no double-booking
    - **Property 5 (partial): No double-booking** — generate sets of overlapping and non-overlapping reservation requests for the same resource; assert that no two confirmed reservations share a time window; assert the second concurrent request returns `409 RESERVATION_CONFLICT`
    - **Validates: Requirements 11.1, 11.5**
    - _Requirements: 11.1, 11.5_

- [x] 43. Implement reservation auto-expiry background job
  - Install `@nestjs/bull` and `bull` (or `bullmq`); connect to Redis
  - Register a `ReservationExpiryJob` that runs every 60 seconds; queries `resource_reservations` where `status = 'held'` and `expires_at < NOW()`; transitions them to `released` and restores capacity
  - Emit a domain event `reservation.expired` after each release
  - _Requirements: 11.2_

- [x] 44. Implement density-based time slot calculation
  - Implement `AvailabilityService.getTimeSlots` following the pseudocode in the design document: find providers in geo-cluster, compute free windows including prep time and travel buffer, merge windows, calculate density, generate slots with duration 30/60/90 minutes based on density
  - Assert that generated slots never have a start time in the past
  - Expose `GET /v1/availability/slots?category=&location=&date=`
  - _Requirements: 11.4, 11.6_

  - [x]* 44.1 Write property test for slot generation
    - **Property 5 (partial): Density-based slots never in the past** — generate arbitrary query dates including past dates; assert all returned slots have `startTime >= NOW()`
    - **Validates: Requirements 11.6**
    - _Requirements: 11.6_

- [x] 45. Implement availability truth labels and stale snapshot detection
  - Implement `AvailabilityService.getAvailabilitySnapshot` returning one of: `available`, `busy`, `reserved`, `offline`, `paused`, `unknown`
  - Implement stale detection: if `source = 'check_in'` and `last_updated_at < NOW() - INTERVAL '15 minutes'`, return status as `stale` (never `available`) and include `last_updated_at` in the response
  - The API layer enforces the 15-minute stale window; clients may not override it
  - Expose `GET /v1/providers/:id/availability`
  - _Requirements: 12.1, 12.2, 12.3, 12.4_

  - [x]* 45.1 Write integration test for stale availability enforcement
    - Insert a check-in snapshot; advance mock time 16 minutes; assert the API returns `stale`, not `available`
    - _Requirements: 12.2_

- [x] 46. Implement Work Session timer (manual + auto-consent)
  - Implement `BookingService.startWorkSession` and `stopWorkSession`
  - Automatic start requires `trigger = 'auto_consent'` with the partner having previously granted consent; manual start uses `trigger = 'manual'`
  - On stop, compute `duration_seconds = ended_at - started_at`; store in `work_sessions`
  - Implement `time_adjustments`: supervisor can correct duration with a mandatory `reason`; original values preserved
  - Expose `POST /v1/bookings/:id/work-sessions` and `PUT /v1/bookings/:id/work-sessions/:sessionId/stop`
  - _Requirements: 18.2, 18.3, 18.4_

- [x] 47. Implement QR code arrival verification
  - Implement `GET /v1/bookings/:id/arrival-qr`: generate a one-time token (UUID), hash it, store in `booking_arrival_tokens` with `expires_at = NOW() + INTERVAL '15 minutes'`; return the raw token to the Customer App for QR display
  - Implement `POST /v1/bookings/:id/arrival-verify`: hash the submitted token, look up `booking_arrival_tokens`; reject if `used_at IS NOT NULL` (token reuse) or `expires_at < NOW()` (expired); on success set `used_at = NOW()` atomically and transition booking to `ARRIVED`
  - Write migration for `booking_arrival_tokens` table
  - _Requirements: 18.7, 18.8_

  - [x]* 47.1 Write integration test for arrival token lifecycle
    - Assert: generate token → first scan succeeds → second scan of same token returns rejection with correct error
    - Assert: generate token → advance mock time past `expires_at` → scan returns expiry rejection
    - _Requirements: 18.7, 18.8_

- [x] 48. Implement completion proof upload gate
  - Write TypeORM entity and migration for `partner_completion_proofs`
  - Implement `POST /v1/bookings/:id/completion-proof`: accept image URL (upload handled by UploadModule in Phase 5); insert `partner_completion_proofs` row
  - Enforce in `BookingService.transitionBooking`: the `IN_PROGRESS → SERVICE_MARKED_COMPLETE` transition is rejected unless at least one `partner_completion_proofs` row exists for the booking
  - _Requirements: 18.6_

- [x] 49. Implement Recurring Booking Plan engine (basic scheduler)
  - Implement `BookingService.createRecurringPlan` inserting a `recurring_booking_plans` row with the requested `cadence` and `schedule`
  - Implement a background job (`RecurringPlanSchedulerJob`) that runs daily: for each `active` plan, checks whether the next occurrence needs a booking created and inserts it
  - Support `skip`, `pause`, and `reschedule` mutations on the plan; each updates `next_occurrence` and decrements/restores capacity
  - _Requirements: 34.3, 59.1, 59.2_

- [x] 50. Checkpoint — Availability and booking operations complete
  - Run the full booking lifecycle: create booking → reserve staff → EN_ROUTE (car driver) → scan QR → ARRIVED → start work session → SERVICE_MARKED_COMPLETE (upload proof) → CUSTOMER_CONFIRMED → CLOSED
  - Run concurrent reservation stress test: 10 parallel requests for the same staff member; assert exactly 1 succeeds
  - Ask the user if questions arise.
  - [x] Lifecycle covered in `test/checkpoint-50-booking-ops.spec.ts` (create → reserve → EN_ROUTE → QR ARRIVED → work session → proof → CUSTOMER_CONFIRMED → CLOSED)
  - [x] Concurrent stress: 10 parallel overlapping `reserveResources` → exactly 1 success, 9× `RESERVATION_CONFLICT`
  - [x] Follow-up: multi-worker agent capacity — one reserved worker no longer marks the whole partner busy; `reserveResources({ partnerId })` / `POST /v1/bookings/:id/assignments` fall back to another active worker (Req 11.3)

---

### Phase 5: Finance & Payments

- [x] 51. Implement Ledger entity models and migrations
  - Write TypeORM entities for `ledger_accounts`, `ledger_entries`, `payment_intents`, `payouts`
  - Write migration creating these four tables; add a database constraint `CHECK (amount_paise > 0)` on `ledger_entries`
  - Implement `FinanceService.createLedgerEntry`; throw on any attempt to pass a non-integer `amountPaise` value
  - Prohibit `UPDATE` and `DELETE` on `ledger_entries` at the application layer with a TypeORM `@BeforeUpdate` and `@BeforeRemove` guard throwing a domain error
  - _Requirements: 20.3, 20.4, 39.3_

  - [x]* 51.1 Write property test for financial invariants
    - **Property 4 (partial): Paise integers and double-entry balance** — generate arbitrary sets of debit/credit entry inputs including floats and negative numbers; assert all floats are rejected; assert that for any sequence of credit/debit operations on a balanced account the debit sum equals the credit sum; assert wallet balance never goes negative
    - **Validates: Requirements 20.3, 20.4, 39.3**
    - _Requirements: 20.3, 20.4, 39.3_

- [x] 52. Implement Payment Gateway integration (Razorpay stub → real)
  - Create `PaymentGateway` interface; implement `StubPaymentGateway` that records a `payment_intents` row with `status = 'captured'` without making real charges (Phase 1 stub per Req 63.3)
  - Implement `POST /v1/payments/create` and `POST /v1/payments/webhook`
  - Webhook handler verifies signature (stubbed as always-valid in Phase 1); processes events idempotently using `gateway_order_id` as deduplication key (Req 40.2)
  - Keep offline/cash out of this path: cash, offline UPI, and card collected outside the gateway are recorded only via partner-declared payment (Task 55), never as `payment_confirmed_by_gateway`
  - _Requirements: 40.1, 40.2, 40.5_

- [x] 53. Implement regulated escrow for confirmed bookings
  - On `CONFIRMED` booking transition where `in_app_payments` feature flag is enabled, set `payment_intents.escrow_held = true`
  - Implement escrow release: on `CUSTOMER_CONFIRMED`, create `ledger_entries` releasing funds to partner minus platform fee and tax
  - Implement auto-release after configurable dispute window if no dispute raised
  - _Requirements: 40.4_

- [x] 54. Implement UPI e-Mandate for recurring bookings (stubbed)
  - Create `MandateProvider` interface; implement `StubMandateProvider` that returns a fixture `mandate_id` (Phase 1 stub)
  - On `RecurringBookingPlan` creation with payment enabled, call mandate provider to register; store `mandate_id` on the plan
  - Implement `POST /v1/payments/mandate/cancel` allowing the customer to cancel at any time
  - _Requirements: 40.6_

- [x] 55. Implement Partner Earnings dashboard endpoints and declared (cash/offline) payment updates
  - Expose `GET /v1/partner/earnings` returning: `gross_service_value_paise`, `platform_fees_paise`, `taxes_paise`, `refunds_paise`, `net_settlement_paise`, derived from `ledger_entries` for the authenticated partner's account
  - Implement `FinanceService.recordDeclaredPayment` for contact-first / offline collection: partner updates a booking as paid via `cash`, `upi_offline`, or `card_offline`
  - Persist payment method + label `declared_paid` on the booking/payment record; write an immutable `ledger_entries` row only as self-reported (never set `payment_confirmed_by_gateway` or escrow release from this path)
  - Expose `POST /v1/bookings/:id/payments/declare` (partner-authenticated); reject duplicate declare for the same booking unless an offsetting correction entry is used
  - Label self-reported payments as `declared_paid`; gateway-verified as `payment_confirmed_by_gateway` in earnings and booking payment status responses
  - Assert APIs and UI copy never present `declared_paid` as independently reconciled or gateway-confirmed (Req 40.5)
  - _Requirements: 20.1, 20.2, 40.5_

- [x] 56. Implement on-device PDF invoice generation data endpoint
  - Expose `GET /v1/bookings/:id/invoice` returning a structured `Invoice` JSON payload: job details, itemized charges, partner and customer identifiers, unique invoice number, and payment label (`declared_paid` | `payment_confirmed_by_gateway` | unpaid)
  - When payment was cash/offline, invoice must show self-reported / declared-paid wording (not gateway-confirmed)
  - The mobile app generates the PDF from this payload using a client-side PDF library (Expo Print or similar)
  - _Requirements: 20.6, 40.5_

- [x] 57. Implement Customer Wallet, Referral Program, and Coupons
  - Implement `FinanceService.getWalletBalance` and `processWalletTransaction`; wallet debit guard: reject any debit that would result in `balance < 0` before writing the ledger entry
  - Implement referral program: on first booking completion by a referee, credit both referrer and referee wallets via `ledger_entries`
  - Implement coupon redemption with `applyCoupon`: validate expiry, usage limits, and apply best-coupon suggestion at checkout
  - Expose `GET /v1/wallet/balance`, `POST /v1/wallet/transactions`, `POST /v1/coupons/apply`
  - _Requirements: 41.1, 41.2, 41.3, 41.4, 41.5_

  - [x]* 57.1 Write property test for wallet debit guard
    - **Property 4 (partial): Wallet balance non-negative** — generate arbitrary sequences of credit and debit operations; assert no debit succeeds if it would bring balance below zero; assert balance after each operation is consistent with entries
    - **Validates: Requirements 41.4**
    - _Requirements: 41.4_

- [x] 58. Implement UploadModule with file validation, private/public S3 buckets
  - Create `UploadService` with `validateAndPresignUpload`: check MIME type allowlist, enforce file size limit (10 MB for documents, 5 MB for photos), generate presigned S3 PUT URL
  - KYC documents (evidence_type in `aadhaar`, `pan`, `driving_license`, `facility_registration`) go to the private bucket; portfolio and listing photos go to the public bucket
  - Strip EXIF metadata from images before storing (using `sharp` or `exifr`)
  - Assert that application logs contain no private S3 bucket URLs for KYC documents
  - Expose `POST /v1/uploads/presign`
  - _Requirements: 50.1, 50.2, 50.3, 50.4_

- [x] 59. Checkpoint — Finance and payments complete
  - Run the payment flow: create booking → confirmed → payment captured → SERVICE_MARKED_COMPLETE → CUSTOMER_CONFIRMED → escrow released → ledger balanced
  - Run the cash/offline flow: create booking → partner `POST /v1/bookings/:id/payments/declare` with method `cash` → assert status `declared_paid`, ledger self-reported only, and responses never claim gateway confirmation
  - Run wallet debit guard test: credit 100 INR → attempt 101 INR debit → verify rejection and balance unchanged
  - Ask the user if questions arise.

---

### Phase 6: Partner App — Full Operations

- [x] 60. Build Partner App React Native + Expo project skeleton
  - Initialize `apps/partner-mobile` with `create-expo-app` using the New Architecture (Bridgeless mode enabled in `app.json`)
  - Configure `@react-navigation/native` with typed stack and bottom-tab navigators
  - Install `expo-secure-store`, `react-native-mmkv`, `@reduxjs/toolkit`, `@tanstack/react-query`
  - Set up Redux store with typed hooks; configure TanStack Query with 3-retry backoff
  - Set up EAS Build config (`eas.json`) for `development`, `staging`, `production` profiles
  - _Requirements: 55.1, 55.2, 55.3, 55.5_

- [x] 61. Implement auth feature module in Partner App
  - Build OTP request and verify screens with phone number input, OTP input, and error/loading states
  - Store access and refresh tokens in `expo-secure-store`
  - Implement silent token refresh on 401; on refresh failure, clear credentials and return to login screen, preserving navigation state in `react-native-mmkv`
  - _Requirements: 2.1, 2.2, 55.3_

- [x] 62. Implement Partner App duty toggle with Notifee Foreground Service
  - Install `@notifee/react-native`; configure `FOREGROUND_SERVICE_LOCATION` channel on Android
  - Build the On Duty / Off Duty toggle UI; on activation, start the Notifee foreground service with a persistent notification displaying "Local Crew — On Duty"
  - Request `ACCESS_BACKGROUND_LOCATION`, `FOREGROUND_SERVICE_LOCATION`, and `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` permissions on first On Duty toggle
  - Handle OEM-specific battery optimization prompts: deep-link to Xiaomi MIUI AutoStart settings, Vivo/iQOO background app permission, Samsung Device Care battery settings
  - Expose `PUT /v1/partner/duty` backend endpoint toggling the partner's on-duty state; write `partner_duty_sessions` row
  - _Requirements: 17.4, 17.5, 18.5_

- [ ] 63. Implement GPS streaming during On Duty
  - **HELD / DEFERRED (cost):** Do not implement until explicitly approved. Live GPS is expensive (device battery, maps, telemetry storage). On Duty remains an availability toggle without coordinate streaming.
  - While the foreground service is active, capture GPS coordinates every 30 seconds using `expo-location` with `accuracy: BestForNavigation`
  - POST each ping to `POST /v1/partner/locations/active`; write to `partner_location_pings` table
  - Write `partner_duty_sessions` migration and entity
  - Write `partner_location_pings` migration and entity with GIST index
  - Assert via API test that GPS coordinate history is not accessible when `ended_at IS NOT NULL` (Off Duty)
  - _Requirements: 17.5, 18.5_

  - [ ]* 63.1 Write privacy test for location telemetry
    - **HELD / DEFERRED** with Task 63 (GPS cost hold)
    - **Property 8 (partial): GPS coordinates inaccessible when Off Duty** — assert `GET /v1/search/providers` responses contain no GPS coordinates; assert the partner location endpoint returns 403 when duty session is closed
    - **Validates: Requirements 18.5, Correctness Property 8**
    - _Requirements: 18.5_

- [x] 64. Implement Lead feed and notification in Partner App
  - Build the lead feed screen showing incoming leads with requirement summary and SLA countdown timer
  - Connect to Socket.io `lead_routed` event; show a push notification on new lead (FCM stubbed — in-app banner in this phase)
  - Build lead detail screen with accept, decline with reason, quote, and suggest alternate slot actions
  - Display minimal customer data until authorized disclosure; phone number masked
  - _Requirements: 16.1, 16.2, 16.3_

- [x] 65. Implement arrival verification in Partner App (QR + 3-digit code + manual override)
  - Install `expo-camera` with barcode scanning (on-device, no network needed for the scan)
  - Extend `GET /v1/bookings/:id/arrival-qr` to also return a shareable 3-digit `arrivalCode` (hashed at rest); extend `POST /v1/bookings/:id/arrival-verify` with `method`: `qr` | `code` | `manual_override`
  - Build arrival verify screen with three options: Scan QR → auto-submit token; Enter 3-digit code (for booked-for-someone / verbal share); Manual identity confirm with reason + explicit confirmation
  - Display success (booking transitions to `ARRIVED`) or error (expired/already-used/invalid code) with appropriate messaging
  - Note: which methods are offered in production is admin-controlled via Feature Flags (Task 101 / 101.1) — Enable/Disable in Admin CRM
  - _Requirements: 18.7, 18.8_

- [x] 66. Implement job lifecycle UI and work session timer in Partner App
  - Build the active job screen with the full booking state machine UI: accept → assigned → (en route if applicable) → arrived → start work session → pause/resume → SERVICE_MARKED_COMPLETE
  - Display work session timer counting up from start
  - Implement completion proof screen: open Camera2 via `expo-camera` → capture photo → crop via `expo-image-manipulator` → upload via presigned URL → call `POST /v1/bookings/:id/completion-proof`
  - Add “Mark paid” action for cash/offline collection: partner selects `cash` | `upi_offline` | `card_offline` → calls `POST /v1/bookings/:id/payments/declare` → show status as Declared paid (not gateway-confirmed)
  - Added `GET /v1/partner/bookings` job feed + Jobs tab navigator (list → active job → arrival / proof / declare paid)
  - _Requirements: 18.1, 18.2, 18.6, 20.1, 20.2, 40.5_

- [ ] 67. Implement face liveness detection in Partner App (ML Kit on-device)
  - **HELD / DEFERRED:** Do not implement until explicitly approved. Face liveness can land in a later verification hardening pass.
  - Install `@react-native-ml-kit/face-detection`
  - Build the face liveness screen: activate front camera → detect eye blink, head movement (ML Kit FaceDetector with `CLASSIFICATION_MODE_ALL`) → confirm liveness locally → capture selfie frame → upload to `POST /v1/verification/face/liveness`
  - Display clear liveness challenge instructions; on failure, show retry prompt
  - _Requirements: 14.8_

- [x] 68. Implement Partner availability management UI
  - Build screens for: toggle accepting new jobs, set working hours, set vacation dates, define locality and radius
  - For organization partners, build staff roster view with skills, shifts, and coverage management
  - Connect to `PUT /v1/partner/availability` and team management endpoints
  - Added `GET/PUT /v1/partner/availability`, `GET /v1/partner/team`, `POST /v1/partner/staff`, and staff skills/shifts/coverage/status endpoints; Availability tab in Partner App
  - _Requirements: 17.1, 17.2, 17.3, 17.4_

- [x] 69. Implement offline queue for lead acceptance and booking transitions in Partner App
  - When a mutation (lead accept, booking transition) is submitted while offline, enqueue the action in `react-native-mmkv` with its idempotency key
  - On network restoration (detected via `@react-native-community/netinfo`), replay queued actions in FIFO order
  - Assert in tests that replayed actions preserve idempotency keys and produce no duplicate rows
  - Wired `respondToLead` + `transitionBooking` through offline-aware helpers; stable idempotency keys; NetInfo flush on restore
  - _Requirements: 55.3, 55.4_

- [x] 70. Checkpoint — Partner App operational core complete
  - Full partner journey: install app → OTP login → KYC stub → go On Duty → receive lead via Socket.io → accept lead → navigate to job → scan QR / 3-digit code / manual → start work session → upload completion proof → mark paid via cash (declared) → job closed (`SERVICE_MARKED_COMPLETE` + declared paid)
  - Verified wired path across Partner App + API; added missing KYC/onboarding stub gate (`KycStubScreen` → `GET/POST /v1/partner/onboarding`) so duty/jobs have a partner profile
  - Held (not gaps): GPS streaming (63/63.1), face liveness (67), live customer tracking (79)
  - Ask the user if questions arise.

---

### Phase 7: Customer App & Real-Time Features

- [x] 71. Build Customer App React Native + Expo project skeleton
  - Initialize `apps/customer-mobile` with the New Architecture enabled (`newArchEnabled: true`)
  - Configure navigation (typed stack + tabs), Redux Toolkit, TanStack Query (3-retry backoff), `expo-secure-store`, `react-native-mmkv`
  - Anonymous-ready shell: Home / Search / Bookings / Account tabs; auth bootstrap defaults to guest until Task 72
  - Configure EAS Build profiles matching the Partner App setup (`development` / `staging` / `production`)
  - _Requirements: 55.1, 55.2, 55.3, 55.5_

- [x] 72. Implement anonymous browsing and progressive authentication in Customer App
  - Build the category browse (`Home` → `GET /catalog/categories`) and provider search screens (`Search` / `CategorySearch` → `GET /search/providers`); fully usable without authentication
  - Progressive auth gate: Create lead / Request callback / Make booking → OTP modal when anonymous → `IntentResume` after verify (pending action preserved)
  - OTP auth module + silent refresh; Account sign-in/out; guest-first bootstrap
  - _Requirements: 3.1, 3.2_

- [x] 73. Implement provider search and discovery screens in Customer App
  - Category selection (Home) + Search/CategorySearch with filters: subcategory, radius, price band, min rating, verified-only, language
  - Location picker: GPS (expo-location), city, area/neighborhood, pincode
  - Scope-labeled verification badges from approved evidence (`Identity reviewed`, `Driving license verified`, …); never a universal "100% safe" badge
  - Availability freshness: `availabilityStatus`, `lastUpdatedAt`, `isStale` (15-min check-in window) on search results + detail
  - Extended `GET /v1/search/providers` query/result contract; search tests green (6/6)
  - _Requirements: 4.2, 4.3, 5.2, 12.3, 12.4, 15.1, 15.2_

- [x] 74. Implement Lead creation flow in Customer App
  - Conversational stepper (`LeadCreateScreen`) loads questions from `GET /v1/catalog/categories/:id`; supports `showWhen` conditionals + ETA; progressive auth resumes into this flow
  - Image attachment via `expo-image-picker` → compress → `POST /uploads/presign` (`lead_attachment`) → PUT; MMKV local draft + server Save draft; preview before submit
  - Client-generated `Idempotency-Key` held constant across draft/submit retries
  - API: question schema `showWhen` / `estimatedMinutes`; validator skips hidden conditionals; seed examples on electrical + car_drivers
  - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5, 7.6_

- [x] 75. Implement real-time lead and booking status updates in Customer App
  - Socket.io on app foreground (`useCustomerRealtime`); JWT joins `user:{customerId}` server-side; disconnects in background
  - `lead_status_changed` → invalidate leads query + toast; `booking_status_changed` → invalidate bookings/timeline + toast
  - Bookings tab lists leads + bookings; `BookingTimelineScreen` shows status history live
  - Payment labels distinct: `declared_paid` (cash/offline, partner-reported, not reconciled) vs `payment_confirmed_by_gateway`
  - Added `GET /v1/leads` and `GET /v1/bookings` customer feeds (bookings include paymentStatus)
  - _Requirements: 10.1, 16.1, 20.2, 40.5_

- [x] 76. Implement Customer-to-Partner real-time chat
  - Set up Socket.io `ChatGateway` with `join_room(leadId | bookingId)` and `send_message` events
  - Implement `ChatService.sendMessage`, `getRoomMessages` (cursor paginated), `disableRoom` on terminal state
  - Write TypeORM entity and migration for `chat_rooms` and `chat_messages`
  - Assert API responses contain no customer `phone_e164` in message body payloads
  - Build chat screens in both Customer App and Partner App with message list, text input, and image sharing
  - Expose `GET /v1/chat/rooms/:id/messages` and `POST /v1/chat/rooms/:id/messages`
  - Notes:
    - API: `ChatModule` with rooms/messages entities, migration `1700000000023`, REST `POST /chat/rooms`, `GET|POST /chat/rooms/:id/messages`, Socket `join_room` / `send_message` / `chat_message`
    - Lifecycle listener disables rooms on terminal lead/booking status; `chat_image` upload purpose; presenter strips phone fields
    - Customer + Partner `ChatScreen` with text/image, entry from Activity/Timeline and Lead detail/Active job
    - `apps/api/test/chat.spec.ts` covers send, pagination, no `phone_e164`, disabled room blocks send
  - _Requirements: 43.1, 43.2, 43.3, 43.4, 43.5, 43.6_

- [x] 77. Implement In-App Customer Support Chat
  - Add a `support` room type in `ChatGateway` routing messages to an admin support agent queue
  - Build support chat screens in Customer App and Partner App with quick-reply templates
  - Expose escalation path to WhatsApp: provide a WhatsApp deep-link CTA in the support chat UI
  - Maintain support case history associated with each user, viewable in Admin CRM
  - Notes:
    - Migration `1700000000024` adds support rooms (requester, queue_status, assigned agent); sender role `support`
    - REST: `POST /chat/rooms { support: true }`, templates/whatsapp/cases; Admin queue claim/resolve/messages
    - Socket: admins join `support:queue`; `support_queue_updated` + user-room agent replies
    - Customer + Partner `SupportChatScreen` (templates, WhatsApp CTA, history); Account entry
    - Tests: `support-chat.spec.ts` + `chat.spec.ts` (10/10)
  - _Requirements: 42.1, 42.2, 42.3, 42.4, 42.5_

- [x] 78. Implement Socket.io Redis adapter for multi-instance broadcasting
  - Install `@socket.io/redis-adapter`; configure the adapter in `RealtimeGateway` using the existing Redis connection
  - Write a multi-instance smoke test: two NestJS instances each with a connected client; message sent from instance 1 is received by client on instance 2
  - Notes:
    - `RedisIoAdapter` in `realtime/redis-io.adapter.ts` uses `REDIS_HOST`/`REDIS_PORT` (same as BullMQ); wired in `main.ts` for all gateways
    - Smoke test `test/redis-socket-adapter.spec.ts`: two Socket.io servers + Redis adapter; emit from instance 1 received on instance 2 (skips if Redis unreachable)
  - _Requirements: 1.1_

- [ ] 79. Implement live partner GPS tracking for Car Drivers and Ambulance (Google Maps)
  - **HELD / DEFERRED (cost):** Same GPS cost hold as Task 63 — do not implement until explicitly approved.
  - Add `MapsProvider` interface; implement `GoogleMapsProvider` using the Google Maps Directions API for route polylines (guarded by `car_drivers` or `ambulance` category check)
  - Customer App: when booking is in `EN_ROUTE` or `IN_PROGRESS` for Car Driver or Ambulance category, display Google Maps with partner's real-time location updated via Socket.io `partner_location_updated` events, route polyline, and ETA
  - Partner App: stream GPS to `POST /v1/partner/locations/active` only when On Duty (already implemented in Phase 6)
  - GPS tracking must NEVER activate for home-service categories (electrical, plumbing, cleaning, paint_artists, photographers, interior_designers)
  - Display visible tracking indicator to both customer and partner while tracking is active
  - _Requirements: 10.6, 36, 62.5, 62.6_

- [x] 80. Checkpoint — Customer App and real-time features complete
  - Full customer journey: browse anonymously → authenticate → submit lead → real-time lead status updates → chat with partner → booking → live tracking (car driver flow) → partner declares cash paid → customer sees `declared_paid` → confirm completion
  - Ask the user if questions arise.
  - Notes (checkpoint sign-off):
    - **PASS:** anonymous browse, progressive OTP, lead submit, realtime lead/booking toasts, partner chat, support chat, Redis multi-instance sockets, `declared_paid` labels, customer confirm completion (`SERVICE_MARKED_COMPLETE` → `CUSTOMER_CONFIRMED`)
    - **PASS (added for checkpoint):** customer `BookingCreateScreen` → `POST /bookings`; timeline Confirm completion CTA
    - **HELD:** live car/ambulance GPS tracking (Task 79 / same cost hold as 63) — not required to unblock Phase 8
    - Task 79 left unchecked until GPS hold is explicitly lifted

---

### Phase 8: Seven Service Categories

- [x] 81. Implement Electrical Works category questionnaire and partner profile schema
  - Write full `question_schema` JSON for the Electrical Works category v1: fault/installation type, symptoms, urgency, property type, optional photos, location, desired time
  - Extend `service_listings` with electrical-specific profile fields via JSONB `extra_profile` column: skills, license/competency evidence, experience, staff count, operating area, visit fee, emergency availability, safety equipment declaration, warranty policy
  - Add an optional safety message display configuration for high-risk electrical work
  - Seed one DEMO electrical partner in Sircilla with realistic (fake) profile data
  - _Requirements: 32.1, 32.2, 32.3, 32.4, 32.5_

- [x] 82. Implement Plumbing Works category questionnaire and partner profile schema
  - Write full `question_schema` JSON for Plumbing: problem type, optional photo/video, urgency, severity, location
  - Profile fields: specialties, crew, tools, materials handling, estimated visit fee, warranty period, work zones
  - Configure refund and dispute SLA for plumbing complaints in the category policy
  - _Requirements: 33.1, 33.2, 33.3, 33.4_

- [x] 83. Implement Cleaning & Appliance Care category with three subcategories
  - Write separate `question_schema` JSON entries for house cleaning, AC cleaning/service, and water purifier servicing (each schema is a subcategory config within `category_policy_versions`)
  - House cleaning schema: property type, rooms, area/size, dirt level, supplies, duration (Full Day / Half Day), visit frequency, date
  - AC service schema: AC type, count, tonnage, access/height, symptoms, tools, additional charges
  - Water purifier schema: type, brand, filter/membrane replacement, sanitization, leakage, installation, model, TDS (optional), symptoms, expected parts
  - Partner profile: agency with staff and supervisors OR technician team OR individual specialist; supply and equipment checklist, crew count, travel time
  - Implement before/after media upload with explicit customer permission flag
  - _Requirements: 34.1, 34.2, 34.3, 34.4, 34.5, 34.6, 34.7_

- [x] 84. Implement Car Driver Services category with license compatibility enforcement
  - Write `question_schema` for Car Drivers: trip type (one-way, local hourly, outstation, multi-day), pickup/drop-off, date/time, duration, vehicle ownership (own/rented), vehicle class, license/experience filters, language preferences
  - Implement license compatibility check in `SearchService` via `driverMatchesRequestedVehicleClass`: keep drivers whose `permittedVehicleTypes` include the requested `vehicleClass`; **empty/missing permitted types fail closed** (excluded when filter is set)
  - Display "Driver only" vs "Vehicle included" distinction clearly in search results (`offerType`)
  - Partner profile fields: identity, photo, license number (last digits only for display), issuing authority, license class endorsements, expiry, permitted vehicle types, manual/automatic proficiency, languages, experience, service area, pricing, breaks, travel constraints, business phone (contact-first)
  - Questionnaire: `vehicle_class` is body style only; transmission is a separate optional field
  - _Requirements: 35.1, 35.2, 35.3, 35.4, 35.5, 35.6_
  - _Verified via `phase8-categories.spec.ts` Task 84 (compatibility helper + seed/UI labels)._

- [x] 85. Implement Ambulance Directory category with contact-first flow and safety restrictions
  - Write `question_schema` for Ambulance: emergency/non-emergency selection, transport type, pickup, destination, wheelchair/stretcher needs, time, attendant needs, operator
  - Contact-first UX (Customer App): nearby list from auto-detected location, manual city/area select, or profile location; list Organization owners (single owner-driver or owner + multiple vehicle Staff); primary CTA **Direct Call**, secondary **Request callback**; do not require full booking to connect
  - **Platform rule (Req 6.4–6.6):** the same contact-first Direct Call / Request Callback / pending-confirmation contact-case model applies to **all service categories except Hospital** (electrical, plumbing, cleaning, car drivers, ambulance, paint artists, photographers, interior designers). Hospital remains informational (facility + best services + optional enquiry) — see Task 86.
  - Wire Direct Call to contact reveal (`POST /v1/providers/:id/contact-view`) then `tel:` dial; never auto-mark BOOKING `CONFIRMED` from dial alone (Req 10.5 / 36.14–36.15). API rejects contact-view for hospital listings.
  - On contact reveal: create/update a contact case or LEAD in pending-confirmation. Timed confirmation nudges, dual-party confirm→BOOKING, and full Callback Request API remain Task **92.1**.
  - Safety restrictions at the API level: while `ambulance_full_booking_lifecycle` is disabled, reject ambulance transitions that imply live dispatch confirmation (including `EN_ROUTE`) from contact-only paths; when the flag is enabled later, optional `EN_ROUTE` remains category-gated and GPS stays behind `live_partner_tracking_maps` (Task 79 held)
  - Display prominent emergency banner with 112 and 108 numbers on ambulance browse/detail screens (always visible, including anonymous)
  - Block display of unconfirmed claims in `service_listings` for ambulance: `available_now_claims`, `icu_capability_claims`, `doctor_onboard_claims` must be `null` or explicitly verified
  - Ambulance KYC profile fields (vehicle docs, insurance, equipment, crew certs) on `extra_profile`; full Admin_CRM review UI + expiry reminder jobs remain Phase 10 / Task 100+ (seed + claim hide supported now)
  - _Requirements: 6.4–6.6, 36.1–36.19, 10.5, 45.2_

- [x] 86. Implement Hospital Discovery category with static bed capacity and no live claims
  - Write `question_schema` for Hospital: optional appointment inquiry form
  - Informational listing only (Req 6.6 / 37.8): show specialties, facility/best services, static beds, visiting hours; optional enquiry + simple support dial — **no** contact-first pending-confirmation contact case (unlike other categories)
  - Implement hard block in search result serializer (`toHospitalSearchExtraProfile`): `available_beds_live`, `icu_available`, `best_hospital_claim`, `emergency_admission_assurance` (and camelCase variants) must NEVER appear in API responses for the hospital category
  - Allow `total_beds` / `totalBeds` as a static integer field (read from partner profile / branch, not live)
  - Support multiple branches independently via `organization_branches`; expose `branches[]` on hospital search results (static beds only)
  - DEMO: Lotus org seeds two branches (Sircilla Main + Chandurthi Road)
  - Implement emergency query guidance: redirect to hospital support contact, never claim nearby beds are available
  - _Requirements: 37.1–37.8, 6.6_
  - _Verified via `phase8-categories.spec.ts` Task 86 (serializer allow-list + informational seed flags)._

- [x] 87. Implement Paint Artists category with atomic equipment reservation (+ Photographers contact-first)
  - Write `question_schema` for Paint Artists (`paint_artists`): work type, property type, area, preferred start, surface condition, budget band
  - Implement atomic crew + equipment reservation in `AvailabilityService.reserveResources`: all required resources are reserved in a single transaction; if any resource conflicts, the entire reservation fails (no partial success)
  - Wire booking flow: `CreateBookingDto.equipmentIds` / `AssignStaffDto.equipmentIds` → `reserveResources({ equipmentIds })` in the same call as staff; paint artists can also derive deterministic IDs from listing `instrumentsOrEquipment` via `resolveArtistEquipmentIds`
  - Implement deterministic equipment conflict detection: when two bookings require overlapping equipment at the same time, the second booking must receive `409 RESERVATION_CONFLICT`
  - Paint Artist profile fields: portfolio, crew roster, paint specialties, equipment, travel limits, setup time, package inclusions, media rights/consents, quote expiry, cancellation terms, business phone (contact-first)
  - Add Photographers category (`photographers`) with contact-first Direct Call / Request Callback workflow matching Car Drivers & Ambulance (Req 38A); DEMO partner in Sircilla
  - Add Interior Designers category (`interior_designers`) with the same contact-first workflow (Req 38B); DEMO partner in Sircilla
  - _Requirements: 38.1–38.5, 38A.1–38A.5, 38B.1–38B.5_
  - _Verified via `phase8-categories.spec.ts` Task 87 (paint artists + photographers + interior designers + atomic reservation)._

- [x] 88. Checkpoint — All service categories complete
  - Run category-specific questionnaire validation for each category (electrical, plumbing, cleaning, car_drivers, ambulance, hospital, paint_artists, photographers, interior_designers) with valid and invalid sample inputs
  - Assert ambulance safety restrictions block unconfirmed claims
  - Assert ambulance / photographers / interior designers contact-first: Direct Call preferred, dial/callback does not auto-CONFIRM booking, 112/108 banner visible anonymously for ambulance
  - Assert hospital category never returns live bed availability in API responses
  - Ask the user if questions arise.
  - _Verified via `apps/api/test/phase8-categories.spec.ts` (Sircilla DEMO geography)._

---

### Phase 9: Notifications & Communications

- [x] 89. Implement push notification delivery via FCM (Phase 1: stub → real)
  - Create `PushProvider` interface; default `StubPushProvider` when `USE_STUB_PUSH=true`; `FcmPushProvider` via `firebase-admin` when stub is off
  - Implement `NotificationService` consuming domain events from `EventEmitter2`: `lead.routed`, `lead.status_changed`, `booking.status_changed`, `verification.status_changed`, `chat.message_received` (from `chat.message_created`)
  - For each event, look up the recipient's `devices.push_token`, send the notification
  - Implement notification deduplication: within a 60-second window, do not send the same event type for the same entity twice to the same device
  - Emit `verification.status_changed` from `VerificationService.transitionCase`
  - _Requirements: 44.1, 44.2, 44.3_
  - _Verified via `apps/api/test/notification-push.spec.ts`._

- [x] 90. Implement SMS notification delivery (pluggable provider)
  - Pluggable SMS: `StubSmsProvider` (default `USE_STUB_SMS=true`) or real `Msg91SmsProvider` / `TwilioSmsProvider` via `SMS_PROVIDER=msg91|twilio`
  - Implement SMS fallback for time-critical push failures: if FCM delivery fails after one retry (or no push token), automatically send SMS for `new_lead` (SLA countdown on `lead.routed`) and `partner_arrived` (`booking` → `ARRIVED`, customer only)
  - _Requirements: 44.1, 44.2_
  - _Verified via `apps/api/test/notification-sms.spec.ts` (+ push suite)._

- [x] 91. Implement quiet hours enforcement and notification privacy
  - In `NotificationService.shouldSend`, check the recipient's timezone and enforce quiet hours (10 PM – 8 AM IST by default; `QUIET_HOURS_*` env configurable per Req 29.1) for non-urgent marketing and operational nudges
  - Urgent notifications (new lead, booking arrived, partner dispatched / `EN_ROUTE`) bypass quiet hours
  - Strip sensitive categories (health, home address, government ID, GPS/phone) from push data; use generic locked-screen titles/bodies via `sanitizePushPreview`
  - _Requirements: 44.4, 44.5_
  - _Verified via `apps/api/test/notification-quiet-hours.spec.ts`._

- [x] 92. Implement Contact Disclosure (CONTACT_VIEW) recording
  - Implement `ContactViewService.recordContactView` (Lead module): insert `contact_views` row with the business-approved contact number only; never expose `users.phone_e164` via this endpoint
  - Assert that no downstream analytics metric treats a `contact_views` row as equivalent to a completed callback or lead conversion (`contact-view.analytics.ts`)
  - Expose `POST /v1/providers/:id/contact-view`
  - Create or update pending-confirmation LEAD on reveal; hospital listings rejected with `HOSPITAL_INFO_ONLY`
  - Customer App: **Direct Call** button on provider detail (contact-first categories); on success open `tel:` with disclosed business number and surface pending confirmation case
  - _Requirements: 6.1, 6.2, 6.3, 45.1, 45.2, 36.11, 36.14, 36.15_
  - _Verified via `apps/api/test/contact-view.spec.ts`._

- [x] 92.1 Implement Callback Request API and contact confirmation nudges
  - Implement `CallbackService` lifecycle: `CALLBACK_REQUESTED` → ACKNOWLEDGED / ATTEMPTED / REACHED / UNREACHABLE / CLOSED; `POST /v1/callbacks` + partner `POST /v1/callbacks/:id/respond`
  - Wire Customer App Request Callback (authenticated + IntentResume) to real `POST /v1/callbacks` (no Bookings stub)
  - After Direct Call / callback: schedule `ContactConfirmationNudgeJob` (`CONTACT_CONFIRMATION_NUDGE_MINUTES`); `POST /v1/contact-cases/:leadId/confirm|decline`; confirm → BOOKING + partner feedback flag
  - `StuckBookingStatusReminderJob` for ambulance / car_drivers started bookings past `STUCK_BOOKING_SLA_HOURS`
  - _Requirements: 9.1–9.4, 36.15, 36.16, 36.17, 36.18, 44.1, 60.1_
  - _Verified via `apps/api/test/callback.spec.ts` (+ contact-view)._

---

### Phase 10: Admin CRM — Full Operations

- [x] 93. Build Admin CRM Next.js application skeleton
  - Initialize `apps/admin-web` with `create-next-app` using App Router and TypeScript
  - Configure root layout with `AdminMfaGuard` (redirects to `/auth/mfa` for admin users without `mfa_verified = true`)
  - Set up TanStack Query for client-side mutations; React Server Components for initial data loads
  - Add a shared `api-client` package (Phase 1: typed fetch wrappers over the backend REST API)
  - _Requirements: 2.5, 55.1_

- [x] 94. Build Admin CRM Command Center dashboard
  - Build `/dashboard` page with live totals: pending KYC count, active leads count, unassigned leads count, overdue callbacks count, late bookings count, open complaints count
  - Each metric tile displays a data freshness indicator showing `fetched_at` with a "stale" warning if older than 2 minutes
  - Add city and service category funnels as bar charts
  - Implement incident alert banner populated from a `platform_incidents` JSONB config field
  - _Requirements: 21.1, 21.2_

- [ ] 95. Build Admin Verification Review Console
  - Build `/verification` page with filterable table of `verification_cases` by status, category, and reviewer
  - Build verification case detail view: checklist by category, side-by-side claim and document viewer (using presigned S3 URLs), human review notes, evidence provenance
  - Implement approve/reject/request-corrections form writing `verification_reviews` row and transitioning case
  - Implement secondary approver UI for high-risk categories: require a second admin to confirm before `approved`
  - Implement time-limited approvals: admin can set `expires_at` on approval for credential expiry (Req 14.4)
  - _Requirements: 24.1, 24.2, 24.3_

- [ ] 96. Build Admin Partner CRM
  - Build `/partners` table with filters: category, verification state, city, org type
  - Build partner detail page: profile, services, staff, vehicles, facilities, category eligibility matrix, verification state per category, documents list, expiry calendar, revision history, suspensions, appeals
  - Implement per-category suspend action: sets the enrollment status to `suspended` while keeping other categories active
  - _Requirements: 23.1, 23.2_

- [ ] 97. Build Admin Customer CRM
  - Build `/customers` table and customer detail page: identity and profile with masked sensitive data (phone last 4 digits visible, email domain only), interaction history (contact views, leads, bookings)
  - Implement consent request, anonymization, and deletion workflow: marks user as `anonymized`; a background job removes PII from `users`, `user_profiles` within the legal retention window
  - Build support case creation and history view associated with each user
  - _Requirements: 22.1, 22.2, 22.3, 22.4_

- [ ] 98. Build Admin Lead Routing and Booking Operations queue
  - Build `/leads` and `/bookings` pages with SLA tracking columns (time since submitted, time to SLA deadline)
  - Implement manual lead reassignment: admin selects an alternative partner and re-routes with lineage preserved
  - Implement no-show, cancellation, and dispute actions; failover path for unassigned leads
  - Implement refund initiation from dispute view; track refund status
  - Assert: admin actions never fabricate service acceptance (no synthetic `ACCEPTED` transitions)
  - _Requirements: 25.1, 25.2_

- [ ] 99. Build Admin Trust & Safety tools
  - Build `/trust-safety` page with fraud signal queue: duplicate phone numbers, duplicate bank accounts, duplicate business identifiers, perceptual document duplicates, device abuse alerts
  - Implement safety incident audit workflow: create incident → assign reviewer → document resolution
  - Implement review flag queue: suspicious review cluster alerts, anti-bribery controls (flag reviews from users who received wallet credit from the reviewed partner within 7 days)
  - _Requirements: 26.1, 26.2, 27.1, 27.2, 27.3, 56.1, 56.2, 56.3, 56.4, 56.5_

- [ ] 100. Build Admin Analytics dashboards
  - Build `/analytics` page with metric tables for: search-to-contact, search-to-lead, lead-to-accepted, booked-to-completed, response time P50/P95, fill rate, cancellation rate by reason code, retention, complaint rate, active verified supply per city/category, partner reliability score
  - Each metric definition shows: numerator, denominator, time window, source event, deduplication method, freshness
  - Medical data must NEVER appear in general analytics tables; hospital and ambulance metrics are separated into a restricted view accessible only to `ops_manager` and above
  - Implement partner-specific funnel event tables (separate from marketplace health metrics): `lead_received`, `lead_viewed`, `lead_accepted`, `lead_declined`, `job_started`, `job_completed`, `review_received`
  - _Requirements: 28.1, 28.2, 28.3, 28.4, 65.1, 65.2, 65.3, 65.4_

- [ ] 101. Build Admin Configuration management (feature enable/disable + platform settings)
  - **Admin UX for features:** On `/config/features`, show a simple list of platform capabilities — each row is a name, short description, category, and a single **Enable / Disable** toggle. Admin turns features on/off from CRM based on real operational experience (cost, abuse, rollout readiness) — no code deploy required
  - Implement Feature Flags service: `feature_flags` table (`key`, `enabled`, `description`, `category`, `updated_at`, `updated_by`); `GET/PUT /v1/admin/config/feature-flags`; read-only `GET /v1/config/feature-flags` for Customer/Partner apps (Redis-cached; request-time evaluation)
  - Seed operational flags (at minimum):
    - `arrival_verify_qr` — Partner arrival via QR scan
    - `arrival_verify_code` — Partner arrival via shareable 3-digit code
    - `arrival_verify_manual_override` — Partner manual identity confirm
    - `partner_gps_streaming` — continuous GPS while On Duty (cost-sensitive; currently held)
    - `live_partner_tracking_maps` — live map tracking for Car Drivers / Ambulance (cost-sensitive; currently held)
    - `ambulance_contact_first` — Direct Call / callback as primary Ambulance Directory actions (default **enabled**)
    - `ambulance_full_booking_lifecycle` — full in-app ambulance booking transitions including optional EN_ROUTE (default **disabled** until enabled later)
    - `in_app_payments` — in-app / escrow payment flows
  - Enforce flags in API + apps: Partner App only shows enabled arrival methods; `POST /v1/bookings/:id/arrival-verify` rejects disabled methods; GPS/tracking modules stay gated behind their flags; Ambulance Directory uses contact-first CTAs when `ambulance_contact_first` is on and rejects live-dispatch-implying transitions while `ambulance_full_booking_lifecycle` is off
  - Build rest of `/config` for: cities, geo service zones, service questionnaire CMS, cancellation policy, SLA config, notification templates, role permissions, rate limits, hidden categories, legal notices
  - Every flag toggle and config change writes an `admin_audit_events` row
  - _Requirements: 29.1, 1.4_

  - [ ] 101.1 Wire Partner App arrival UI to remote feature flags
    - Replace hard-coded method availability with `GET /v1/config/feature-flags`; hide QR / 3-digit / manual options when disabled by admin
    - Keep local safe defaults if flags endpoint is unreachable (prefer fail-closed for `manual_override` and cost-sensitive GPS flags)
    - _Requirements: 29.1, 18.7, 18.8_

- [ ] 102. Build Admin Audit Trail
  - Build `/audit` page showing `admin_audit_events` and `activity_events` in reverse chronological order with actor attribution and timestamps
  - Implement bulk identity-document export with privacy check: require `can_export_pii = true` on admin role; redact government ID numbers unless condition is met; write `admin_audit_events` row with `action = 'bulk_export'` for every export
  - _Requirements: 30.1, 30.2, 30.3_

- [ ] 103. Checkpoint — Admin CRM complete
  - Run the admin user journey: login → MFA → command center → review a partner verification case → approve → check partner listing is published → reassign a lead → resolve a dispute
  - Assert bulk export privacy checks enforce correctly
  - Ask the user if questions arise.

---

### Phase 11: Public Website & SEO

- [ ] 104. Build Public Website Next.js skeleton with SSR/SSG
  - Initialize `apps/public-web` with `create-next-app` App Router; configure SSG for static pages and SSR for dynamic provider profiles
  - Set up canonical URL generation, `robots.txt`, and dynamic `sitemap.xml` generated from live category and city data
  - Configure OpenGraph preview metadata on all pages
  - _Requirements: 46.1, 46.2_

- [ ] 105. Build service category landing pages and city/locality pages
  - Build `/[service]` (SSG with ISR) for each of the seven service categories
  - Build `/[city]/[service]` (SSG with ISR) for major cities (Hyderabad, Bengaluru, Mumbai, Delhi as initial set)
  - Avoid thin duplicate pages: each city/service combination must have substantive content (at least one real service area and FAQ entry); skip generation if no active listings exist in that city
  - Implement structured data (JSON-LD) only for pages with verified, accurate data; no fabricated star snippets
  - _Requirements: 46.1, 46.2, 46.3_

- [ ] 106. Build public provider profile pages with SSR
  - Build `/providers/[id]` using SSR (not SSG): fetch partner profile at request time so stale data is never served
  - Only render provider profiles where `partners.consent_accepted_at IS NOT NULL` (partner has consented to public profile)
  - Display verification badges, service area, working hours, review summary (count + average, no star snippet schema markup), and contact CTA
  - _Requirements: 46.1, 46.2_

- [ ] 107. Implement lead creation from Public Website
  - Build the lead creation form on the public website; submit via the shared backend API
  - Unauthenticated lead creation shows an auth modal (OTP) before submission, sharing the same auth session with the mobile apps
  - Share backend state: a lead submitted from the web is visible in the Customer App under the same account
  - _Requirements: 46.4_

- [ ] 108. Build remaining informational pages
  - Build `/faq`, `/how-it-works`, `/become-a-partner`, `/trust-and-verification`, `/policies/[slug]` (SSG)
  - Build a legally required notices page at `/legal`
  - All static pages use SSG; content is editable via the Admin CRM `Catalog_CMS` configuration (no code deploy needed for content changes per Req 29.1)
  - _Requirements: 46.1, 29.1_

---

### Phase 12: Pricing Models, Surge, and Stale Listings

- [ ] 109. Implement all pricing models in the Pricing Service
  - Implement `PricingService` supporting all ten models: `contact-only`, `inspection-fee`, `fixed-price`, `starting-at`, `hourly`, `daily`, `quote-required`, `package`, `recurring`, `informational-listing`
  - Label each displayed rate as `partner_supplied`, `platform_validated`, or `estimate` in API responses
  - _Requirements: 39.1, 39.2_

- [ ] 110. Implement surge pricing with transparent indicator
  - Implement surge price multiplier calculation: when demand (search volume) for a category+city in the current hour exceeds a configurable threshold, apply a multiplier from the category policy
  - Set `bookings.surge_multiplier` at booking creation time; it is immutable after creation
  - Display a `surge_indicator: true` label in search results and booking creation responses whenever a multiplier > 1.0 is applied
  - _Requirements: 39.4_

- [ ] 111. Implement Stale Listing Management
  - Add `last_confirmed_at`, `phone_validation_at`, `availability_heartbeat_at` columns to `service_listings`
  - Write a background job (`StaleListingJob`) running daily: listings where `last_confirmed_at < NOW() - INTERVAL '90 days'` are soft-hidden (`is_published = false`) and the partner receives a re-confirmation prompt notification
  - `SearchService` serializer includes `last_updated` and `is_stale` fields in every search result
  - _Requirements: 12.3, 64.1, 64.2_

---

### Phase 13: Testing, Hardening & Launch Prep

- [ ] 112. Write comprehensive property-based tests for all state machines and financial invariants
  - Collect all eight correctness properties from the design document into a dedicated `test/pbt/` directory
  - Use `fast-check` to implement each property as described in the design's Testing Strategy section
  - Ensure every property test covers at least 1,000 generated examples (configure `numRuns: 1000`)
  - _Requirements: 8.1, 10.1, 11.1, 14.2, 20.3, 39.3_

  - [ ]* 112.1 Write property test for state machine invariants (Lead, Booking, Verification)
    - **Properties 1, 2, 3** as defined in the design Correctness Properties section
    - **Validates: Requirements 8.1, 8.4, 10.1, 10.4, 10.6, 14.1, 14.3, 18.6**
    - _Requirements: 8.1, 10.1, 14.1_

  - [ ]* 112.2 Write property tests for financial invariants
    - **Property 4: Monetary values, double-entry balance, payout gate, wallet non-negative, ledger immutability, rate snapshot frozen**
    - **Validates: Requirements 20.3, 20.4, 20.5, 39.3, 40.4**
    - _Requirements: 20.3, 39.3_

  - [ ]* 112.3 Write property tests for availability invariants
    - **Property 5: No negative capacity, no double-booking, reservation expiry, cross-category decrement, slot future-only**
    - **Validates: Requirements 11.1, 11.2, 11.4, 11.5, 11.6**
    - _Requirements: 11.1, 11.5_

  - [ ]* 112.4 Write property tests for verification and truth label invariants
    - **Properties 6, 7, 8: Listing publication gate, Aadhaar mandatory, face liveness gate for high-risk, stale snapshot, arrival token uniqueness, contact view semantics, PII exclusion**
    - **Validates: Requirements 12.2, 13.4, 14.6, 14.8, 15.4, 18.6, 18.7, 43.5**
    - _Requirements: 12.2, 13.4, 14.6, 18.7_

- [ ] 113. Write API contract tests with OpenAPI schema validation and Pact consumer contracts
  - Configure `jest-openapi` to validate every endpoint's request and response shapes against the generated Swagger schema; add to CI
  - Write Pact consumer contracts for the five key contracts listed in the design Testing Strategy: `GET /v1/catalog/categories`, `POST /v1/leads`, `POST /v1/leads/:id/respond`, `POST /v1/bookings/:id/transitions`, `GET /v1/admin/verification-cases`
  - Configure the backend to verify consumer contracts in CI; a contract violation fails the pipeline
  - _Requirements: 1.3, 52.1, 52.2_

- [ ] 114. Write end-to-end vertical slice tests (Detox + Playwright)
  - Implement Detox test suite for the full 10-step customer flow defined in the design Testing Strategy (from anonymous browse through booking closed) against a staging environment with DEMO seed data
  - Implement Playwright test for the Admin CRM: login → MFA → verification console → approve partner → verify listing published
  - Implement E2E failure scenarios: partner declines lead → customer sees DECLINED; expired arrival QR → scan rejected with correct error; booking disputed → admin reaches ADMIN_CLOSED
  - _Requirements: 63.1, 63.2, 63.3_

- [ ] 115. Write security and RBAC boundary tests
  - Assert customer JWT cannot access `/v1/partner/*` or `/v1/admin/*` (all relevant endpoints, not just a sample)
  - Assert partner JWT cannot access `/v1/admin/*`
  - Assert staff member can retrieve only bookings they are assigned to
  - Assert admin with `can_export_pii = false` receives 403 on bulk identity-document export
  - Run idempotency correctness tests: duplicate key with same payload → one row; duplicate key with different payload → 409; concurrent transition with same key → one `booking_status_events` row
  - _Requirements: 49.1, 49.3, 49.4, 50.2_

- [ ] 116. Write input validation fuzz tests
  - Use `fast-check` to generate malformed JSON, oversized strings (> 1 MB), negative monetary amounts, SQL fragments, emoji sequences, and null bytes as values in all public endpoint bodies
  - Assert all generated inputs return 400 or 422 (never 500) and that no crafted string reaches the database without passing Zod schema validation
  - _Requirements: 49.1, 56.3_

- [ ] 117. Run performance tests with k6 and validate targets
  - Implement k6 scripts for the five scenarios defined in the design Testing Strategy: `GET /v1/search/providers`, `POST /v1/bookings/:id/transitions`, Socket.io chat delivery, `POST /v1/leads`, `GET /v1/catalog/categories`
  - Implement the concurrent reservation stress test: 50 clients simultaneously reserve the same staff member; assert exactly 1 success, 49 `409 RESERVATION_CONFLICT`, no negative capacity
  - Report p95 latency and confirm all targets are met; block release if targets are missed
  - _Requirements: 11.1_

- [ ] 118. Implement Background Jobs for all queues
  - Register BullMQ job classes: `NotificationDeliveryJob`, `LeadExpiryJob`, `ReservationExpiryJob` (already started in Phase 4), `PayoutReleaseJob`, `EscrowReleaseJob`, `VerificationReminderJob`, `RecurringPlanSchedulerJob` (already started in Phase 4), `StaleListingJob` (Phase 12), `ContactConfirmationNudgeJob` (Task 92.1), `StuckBookingStatusReminderJob` (Task 92.1 / Req 36.17), `BackupJob`
  - Apply retry and backoff settings from the design document's Background Job Failures table
  - Add dead-letter queue with Admin CRM visibility at `/admin/jobs/failed` (inspect payload, error trace, retry, discard)
  - _Requirements: 60.1, 36.16, 36.17_

- [ ] 119. DPDP compliance and privacy review
  - Implement data minimization audit: review every API response for unnecessary PII fields; remove any that are not required for the specific use case
  - Implement purpose-specific consent notices and granular consent revocation endpoints
  - Implement data retention schedule: define retention class for each table; configure a `DataRetentionJob` to anonymize or delete records past their retention window
  - Assert customer account deletion workflow handles legal retention exceptions: active bookings, financial records (must be retained), and dependency cleanup
  - Assert `GET /v1/search/providers` responses contain no `phone_e164`, no GPS coordinates, no Aadhaar number
  - _Requirements: 51.1, 51.2, 51.3, 51.4, 51.5_

- [ ] 120. Implement Localization readiness
  - Add `i18n` library (`i18next` or `expo-localization`) to both mobile apps; extract all user-facing strings to `en.json`
  - Create empty `te.json` (Telugu), `kn.json` (Kannada), `hi.json` (Hindi) locale files with the same keys, placeholder values; wire the i18n framework so they can be populated without code changes
  - Implement E.164 phone normalization utility in `shared-types`: accepts Indian mobile numbers in various formats (with/without country code, spaces, dashes) and normalizes to `+91XXXXXXXXXX`
  - Assert INR is the default currency across all Finance endpoints; no other currency appears unless explicitly configured
  - _Requirements: 61.1, 61.2, 61.3_

- [ ] 121. Implement Accessibility requirements
  - Customer App: audit all screens with the Expo Accessibility Inspector; add `accessibilityLabel` and `accessibilityHint` to all interactive elements; verify WCAG AA contrast ratios for the design token color palette; ensure tap targets are ≥ 44×44 pt
  - Admin CRM: implement keyboard navigation for all table, form, and modal components; test with VoiceOver on macOS and NVDA on Windows
  - Assert all key screens in both apps implement all four UI states: loading (skeleton), empty (contextual illustration + action), error (inline retry), permission-denied (explanation + settings deep-link)
  - _Requirements: 54.1, 54.2, 54.3, 54.4_

- [ ] 122. Final checkpoint — Launch readiness
  - Ensure all property-based tests pass with `numRuns: 1000`
  - Ensure all API contract tests pass and no Pact contract violations exist
  - Ensure RBAC boundary tests all pass
  - Ensure k6 performance targets are met for all five scenarios
  - Ensure DPDP compliance assertions pass
  - Ask the user to review the full platform before proceeding to production deployment.

---

## Notes

- Tasks marked with `*` are optional and can be skipped for a faster MVP iteration
- Each task references specific requirements for traceability; the design document provides implementation detail — do not restate it in code, reference it
- Checkpoints ensure incremental validation at phase boundaries
- Property tests validate the eight correctness properties defined in the design document; unit tests validate specific examples and edge cases
- All third-party integrations (SMS, push, maps, payments, DigiLocker, face liveness, driving license verification) are stubbed through Phase 2 and replaced with real implementations in Phases 3–9
- The seed data invariant must hold throughout: no real government IDs, no real personal medical data, all DEMO records clearly marked
- The `agreed_rate_paise` on a booking is frozen at creation; `ledger_entries` are immutable; both are enforced at the domain layer, not only via database constraints

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1"] },
    { "id": 1, "tasks": ["2", "5"] },
    { "id": 2, "tasks": ["3", "6"] },
    { "id": 3, "tasks": ["4.1", "7"] },
    { "id": 4, "tasks": ["8"] },
    { "id": 5, "tasks": ["9"] },
    { "id": 6, "tasks": ["10.1", "14"] },
    { "id": 7, "tasks": ["11", "12", "13"] },
    { "id": 8, "tasks": ["15.1"] },
    { "id": 9, "tasks": ["16"] },
    { "id": 10, "tasks": ["17", "19", "21"] },
    { "id": 11, "tasks": ["18", "20.1"] },
    { "id": 12, "tasks": ["22.1"] },
    { "id": 13, "tasks": ["23"] },
    { "id": 14, "tasks": ["24", "25.1"] },
    { "id": 15, "tasks": ["26", "27"] },
    { "id": 16, "tasks": ["28"] },
    { "id": 17, "tasks": ["29"] },
    { "id": 18, "tasks": ["30", "31"] },
    { "id": 19, "tasks": ["32.1"] },
    { "id": 20, "tasks": ["33.1", "34"] },
    { "id": 21, "tasks": ["35", "36.1"] },
    { "id": 22, "tasks": ["37", "38.1"] },
    { "id": 23, "tasks": ["39.1"] },
    { "id": 24, "tasks": ["40"] },
    { "id": 25, "tasks": ["41", "42.1"] },
    { "id": 26, "tasks": ["43", "44.1"] },
    { "id": 27, "tasks": ["45.1"] },
    { "id": 28, "tasks": ["46", "47.1"] },
    { "id": 29, "tasks": ["48", "49"] },
    { "id": 30, "tasks": ["50"] },
    { "id": 31, "tasks": ["51.1"] },
    { "id": 32, "tasks": ["52"] },
    { "id": 33, "tasks": ["53", "54", "55", "56"] },
    { "id": 34, "tasks": ["57.1", "58"] },
    { "id": 35, "tasks": ["59"] },
    { "id": 36, "tasks": ["60"] },
    { "id": 37, "tasks": ["61"] },
    { "id": 38, "tasks": ["62"] },
    { "id": 39, "tasks": ["63.1", "64"] },
    { "id": 40, "tasks": ["65", "66", "67", "68"] },
    { "id": 41, "tasks": ["69"] },
    { "id": 42, "tasks": ["70"] },
    { "id": 43, "tasks": ["71"] },
    { "id": 44, "tasks": ["72", "73"] },
    { "id": 45, "tasks": ["74", "75"] },
    { "id": 46, "tasks": ["76", "77", "78"] },
    { "id": 47, "tasks": ["79"] },
    { "id": 48, "tasks": ["80"] },
    { "id": 49, "tasks": ["81", "82", "83", "84"] },
    { "id": 50, "tasks": ["85", "86", "87"] },
    { "id": 51, "tasks": ["88"] },
    { "id": 52, "tasks": ["89", "90"] },
    { "id": 53, "tasks": ["91", "92", "92.1"] },
    { "id": 54, "tasks": ["93"] },
    { "id": 55, "tasks": ["94", "95", "96", "97"] },
    { "id": 56, "tasks": ["98", "99", "100"] },
    { "id": 57, "tasks": ["101", "102"] },
    { "id": 58, "tasks": ["103"] },
    { "id": 59, "tasks": ["104"] },
    { "id": 60, "tasks": ["105", "106"] },
    { "id": 61, "tasks": ["107", "108"] },
    { "id": 62, "tasks": ["109", "110", "111"] },
    { "id": 63, "tasks": ["112.1", "112.2", "112.3", "112.4", "113"] },
    { "id": 64, "tasks": ["114", "115", "116"] },
    { "id": 65, "tasks": ["117", "118"] },
    { "id": 66, "tasks": ["119", "120", "121"] },
    { "id": 67, "tasks": ["122"] }
  ]
}
```
