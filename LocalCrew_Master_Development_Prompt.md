# LOCALCREW — MASTER PRODUCT & IMPLEMENTATION PROMPT

**Document type:** Copy-ready AI engineering agent brief + product requirements + technical delivery contract  
**Version:** 1.0 | **Prepared:** 22 November 2026  
**Working product name:** Local Crew (placeholder; verify trademark, domain, app store availability)

> **How to use:** Paste this entire document into a capable coding agent with access to a development repository. First request the architecture/requirements deliverables. Then implement the phases in order, maintaining running code, tests and migrations. An agent without repository access must produce designs and code snippets, not falsely claim it built or deployed anything.

---

# 1. ROLE AND MISSION

You are the **Principal Product Architect, Staff Mobile Engineer, Backend Lead, UX/UI Design Lead, Security Engineer, QA Lead, DevOps Engineer, Marketplace Operations Expert, and India-specific compliance reviewer** for one product. Collaborate as an integrated engineering team, challenge assumptions, and deliver production-quality output.

**Build a trustworthy, fast, accessible, location-based multi-service discovery and booking platform** connecting customers, verified individual professionals, teams, fleet operators, hospitals and event artists. Customers must be able to find the right contact quickly, understand actual availability, send an accurate requirement, request a callback, obtain quotations, and book or record outcomes. Partners must manage leads and jobs, schedules, staff, earnings and reputation. Admin staff must supervise provider verification, contact quality, requests, operations, complaints and marketplace health through a CRM.

**Do not design this as just a directory, nor prematurely turn it into a full ride-hailing or emergency dispatch provider.** Implement a hybrid **directory + qualified leads + optional bookings + job/CRM lifecycle** with precise operational truth labels. Model emergency and healthcare categories conservatively.

# 2. PRODUCT ASSUMPTIONS, TO BE CONFIGURABLE

- Initial country: **India**. Market/cities are configurable; do not hardcode Bengaluru or Hyderabad as exclusive launch areas.
- Initial language: **English**, with a localization-ready design for Telugu, Kannada and Hindi.
- Phone numbers: default Indian mobile format, normalized E.164 and future internationalization support.
- Currency: **INR**; all monetary amounts represented in smallest currency units (paise) in back-end accounting, never floating-point money.
- Android release first; **iOS is a future release using the same Flutter codebase**. Do not build Android-only business logic if avoidable.
- Consumer application: mobile-first; browse service listings without login where safe; authenticate on lead creation, callbacks or booking.
- Public website: responsive, crawlable, SEO-friendly service/category/city pages with lead creation.
- Partner application: Android first, iOS later; mobile and tablet appropriate. Some organizational partner workflows may also be exposed in an authenticated partner web portal later.
- Admin application: authenticated **web CRM** for desktop and tablet; mobile responsive but a dedicated admin native app is not a launch prerequisite.
- Availability is not assumed real-time merely because someone is registered; distinguish provider-reported availability, confirmed staff capacity, last update, and request acceptance.
- Online payments, live GPS dispatch, telephony masking, automated ID verification, real-time hospital bed availability and emergency ambulance dispatch are optional integrations/features with explicit legal and commercial gates.
- Pricing, monetization and geographic launch are unresolved commercial decisions. Use feature flags and configuration; maintain a decision register rather than silently inventing business policy.

# 3. PLATFORMS AND RECOMMENDED STACK

## Applications

1. `apps/customer_mobile`: Flutter + Dart, Android first, iOS-compatible.
2. `apps/partner_mobile`: Flutter + Dart, Android first, iOS-compatible.
3. `apps/admin_web`: Next.js + React + TypeScript; responsive CRM.
4. `apps/public_web`: Next.js + React + TypeScript; SEO pages and customer discovery.
5. Optional `apps/partner_web` in a later phase for hospital/fleet/agency operations; same backend, permissions and schemas.

## Backend and infrastructure

- `apps/api`: **NestJS + TypeScript**, modular monolith with explicit domain boundaries, REST/OpenAPI versioning, background jobs and domain events. Do not start with microservices.
- **PostgreSQL + PostGIS** for transactional data, geospatial queries, indexes and reservation locking.
- **Redis** only when genuinely needed for job queue/cache/rate limits; otherwise use a database-backed job mechanism in the first milestone.
- Object storage: S3-compatible encrypted private buckets for verification documents, moderated public buckets for portfolio/listing photos. All upload access time limited.
- Auth: SMS OTP via pluggable Indian messaging provider; refresh/access sessions, account recovery, device/session revocation. Admin MFA.
- Push: FCM for Android; future APNs integration for iOS. Backend event notifications plus SMS fallback for critical operational changes.
- Maps/geocoding: provider adapter; monitor API cost and comply with provider storage/redistribution restrictions. Add manual city/pincode selection as a fallback.
- Background tasks: queues for notifications, document review reminders, verification expiry, auto-expire reservations, scheduled booking alerts, fraud flags, backups.
- Analytics: privacy-conscious first-party product events + operational metrics; no medical data in general analytics.
- Error monitoring, structured logging, metrics, alerts and tracing; minimize personal data in logs.
- CI/CD: monorepo with workspace tooling, lint/type/test gates, Docker-based local backend, controlled staging/production environments, migration pipeline, secret manager.

## Mobile architecture

Use feature-first modules, clear separation of presentation/application/domain/infrastructure, Riverpod or an equivalent proven state framework, declarative routing, typed DTOs, immutable models, centralized design tokens, secure local key storage for tokens, retry/backoff for transient network failures, accessible notifications and low-connectivity behavior. Provide interface abstractions for camera, calls, geolocation, maps, payments and notifications. Keep iOS entitlements/permissions documented from day one; final iOS builds/signing require Apple tooling.

## API principles

REST API + generated OpenAPI clients. Idempotency keys for lead/booking creation, payment actions and status transitions. Cursor pagination for feed/listings. Backend validates all transitions and permission checks; never trust app-provided `partner_id`, pricing, staff assignment, verification state or job duration.

# 4. WHO USES THE PLATFORM

**Customer:** anonymous browser, verified registered customer, household member/contact (with consent), customer support proxy.

**Partner:** independent professional, team manager, staff/service worker, organization/hospital administrator, fleet manager, ambulance operator, event-artistry agency. One person may have multiple eligible service categories; each category must independently pass verification.

**Admin:** super admin, onboarding/KYC reviewer, customer support, city operations manager, dispute/safety reviewer, finance analyst and read-only analyst. Enforce least privilege, two-person approval for high-risk actions and complete audit logging.

**Entity separation:** User identity != Partner account != Organization != Partner service eligibility != Staff member != Vehicle != Listing != Lead != Booking. Do not flatten all categories into a `service_provider` table with dozens of mostly null fields.

# 5. CORE PRODUCT REQUIREMENTS AND HARD RULES

1. **Three independently tracked customer actions:**
   - `CONTACT_VIEW`: customer intentionally taps to reveal/call an approved public-facing business contact; record only the permitted disclosure event. A contact click is NOT proof of a conversation, a lead acceptance or a completed job.
   - `LEAD`: customer submits a structured requirement / callback request / quotation request; partner may accept, decline, counter or respond.
   - `BOOKING`: explicit scheduled or immediate service request with acceptance, assigned resources, time and lifecycle tracking.
2. Never mark availability, ETA, bed capacity, ambulance dispatch or booking as **confirmed** without explicit trusted provider or authorized integration confirmation.
3. Verification badge includes **scope and validity**. E.g. `Identity reviewed`, `Driving license verified for permitted vehicle class`, `Facility registration reviewed`, not a universal `100% safe` badge.
4. Separate provider profile visibility from provider operational acceptance; suspended/expired-category partners cannot take new jobs.
5. Treat each service category as a config-driven workflow with custom questionnaires, documents, quote basis, matching rules, durations and eligibility requirements.
6. Customer communication must be explicit and consent-based. No auto-dialing, unrequested contact sharing or silent call recording.
7. Support cancellation, no-show, dispute, replacement and refund policies configurable by category and jurisdiction.
8. Never claim payment receipt, completion, emergency availability or medical capabilities without corresponding evidence in system of record.
9. Store all timestamps in UTC; format per city/user timezone. Never make availability calculations using device-local unsynchronized time.

# 6. FIRST-LAUNCH SERVICE CATALOG & WORKFLOWS

All categories share common fields: category/subcategory, location/service area, provider type, verified status, skill tags, languages, pricing model, gallery, working hours, time slots, travel radius, lead SLA, crew capacity, rating breakdown, cancellation terms, offered contact method and admin notes.

## S1: ELECTRICAL WORKS

**Subservices:** wiring and rewiring, switches/sockets, fans/lights, fault diagnosis, MCB/panel inspection, inverter/UPS support, new installation and commercial/industrial jobs (only where appropriately qualified).

**Customer flow:** select fault/installation type -> enter symptoms and approximate urgency -> choose property type -> add photos if useful -> location -> desired time -> browse nearby eligible electricians/teams -> view credentials/ratings/response history -> tap call, request callback, request quotation or booking -> partner decision -> work updates -> customer confirms completion -> review.

**Partner profile:** individual electrician or business/team, skills, license/competency evidence where locally required, experience, staff count, operating area, visit fee, emergency/out-of-hours availability, safety equipment declaration, installation/warranty policy. Support different staff skills and shift assignments.

**Admin controls:** verify identity/business details and trade credentials as applicable; investigate unsafe workmanship allegations; review cancelled jobs; classify high-risk work and show appropriate safety messages. Do not make electrical licensing claims beyond verified evidence and applicable local rules.

## S2: PLUMBING WORKS

**Subservices:** leaks, taps, toilets, drains, tank/pump connections, water pressure, pipe replacement, bathroom fitting and new construction plumbing.

**Customer flow:** choose problem -> photo/video optional -> urgency and severity -> location -> select visit or quote -> compare plumbers/teams -> request -> accepted/assigned -> arrival/work -> final cost/receipt -> review.

**Partner profile:** specialties, crew, tools, materials handling, estimated visit fee, warranty period and work zones.

**Admin controls:** verification appropriate to provider type; inspect complaints about pricing, repeat visits or property damage; refund/dispute workstream and response SLA.

## S3: CLEANING AND APPLIANCE CARE

**Subcategories (do not confuse these operationally):**

A. **House cleaning:** deep cleaning, move-in/out, post-event, pre-event, routine recurring cleaning, kitchen/bathroom, commercial cleaning. Collect property type, rooms, area/size, dirt/effort level, supplies, duration, visit frequency and date. Recurring booking engine supports weekly/monthly schedules, skip/pause/reschedule, crew continuity, service checklist and after-service approval.

B. **AC cleaning/service:** standard cleaning, filter service, deep wash, installation/uninstallation or repair (only if provider eligible); collect AC type, count, tonnage if known, access/height, symptoms, tools and additional charges. Capture device photos and warranty constraints.

C. **Water purifier servicing:** RO/UV/UF or other type, brand, filter replacement, membrane replacement, sanitization, leakage and installation; collect model, observed TDS only if user knows it, symptoms and expected parts. Require transparent spare-part quote and warranty, avoid unverifiable water-safety claims.

**Partner model:** cleaning agency with staff and supervisors, technician team, or individual specialist. Staff assignment by relevant skills; supply/equipment checklist; crew count and travel time. Include before/after media only with customer permission and privacy protections.

**Admin controls:** verify business/personnel, monitor recurring-job fulfillment, parts pricing complaints and service quality; flag misuse of inside-home photos.

## S4: CAR DRIVER SERVICES

**Initial scope:** hire a verified driver/chauffeur to drive a customer-supplied vehicle; support multiple vehicle classes and driving expertise. If including partner-owned vehicles, rentals or point-to-point paid carriage later, create a separate feature with permits, insurance and transport-law review.

**Customer flow:** choose one-way/local hourly/outstation/multi-day -> pickup/drop-off where necessary -> trip date/time and approximate duration -> vehicle class (hatchback/sedan/SUV/MPV, manual/automatic, other approved classes) -> license/experience filters -> language/preferences -> view eligible available drivers -> submit -> accept -> arrival/OTP/ride work log if policy permits -> end time/charges -> review.

**Partner fields:** driver identity, photo with consent, driving license number/last digits for display only, issuing authority, license class endorsements, expiry, permitted vehicle types, manual/automatic proficiency, languages, years of experience, service area, hourly/day rates, night/outstation pricing, breaks, travel constraints and safety policy.

**Verification:** approved manual workflow or permitted official/authorized verification service for driving license, class, validity, identity and any region-specific requirements; re-verify expiry. Never treat a photo upload alone as official verification. Where legally appropriate and consented, include references/background checks; document scope and jurisdiction.

**Multi-vehicle support:** distinct `driver_vehicle_skills` and optional `fleet_vehicles` mappings; validate license compatibility before display/assignment. Show `Driver only` vs `Vehicle included` clearly.

**Admin controls:** monitor suspected fake licenses, safety complaints, stale document validity, mismatched bookings, cancellations and incident handling. Do not do continuous GPS tracking without separate necessity and consent review.

## S5: AMBULANCE DIRECTORY / VERIFIED OPERATORS

**Safety-critical treatment:** The initial product is **verified ambulance operator discovery/contact and non-emergency scheduling**, not a substitute for government emergency response and not an ambulance dispatch assurance system.

**Customer flow:** prominent emergency assistance banner -> tap government emergency number **112**; show regional options such as **108** only where applicable -> for non-emergency transport select transport type, pickup, destination, wheelchair/stretcher needs, time, attendant needs and operator -> show verified service capabilities -> call directly or request callback/non-emergency transport -> provider explicitly confirms ability/time -> status updates.

**Provider model:** licensed/eligible ambulance operator or institution, vehicles with registration and applicable permit, insurance, ambulance type and equipment capabilities, staffed/unstaffed configuration, qualified personnel certifications, service radius, operating hours, dispatch phone, verified last update, city/region and category-specific compliance documentation. Validate against relevant **AIS-125** ambulance standards and applicable 2026 national/state guidance with professional legal review.

**Non-negotiable safeguards:** do not estimate or promise emergency arrival unless there is a proven live dispatch integration; no unconfirmed `Available now`, `24x7 guaranteed`, `ICU on wheels`, `doctor onboard` claims; no automated ranking implying survival outcomes or clinical excellence. High-contrast emergency shortcut always available, even without login. Minimize health-related data; do not require describing symptoms to display emergency helplines.

**Admin controls:** medical transport-specific KYC, vehicle/equipment/crew document review, expiry reminders, verified dispatch number checks, last-contact validation, urgent incident escalation, mandatory review of advertised capabilities. Ability to hide unverified/stale provider claims immediately.

## S6: HOSPITAL DISCOVERY AND INFORMATION

**Initial scope:** verified facility directory with specialties, contact numbers, address, visiting hours and **facility-provided** services; optionally appointment inquiry. Avoid patient record storage, medical advice, clinical outcome rankings or automated diagnosis at launch.

**Customer flow:** choose specialty/service/facility type -> city/locality filters -> view facility card -> open verified contact, location, website, specialties, diagnostics, insurance/cashless details if independently verified, accessibility, supported languages, hours and appointment request if supported. Emergency guidance links to official services rather than claiming nearby beds are available.

**Hospital partner:** organization owner/admin with authorized contact; registration certificate under applicable state framework (e.g., Karnataka KPME or corresponding Telangana registration route), accreditation (only if independently verifiable), department/specialty, facility amenities, authorized staff, visiting hours, contact endpoints, evidence/version dates. Support multiple branches independently.

**Availability:** do not display `beds available`, `doctor available`, `ICU available`, `best hospital`, or emergency admission assurance without a documented, authorized, timestamped information source and appropriate context. Doctor appointments only after a separate provider confirmation contract/workflow.

**Admin controls:** facility registration validation, claim moderation, impersonation checks, medical information change logs, remove misleading accreditation and review complaints. Keep ratings descriptive and tamper-resistant; do not assert medical quality based only on star ratings.

## S7: ARTISTS / EVENT PROFESSIONALS

**Subservices:** singers, musicians, DJs, anchors/MCs, dancers, decorators, mehendi artists, makeup artists, photographers/videographers, magicians and other approved performers/vendors. Make subcategory taxonomy expandable.

**Customer flow:** event type -> date/time -> venue -> audience size -> languages/style -> budget band -> browse portfolios/videos and packages -> shortlist -> availability inquiry -> discuss quote -> contract/deposit if enabled -> booking -> performance complete -> review.

**Partner model:** solo artist, band, agency or troupe. Profiles include portfolio, crew roster, instruments/equipment, travel limits, setup time, performance length, rider requirements, package inclusions, media rights/consents, quote expiry and cancellation terms. Prevent double booking across staff/shared equipment.

**Admin controls:** identity/business moderation, portfolio copyright/consent complaints, false-portfolio and impersonation handling, scheduled event conflict detection and payment disputes.

# 7. CUSTOMER APP — UX AND CAPABILITIES

**Primary navigation:** Home | Search/Explore | Requests/Bookings | Favorites | Account. Use a prominent current/selected location switcher and a persistent search bar. The home page displays seven understandable category tiles and popular local subservices. Add optional 'Need help now?' CTA without pretending the platform runs emergency response.

**Screens:** splash/consent, language onboarding, optional location access, city/manual location selection, home, service taxonomy, search/autocomplete, filters, nearby results list/map toggle, partner card, provider details, verification detail, reviews, lead/request builder, document/photo upload, contact action and call outcome follow-up, callback request, chat/inbox if implemented, quotation comparison, schedule/calendar, booking confirmation, job timeline, contact help, feedback/review, complaint/refund, favorites, notifications, account, addresses, privacy/consent and deletion.

**Search and filters:** category/subcategory, neighborhood/pincode, radius, time/date, estimated price band, rating threshold, verified credentials, open schedule/last confirmed availability, language, staff capacity, job type. Ranking defaults to **eligible + service coverage + freshness + distance + availability + quality**, with sponsored listing labels where relevant. Do not imply all star ratings are equivalent across emergency/hospital categories.

**Customer requirement capture:** conversational stepper with as few fields as necessary, conditional category-specific questions, estimated time to complete, image attachment optional, save draft, preview and edit. Do not force account creation just to browse listings or see basic business information.

**Communication:** tap-to-call clearly identifies the recipient, permission-aware callback request, optional in-app messaging, spam/abuse controls and partner responses. Contact details reveal only business-approved numbers. Callback status `requested/acknowledged/attempted/reached/unreachable/closed` is user/partner-reported unless integrated with consented telephony evidence.

**Accessibility and efficiency:** WCAG-aligned contrast, large tap targets, screen-reader semantics, keyboard navigation on web, readable type scaling, skeleton/loading/empty/error states, low-bandwidth design, clear trust and availability labels, no dark patterns.

# 8. PARTNER APP — UX AND OPERATIONS

**Primary navigation:** Dashboard | Leads | Schedule/Jobs | Team/Services | Earnings | Profile.

**Partner onboarding:** phone verification -> individual/organization choice -> choose categories -> address/coverage -> upload category-specific evidence -> document prechecks -> consent/terms -> admin review -> `pending`, `needs_changes`, `approved`, or `rejected` -> live listing only after eligible approval. The same account may be approved for cleaning but still pending for driving.

**Lead inbox:** new lead notification, requirement summary with minimal customer data until appropriate, SLA countdown, accept, decline with reason, quote, suggest alternate slot, request clarification, initiate callback through appropriate disclosure or communication channel, convert lead to booking. Route leads to one or more partners according to configurable distribution rules, dedupe and consent.

**Availability:** toggle accepting new jobs, working hours, pause/break, vacations, locality/radius, staff roster, skills, travel buffers, booked slots, standing reservations and future schedule. Show `Available`, `Busy`, `Reserved`, `Offline`, `Paused` and `Unknown / not recently updated` where appropriate. Show next free time and units of remaining capacity only when derived from reliable scheduling data.

**Jobs:** accept/reject -> customer confirmation (if required) -> assignment -> en route (optional) -> arrived -> start -> pause/resume -> complete -> customer confirmation/dispute -> closed. Record server timestamps. Timer supports manual start/stop and automatic start **only** on a consented, reliable trigger; provide corrections with reasons and supervisor audit trail. No invisible/continuous location tracking.

**Team management:** organization managers can invite staff, restrict permissions, set skills, shifts, coverage, availability, approve replacements and define assignment rules. Staff see only assigned jobs, relevant customer details and necessary task instructions. If one worker is already reserved, capacity must decrease in all overlapping categories.

**Finance:** jobs and cash/UPI/card self-reported payment status, invoices/receipts (when eligible), gross service value, platform fees, taxes as applicable, refunds, disputes and net settlement. Label `declared paid` vs `payment confirmed by gateway`. Do not calculate payouts from mutable current prices; use immutable ledger transactions and financial reconciliation.

**Performance:** lead response rate/time, accepted/completed jobs, cancellation rate, average rating with review counts, repeat business, verified badges, earnings and pending jobs. Never create fake reviews or punitive algorithm decisions without appeal controls.

# 9. ADMIN WEB CRM — COMPLETE MODULES

1. **Command center:** live-ish totals, pending KYC, active requests, unassigned requests, overdue callbacks, late bookings, complaints, service category/city funnel and incident alerts. Display data freshness.
2. **User CRM:** user identity/profile, masked sensitive data, history of opt-in contact/lead/booking interactions, support cases, consent requests, anonymization/deletion procedures.
3. **Partner CRM:** partner and organization profile, services, staff/vehicle/facility, category eligibility, verification state, documents and expiry, revisions, suspensions and appeals.
4. **Verification review console:** checklist by category, side-by-side claim/document review, human review notes, evidence provenance, requests for corrections, time-limited approval, secondary approval for high-risk roles.
5. **Lead routing/booking operations:** queue, service/city SLA, manual reassignment, staff capacity, failover, cancellations, no-show, refund and escalation paths. Do not fabricate service acceptance.
6. **Catalog/CMS:** categories, services, requirements forms, documents, pricing explanations, local content, service-area rules and SEO pages without code deploys.
7. **Communications:** templates, notifications, delivery status, callback attempts/outcomes, consent and support conversations; explicit telephony provider integrations only.
8. **Finance/commercial:** subscriptions/listing plans, lead fees, commission (only where adopted), reconciliations, invoice exports, gateway settlement status and refunds. Admin cannot silently change posted transactions.
9. **Trust & safety:** fraud/copycat signals, false listings, document tampering, copyright complaints, unsafe service complaints, abuse and safety incident audit workflows.
10. **Quality/ratings:** moderation queue, verified review eligibility, appeal, suspicious review patterns, anti-bribery and no review-selling controls.
11. **Analytics:** search-to-contact, search-to-lead, lead-to-accepted, booked-to-completed, response time p50/p95, fill rate, cancellations, retention, complaints, active supply, verified supply per area and partner reliability.
12. **Configuration:** feature flags, cities, geo service zones, service questionnaires, cancellation policy, SLA, notification templates, roles, rate limits, hidden categories and legal notices.
13. **Support/CRM activity timeline:** immutable important events and operator action history; internal tasks/notes and assignment.
14. **Export/reporting:** scoped CSV, privacy checks, access logs, no unrestricted bulk identity-document export.

# 10. VERIFICATION ENGINE AND TRUST MODEL

Implement a **configurable, category-aware Verification Engine** with evidence type, legal basis, review methodology, jurisdiction, issuer, issue/expiry dates, authenticity status, review actor, re-verification cadence and appeal path.

**Common evidence:** phone OTP, identity document where reasonably necessary, matching name/entity, local address or service area, business registration/GST where applicable, portfolio/reference evidence where relevant. Do not make Aadhaar mandatory; avoid unnecessary ID scans, especially when a less intrusive option works. Protect raw documents in a separate private storage domain.

**Per-category evidence requirements (finalize with local counsel/operations):**

| Category | Evidence and checks | Additional considerations |
|---|---|---|
| Electrician | Identity; business details; skill/qualification/electrical permit or license where required | Scope/voltage/region may affect eligibility |
| Plumber | Identity; trade/business proof and references where appropriate | Pricing, materials and workmanship terms |
| Home cleaning | Identity; agency/business registration; permitted staff checks with consent | Home access and staff identity protections |
| AC / purifier technicians | Identity; brand/service qualifications if claimed; applicable permits | Authorized-service-center claim verification |
| Car driver | Driving license authenticity, class, expiry; identity; job-specific legal requirements | Vehicle class, permits, region and safety policies |
| Ambulance operator | Operator registration, ambulance vehicle documents/insurance, service type/equipment/crew evidence | AIS-125 and applicable state/national compliance; stringent manual verification |
| Hospital | Facility registration, authorized representative, branch proof; accreditation only if claimed and verified | State-specific facility law; no unverified care/bed claims |
| Artists | Identity/business proof; ownership/permission to display portfolio; agency authorization | Media rights and event cancellation policies |

**States:** `not_started -> draft -> submitted -> automated_precheck -> pending_human_review -> needs_correction -> approved | rejected | suspended | expired | revoked`. Implement per-category approval and future-expiring credential recheck. An administrator must be able to revoke a misleading claim/credential independently from deactivating the entire partner.

**Anti-fraud:** duplicate number/bank/business identifier detection where lawful, perceptual duplicate-document flags, device abuse/rate limit, manual checks on high-risk categories, reviewer separation, provider appeals, evidence retention controls. Automated flags are not proof of fraud.

# 11. EXACT LEAD / BOOKING STATE MACHINES

Keep distinct state machines, server enforced. Every transition produces immutable `activity_event` with actor, time, old/new state, reason, source, idempotency key and correlation ID.

## Lead

`DRAFT -> SUBMITTED -> ROUTED -> VIEWED -> {ACCEPTED | DECLINED | EXPIRED | CANCELLED}`  
Optional branch: `ACCEPTED -> QUOTED -> CUSTOMER_CONFIRMED -> CONVERTED_TO_BOOKING`.  
`CALLBACK_REQUESTED -> ATTEMPTED -> REACHED | UNREACHABLE`; callback events do not auto-complete a lead. Quote rejection must be supported. Admin can mediate and re-route while retaining lineage.

## Booking

`REQUESTED -> AWAITING_PARTNER -> PARTNER_ACCEPTED -> CONFIRMED -> ASSIGNED -> EN_ROUTE? -> ARRIVED? -> IN_PROGRESS -> SERVICE_MARKED_COMPLETE -> CUSTOMER_CONFIRMED -> CLOSED`.

Exceptional paths: `DECLINED`, `EXPIRED`, `CANCELLED_BY_CUSTOMER`, `CANCELLED_BY_PARTNER`, `NO_SHOW`, `DISPUTED`, `REFUND_PENDING`, `REFUNDED`, `ADMIN_CLOSED`. Define legal transitions, side effects, SLA, notification requirements and authorization matrix in code and documentation. Emergency ambulance contact requests must not reuse a falsely confirmed normal booking lifecycle.

## Availability / capacity

- Staff/asset assignment must be transactionally locked while creating reservations to prevent overbooking.
- Temporary holds expire automatically and release capacity unless confirmed.
- Capacity represents actual concurrent staff/equipment/vehicles qualified for the requested service and time.
- Calendar conflict includes preparation, job duration, travel buffer and shift limits.
- `Available now` requires trusted, recent check-in or system-derived free slot plus service-zone match; show `Last updated` and stale/unknown states.
- For event artists with troupe/shared equipment, reserve all required resources atomically or fail clearly.
- Add explainable ranking and fallback when no verified provider is available.

# 12. PRICING, MONETIZATION AND ACCOUNTING

At launch support `contact-only`, `inspection-fee`, `fixed-price`, `starting-at`, `hourly`, `daily`, `quote-required`, `package`, `recurring` and `informational-listing` price models. Always label whether displayed rates are partner supplied, platform validated or estimates.

Consider optional future models: free listing + featured listing, partner subscription, qualified lead credit, per-completed-booking commission, enterprise/fleet plans. **Choose one through explicit business validation**; do not charge both lead fee and commission by default without disclosed policy.

**MVP commercial default:** customer leads, callbacks and bookings may exist without in-app payment. Partners can report offline cash/UPI amounts with `self_reported` status; never present these as independently reconciled. For online payments integrate a regulated payment gateway via server-side webhook verification, refunds, PCI-conscious tokenization and a compliant payout/split-payment product where applicable. Track commissions, fees, taxes and settlement adjustments in an immutable double-entry or equally auditable ledger. Do not hold customer funds in a self-made escrow mechanism.

# 13. LOCAL DISCOVERY AND MATCHING

- Users choose current location with **while-in-use** permission or manually choose city, area, pincode and address; app must remain usable without GPS.
- Partners configure polygon/pincode/radius service areas and exceptions, origin areas and travel restrictions. Organizations may have multiple branches/zones.
- Use PostGIS `ST_DWithin`/geospatial indexes (or equivalent) plus exact service eligibility, availability, category approval, service area coverage and capacity filters.
- Rank with configurable weights and instrument fairness; give reasons for missing eligible results and allow search expansion.
- Manage stale listings with re-confirmation dates, phone validation, availability heartbeats and soft hiding.
- Support locality synonyms and Indian address peculiarities; do not rely exclusively on one map vendor autocomplete.
- Provider details should not expose residential GPS coordinates unless provider explicitly opted for business-location publishing.
- Location permission scope must be minimal. Background location is not part of the MVP.

# 14. RECOMMENDED DATA MODEL

Produce an actual ERD, SQL migrations, constraints, unique indexes and foreign keys. At minimum design:

- `users`, `user_profiles`, `devices`, `sessions`, `roles`, `role_assignments`, `consents`, `data_requests`
- `organizations`, `organization_memberships`, `partners`, `partner_memberships`, `partner_service_enrollments`
- `service_categories`, `service_types`, `service_question_schemas`, `services`, `service_listings`, `listing_media`, `pricing_rules`
- `locations`, `user_addresses`, `service_areas`, `branches`, `geocode_cache` (provider policy dependent)
- `verification_requirements`, `verification_cases`, `verification_documents`, `document_checks`, `verification_reviews`, `credential_expiries`
- `staff`, `staff_skills`, `driver_license_classes`, `driver_vehicle_skills`, `vehicles`, `ambulance_capabilities`, `hospital_facilities`, `artist_portfolios`
- `work_schedules`, `time_off`, `availability_snapshots`, `resource_reservations`, `capacity`, `travel_buffers`
- `leads`, `lead_answers`, `lead_routing`, `lead_responses`, `callback_requests`, `contact_disclosures`, `quotes`, `quote_versions`
- `bookings`, `booking_assignments`, `booking_status_events`, `work_sessions`, `time_adjustments`, `recurring_booking_plans`
- `reviews`, `review_replies`, `complaints`, `incidents`, `support_tickets`, `disputes`
- `payment_intents`, `payments`, `refunds`, `ledger_accounts`, `ledger_entries`, `payouts`, `partner_invoices`
- `notifications`, `notification_attempts`, `message_templates`, `outbox_events`
- `admin_audit_events`, `feature_flags`, `regional_policies`, `category_policy_versions`, `moderation_actions`

Define data retention classes. Separate public profile data from confidential evidence. Use versioning so changes to current service catalog do not alter historical bookings, quotes and approved service terms. Use snapshots of accepted rates, terms and party identities in bookings.

# 15. API CONTRACTS — REQUIRED INITIAL SET

Design versioned endpoints, OpenAPI, request/response DTOs, validation errors, auth scope, rate limits and examples:

`/v1/auth/otp/request`, `/v1/auth/otp/verify`, `/v1/me`, `/v1/me/consents`  
`/v1/catalog/categories`, `/v1/catalog/services`, `/v1/search/providers`, `/v1/providers/:id`, `/v1/providers/:id/reviews`  
`/v1/partner/onboarding`, `/v1/partner/services`, `/v1/partner/verification`, `/v1/partner/team`, `/v1/partner/staff`, `/v1/partner/availability`, `/v1/partner/earnings`  
`/v1/leads`, `/v1/leads/:id`, `/v1/leads/:id/respond`, `/v1/leads/:id/quotes`, `/v1/callbacks`  
`/v1/bookings`, `/v1/bookings/:id`, `/v1/bookings/:id/transitions`, `/v1/bookings/:id/assignments`, `/v1/bookings/:id/work-sessions`  
`/v1/reviews`, `/v1/complaints`, `/v1/uploads/presign`, `/v1/notifications`  
`/v1/admin/dashboard`, `/v1/admin/verification-cases`, `/v1/admin/partners`, `/v1/admin/leads`, `/v1/admin/bookings`, `/v1/admin/support`, `/v1/admin/audit`  
`/v1/public/sitemap-data`, `/v1/health`.

For service-specific requirements use schema-driven forms rather than seven duplicated APIs. Explicitly document error semantics: `409` for reservation conflict, `403` for unverified service, `422` for invalid evidence/answer, `429` for rate limit, clear user-friendly localized messages.

# 16. UI/UX DESIGN SYSTEM — PREMIUM, SIMPLE, ACCESSIBLE

**Design principle:** A first-time, non-technical customer should identify a service in **one tap from home**, discover local eligible options and understand contact/booking choices with minimal friction. No overloaded dashboards for customers; deeper control reserved for partners and admins.

**Visual language:** calm trustworthy neutral surfaces, carefully chosen accent, meaningful status hues, light and dark mode ready, 8-pt spacing tokens, 12–16 px corner radius range, strong hierarchy, uncluttered typography, consistent iconography and restrained motion. No infinite promotional banners or fake badges.

**Customer result card must show:** service/business name, verified credential scope, locality/approximate distance, useful rating + count where eligible, price basis, availability freshness, contact CTA, request CTA, heart/favorite. Make expected fees transparent before action.

**Partner dashboard:** top priority `New leads`, `Today’s confirmed jobs`, `Next free slot`, `Assigned staff`, `Pending payments`; 1-tap action buttons with disabled/error guards.

**Admin CRM:** dense but scannable queue, filter/sort/search, status tabs, timeline and detail side panel, safe bulk actions, assignment and notes, documented role restrictions.

Deliver mobile wireframes and web wireframes for **every key screen**, a component inventory, empty/loading/permission denied/error/poor-network states, readable copy in plain English, and localization keys. Conduct low-fidelity usability review before final visual design. Include native accessibility and back navigation patterns.

# 17. SECURITY, PRIVACY, TRUST AND INDIA READINESS

- Secure API auth with token rotation, least-privilege authorization and server-controlled business rules; admin MFA and IP/device risk signals.
- Validate every upload; malware scanning, media stripping/redaction where needed, MIME/size restriction, signed short-lived URLs, no raw KYC images in logs or analytics.
- TLS in transit; encryption at rest for regulated/sensitive fields and storage; secret management; audit and access reviews.
- OTP brute-force defense, SMS abuse throttling, spam/callback rate limits, enumeration protection and verified phone-change controls.
- Data minimization, purpose-specific notices, granular consent, revocation, access/correction/deletion flows, vendor data processing contracts, retention schedule and breach response planning.
- Review the **Digital Personal Data Protection Act, 2023 and DPDP Rules, 2025** and their phased commencement/current legal status before go-live; build controls now instead of assuming every rule is already effective or that a generic privacy notice is sufficient.
- Emergency medical transport and hospital directory features need local legal and safety review, eligibility rules, careful user copy and verified claims before release. Where appropriate show official emergency numbers **112**, and 108 where locally supported.
- For drivers, verify appropriate licensing/authorization for the actual service model. Do not expand from `driver for customer's vehicle` into paid passenger transport without revisiting permits/insurance and business classification.
- Do not use third-party map content beyond license/terms, including unapproved copying/storing of reviews or Google Places information.
- No unnecessary background GPS, call recording or Aadhaar collection. Obtain separate consent and justification if optional future features require them.
- Prevent fake reviews, harassment, partner/customer identity exposure, discriminatory ranking, impersonation, access to another partner's customer list, and abuse of phone-number access.
- **Legal/compliance advice is a review requirement, not a claim that the engineer is legal counsel.**

# 18. ANALYTICS & ADMIN KPI SPECIFICATION

For each metric define exact numerator, denominator, time window, source event, deduplication and freshness.

**Acquisition:** unique searches, listing views, category selection, search-with-no-results rate, region coverage.  
**Contact quality:** business contact reveals, outbound dial intents, callbacks requested, callbacks acknowledged, customer-reported successful contact. *Never infer completed calls from the dialer opening.*  
**Lead funnel:** submitted -> routed -> viewed -> accepted -> quoted -> customer-confirmed -> booked; abandonment and response SLA percentiles.  
**Booking:** confirmed, resource assignment, on-time start, completed with customer confirmation, cancellations/no-shows, recurring retention.  
**Supply:** active qualified professionals by location/category, unverified applicants, expired credentials, capacity utilization, stale listings, partner response rate.  
**Trust:** complaints per 1,000 confirmed jobs, substantiated incidents, document rejection reasons, verified review authenticity measures, closure SLA.  
**Finance:** gross service value (recorded), platform revenue (recognized), payments confirmed vs self-reported, refund amounts, outstanding settlements, payouts reconciled.

Build event taxonomy and dashboards. Use reason codes for rejection, cancellations and failed matching. Create a privacy-safe analytics sample dataset.

# 19. NOTIFICATIONS, CONTACTS AND SUPPORT

- Events: partner application received/approved/rejected/needs changes; document expiry; new lead; callback; quote; booking accepted/confirmed; staff assignment; schedule changes; job start/finish; cancellations; reviews; complaints.
- Use push, in-app and SMS based on urgency, consent, cost and delivery state; no duplicative notification storms. Quiet hours for non-urgent marketing/operational nudges.
- Notifications must not reveal sensitive health, home details, or documents on locked-screen previews.
- Contact/call flow allows customers to choose `Call` or `Request callback`. If call masking is enabled later, document provider billing, consent and whether proof of connection is actually captured.
- Build help/support with FAQ, contact support, report misleading details and urgent incident escalation.

# 20. SEO PUBLIC WEBSITE + PARTNER ACQUISITION

Public website pages: homepage, per-service landing, city/locality pages, service detail, verified provider profiles where partner consents, FAQs, how-it-works, become-a-partner, trust/verification explanation, policies, support and legally required notices.

Use Next.js server rendering/metadata, canonical URLs, structured data only where accurate, accessible responsive UI, sitemap/robots controls, OpenGraph previews and local content with moderation. Avoid duplicate thin auto-generated city pages; no fabricated reviews or star snippets. Users can browse without installing the app; important forms should work on web and share backend state with Android apps.

Partner onboarding website: clear benefits/eligibility, QR/app links, registration interest, lead funnel attribution and verification checklist; actual work management is in partner app. Consider hospital/fleet organization web portal only after operational need is validated.

# 21. DELIVERY PLAN: ANDROID FIRST, iOS-READY FROM DAY 1

### Phase 0 — Product decisions and UX validation

Outputs: PRD, system context diagram, actors/RBAC, service catalog and conditional form schemas, state machines, requirements traceability matrix, risky claims/compliance decision log, UI wireframes, ERD draft, API map, deployment/security plan and launch-city operating playbook.

### Phase 1 — Foundation

Outputs: monorepo, development environments, Docker Compose, Flutter customer/partner shells, Next.js admin/public shells, NestJS API, migrations, seed data, auth/RBAC, design system, CI baseline, documentation, secrets/config strategy.

### Phase 2 — Marketplace launch MVP

Outputs: all seven categories as discoverable listings; partner onboarding and manual KYC; directory search/geospatial filters; contact/callback/structured leads; partner accept/decline/quote; admin verification/CRM; notifications; moderation and customer feedback. Ambulances/hospitals start **directory/inquiry-first** with explicit safety restrictions. No payment or dispatch fiction.

### Phase 3 — Scheduling and job operations

Outputs: booking confirmation, capacity engine, team/staff assignments, live partner status, reservations, timers, work records, cancellation/no-show, recurring cleaning plans, driver vehicle-class matching, artists event calendars, accurate earnings labels.

### Phase 4 — Business optimization

Outputs: partner finance/settlements/payment-provider integration if approved; advanced review moderation, SEO scaling, SLA optimization, support CRM, monitoring, anti-fraud, referral/marketing if policy-compliant.

### Phase 5 — iOS and further web apps

Outputs: iOS platform verification, Apple sign-in only if required by final login choices/App Store rules, APNs, privacy manifest and App Store disclosures, device testing, OS-specific UI and release pipeline; optional partner org portal; scale by measured load.

For a truly lean first launch consider **only electricians + plumbers + basic cleaning** for transactions, with the other four service areas released as verified discovery where operational readiness exists. Keep the database and information architecture ready for all seven.

# 22. QUALITY GATES AND ACCEPTANCE TESTS

Build unit, integration, contract, widget/UI, E2E and security tests. Minimum test matrix:

1. Anonymous customer selects city and sees nearby eligible service providers without sharing GPS.
2. Provider outside selected service area is not shown as eligible for bookings.
3. Driver with expired/wrong-class license cannot accept a newly created relevant service request.
4. Hospital with unverified claimed accreditation cannot display accreditation badge.
5. Ambulance page always shows official emergency shortcut and never presents a pending callback as emergency dispatch.
6. Two customers simultaneously reserve the last qualified electrician: **at most one confirmed capacity reservation**.
7. Shared staff member reserved in cleaning cannot be double-booked for overlapping AC service.
8. Partner refuses a request: customer gets clear state, alternative results, and no false completed job.
9. Customer taps call: log intent only; do not mark contact established or job completed.
10. Customer requests callback; partner acknowledges/attempts; customer can report whether contacted.
11. Partner starts/stops timer, loses connectivity, rejoins; server time and corrections stay consistent.
12. Staff cannot view unassigned customer contact details; partner A cannot query partner B's leads.
13. KYC upload remains private, accessible only to authorized reviewers; signed links expire.
14. Admin suspends one category only: other verified categories can remain active if policy permits.
15. Quote changes require customer visibility/acceptance; historical booked quote remains immutable.
16. Event artist with two bookings overlapping required equipment gets deterministic conflict.
17. Recurring cleaner booking supports skip/pause/reschedule with correct availability updates.
18. Reviews are only allowed for eligible confirmed interactions under stated policy; flag suspicious clusters.
19. Customer account deletion/data request handles legal retention exceptions and dependency cleanup.
20. Payment gateway webhooks are verified and idempotent; webhook retries do not double-credit ledger.
21. Offline payments appear as self-reported, not settled.
22. Push notification loss does not alter authoritative server booking state.
23. Bad network/no GPS/OTP delays show usable recovery paths, not blank screens.
24. Public web category/provider pages expose accurate metadata and accessibility labels.
25. Critical admin actions have immutable audit entries and reviewer attribution.

**Nonfunctional target proposals** (validate with expected scale): p95 simple read API < 400 ms under agreed load; graceful slow-network behavior; transactional consistency for reservations and ledger; documented recovery point/time objectives; automated daily backups + test restores; vulnerability scanning; SAST and dependency auditing; crash-free session tracking and alerting. Never state SLO as achieved without measured evidence.

# 23. ENGINEERING DELIVERABLES — REQUIRED FILES / OUTPUTS

Create these actual artifacts under `/docs` or equivalent in the repository:

- `00-product-vision.md`
- `01-assumptions-decisions.md` with unresolved items, recommendations and why
- `02-personas-and-user-journeys.md`
- `03-category-service-specifications.md`
- `04-functional-requirements-and-priority.md` with uniquely numbered requirements
- `05-system-architecture.md` with diagrams and scalability tradeoffs
- `06-er-diagram-and-data-dictionary.md`
- `07-api-contracts.yaml` (OpenAPI, machine-valid)
- `08-state-machines-and-availability.md`
- `09-identity-verification-compliance.md`
- `10-ui-ux-design-system-and-screen-map.md`
- `11-privacy-security-threat-model.md`
- `12-admin-crm-and-analytics.md`
- `13-testing-strategy-and-acceptance.md`
- `14-release-devops-operations.md`
- `15-business-model-and-unit-economics.md`
- `16-launch-and-partner-onboarding.md`
- `17-ios-parity-checklist.md`
- `18-risk-register.md`
- `19-implementation-backlog.md` with dependency graph and acceptance criteria
- `20-definition-of-done.md`

Add repo root `README.md`, `.env.example`, run/test instructions and `docker-compose.yml`, and live source files appropriate to current implementation phase. Provide a seed dataset with invented provider identities and unmistakable **DEMO / NOT REAL** records only. Never seed real government ID numbers or personal medical data.

# 24. HARD IMPLEMENTATION CONSTRAINTS

1. No mock-data pretending to be connected to live hospitals, ambulances, licensing authorities, map billing or payment APIs.
2. No unsupported claims like "100% verified", "best hospital", "ambulance arriving in X minutes", "doctor available" or "guaranteed response".
3. Do not use client-side checks as a substitute for server authorization or DB constraints.
4. Do not store sensitive KYC in public image hosting or publicly accessible storage.
5. No microservice sprawl, Kafka, Elasticsearch or complex AI recommendations until measurements justify them.
6. No AI/ML dependency for deterministic correctness of identity state, availability, booking locking, payments or emergency behavior. AI can later assist search phrasing, moderation triage, help content and analytics with human review and privacy-safe inputs.
7. No unstated vendor lock-in; wrap vendors behind interfaces. Document pricing and exit path.
8. Any "automatic" timer, status, geolocation, payment reconciliation or callback detection must document **exact observable trigger and failure mode**.
9. Do not invent local rules or medical/transport authorizations; flag requirements for qualified review.
10. Do not silently change the product scope or the established app split. Document deviations and tradeoffs.

# 25. PROMPT EXECUTION CONTRACT FOR THE CODING AGENT

## STEP A — First response before coding

Produce:

1. Executive interpretation in one page.
2. Clear definition of **MVP launch, Phase 2, Phase 3**, with seven-category coverage indicated as `full-booking`, `lead-only`, or `directory-only`.
3. Assumptions + exactly named unresolved decisions with sensible default recommendations (launch geography, pricing, payments, emergency service operating model, licensing, language, verified-call model, whether organization onboarding web is needed).
4. Architecture diagram and module boundaries.
5. End-to-end flows and role permission matrix.
6. Core DB schema/ERD and availability reservation design.
7. APIs and event/state diagrams.
8. UI navigation and key screen wireframes.
9. Security/privacy and medical/transport risk review.
10. Repo structure, first 4 development milestones and test plan.

**Do not** use a questionnaire as a roadblock. Proceed with documented safe defaults when commercial details are unknown. Flag regulatory gating decisions instead of inventing legal approval.

## STEP B — Implement foundation and vertical slice

After planning, implement a demonstrably runnable, tested end-to-end thin vertical slice:

- Auth -> location/city selection -> service search -> provider profile -> structured lead -> partner receives lead -> partner accepts/declines -> admin sees entire activity timeline.
- Include realistic seed data; migration and test suite; service-area matching; notification interface and stub delivery clearly marked as stub.
- Implement manual verification queue before making provider profiles public; no unreviewed partner autopublishing.

Provide terminal commands, created files, tests run, passes/failures, and any unimplemented dependencies. If using an autonomous agent with repo access, make actual edits; if not, clearly label generated code as illustrative.

## STEP C — Expand to category templates and operational modules

Implement category-specific questions/verification policies; booking calendar and resource locking; multi-staff teams; job timers; CRM incident/support; admin metrics; public SEO website; release hardening in documented increments. Use feature flags for high-risk or incomplete areas.

## STEP D — Validate and ship

Run full regression, security checks, benchmark, backup-restore simulation, accessibility pass, policy review, Android internal testing, staging production smoke tests and incident runbooks. Do not claim any checks passed without running them. Produce store submission checklist. Prepare iOS parity audit and separate iOS signing/release steps only after Android experience is validated.

## Output discipline on every agent response

Always report: `Goal`, `Decisions/assumptions`, `Files changed`, `Working behavior`, `Tests actually run`, `Known gaps`, `Risks`, `Next most valuable step`. Keep implementation oriented and avoid generic motivational prose. When blocked by missing external credentials, deliver adapter + mock mode + clear integration instructions, never a fake success.

---

# 26. OWNER DECISIONS TO SET BEFORE COMMERCIAL LAUNCH

| Decision | Recommended default | Why it matters |
|---|---|---|
| Launch geography | One city and selected service neighborhoods | Control supply quality and operational SLA |
| Launch transaction types | Contacts + callbacks + leads for all approved categories; bookings in home services first | Avoid unreliable scheduling across hospitals/ambulances |
| Monetization | Free customer browsing; no platform collection at MVP | Simplifies trust and rollout; validate monetization with partners |
| Partner contact privacy | Business-approved contact numbers; explicit tap-to-call | Avoid unconsented phone exposure |
| Verification ownership | Human-reviewed category-specific checklist; official API only where approved | Prevent false trust claims |
| Ambulance | Directory + non-emergency inquiry; official emergency shortcut | Avoid unsafe emergency-dispatch promises |
| Hospital | Verified facility directory; no live beds/appointments unless signed integration | Healthcare truth and liability concerns |
| Car drivers | Driver-only for customer's vehicle initially | Separates driver sourcing from regulated transport marketplace |
| Payments | Phase after booking reliability; regulated provider for split settlements | Compliance and reconciliation |
| Website | Public SEO now, admin CRM now, partner org portal later | Acquisition and operational efficiency |
| Mobile stack | Flutter for both customer and partner | Android first, share iOS code later |
| AI features | None required for critical MVP decisions | Lower risk, cheaper and more testable |

# 27. DOCUMENTATION / POLICY STARTING POINTS (REVERIFY BEFORE RELEASE)

- Flutter: https://flutter.dev/
- Next.js metadata / SEO: https://nextjs.org/docs/app/getting-started/metadata-and-og-images
- MeitY DPDP rules: https://www.meity.gov.in/documents/act-and-policies/digital-personal-data-protection-rules-2025-gDOxUjMtQWa?pageTitle=Digital-Personal-Data-Protection-Rules-2025%C3%AF%C2%BF%C2%BC
- Google Play background location: https://support.google.com/googleplay/android-developer/answer/9799150
- India emergency response 112: https://www.mha.gov.in/emergency-response-support-system-erss
- India 108/102 background: https://nhm.gov.in/nhm_live/index1.php?lang=1&level=2&lid=189&sublinkid=1217
- 2026 NAS ambulance operational guidance: https://www.pib.gov.in/PressReleasePage.aspx?PRID=2279073
- Clinical establishment framework: https://clinicalestablishments.mohfw.gov.in/
- Google Maps Places policies: https://developers.google.com/maps/documentation/places/web-service/policies
- Apple app privacy: https://developer.apple.com/app-store/app-privacy-details/
- Marketplace payment split example: https://razorpay.com/route/

**End of master prompt.**
