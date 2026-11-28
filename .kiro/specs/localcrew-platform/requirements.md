# Requirements Document

## Introduction

Local Crew is an India-first, location-based multi-service discovery and booking platform connecting customers with verified individual professionals, teams, fleet operators, hospitals, and event artists. The platform implements a hybrid model combining directory discovery, qualified leads, optional bookings, and a job/CRM lifecycle with precise operational truth labels.

The platform consists of four client applications — a Customer mobile app (React Native + Expo, Android first), a Partner mobile app (React Native + Expo, Android first), an Admin CRM web application (Next.js + TypeScript), and a Public SEO website (Next.js) — all backed by a shared NestJS backend API and a single PostgreSQL database with PostGIS geospatial support.

Customers can find nearby eligible providers, understand actual availability, submit structured requirements, request callbacks, obtain quotations, and book or record outcomes. Partners manage verification, incoming leads, jobs, teams, availability, working timers, earnings, and reviews. Administrators supervise provider verification, contact quality, requests, operations, complaints, and marketplace health through a CRM.

The platform implements nine service categories: electrical works, plumbing, cleaning and appliance care, car drivers, ambulance operators, hospitals, paint artists, photographers, and interior designers. Each category is a config-driven workflow with custom questionnaires, documents, quote basis, matching rules, durations, and eligibility requirements. Emergency and healthcare categories are modeled conservatively with explicit safety restrictions.

## Glossary

- **Platform**: The Local Crew system comprising all client applications, the Backend_API, and the database.
- **Customer_App**: The React Native + Expo mobile application for customers seeking services.
- **Partner_App**: The React Native + Expo mobile application for service providers.
- **Admin_CRM**: The Next.js web application for platform administrators.
- **Public_Website**: The Next.js web application for SEO and public service discovery.
- **Backend_API**: The NestJS server exposing versioned REST endpoints and business logic.
- **Customer**: An end user who browses services, contacts providers, submits leads, requests callbacks, or makes bookings.
- **Partner**: A verified individual professional or organization offering services on the platform.
- **Organization**: A business entity such as a team, hospital, fleet operator, or agency that owns one or more Partner accounts.
- **Staff**: A worker belonging to an Organization or Partner, assigned to jobs based on skills and availability.
- **Admin**: A platform operator with a defined role such as super admin, KYC reviewer, customer support, city operations manager, dispute reviewer, finance analyst, or read-only analyst.
- **CONTACT_VIEW**: A Customer action of intentionally tapping to reveal or call an approved public-facing business contact; records only the permitted disclosure event and is not proof of a conversation, lead acceptance, or completed job.
- **LEAD**: A Customer action of submitting a structured requirement, callback request, or quotation request to one or more Partners.
- **BOOKING**: An explicit scheduled or immediate service request with acceptance, assigned resources, time, and lifecycle tracking.
- **Service_Category**: One of nine service domains: electrical works, plumbing, cleaning and appliance care, car drivers, ambulance operators, hospitals, paint artists, photographers, and interior designers.
- **Service_Listing**: A Partner's offered service within a Service_Category, publicly visible after verification approval.
- **Verification_Case**: A category-specific verification process with defined evidence requirements, review methodology, and lifecycle states.
- **Verification_State**: The status of a Verification_Case: not_started, draft, submitted, automated_precheck, pending_human_review, needs_correction, approved, rejected, suspended, expired, or revoked.
- **Availability_Snapshot**: A point-in-time record of a Partner's or Staff member's availability status.
- **Capacity**: The actual concurrent staff, equipment, or vehicles qualified for a requested service and time.
- **Resource_Reservation**: A temporary hold or confirmed lock on Capacity to prevent overbooking.
- **Quote**: A Partner-supplied price estimate for a Lead, with versioning and customer acceptance tracking.
- **Callback_Request**: A Customer request for a Partner to call back, tracked through a defined lifecycle.
- **Activity_Event**: An immutable record of a state transition capturing actor, timestamp, old state, new state, reason, source, idempotency key, and correlation ID.
- **Ledger_Entry**: An immutable financial transaction record in a double-entry or equally auditable ledger.
- **Feature_Flag**: A configuration toggle enabling or disabling platform capabilities without code deployment.
- **Idempotency_Key**: A client-generated unique identifier ensuring safe retry of create or transition requests.
- **Work_Session**: A timed work record for a job with manual or consented automatic start and stop.
- **Recurring_Booking_Plan**: A schedule for repeated services supporting hourly, weekly, or monthly cadence with skip, pause, and reschedule.

## Requirements

### Requirement 1: Platform Multi-Application Architecture

**User Story:** As a product owner, I want a unified platform with multiple applications sharing one backend, so that data consistency is maintained across all user touchpoints.

#### Acceptance Criteria

1. THE Platform SHALL consist of a Customer_App, a Partner_App, an Admin_CRM, and a Public_Website, all backed by a shared Backend_API and a single PostgreSQL database.
2. THE Platform SHALL support Android as the first mobile platform for the Customer_App and Partner_App, with iOS compatibility preserved in the shared React Native + Expo codebase.
3. THE Backend_API SHALL expose versioned REST endpoints with generated OpenAPI specifications.
4. THE Platform SHALL implement Feature_Flags for configurable capabilities including monetization models, geographic launch areas, and optional integrations.

### Requirement 2: Authentication and Identity

**User Story:** As a user, I want secure authentication, so that my account and data are protected.

#### Acceptance Criteria

1. WHEN a Customer or Partner submits a phone number for authentication, THE Auth_Service SHALL send a one-time password via a pluggable SMS provider.
2. WHEN a valid one-time password is submitted within its validity window, THE Auth_Service SHALL issue access and refresh tokens to the requesting device.
3. THE Auth_Service SHALL support token rotation, session revocation, and device-level session management.
4. THE Auth_Service SHALL enforce one-time password brute-force defense and SMS abuse throttling.
5. WHERE an Admin accesses the Admin_CRM, THE Auth_Service SHALL require multi-factor authentication.
6. WHERE a Customer or Partner is connected to a cellular network, THE Auth_Service SHALL support optional zero-tap Silent Network Authentication through carrier APIs that identify the phone number directly from the mobile data connection, bypassing manual OTP entry, with fallback to SMS OTP when SNA is unavailable.
7. THE Auth_Service SHALL support Customer sign-in with Google (Gmail) via OAuth/OIDC, issuing the same access and refresh token pair as phone OTP on successful identity verification.
8. THE Auth_Service SHALL support Customer sign-in with Apple via Sign in with Apple, issuing the same access and refresh token pair as phone OTP on successful identity verification.
9. WHEN a Customer submits an email address for authentication, THE Auth_Service SHALL send a one-time password via a pluggable email provider (same OTP pattern as SMS phone auth, not password-based login) and SHALL enforce brute-force defense and email abuse throttling equivalent to Requirement 2.4.
10. THE Auth_Service SHALL store linked identity providers (`phone`, `google`, `apple`, `email`) on the user so the same account can be reached by multiple verified methods without creating duplicate users when emails or subject IDs match.
11. THE Customer_App SHALL allow Customers to complete Google, Apple, or email OTP sign-in without a phone number; WHEN a Customer attempts to create a LEAD, request a Callback_Request, or make a BOOKING, THE Platform SHALL require a verified linked phone number before completing the action.
12. THE Partner_App and Partner onboarding SHALL continue to require phone verification; Google, Apple, and email OTP MAY be offered as additional linked methods after phone verification, but SHALL NOT replace the Partner phone gate.

### Requirement 3: Anonymous Browsing and Progressive Authentication

**User Story:** As a customer, I want to browse service listings without creating an account, so that I can explore options before committing.

#### Acceptance Criteria

1. THE Customer_App SHALL allow anonymous browsing of Service_Categories and provider listings without authentication.
2. WHEN an anonymous Customer attempts to create a LEAD, request a Callback_Request, or make a BOOKING, THE Platform SHALL require authentication before completing the action; if the authenticated Customer has no verified phone, THE Platform SHALL require phone linking before completing the action (Requirement 2.11).
3. THE Public_Website SHALL display Service_Category pages and provider profiles without requiring login.

### Requirement 4: Location-Based Discovery

**User Story:** As a customer, I want to find nearby eligible service providers, so that I can contact someone who serves my area.

#### Acceptance Criteria

1. WHEN a Customer selects a Service_Category, THE Search_Service SHALL return providers whose service areas cover the Customer's selected location.
2. THE Search_Service SHALL support location selection via while-in-use GPS permission, manual city selection, area selection, pincode entry, or address entry.
3. THE Customer_App SHALL remain usable for browsing without GPS access by supporting manual location selection.
4. THE Search_Service SHALL use geospatial indexes to filter providers by service area coverage and travel radius.
5. THE Platform SHALL NOT expose residential GPS coordinates of providers unless the provider explicitly opts in to business-location publishing.
6. THE Platform SHALL support locality synonyms and Indian address peculiarities and SHALL NOT rely exclusively on one map vendor autocomplete.

### Requirement 5: Search Ranking and Filters

**User Story:** As a customer, I want search results ranked by relevance and filterable, so that I can find the most suitable provider.

#### Acceptance Criteria

1. THE Search_Service SHALL rank results by a configurable combination of service eligibility, service coverage, data freshness, distance, availability, and quality.
2. THE Search_Service SHALL support filters including category, subcategory, neighborhood, pincode, radius, time, date, price band, rating threshold, verified credentials, schedule, language, and staff capacity.
3. WHEN sponsored listings are displayed, THE Search_Service SHALL label them as sponsored.
4. WHEN no eligible provider is found, THE Search_Service SHALL provide explainable reasons and offer search expansion options.
5. THE Platform SHALL NOT imply that star ratings are equivalent across emergency, hospital, and standard service categories.

### Requirement 6: Customer Contact Disclosure

**User Story:** As a customer, I want to reveal a provider's contact information, so that I can reach out directly.

#### Acceptance Criteria

1. WHEN a Customer taps to reveal or call an approved business contact, THE Platform SHALL record a CONTACT_VIEW event capturing the permitted disclosure.
2. THE Platform SHALL NOT interpret a CONTACT_VIEW as proof of a conversation, lead acceptance, or completed job.
3. THE Platform SHALL display only business-approved contact numbers for tap-to-call actions.
4. FOR every Service_Category except Hospital Discovery, THE Platform SHALL treat Direct Call as the first-preference action and Request Callback as the secondary action (contact-first) — including Photographers and Interior Designers using the same contact-first pattern as Car Drivers and Ambulance Directory; Create lead / enquiry and optional Make booking remain available as secondary paths where the category policy allows.
5. WHEN a Customer reveals a business contact or requests a callback for a non-hospital category, THE Platform SHALL create or update a contact case or LEAD in pending-confirmation and SHALL NOT mark a BOOKING as CONFIRMED from dial or callback alone (Requirement 10.5).
6. THE Hospital Discovery category is informational only: THE Platform SHALL present facility information (specialties, facility services, static bed capacity, visiting hours, support contact) and optional appointment enquiry, and SHALL NOT apply the contact-first pending-confirmation contact-case lifecycle used for other categories.

### Requirement 7: Customer Lead Submission

**User Story:** As a customer, I want to submit a structured requirement to providers, so that I can get callbacks or quotations.

#### Acceptance Criteria

1. WHEN a Customer submits a structured requirement, callback request, or quotation request, THE Platform SHALL create a LEAD with a status of SUBMITTED.
2. THE Lead_Creation_Service SHALL capture category-specific answers using schema-driven questionnaires.
3. THE Lead_Creation_Service SHALL support image attachments as optional fields.
4. THE Lead_Creation_Service SHALL support save-draft and preview-before-submit functionality.
5. THE Lead_Creation_Service SHALL assign an Idempotency_Key to each LEAD creation request to prevent duplicate submissions.
6. THE Customer requirement capture SHALL use a conversational stepper with as few fields as necessary, conditional category-specific questions, and an estimated time to complete.

### Requirement 8: Lead State Machine

**User Story:** As a platform operator, I want leads to follow a defined state machine, so that lead lifecycle is consistent and auditable.

#### Acceptance Criteria

1. THE Lead_Service SHALL enforce the state machine: DRAFT -> SUBMITTED -> ROUTED -> VIEWED -> ACCEPTED, or DECLINED, or EXPIRED, or CANCELLED.
2. THE Lead_Service SHALL support the optional branch: ACCEPTED -> QUOTED -> CUSTOMER_CONFIRMED -> CONVERTED_TO_BOOKING.
3. THE Lead_Service SHALL support Quote rejection by the Customer.
4. THE Lead_Service SHALL record every state transition as an immutable Activity_Event with actor, timestamp, old state, new state, reason, source, Idempotency_Key, and correlation ID.
5. WHERE an Admin mediates or re-routes a LEAD, THE Lead_Service SHALL retain full lineage of the original and derived LEADs.

### Requirement 9: Callback Request Lifecycle

**User Story:** As a customer, I want to request a callback from a provider, so that I can be contacted at my convenience.

#### Acceptance Criteria

1. WHEN a Customer requests a callback, THE Platform SHALL create a Callback_Request with a status of CALLBACK_REQUESTED.
2. THE Callback_Service SHALL support callback statuses: requested, acknowledged, attempted, reached, unreachable, and closed.
3. THE Callback_Service SHALL NOT auto-complete a LEAD based on callback events.
4. THE Platform SHALL record callback outcomes as Customer-reported or Partner-reported unless integrated with consented telephony evidence.

### Requirement 10: Booking State Machine

**User Story:** As a customer, I want to book a service with a defined lifecycle, so that I can track the job from request to completion.

#### Acceptance Criteria

1. THE Booking_Service SHALL enforce the state machine: REQUESTED -> AWAITING_PARTNER -> PARTNER_ACCEPTED -> CONFIRMED -> ASSIGNED -> EN_ROUTE -> ARRIVED -> IN_PROGRESS -> SERVICE_MARKED_COMPLETE -> CUSTOMER_CONFIRMED -> CLOSED.
2. THE Booking_Service SHALL support exceptional paths: DECLINED, EXPIRED, CANCELLED_BY_CUSTOMER, CANCELLED_BY_PARTNER, NO_SHOW, DISPUTED, REFUND_PENDING, REFUNDED, and ADMIN_CLOSED.
3. THE Booking_Service SHALL define legal transitions, side effects, SLA, notification requirements, and authorization matrix in code.
4. THE Booking_Service SHALL record every transition as an immutable Activity_Event.
5. THE Booking_Service SHALL NOT reuse a falsely confirmed normal booking lifecycle for emergency ambulance contact requests.
6. WHEN a booking is in the EN_ROUTE or IN_PROGRESS state for the Car Driver Services or Ambulance Directory Service_Category, THE Booking_Service SHALL support optional live partner GPS tracking with explicit partner consent, route polyline display, and ETA interpolation, and SHALL NOT enable live GPS tracking for home service categories such as electrical, plumbing, and cleaning.

### Requirement 11: Availability and Capacity Management

**User Story:** As a platform operator, I want availability and capacity to reflect actual resources, so that overbooking is prevented.

#### Acceptance Criteria

1. THE Availability_Service SHALL transactionally lock Staff and asset assignments while creating Resource_Reservations to prevent overbooking.
2. THE Availability_Service SHALL automatically expire temporary holds and release Capacity unless confirmed.
3. THE Availability_Service SHALL represent Capacity as the actual concurrent Staff, equipment, or vehicles qualified for a requested service and time.
4. THE Availability_Service SHALL include preparation time, job duration, travel buffer, and shift limits in calendar conflict calculations.
5. WHEN a Staff member is reserved in one Service_Category, THE Availability_Service SHALL decrease Capacity in all overlapping categories.
6. WHEN calculating available time slots for a Customer's selected location, THE Availability_Service SHALL compute slot availability based on the density of available and qualified Partners in the Customer's geo-cluster, such that slots shrink or expand based on real supply in the area.

### Requirement 12: Availability Truth Labels

**User Story:** As a customer, I want to know the actual availability of providers, so that I am not misled about who can serve me.

#### Acceptance Criteria

1. THE Platform SHALL NOT mark availability, ETA, bed capacity, ambulance dispatch, or booking as confirmed without explicit trusted provider or authorized integration confirmation.
2. WHERE a provider status is "Available now", THE Platform SHALL require a trusted, recent check-in or system-derived free slot plus service-zone match.
3. THE Platform SHALL display "Last updated" timestamps and stale or unknown states for provider availability.
4. THE Platform SHALL display the following status labels where appropriate: Available, Busy, Reserved, Offline, Paused, and Unknown.

### Requirement 13: Partner Onboarding

**User Story:** As a partner, I want to onboard and get verified, so that I can receive leads and jobs.

#### Acceptance Criteria

1. WHEN a Partner begins onboarding, THE Onboarding_Service SHALL guide the Partner through phone verification, individual or organization choice, Service_Category selection, address and coverage, evidence upload, and consent.
2. THE Onboarding_Service SHALL submit the Partner for Admin review with a status of pending.
3. THE Onboarding_Service SHALL support statuses: pending, needs_changes, approved, and rejected.
4. THE Platform SHALL publish a Partner's live Service_Listing only after the relevant Service_Category is approved.
5. THE Onboarding_Service SHALL allow a single Partner account to be approved for one Service_Category while pending for another.

### Requirement 14: Verification Engine

**User Story:** As an admin, I want a configurable verification engine, so that I can verify partners according to category-specific requirements.

#### Acceptance Criteria

1. THE Verification_Engine SHALL implement a configurable, category-aware verification process with evidence type, legal basis, review methodology, jurisdiction, issuer, issue date, expiry date, authenticity status, review actor, re-verification cadence, and appeal path.
2. THE Verification_Engine SHALL enforce the state machine: not_started -> draft -> submitted -> automated_precheck -> pending_human_review -> needs_correction -> approved, or rejected, or suspended, or expired, or revoked.
3. THE Verification_Engine SHALL implement per-category approval independent from other categories.
4. THE Verification_Engine SHALL implement per-category credential expiry rechecks.
5. THE Verification_Engine SHALL allow an Admin to revoke a misleading claim or credential independently from deactivating the entire Partner.
6. THE Verification_Engine SHALL require mandatory Aadhaar identity verification for all Partner onboarding through DigiLocker API integration, with OCR scanning of physical Aadhaar cards as a fallback, and SHALL verify the Partner's Aadhaar-verified name against the Partner profile name before approving verification.
7. THE Verification_Engine SHALL support optional PAN card verification and business GSTIN validation through API integration for organization-type Partners, where the Verification_Engine SHALL verify the PAN or GSTIN against the issuing authority before approving the organization.
8. THE Verification_Engine SHALL support optional face liveness detection and biometric template matching against government ID photos for high-risk Service_Categories including Car Driver Services and Ambulance Directory, where the face match SHALL prevent one person from impersonating another during verification.

### Requirement 15: Verification Badge Scope

**User Story:** As a customer, I want verification badges that show specific scope and validity, so that I can trust the displayed credentials.

#### Acceptance Criteria

1. THE Platform SHALL display verification badges that include scope and validity, such as "Identity reviewed", "Driving license verified for permitted vehicle class", and "Facility registration reviewed".
2. THE Platform SHALL NOT display a universal "100% safe" badge.
3. THE Platform SHALL separate provider profile visibility from provider operational acceptance.
4. THE Platform SHALL prevent suspended or expired-category Partners from accepting new jobs.

### Requirement 16: Partner Lead Management

**User Story:** As a partner, I want to manage incoming leads, so that I can accept, decline, or quote on requirements.

#### Acceptance Criteria

1. WHEN a LEAD is routed to a Partner, THE Partner_App SHALL display a new lead notification with requirement summary and SLA countdown.
2. THE Partner_App SHALL support actions: accept, decline with reason, quote, suggest alternate slot, request clarification, initiate callback, and convert LEAD to BOOKING.
3. THE Partner_App SHALL display minimal Customer data until appropriate disclosure is authorized.
4. THE Lead_Routing_Service SHALL route LEADs to one or more Partners according to configurable distribution rules with deduplication and consent.

### Requirement 17: Partner Availability Management

**User Story:** As a partner, I want to manage my availability, so that I receive leads only when I can serve.

#### Acceptance Criteria

1. THE Partner_App SHALL allow Partners to toggle accepting new jobs, set working hours, pause, take breaks, set vacations, and define locality and radius.
2. THE Partner_App SHALL allow organization managers to manage Staff rosters, skills, shifts, coverage, availability, approve replacements, and define assignment rules.
3. THE Partner_App SHALL display next free time and remaining Capacity only when derived from reliable scheduling data.
4. THE Partner_App SHALL provide an explicit On Duty / Off Duty toggle that controls whether the Partner receives new leads and streams location data, and SHALL display a persistent visible notification to the Partner whenever the foreground location service is active.
5. THE Partner_App SHALL request background location permission and battery optimization exemption only when the Partner activates On Duty, and SHALL NOT stream GPS coordinates while the Partner is Off Duty.

### Requirement 18: Partner Job Lifecycle

**User Story:** As a partner, I want to track job progress, so that I can record work from acceptance to completion.

#### Acceptance Criteria

1. THE Partner_App SHALL support job states: accept, reject, customer confirmation, assignment, en route, arrived, start, pause, resume, complete, customer confirmation or dispute, and closed.
2. THE Partner_App SHALL record server timestamps for all job state transitions.
3. THE Work_Session timer SHALL support manual start and stop and automatic start only on a consented, reliable trigger.
4. THE Work_Session timer SHALL support corrections with reasons and a supervisor audit trail.
5. THE Platform SHALL NOT perform invisible or continuous location tracking.
6. WHEN a Partner marks a job as SERVICE_MARKED_COMPLETE, THE Partner_App SHALL require the Partner to upload at least one photo as completion proof, and THE Platform SHALL store the completion proof image and make it available for Customer review before the booking transitions to CUSTOMER_CONFIRMED.
7. WHEN a booking transitions to EN_ROUTE, THE Customer_App SHALL generate a one-time QR code tied to the booking and a short-lived token expiring within 15 minutes, and THE Partner_App SHALL require the Partner to scan the Customer's QR code to record an immutable timestamped proof of physical arrival before the booking can transition to ARRIVED.
8. IF a Partner attempts to transition a booking to ARRIVED without scanning a valid unexpired QR token, THEN THE Platform SHALL reject the transition and return an error indicating that arrival verification is required.

### Requirement 19: Partner Team Management

**User Story:** As an organization manager, I want to manage my team, so that I can assign the right staff to jobs.

#### Acceptance Criteria

1. THE Team_Management_Service SHALL allow organization managers to invite Staff, restrict permissions, set skills, shifts, coverage, and availability.
2. THE Team_Management_Service SHALL allow managers to approve replacements and define assignment rules.
3. THE Team_Management_Service SHALL ensure Staff can view only assigned jobs, relevant Customer details, and necessary task instructions.

### Requirement 20: Partner Earnings and Finance

**User Story:** As a partner, I want to track earnings and payments, so that I understand my financial position.

#### Acceptance Criteria

1. THE Finance_Service SHALL track jobs, self-reported cash, UPI, or card payment status, invoices and receipts when eligible, gross service value, platform fees, taxes, refunds, disputes, and net settlement.
2. THE Finance_Service SHALL label self-reported payments as "declared paid" and gateway-verified payments as "payment confirmed by gateway".
3. THE Finance_Service SHALL record all financial transactions as immutable Ledger_Entries.
4. THE Finance_Service SHALL NOT calculate payouts from mutable current prices and SHALL use immutable Ledger_Entries for financial reconciliation.
5. THE Finance_Service SHALL verify the Partner's bank account through a penny-drop verification API that validates the account holder name against the registered Partner identity before enabling any payout to that bank account.
6. THE Finance_Service SHALL support on-device PDF invoice and receipt generation for completed jobs, where the generated PDF SHALL include job details, itemized charges, Partner and Customer identifiers, and a unique invoice number, and SHALL allow the Partner to share the PDF outside the app.

### Requirement 21: Admin Command Center

**User Story:** As an admin, I want a command center, so that I can monitor platform health and pending actions.

#### Acceptance Criteria

1. THE Admin_CRM SHALL display live totals including pending KYC, active requests, unassigned requests, overdue callbacks, late bookings, complaints, Service_Category and city funnels, and incident alerts.
2. THE Admin_CRM SHALL display data freshness indicators for all displayed metrics.

### Requirement 22: Admin User CRM

**User Story:** As an admin, I want to manage user records, so that I can support customers and handle data requests.

#### Acceptance Criteria

1. THE Admin_CRM SHALL display Customer identity and profile with masked sensitive data.
2. THE Admin_CRM SHALL display history of opt-in contact, LEAD, and BOOKING interactions.
3. THE Admin_CRM SHALL support consent requests, anonymization, and deletion procedures.
4. THE Admin_CRM SHALL support support cases associated with users.

### Requirement 23: Admin Partner CRM

**User Story:** As an admin, I want to manage partner records, so that I can oversee verification and operations.

#### Acceptance Criteria

1. THE Admin_CRM SHALL display Partner and Organization profiles, services, Staff, vehicles, facilities, Service_Category eligibility, Verification_State, documents, expiry, revisions, suspensions, and appeals.
2. THE Admin_CRM SHALL allow Admins to suspend a single Service_Category while keeping other verified categories active if policy permits.

### Requirement 24: Admin Verification Review Console

**User Story:** As a verification reviewer, I want a structured review console, so that I can verify partner claims accurately.

#### Acceptance Criteria

1. THE Verification_Review_Console SHALL provide a checklist by Service_Category, side-by-side claim and document review, human review notes, and evidence provenance.
2. THE Verification_Review_Console SHALL support requests for corrections and time-limited approvals.
3. THE Verification_Review_Console SHALL require secondary approval for high-risk roles.

### Requirement 25: Admin Lead Routing and Booking Operations

**User Story:** As an operations admin, I want to manage lead routing and bookings, so that I can ensure service delivery.

#### Acceptance Criteria

1. THE Admin_CRM SHALL provide a queue with Service_Category and city SLA tracking, manual reassignment, Staff capacity, failover, cancellations, no-show, refund, and escalation paths.
2. THE Admin_CRM SHALL NOT fabricate service acceptance.

### Requirement 26: Admin Trust and Safety

**User Story:** As a safety reviewer, I want trust and safety tools, so that I can protect platform users.

#### Acceptance Criteria

1. THE Trust_Safety_Service SHALL detect fraud and copycat signals, false listings, document tampering, copyright complaints, unsafe service complaints, and abuse.
2. THE Trust_Safety_Service SHALL implement safety incident audit workflows.

### Requirement 27: Admin Quality and Ratings Moderation

**User Story:** As a quality admin, I want to moderate reviews, so that ratings remain trustworthy.

#### Acceptance Criteria

1. THE Quality_Service SHALL provide a moderation queue with verified review eligibility, appeal, and suspicious review pattern detection.
2. THE Quality_Service SHALL implement anti-bribery and no review-selling controls.
3. THE Platform SHALL flag suspicious review clusters.

### Requirement 28: Admin Analytics

**User Story:** As an analyst, I want operational metrics, so that I can measure marketplace health.

#### Acceptance Criteria

1. THE Analytics_Service SHALL track metrics including search-to-contact, search-to-lead, lead-to-accepted, booked-to-completed, response time percentiles, fill rate, cancellations, retention, complaints, active supply, verified supply per area, and partner reliability.
2. THE Analytics_Service SHALL define each metric with exact numerator, denominator, time window, source event, deduplication, and freshness.
3. THE Analytics_Service SHALL use reason codes for rejection, cancellations, and failed matching.
4. THE Analytics_Service SHALL NOT place medical data in general analytics.

### Requirement 29: Admin Configuration

**User Story:** As an admin, I want to configure platform settings, so that I can adapt without code deploys.

#### Acceptance Criteria

1. THE Admin_CRM SHALL allow configuration of Feature_Flags, cities, geo service zones, service questionnaires, cancellation policy, SLA, notification templates, roles, rate limits, hidden categories, and legal notices.
2. THE Catalog_CMS SHALL allow content management of Service_Categories, services, requirements forms, documents, pricing explanations, local content, service-area rules, and SEO pages without code deploys.

### Requirement 30: Admin Audit Trail

**User Story:** As an admin, I want immutable audit logs, so that critical actions are traceable.

#### Acceptance Criteria

1. THE Admin_CRM SHALL record immutable Audit_Events for critical Admin actions with reviewer attribution and timestamps.
2. THE Admin_CRM SHALL maintain an activity timeline of immutable important events and operator action history.
3. THE Admin_CRM SHALL restrict bulk identity-document export with privacy checks and access logs.

### Requirement 31: Service Category Configuration

**User Story:** As a platform operator, I want each service category to be config-driven, so that I can customize workflows per category.

#### Acceptance Criteria

1. THE Catalog_Service SHALL treat each Service_Category as a config-driven workflow with custom questionnaires, documents, quote basis, matching rules, durations, and eligibility requirements.
2. THE Catalog_Service SHALL share common fields across categories: category, subcategory, location, service area, provider type, verified status, skill tags, languages, pricing model, gallery, working hours, time slots, travel radius, lead SLA, crew capacity, rating breakdown, cancellation terms, offered contact method, and Admin notes.

### Requirement 32: Electrical Works Category

**User Story:** As a customer, I want to find and book electricians, so that I can get electrical work done.

#### Acceptance Criteria

1. WHEN a Customer selects the Electrical Works Service_Category, THE Platform SHALL collect fault or installation type, symptoms, approximate urgency, property type, optional photos, location, and desired time.
2. THE Platform SHALL display nearby eligible electricians or teams with credentials, ratings, and response history.
3. THE Platform SHALL support actions: tap call, request callback, request quotation, or booking.
4. THE Partner_Profile for electrical works SHALL capture skills, license or competency evidence where locally required, experience, Staff count, operating area, visit fee, emergency and out-of-hours availability, safety equipment declaration, and installation and warranty policy.
5. WHERE high-risk electrical work is classified, THE Platform SHALL display appropriate safety messages.

### Requirement 33: Plumbing Works Category

**User Story:** As a customer, I want to find and book plumbers, so that I can get plumbing work done.

#### Acceptance Criteria

1. WHEN a Customer selects the Plumbing Works Service_Category, THE Platform SHALL collect problem type, optional photo or video, urgency, severity, and location.
2. THE Platform SHALL support visit or quote selection and comparison of plumbers or teams.
3. THE Partner_Profile for plumbing SHALL capture specialties, crew, tools, materials handling, estimated visit fee, warranty period, and work zones.
4. THE Admin_CRM SHALL support refund and dispute workstreams with response SLA for plumbing complaints.

### Requirement 34: Cleaning and Appliance Care Category

**User Story:** As a customer, I want to book cleaning and appliance services, so that I can maintain my home and appliances.

#### Acceptance Criteria

1. THE Platform SHALL support subcategories: house cleaning, AC cleaning or service, and water purifier servicing as operationally distinct services.
2. WHEN a Customer selects house cleaning, THE Platform SHALL collect property type, rooms, area or size, dirt or effort level, supplies, duration, visit frequency, and date, and SHALL support one-time cleaning with Full Day or Half Day duration options.
3. THE Recurring_Booking_Plan engine SHALL support hourly, weekly, and monthly schedules, skip, pause, reschedule, crew continuity, service checklist, and after-service approval.
4. WHEN a Customer selects AC cleaning or service, THE Platform SHALL collect AC type, count, tonnage if known, access or height, symptoms, tools, and additional charges.
5. WHEN a Customer selects water purifier servicing, THE Platform SHALL collect type, brand, filter replacement, membrane replacement, sanitization, leakage, installation, model, observed TDS only if the user knows it, symptoms, and expected parts.
6. THE Partner_Profile for cleaning SHALL support agency with Staff and supervisors, technician team, or individual specialist with Staff assignment by relevant skills, supply and equipment checklist, crew count, and travel time.
7. WHERE before or after media is captured, THE Platform SHALL require Customer permission and SHALL apply privacy protections.

### Requirement 35: Car Driver Services Category

**User Story:** As a customer, I want to hire verified drivers, so that I can get driven in my own or rented vehicle.

#### Acceptance Criteria

1. WHEN a Customer selects Car Driver Services, THE Platform SHALL collect trip type (one-way, local hourly, outstation, multi-day), pickup and drop-off where necessary, trip date and time, approximate duration, vehicle ownership type (own vehicle or rented vehicle), vehicle class (hatchback, sedan, SUV, MPV, manual, automatic, other approved classes), license and experience filters, and language preferences.
2. THE Platform SHALL display eligible available drivers with the distinction "Driver only" versus "Vehicle included" shown clearly.
3. THE Driver_Verification_Service SHALL verify driving license authenticity, class, validity, identity, and region-specific requirements through a dedicated driving license verification API, and SHALL match the license holder name against the Partner's Aadhaar-verified identity before approving the Car Driver category.
4. THE Driver_Verification_Service SHALL re-verify expired licenses and SHALL NOT treat a photo upload alone as official verification.
5. THE Platform SHALL validate license compatibility with requested vehicle types before display or assignment.
6. THE Partner_Profile for drivers SHALL capture driver identity, photo with consent, driving license number or last digits for display only, issuing authority, license class endorsements, expiry, permitted vehicle types, manual or automatic proficiency, languages, years of experience, service area, hourly and day rates, night and outstation pricing, breaks, travel constraints, and safety policy.

### Requirement 36: Ambulance Directory Category

**User Story:** As a customer, I want to find verified private ambulance operators, so that I can arrange emergency and non-emergency medical transport.

#### Acceptance Criteria

1. THE Ambulance_Category SHALL display a prominent emergency assistance banner with the government emergency number 112 and regional options such as 108 where applicable.
2. THE Ambulance_Category SHALL allow both emergency and non-emergency transport selection including transport type, pickup, destination, wheelchair or stretcher needs, time, attendant needs, and operator.
3. THE Ambulance_Category SHALL display private ambulance operator contact numbers for direct booking and availability inquiry, in addition to the government emergency numbers 112 and 108.
4. THE Platform SHALL NOT estimate or promise emergency arrival unless a proven live dispatch integration exists.
5. THE Platform SHALL NOT display unconfirmed claims including "Available now", "24x7 guaranteed", "ICU on wheels", or "doctor onboard".
6. THE Platform SHALL NOT use automated ranking implying survival outcomes or clinical excellence.
7. THE Ambulance_Category SHALL display a high-contrast emergency shortcut always available, even without login.
8. THE Platform SHALL minimize health-related data and SHALL NOT require describing symptoms to display emergency helplines.
9. THE Partner_Profile for ambulance operators SHALL capture operator registration, ambulance vehicle documents and insurance, service type, equipment capabilities, staffed or unstaffed configuration, qualified personnel certifications, service radius, operating hours, dispatch phone, verified last update, city or region, and category-specific compliance documentation.
10. THE Admin_CRM SHALL support medical transport-specific KYC, vehicle, equipment, and crew document review with expiry reminders and the ability to hide unverified or stale provider claims immediately.
11. THE Ambulance_Category SHALL treat Direct Call and Request Callback as the primary customer actions for arranging transport; full in-app booking lifecycle and live dispatch features MAY be enabled later via feature flags without changing this contact-first default.
12. WHEN a Customer opens Ambulance Directory, THE Platform SHALL resolve nearby listings using auto-detected location, manual city or area selection, or the location stored on the Customer profile when present.
13. THE Ambulance_Category SHALL list operators as Organization owners that may be a single owner-driver or an owner with multiple vehicle Staff drivers, and SHALL present the owner listing as the selectable contact for Direct Call or callback.
14. THE Contact_Flow for Ambulance Directory SHALL present Direct Call as the first-preference action and Request Callback as the secondary action; availability confirmation over the phone is expected and SHALL NOT by itself mark a BOOKING as CONFIRMED (Requirement 10.5).
15. WHEN a Customer reveals a private ambulance contact or requests a callback, THE Platform SHALL record a contact case or LEAD in a pending-confirmation state and SHALL NOT invent dispatch, EN_ROUTE, or capacity-confirmed status from the dial or callback alone.
16. THE Notification_Service SHALL send timed confirmation nudges to the Customer (and Partner where applicable) after a configurable interval following contact or callback, asking whether the operator confirmed availability; only an explicit in-app confirmation by Customer or Partner SHALL convert the case to a BOOKING and tag `customer_id` to the Partner for further status monitoring.
17. WHEN a BOOKING for Ambulance Directory has been updated to a started state (for example IN_PROGRESS or SERVICE_MARKED_COMPLETE wait) and has not reached a terminal closed state within a configurable SLA, THE Background_Job_Service SHALL remind both Customer and Partner to update status.
18. AFTER a BOOKING for Ambulance Directory is confirmed in-app, THE Platform SHALL allow the Customer to submit feedback or a review about the Partner; feedback SHALL NOT be required solely because a contact number was dialed.
19. Full ambulance booking lifecycle transitions (including optional EN_ROUTE) and live partner GPS tracking SHALL remain gated behind feature flags (`ambulance_full_booking_lifecycle`, `live_partner_tracking_maps`) and SHALL NOT be required for contact-first Direct Call or callback flows.

### Requirement 37: Hospital Discovery Category

**User Story:** As a customer, I want to find verified hospital information and its facility services, so that I can decide where to enquire — without a contact-first booking lifecycle.

#### Acceptance Criteria

1. THE Hospital_Category SHALL display a verified facility directory with specialties, contact numbers, address, visiting hours, and facility-provided / best services (informational listing only).
2. THE Hospital_Category SHALL support optional appointment inquiry (LEAD) and MAY offer a simple dial of the published support number without opening a pending-confirmation contact case.
3. THE Platform SHALL NOT display live "beds available", "doctor available", "ICU available", "best hospital", or emergency admission assurance without a documented, authorized, timestamped information source, but THE Platform SHALL display the total number of beds supported by a hospital facility as a static capacity indicator.
4. THE Hospital_Category SHALL support multiple branches independently.
5. THE Hospital_Category SHALL guide emergency queries to the hospital's support team rather than claiming nearby beds are available.
6. THE Hospital_Partner profile SHALL capture organization owner or Admin with authorized contact, registration certificate under applicable state framework, accreditation only if independently verifiable, department or specialty, facility amenities, authorized Staff, visiting hours, contact endpoints, and evidence and version dates.
7. THE Admin_CRM SHALL support facility registration validation, claim moderation, impersonation checks, medical information change logs, and removal of misleading accreditation.
8. THE Hospital_Category SHALL NOT use Direct Call / Request Callback contact-first pending-confirmation flows defined for other service categories (Requirement 6.4–6.6).

### Requirement 38: Paint Artists Category

**User Story:** As a customer, I want to find and book paint artists/crews, so that I can schedule interior or exterior painting work.

#### Acceptance Criteria

1. WHEN a Customer selects the Paint Artists Service_Category (`paint_artists`), THE Platform SHALL collect paint work type, property type, approximate area, preferred start, surface condition, and budget band.
2. THE Platform SHALL support contact-first Direct Call / Request Callback, portfolio browse, quote discussion, booking, job completion, and review.
3. WHEN a paint artist booking has two overlapping reservations for the same required equipment, THE Booking_Service SHALL produce a deterministic conflict.
4. THE Booking_Service SHALL reserve all required crew and shared equipment resources atomically or fail clearly.
5. THE Paint_Artist_Profile SHALL include portfolio, crew roster, paint specialties, equipment, travel limits, setup time, package inclusions, media rights and consents, Quote expiry, cancellation terms, and business phone.

### Requirement 38A: Photographers Category

**User Story:** As a customer, I want to find photographers with Direct Call / Request Callback first (like car drivers and ambulance), so that I can arrange event coverage quickly.

#### Acceptance Criteria

1. WHEN a Customer selects the Photographers Service_Category, THE Platform SHALL collect shoot type, event date/time, venue/location, coverage hours, video needed, and budget band.
2. THE Photographers_Category SHALL use the same contact-first UX as Car Drivers and Ambulance Directory: primary CTA Direct Call, secondary Request Callback; dial alone SHALL NOT mark a BOOKING as CONFIRMED (Requirement 6.4–6.5, 10.5).
3. THE Platform SHALL support optional package/quote lead and Make booking as secondary paths after contact.
4. THE Photographer_Profile SHALL include offer type (photographer only vs photo+video package), specialties, portfolio summary, crew count, equipment, travel limits, languages, experience, service area, starting package, delivery turnaround, cancellation terms, and business phone.
5. THE Photographers_Category SHALL NOT use live dispatch / EN_ROUTE semantics reserved for mobility categories.

### Requirement 38B: Interior Designers Category

**User Story:** As a customer, I want to find interior designers with Direct Call / Request Callback first, so that I can arrange a consultation or project quickly.

#### Acceptance Criteria

1. WHEN a Customer selects the Interior Designers Service_Category, THE Platform SHALL collect project type, property type, approximate area, preferred start, optional style preference, and budget band.
2. THE Interior_Designers_Category SHALL use the same contact-first UX as other non-hospital categories: primary CTA Direct Call, secondary Request Callback; dial alone SHALL NOT mark a BOOKING as CONFIRMED (Requirement 6.4–6.5, 10.5).
3. THE Platform SHALL support optional quote/lead and Make booking as secondary paths after contact.
4. THE Interior_Designer_Profile SHALL include offer type (consultation only vs design and execution), specialties, portfolio summary, style tags, crew count, travel limits, languages, experience, service area, starting consultation fee, typical project duration, cancellation terms, and business phone.
5. THE Interior_Designers_Category SHALL NOT use live dispatch / EN_ROUTE semantics reserved for mobility categories.

### Requirement 39: Pricing Models

**User Story:** As a platform operator, I want flexible pricing models, so that different services can be priced appropriately.

#### Acceptance Criteria

1. THE Pricing_Service SHALL support price models: contact-only, inspection-fee, fixed-price, starting-at, hourly, daily, quote-required, package, recurring, and informational-listing.
2. THE Pricing_Service SHALL label whether displayed rates are partner-supplied, platform-validated, or estimates.
3. THE Finance_Service SHALL represent all monetary amounts in smallest currency units (paise) in back-end accounting without floating-point money.
4. THE Pricing_Service SHALL support optional surge pricing with demand-based price multipliers for high-demand time windows, and SHALL display a transparent surge indicator label whenever surge pricing is applied.

### Requirement 40: Monetization and Payments

**User Story:** As a platform operator, I want configurable monetization, so that I can validate business models before committing.

#### Acceptance Criteria

1. WHERE in-app payments are enabled, THE Payment_Service SHALL integrate a regulated payment gateway via server-side webhook verification, refunds, and PCI-conscious tokenization.
2. THE Payment_Service SHALL verify webhook signatures and process webhooks idempotently so that retries do not double-credit the ledger.
3. THE Platform SHALL track commissions, fees, taxes, and settlement adjustments in an immutable ledger.
4. THE Platform SHALL NOT hold Customer funds in a self-made or unregulated escrow mechanism, but SHALL support optional regulated escrow through a licensed payment gateway for confirmed bookings where in-app payments are enabled, such that funds are locked when the booking is confirmed and released to the Partner upon Customer confirmation of completion or auto-released after a configurable dispute window.
5. THE Finance_Service SHALL label offline payments as self-reported and SHALL NOT present them as independently reconciled.
6. WHERE in-app payments are enabled and a Customer subscribes to a Recurring_Booking_Plan, THE Payment_Service SHALL support optional UPI e-Mandate-based automatic debit on schedule, and SHALL allow the Customer to pause or cancel the mandate at any time.

### Requirement 41: Customer Wallet, Referrals, and Coupons

**User Story:** As a customer, I want a wallet, referral rewards, and coupons, so that I can save money and refer friends.

#### Acceptance Criteria

1. THE Platform SHALL provide a Customer wallet that tracks platform credits, cashback, and referral bonuses with a transaction history.
2. THE Platform SHALL support a referral program where a Customer can refer friends using a unique referral code, and both referrer and referee receive a reward when the referee completes their first booking.
3. THE Platform SHALL support coupon redemption with best-coupon suggestion at checkout, expiry tracking, and usage limits.
4. THE Finance_Service SHALL record wallet transactions as immutable Ledger_Entries.
5. THE Platform SHALL NOT allow wallet credits to be withdrawn to external accounts unless explicitly enabled by Admin configuration.

### Requirement 42: In-App Customer Support Chat

**User Story:** As a customer, I want to chat with support inside the app, so that I can get help without leaving the platform.

#### Acceptance Criteria

1. THE Platform SHALL provide an in-app support chat that allows Customers and Partners to communicate with the support team in real time.
2. THE in-app support chat SHALL support text messages, image sharing, and quick reply templates.
3. THE Platform SHALL support escalation to WhatsApp as a secondary support channel.
4. THE Notification_Service SHALL notify the Customer or Partner when a support agent responds in the chat.
5. THE Platform SHALL maintain a support case history associated with each user for Admin review.

### Requirement 43: Customer-to-Partner Real-Time Chat

**User Story:** As a customer, I want to chat with the service provider directly, so that I can discuss requirements and share details before and during the service.

#### Acceptance Criteria

1. THE Platform SHALL provide a real-time chat channel between a Customer and a Partner that is scoped to a specific LEAD or BOOKING identifier.
2. THE real-time chat SHALL support text messages, image sharing, and quick-reply templates for common service questions.
3. THE Platform SHALL make the chat available when a LEAD is routed to a Partner and SHALL disable the chat when the associated LEAD or BOOKING reaches a terminal state.
4. THE Platform SHALL store chat messages securely and SHALL make them available for Admin review in trust and safety investigations.
5. THE Platform SHALL NOT reveal the Customer's phone number or personal contact details in the chat unless the Customer explicitly shares them, and SHALL use masked identifiers where call masking is enabled.
6. THE Notification_Service SHALL notify the Customer and Partner when a new chat message is received.

### Requirement 44: Notifications

**User Story:** As a user, I want timely notifications, so that I am informed of important events.

#### Acceptance Criteria

1. THE Notification_Service SHALL send notifications for events including partner application status, document expiry, new LEAD, callback, Quote, BOOKING status changes, Staff assignment, schedule changes, job start and finish, cancellations, reviews, complaints, contact confirmation nudges after Direct Call or callback (Requirement 36.16), and dual-party reminders when a started BOOKING remains unclosed past SLA (Requirement 36.17).
2. THE Notification_Service SHALL use push, in-app, and SMS channels based on urgency, consent, cost, and delivery state.
3. THE Notification_Service SHALL suppress duplicative notification storms.
4. THE Notification_Service SHALL enforce quiet hours for non-urgent marketing and operational nudges.
5. THE Notification_Service SHALL NOT reveal sensitive health, home details, or documents in locked-screen previews.

### Requirement 45: Customer Communication Consent

**User Story:** As a customer, I want explicit and consent-based communication, so that I am not contacted without permission.

#### Acceptance Criteria

1. THE Platform SHALL NOT perform auto-dialing, unrequested contact sharing, or silent call recording.
2. THE Contact_Flow SHALL allow Customers to choose "Call" or "Request callback".
3. WHERE call masking is enabled, THE Platform SHALL document provider billing, consent, and whether proof of connection is captured.

### Requirement 46: Public Website and SEO

**User Story:** As a visitor, I want an SEO-friendly public website, so that I can discover services via search engines.

#### Acceptance Criteria

1. THE Public_Website SHALL render pages including homepage, per-service landing, city and locality pages, service detail, verified provider profiles where consented, FAQs, how-it-works, become-a-partner, trust and verification explanation, policies, support, and legally required notices.
2. THE Public_Website SHALL use server-side rendering, canonical URLs, structured data only where accurate, sitemap and robots controls, and OpenGraph previews.
3. THE Public_Website SHALL avoid duplicate thin auto-generated city pages and fabricated reviews or star snippets.
4. THE Public_Website SHALL allow browsing and LEAD creation without installing the app and SHALL share backend state with the mobile apps.

### Requirement 47: Data Model and Persistence

**User Story:** As a backend architect, I want a normalized data model, so that entities are properly separated and consistent.

#### Acceptance Criteria

1. THE Data_Model SHALL separate User identity from Partner account, Organization, Partner service eligibility, Staff member, vehicle, Service_Listing, LEAD, and BOOKING.
2. THE Data_Model SHALL NOT flatten all Service_Categories into a single table with mostly null fields.
3. THE Data_Model SHALL use versioning so changes to the current service catalog do not alter historical BOOKINGs, Quotes, and approved service terms.
4. THE Data_Model SHALL snapshot accepted rates, terms, and party identities in BOOKINGs.
5. THE Data_Model SHALL separate public profile data from confidential evidence.
6. THE Data_Model SHALL define data retention classes.

### Requirement 48: Timestamp and Timezone Handling

**User Story:** As a developer, I want consistent time handling, so that availability calculations are accurate.

#### Acceptance Criteria

1. THE Platform SHALL store all timestamps in UTC.
2. THE Platform SHALL format timestamps per city or user timezone.
3. THE Platform SHALL NOT make availability calculations using device-local unsynchronized time.

### Requirement 49: Security and Authorization

**User Story:** As a security engineer, I want server-enforced authorization, so that clients cannot bypass business rules.

#### Acceptance Criteria

1. THE Backend_API SHALL validate all state transitions and permission checks server-side.
2. THE Backend_API SHALL NOT trust app-provided partner_id, pricing, Staff assignment, Verification_State, or job duration.
3. THE Platform SHALL implement least-privilege authorization with role-based access control.
4. THE Platform SHALL require two-person approval for high-risk Admin actions.
5. THE Platform SHALL enforce Admin multi-factor authentication and incorporate IP and device risk signals.

### Requirement 50: Document and Upload Security

**User Story:** As a security engineer, I want secure document handling, so that sensitive files are protected.

#### Acceptance Criteria

1. WHEN a file is uploaded, THE Upload_Service SHALL validate MIME type, restrict file size, and perform malware scanning.
2. THE Upload_Service SHALL store verification documents in encrypted private buckets with time-limited signed URLs.
3. THE Upload_Service SHALL store portfolio and listing photos in moderated public buckets.
4. THE Upload_Service SHALL strip metadata where needed and SHALL NOT place raw KYC images in logs or analytics.

### Requirement 51: Privacy and Data Protection

**User Story:** As a privacy officer, I want DPDP-compliant data handling, so that user rights are respected.

#### Acceptance Criteria

1. THE Platform SHALL implement data minimization, purpose-specific notices, granular consent, revocation, access, correction, and deletion flows.
2. THE Platform SHALL maintain a retention schedule and vendor data processing contracts.
3. THE Platform SHALL implement breach response planning.
4. THE Platform SHALL NOT require Customers to provide Aadhaar or government ID for browsing, contacting providers, submitting leads, or making bookings, and SHALL avoid unnecessary ID scans for Customers when a less intrusive option works, but THE Platform SHALL require mandatory Aadhaar verification for Partner identity verification through the Verification_Engine.
5. WHERE a Customer requests account deletion, THE Platform SHALL handle legal retention exceptions and dependency cleanup.

### Requirement 52: API Design and Contracts

**User Story:** As a developer, I want well-defined API contracts, so that integrations are reliable.

#### Acceptance Criteria

1. THE Backend_API SHALL support Idempotency_Keys for LEAD creation, BOOKING creation, payment actions, and status transitions.
2. THE Backend_API SHALL use cursor pagination for feed and listing endpoints.
3. THE Backend_API SHALL document error semantics including 409 for reservation conflict, 403 for unverified service, 422 for invalid evidence or answer, and 429 for rate limit, with user-friendly localized messages.
4. THE Backend_API SHALL use schema-driven forms for service-specific requirements rather than duplicated APIs per Service_Category.

### Requirement 53: Analytics Contact Quality

**User Story:** As an analyst, I want accurate contact quality metrics, so that I do not overstate engagement.

#### Acceptance Criteria

1. THE Analytics_Service SHALL track business contact reveals, outbound dial intents, callbacks requested, callbacks acknowledged, and customer-reported successful contact.
2. THE Analytics_Service SHALL NOT infer completed calls from the dialer opening.

### Requirement 54: Accessibility

**User Story:** As a user with accessibility needs, I want an accessible application, so that I can use the platform independently.

#### Acceptance Criteria

1. THE Customer_App SHALL implement WCAG-aligned contrast, large tap targets, screen-reader semantics, and readable type scaling.
2. THE Admin_CRM SHALL support keyboard navigation on web.
3. THE Platform SHALL provide skeleton, loading, empty, error, and permission-denied states for all key screens.
4. THE Platform SHALL provide low-bandwidth design and low-connectivity behavior with usable recovery paths.

### Requirement 55: Mobile App Architecture

**User Story:** As a mobile engineer, I want a feature-first architecture, so that the codebase is maintainable and scalable.

#### Acceptance Criteria

1. THE Customer_App and Partner_App SHALL use feature-first modules with separation of presentation, application, domain, and infrastructure layers using React Native + Expo with the New Architecture enabled.
2. THE mobile apps SHALL use React Navigation for declarative routing, typed DTOs with TypeScript, and immutable models.
3. THE mobile apps SHALL implement centralized design tokens, secure local key storage via expo-secure-store for tokens, react-native-mmkv for persistent state, and retry with backoff for transient network failures.
4. THE mobile apps SHALL provide interface abstractions for camera, calls, geolocation, maps, payments, and notifications.
5. THE mobile apps SHALL use Expo EAS Build for cloud-based Android and iOS builds and Expo EAS Update for over-the-air runtime updates without app store review.
6. THE mobile apps SHALL use a proven state management solution such as Redux Toolkit or TanStack Query with optimistic UI updates for server state synchronization.

### Requirement 56: Anti-Fraud

**User Story:** As a security engineer, I want fraud detection, so that the marketplace is protected.

#### Acceptance Criteria

1. THE Anti_Fraud_Service SHALL detect duplicate phone numbers, bank accounts, and business identifiers where lawful.
2. THE Anti_Fraud_Service SHALL generate perceptual duplicate-document flags.
3. THE Anti_Fraud_Service SHALL implement device abuse detection and rate limiting.
4. THE Anti_Fraud_Service SHALL ensure reviewer separation and support provider appeals.
5. THE Platform SHALL treat automated fraud flags as not proof of fraud.

### Requirement 57: Reviews and Ratings

**User Story:** As a customer, I want trustworthy reviews, so that I can make informed decisions.

#### Acceptance Criteria

1. THE Review_Service SHALL allow reviews only for eligible confirmed interactions under stated policy.
2. THE Review_Service SHALL flag suspicious review clusters.
3. THE Platform SHALL NOT create fake reviews.
4. THE Platform SHALL NOT implement punitive algorithm decisions without appeal controls.
5. THE Review_Service SHALL maintain tamper-resistant ratings with review counts.
6. THE Platform SHALL NOT assert medical quality based only on star ratings.

### Requirement 58: Cancellation and Dispute Policies

**User Story:** As a customer, I want fair cancellation and dispute handling, so that I am protected.

#### Acceptance Criteria

1. THE Platform SHALL support cancellation, no-show, dispute, replacement, and refund policies configurable by Service_Category and jurisdiction.
2. WHEN a Partner refuses a request, THE Platform SHALL provide the Customer with clear state, alternative results, and SHALL NOT create a false completed job.

### Requirement 59: Recurring Booking Management

**User Story:** As a customer, I want recurring bookings, so that I can schedule regular services.

#### Acceptance Criteria

1. THE Recurring_Booking_Plan engine SHALL support skip, pause, and reschedule with correct Availability updates.
2. THE Recurring_Booking_Plan engine SHALL support crew continuity for recurring assignments.

### Requirement 60: Background Jobs

**User Story:** As a platform operator, I want background job processing, so that the system handles tasks asynchronously.

#### Acceptance Criteria

1. THE Background_Job_Service SHALL process queues for notifications, document review reminders, verification expiry, auto-expire Resource_Reservations, scheduled BOOKING alerts (including contact confirmation nudges and dual-party reminders when a started BOOKING is not closed within SLA per Requirement 36.16 and 36.17), fraud flags, and backups.

### Requirement 61: Localization Readiness

**User Story:** As a user, I want the platform in my language, so that I can use it comfortably.

#### Acceptance Criteria

1. THE Platform SHALL support English as the initial language with a localization-ready design for Telugu, Kannada, and Hindi.
2. THE Platform SHALL support Indian mobile phone number format with E.164 normalization and future internationalization.
3. THE Platform SHALL use INR as the default currency.

### Requirement 62: Maps and Geocoding

**User Story:** As a customer, I want accurate location services, so that I can find providers near me.

#### Acceptance Criteria

1. THE Maps_Service SHALL use a provider adapter to abstract map vendor APIs and monitor API cost.
2. THE Maps_Service SHALL comply with provider storage and redistribution restrictions.
3. THE Platform SHALL provide manual city and pincode selection as a fallback when geocoding is unavailable.
4. THE Platform SHALL NOT use third-party map content beyond license terms including unapproved copying or storing of reviews or places information.
5. THE Platform SHALL use interactive Google Maps with route polylines and live partner GPS tracking ONLY for the Car Driver Services and Ambulance Directory Service_Categories where navigation and dispatch are essential, and SHALL NOT enable live Google Maps tracking for home service categories such as electrical, plumbing, and cleaning to minimize API costs.
6. WHERE live Google Maps tracking is enabled for Car Driver Services or Ambulance Directory, THE Platform SHALL require explicit partner consent before sharing GPS location and SHALL display a visible tracking indicator to both customer and partner.

### Requirement 63: Vertical Slice End-to-End Flow

**User Story:** As a product owner, I want a working vertical slice, so that I can validate the core platform flow end to end.

#### Acceptance Criteria

1. THE Platform SHALL implement an end-to-end flow: Customer searches, selects a provider, submits a requirement, Partner receives the LEAD, Partner accepts or rejects, and Admin observes the complete process.
2. THE vertical slice SHALL use real database persistence and tested Backend_APIs.
3. THE Platform SHALL explicitly stub third-party integrations including SMS, push notifications, maps, and payments rather than pretending they work.
4. THE Platform SHALL implement a manual verification queue before making provider profiles public with no unreviewed Partner auto-publishing.
5. THE vertical slice SHALL include realistic seed data with invented provider identities clearly marked as DEMO or NOT REAL records.
6. THE Platform SHALL NOT seed real government ID numbers or personal medical data.

### Requirement 64: Stale Listing Management

**User Story:** As a platform operator, I want to manage stale listings, so that customers see current and accurate provider information.

#### Acceptance Criteria

1. THE Platform SHALL manage stale listings with re-confirmation dates, phone validation, availability heartbeats, and soft hiding.
2. THE Search_Service SHALL display "Last updated" and stale or unknown states for provider listings.

### Requirement 65: Lead Funnel Analytics

**User Story:** As an analyst, I want lead funnel metrics, so that I can measure conversion through the lead lifecycle.

#### Acceptance Criteria

1. THE Analytics_Service SHALL track the LEAD funnel from submitted to routed to viewed to accepted to quoted to customer-confirmed to booked with abandonment and response SLA percentiles.
2. THE Analytics_Service SHALL track BOOKING metrics including confirmed, resource assignment, on-time start, completed with customer confirmation, cancellations, no-shows, and recurring retention.
3. THE Analytics_Service SHALL track supply metrics including active qualified professionals by location and Service_Category, unverified applicants, expired credentials, capacity utilization, stale listings, and partner response rate.
4. THE Analytics_Service SHALL track partner-specific funnel events separately from marketplace health metrics, including lead received, lead viewed, lead accepted, lead declined, job started, job completed, and review received, to support partner coaching, churn prediction, and lead routing optimization.
