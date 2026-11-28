# Design Document

## Overview

Local Crew is an India-first, location-based multi-service discovery and booking platform. It connects customers with verified individual professionals, teams, fleet operators, hospitals, paint artists, photographers, and interior designers across nine service categories. The platform implements a hybrid model combining directory discovery, qualified leads, optional bookings, and a job/CRM lifecycle with precise operational truth labels.

### Design Principles

1. **Truth over convenience** — Availability, ETA, capacity, and completion are never marked confirmed without explicit trusted evidence. This is the single most important invariant in the system and shapes every data model and API contract. (Requirements 12, 36, 37)

2. **Config-driven service categories** — Each of the seven service categories is a config-driven workflow with custom questionnaires, documents, quote basis, matching rules, durations, and eligibility requirements. The platform never hardcodes category logic; it reads from a versioned catalog. (Requirement 31)

3. **Server-authoritative** — All state transitions, permission checks, pricing, staff assignment, verification state, and job duration are validated server-side. The backend never trusts app-provided values for these. (Requirement 49)

4. **Immutable audit trail** — Every state transition produces an immutable Activity_Event with actor, timestamp, old state, new state, reason, source, idempotency key, and correlation ID. Financial transactions are immutable Ledger_Entries. (Requirements 8.4, 20.3)

5. **Entity separation** — User identity, Partner account, Organization, service eligibility, Staff, vehicle, listing, Lead, and Booking are separate entities. The data model never flattens all categories into a single table with mostly null fields. (Requirement 47)

6. **India-ready defaults** — E.164 phone normalization, INR currency in paise (integer, never floating-point), UTC timestamps with per-city/user timezone display, DPDP Act compliance, and Indian address peculiarities baked into the design. (Requirements 39.3, 48, 51, 61)

7. **Explicit stubs, not fictions** — Third-party integrations (SMS, push, maps, payments) are explicitly stubbed in Phase 1 rather than pretending they work. The vertical slice uses real database persistence and tested APIs but stubs external services. (Requirement 63)

### Key Architectural Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Mobile framework | React Native + Expo (New Architecture) | Shared codebase for Android/iOS, OTA updates via EAS, strong third-party ecosystem. Changed from the original master prompt's Flutter recommendation after evaluating Pronto's stack. |
| Partner App GPS | Notifee Foreground Service + ML Kit on-device | Persistent GPS streaming while On Duty; battery optimization bypass for Indian OEM devices (Xiaomi MIUI, Vivo, iQOO); on-device barcode + face detection removes cloud API dependency for liveness check. |
| Admin CRM | Next.js + TypeScript | SSR for fast initial load, App Router for nested layouts, server components for data-heavy CRM pages. |
| Public Website | Next.js (SSR/SSG) | SEO-critical pages need server rendering; shared component library with Admin CRM. |
| Backend | NestJS modular monolith | Domain boundaries without microservice overhead. Start with a modular monolith; extract services only when scale demands it. (Master prompt §3) |
| Database | PostgreSQL + PostGIS | Geospatial indexes for service-area queries, transactional integrity for reservations, double-entry-capable ledger. |
| Real-time | Socket.io | Room-scoped chat (by lead/booking ID), notification delivery, connection state management. Inspired by ExtraHand's architecture. |
| Payments | Razorpay/Juspay orchestrator | Regulated gateway, webhook verification, UPI e-Mandate support, escrow for confirmed bookings. |
| KYC | DigiLocker API + Cashfree RN SDK | Government-issued Aadhaar/PAN/DL retrieval with consent flow. OCR fallback for physical documents. |
| Auth | Phone SMS OTP + SNA + Email OTP + Google + Apple | Phone SMS OTP and SNA (OTPless) remain primary for Partners. Customers may also sign in with Google, Sign in with Apple, or Email OTP. Phone may be null until a Customer links it before lead/booking. Identity links prevent duplicate accounts. |
| Maps | Google Maps scoped to Car Driver + Ambulance only | Minimizes API costs. Home services use manual location selection and PostGIS-only queries. Live tracking only where navigation/dispatch is essential. |
| State management (mobile) | Redux Toolkit + TanStack Query | Redux Toolkit for local/UI state; TanStack Query for server state with optimistic updates and cache invalidation. |
| Monorepo | npm workspaces / Turborepo | Shared packages (types, DTOs, design tokens) across all four apps and backend. |

---

## Architecture

### High-Level System Diagram

```mermaid
graph TB
    subgraph "Client Applications"
        CA[Customer App<br/>React Native + Expo]
        PA[Partner App<br/>React Native + Expo]
        AC[Admin CRM<br/>Next.js + TypeScript]
        PW[Public Website<br/>Next.js SSR/SSG]
    end

    subgraph "Backend API - NestJS Modular Monolith"
        AGW[API Gateway / REST Controller Layer]
        
        subgraph "Domain Modules"
            AUTH[Auth Module]
            CAT[Catalog Module]
            SRCH[Search Module]
            LEAD[Lead Module]
            BOOK[Booking Module]
            AVAIL[Availability Module]
            VERIF[Verification Module]
            FIN[Finance Module]
            NOTIF[Notification Module]
            CHAT[Chat Module]
            ANAL[Analytics Module]
            TS[Trust & Safety Module]
        end
        
        BGJ[Background Job Service]
        EVT[Domain Event Bus<br/>NestJS EventEmitter]
    end

    subgraph "Real-time Layer"
        SIO[Socket.io Server<br/>attached to NestJS]
    end

    subgraph "Data Layer"
        PG[(PostgreSQL<br/>+ PostGIS)]
        REDIS[(Redis<br/>queues + cache)]
        S3P[S3 Private Bucket<br/>KYC documents]
        S3PB[S3 Public Bucket<br/>portfolio/listing photos]
    end

    subgraph "Third-Party Integrations"
        SMS[SMS Provider<br/>pluggable adapter]
        PUSH[FCM Push<br/>+ future APNs]
        PAY[Payment Gateway<br/>Razorpay/Juspay]
        DL[DigiLocker API<br/>+ Cashfree SDK]
        SNA[OTPless SNA<br/>carrier verification]
        MAPS[Google Maps<br/>Car Driver + Ambulance only]
        BANK[Penny-Drop<br/>Bank Verification]
    end

    CA --> AGW
    PA --> AGW
    AC --> AGW
    PW --> AGW
    
    CA -.->|WebSocket| SIO
    PA -.->|WebSocket| SIO
    AC -.->|WebSocket| SIO

    AGW --> AUTH & CAT & SRCH & LEAD & BOOK & AVAIL & VERIF & FIN & NOTIF & CHAT & ANAL & TS
    
    AUTH --> SNA
    AUTH --> SMS
    AUTH --> REDIS
    
    SRCH --> PG
    LEAD --> EVT
    BOOK --> EVT
    AVAIL --> PG
    VERIF --> DL
    VERIF --> S3P
    FIN --> PAY
    FIN --> BANK
    FIN --> PG
    NOTIF --> PUSH
    NOTIF --> SMS
    CHAT --> SIO
    CHAT --> PG
    
    EVT --> BGJ
    BGJ --> NOTIF
    BGJ --> AVAIL
    BGJ --> VERIF
    BGJ --> FIN
    
    CAT --> PG
    ANAL --> PG
    TS --> PG
    
    BOOK --> MAPS
    SRCH --> MAPS
```

### Repository Structure

The platform uses a monorepo managed with Turborepo and npm workspaces. Shared packages reduce duplication and enforce contract consistency across applications.

```
localcrew/
├── apps/
│   ├── customer-mobile/          # React Native + Expo (Customer)
│   ├── partner-mobile/           # React Native + Expo (Partner)
│   ├── admin-web/                # Next.js + TypeScript (Admin CRM)
│   ├── public-web/               # Next.js + TypeScript (Public SEO site)
│   └── api/                      # NestJS backend
├── packages/
│   ├── shared-types/             # TypeScript DTOs, enums, zod schemas
│   ├── shared-constants/        # Service category configs, state machine defs
│   ├── design-tokens/            # Shared design tokens (color, spacing, type)
│   ├── ui-components/            # Shared React component library
│   ├── api-client/               # Generated OpenAPI client
│   └── eslint-config/           # Shared linting rules
├── docker-compose.yml            # PostgreSQL + PostGIS, Redis, local dev
├── turbo.json                    # Turborepo pipeline config
├── package.json                  # Root workspace config
└── .env.example
```

**Rationale:** A monorepo ensures the four apps and backend share the same DTO definitions, state machine constants, and design tokens. Changes to API contracts propagate immediately to all clients through the `shared-types` package. Turborepo provides incremental builds and task caching.

### Backend Module Architecture

The NestJS backend is a modular monolith. Each module owns its domain logic, database tables, and external integrations. Modules communicate through a domain event bus (NestJS `EventEmitter2`) and explicit service-to-service calls only where transactional consistency is required.

```mermaid
graph LR
    subgraph "NestJS Modules"
        AUTHM[AuthModule]
        CATM[CatalogModule]
        SRCHM[SearchModule]
        LEADM[LeadModule]
        BOOKM[BookingModule]
        AVAILM[AvailabilityModule]
        VERIFM[VerificationModule]
        FINM[FinanceModule]
        NOTIFM[NotificationModule]
        CHATM[ChatModule]
        ANALM[AnalyticsModule]
        TSM[TrustSafetyModule]
        AUDITM[AuditModule]
        UPM[UploadModule]
    end

    subgraph "Cross-cutting"
        GUARD[RBAC Guards]
        PIPE[Validation Pipes]
        INT[Idempotency Interceptor]
        LOG[Logging Interceptor]
    end

    LEADM -->|state transition event| EVT2[EventEmitter2]
    BOOKM -->|state transition event| EVT2
    VERIFM -->|state transition event| EVT2
    AVAILM -->|capacity changed event| EVT2
    FINM -->|ledger entry event| EVT2
    
    EVT2 --> NOTIFM
    EVT2 --> ANALM
    EVT2 --> TSM
    EVT2 --> AVAILM
```

**Module responsibilities:**

| Module | Owns | Key Requirements |
|---|---|---|
| AuthModule | Phone OTP/SNA, Email OTP, Google/Apple OAuth, identity linking, token rotation, sessions, device management, MFA | Req 2, 49 |
| CatalogModule | Service categories, services, question schemas, pricing rules, category policy versions | Req 31 |
| SearchModule | Provider search, geospatial filtering, ranking, filters, sponsored listings | Req 4, 5, 64 |
| LeadModule | Lead creation, state machine, routing, quotes, callbacks, activity events | Req 7, 8, 9, 16 |
| BookingModule | Booking state machine, assignments, work sessions, recurring plans | Req 10, 18, 59 |
| AvailabilityModule | Capacity calculation, resource reservations, time slots, density-based slots | Req 11, 12 |
| VerificationModule | Verification cases, state machine, per-category approval, document review | Req 13, 14, 15, 24 |
| FinanceModule | Ledger entries, pricing, payments, payouts, invoices, wallet, coupons, referrals | Req 20, 39, 40, 41 |
| NotificationModule | Push/in-app/SMS delivery, quiet hours, notification dedup | Req 44 |
| ChatModule | Socket.io rooms, customer-partner chat, support chat, message storage | Req 42, 43 |
| AnalyticsModule | Funnel metrics, contact quality, supply metrics, reason codes | Req 28, 53, 65 |
| TrustSafetyModule | Fraud detection, document tampering, review moderation, incidents | Req 26, 27, 56, 57 |
| AuditModule | Immutable audit events, admin action history | Req 30 |
| UploadModule | File validation, malware scanning, signed URLs, metadata stripping | Req 50 |

### Deployment Topology

```mermaid
graph TB
    subgraph "CDN / Edge"
        CDN[Cloudflare / Vercel Edge]
    end
    
    subgraph "Application Layer"
        API1[NestJS API Instance 1]
        API2[NestJS API Instance 2]
        LB[Load Balancer]
    end
    
    subgraph "Real-time"
        SIO1[Socket.io Instance 1]
        SIO2[Socket.io Instance 2]
        ADAPTER[Redis Adapter]
    end
    
    subgraph "Data Layer"
        PG_M[(PostgreSQL Primary)]
        PG_R[(PostgreSQL Read Replica)]
        REDIS_I[(Redis)]
    end
    
    subgraph "Background Jobs"
        WORKER1[Background Worker 1]
        WORKER2[Background Worker 2]
    end
    
    CDN --> LB
    LB --> API1 & API2
    API1 --> SIO1
    API2 --> SIO2
    SIO1 & SIO2 --> ADAPTER
    ADAPTER --> REDIS_I
    API1 & API2 --> PG_M
    API1 & API2 --> PG_R
    API1 & API2 --> REDIS_I
    WORKER1 & WORKER2 --> PG_M
    WORKER1 & WORKER2 --> REDIS_I
```

Socket.io instances use a Redis adapter so that WebSocket connections across multiple API instances can broadcast to the same room. Background workers (driven by a Redis-backed queue — BullMQ) process notifications, reservation expiry, verification reminders, fraud flags, and scheduled alerts. (Requirement 60)

---

## Components and Interfaces

### Backend Service Interfaces

Each backend module exposes a service interface consumed by other modules and a REST controller consumed by clients. The interfaces below define the key contracts.

#### AuthModule

```typescript
interface AuthService {
  requestOtp(phoneE164: string, channel: 'sms' | 'sna'): Promise<OtpRequestResult>;
  verifyOtp(phoneE164: string, code: string, deviceId: string): Promise<AuthTokens>;
  attemptSna(phoneE164: string, carrierData: CarrierToken): Promise<SnaResult>;
  requestEmailOtp(email: string): Promise<OtpRequestResult>;
  verifyEmailOtp(email: string, code: string, deviceId: string): Promise<AuthTokens>;
  signInWithGoogle(idToken: string, deviceId: string): Promise<AuthTokens>;
  signInWithApple(identityToken: string, deviceId: string): Promise<AuthTokens>;
  linkPhone(userId: string, phoneE164: string, otpCode: string): Promise<User>;
  rotateTokens(refreshToken: string): Promise<AuthTokens>;
  revokeSession(sessionId: string): Promise<void>;
  verifyAdminMfa(userId: string, mfaCode: string): Promise<AuthTokens>;
}

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  session: Session;
  /** False until the customer links a verified phone (Req 2.11). Partners always true after phone gate. */
  phoneVerified: boolean;
}
```

The SNA flow works as follows: the mobile app sends the phone number to the backend, which calls the OTPless/carrier API. The carrier verifies whether the SIM in the device making the request matches the claimed number, using the CIBA (Client Initiated Backchannel Authentication) flow over cellular data. If the carrier confirms the match, the backend issues tokens without an OTP. If SNA is unavailable (WiFi-only, unsupported carrier, or mismatch), the backend falls back to SMS OTP. ([OTPless SNA](https://otpless.com/products/silent-network-auth), [Protectt.ai SMV](https://protectt.ai/silent-mobile-verification-india))

Google / Apple / Email OTP flows create or resume a `users` row via `user_identity_links` (`provider` + `provider_subject` unique). Customers may authenticate without `phone_e164`; progressive auth gates (lead / callback / booking) require a verified phone link. Partners must complete phone verification during onboarding and may optionally link Google, Apple, or email afterward.

#### CatalogModule

```typescript
interface CatalogService {
  getCategory(categoryId: string): Promise<ServiceCategory>;
  getQuestionSchema(categoryId: string, subcategoryId?: string): Promise<QuestionSchema>;
  getCategoryPolicyVersion(categoryId: string, version?: number): Promise<CategoryPolicyVersion>;
  listCategories(): Promise<ServiceCategory[]>;
}

// Category policy is versioned. Changes to the catalog do not alter historical
// bookings, quotes, or approved service terms (Requirement 47.3).
interface CategoryPolicyVersion {
  id: string;
  categoryId: string;
  version: number;
  questionSchema: QuestionSchema;
  pricingModels: PricingModel[];
  matchingRules: MatchingRule[];
  eligibilityRequirements: EligibilityRequirement[];
  verificationRequirements: VerificationRequirement[];
  effectiveFrom: Date;
  effectiveTo: Date | null;
}
```

#### SearchModule

```typescript
interface SearchService {
  searchProviders(query: SearchQuery): Promise<SearchResultPage>;
  explainNoResults(query: SearchQuery): Promise<SearchExplanation>;
}

interface SearchQuery {
  category: string;
  subcategory?: string;
  location: LocationInput;     // GPS coords, city, pincode, or address
  filters?: SearchFilters;
  cursor?: string;             // cursor pagination (Requirement 52.2)
  limit?: number;
}

interface SearchResultPage {
  results: ProviderSearchResult[];
  nextCursor: string | null;
  sponsoredLabels: Record<string, boolean>; // resultId -> isSponsored
}

// Ranking weights are configurable. Default: eligibility > coverage >
// freshness > distance > availability > quality (Requirement 5.1)
interface RankingConfig {
  weights: {
    eligibility: number;
    coverage: number;
    freshness: number;
    distance: number;
    availability: number;
    quality: number;
  };
  sponsoredMultiplier: number;
}
```

#### LeadModule

```typescript
interface LeadService {
  createLead(input: CreateLeadInput, idempotencyKey: string): Promise<Lead>;
  transitionLead(leadId: string, transition: LeadTransition, idempotencyKey: string): Promise<Lead>;
  routeLead(leadId: string, routingConfig: RoutingConfig): Promise<RoutingResult>;
  createQuote(leadId: string, quoteInput: QuoteInput): Promise<Quote>;
  createCallbackRequest(input: CallbackInput): Promise<CallbackRequest>;
  recordContactView(providerId: string, customerId: string): Promise<ContactView>;
}

// Lead state machine is server-enforced (Requirement 8.1, 49.1)
type LeadState =
  | 'DRAFT' | 'SUBMITTED' | 'ROUTED' | 'VIEWED'
  | 'ACCEPTED' | 'DECLINED' | 'EXPIRED' | 'CANCELLED'
  | 'QUOTED' | 'CUSTOMER_CONFIRMED' | 'CONVERTED_TO_BOOKING';

interface LeadTransition {
  toState: LeadState;
  reason?: string;
  source: 'customer' | 'partner' | 'admin' | 'system';
}
```

#### BookingModule

```typescript
interface BookingService {
  createBooking(input: CreateBookingInput, idempotencyKey: string): Promise<Booking>;
  transitionBooking(bookingId: string, transition: BookingTransition, idempotencyKey: string): Promise<Booking>;
  assignStaff(bookingId: string, staffIds: string[]): Promise<BookingAssignment>;
  startWorkSession(bookingId: string, trigger: 'manual' | 'auto_consent'): Promise<WorkSession>;
  stopWorkSession(workSessionId: string, reason?: string): Promise<WorkSession>;
  createRecurringPlan(input: RecurringPlanInput): Promise<RecurringBookingPlan>;
}

type BookingState =
  | 'REQUESTED' | 'AWAITING_PARTNER' | 'PARTNER_ACCEPTED' | 'CONFIRMED'
  | 'ASSIGNED' | 'EN_ROUTE' | 'ARRIVED' | 'IN_PROGRESS'
  | 'SERVICE_MARKED_COMPLETE' | 'CUSTOMER_CONFIRMED' | 'CLOSED'
  | 'DECLINED' | 'EXPIRED' | 'CANCELLED_BY_CUSTOMER' | 'CANCELLED_BY_PARTNER'
  | 'NO_SHOW' | 'DISPUTED' | 'REFUND_PENDING' | 'REFUNDED' | 'ADMIN_CLOSED';
```

#### AvailabilityModule

```typescript
interface AvailabilityService {
  getCapacity(providerId: string, categoryId: string, timeWindow: TimeWindow): Promise<Capacity>;
  reserveResources(input: ReservationInput): Promise<ResourceReservation>;
  releaseReservation(reservationId: string, reason: string): Promise<void>;
  getTimeSlots(query: SlotQuery): Promise<TimeSlot[]>;
  getAvailabilitySnapshot(providerId: string): Promise<AvailabilitySnapshot>;
  checkIn(providerId: string, staffId?: string): Promise<AvailabilitySnapshot>;
}

// Density-based slot calculation (Requirement 11.6):
// Slot availability is computed based on the density of available and
// qualified Partners in the Customer's geo-cluster. Slots shrink when
// supply is low and expand when supply is high.
interface SlotQuery {
  category: string;
  location: LocationInput;
  date: Date;
  radiusKm: number;
}
```

#### VerificationModule

```typescript
interface VerificationService {
  createVerificationCase(input: VerificationCaseInput): Promise<VerificationCase>;
  transitionCase(caseId: string, transition: VerificationTransition, idempotencyKey: string): Promise<VerificationCase>;
  submitDocuments(caseId: string, documents: VerificationDocument[]): Promise<VerificationCase>;
  runAutomatedPrecheck(caseId: string): Promise<PrecheckResult>;
  requestCorrections(caseId: string, notes: string): Promise<VerificationCase>;
  revokeCredential(caseId: string, reason: string): Promise<void>;
  // Driving license verification has a dedicated endpoint (separate from Aadhaar/PAN)
  verifyDrivingLicense(partnerId: string, licenseInput: DrivingLicenseInput): Promise<DrivingLicenseVerificationResult>;
  // Face liveness runs on-device (ML Kit); only the final selfie frame is uploaded for server-side template matching
  verifyFaceLiveness(partnerId: string, selfieBase64: string, referenceDocumentId: string): Promise<FaceLivenessResult>;
}

interface DrivingLicenseInput {
  licenseNumber: string;
  dob: string; // YYYY-MM-DD
  name: string;
  stateCode: string;
}

interface DrivingLicenseVerificationResult {
  verified: boolean;
  licenseClass: string[];
  validUntil: Date;
  vehicleCategories: string[];
  verifiedAt: Date;
}

interface FaceLivenessResult {
  livenessConfirmed: boolean; // confirmed on-device before upload
  matchScore: number;         // 0-100, against reference government ID
  matchThreshold: number;     // e.g., 80 (configurable)
  verified: boolean;
}

type VerificationState =
  | 'not_started' | 'draft' | 'submitted' | 'automated_precheck'
  | 'pending_human_review' | 'needs_correction'
  | 'approved' | 'rejected' | 'suspended' | 'expired' | 'revoked';
```

#### FinanceModule

```typescript
interface FinanceService {
  createLedgerEntry(input: LedgerEntryInput): Promise<LedgerEntry>;
  recordPayment(bookingId: string, paymentInput: PaymentInput): Promise<Payment>;
  createPayout(partnerId: string, amount: number): Promise<Payout>;
  verifyBankAccount(partnerId: string, accountNumber: string, ifsc: string): Promise<PennyDropResult>;
  generateInvoice(bookingId: string): Promise<Invoice>;
  applyCoupon(checkoutId: string, couponCode: string): Promise<CouponApplication>;
  getWalletBalance(customerId: string): Promise<WalletBalance>;
  processWalletTransaction(input: WalletTxnInput): Promise<WalletTransaction>;
}

// All monetary amounts are in paise (integer). Never floating-point. (Req 39.3)
interface LedgerEntryInput {
  accountId: string;
  type: 'debit' | 'credit';
  amountPaise: number;
  currency: 'INR';
  category: string;
  bookingId?: string;
  correlationId: string;
}
```

### Real-Time Chat Interface

```typescript
interface ChatService {
  // Room scoped by lead or booking ID (Requirement 43.1)
  joinRoom(roomId: string, userId: string, role: 'customer' | 'partner' | 'support'): Promise<void>;
  sendMessage(roomId: string, message: ChatMessageInput): Promise<ChatMessage>;
  getRoomMessages(roomId: string, cursor: string, limit: number): Promise<MessagePage>;
  disableRoom(roomId: string): Promise<void>; // when lead/booking reaches terminal state
}

// Chat is available when a LEAD is routed and disabled at terminal state (Req 43.3)
interface ChatRoom {
  id: string;
  scopeType: 'lead' | 'booking';
  scopeId: string;
  customerId: string;
  partnerId: string;
  status: 'active' | 'disabled';
  maskedPhoneNumbers: boolean; // call masking (Requirement 43.5)
}
```

### Shared Packages

#### shared-types

The `shared-types` package contains TypeScript definitions for all DTOs, enums, and Zod validation schemas. These are the single source of truth consumed by all four client apps and the backend.

```typescript
// packages/shared-types/src/leads.ts
export const LeadStateSchema = z.enum([
  'DRAFT', 'SUBMITTED', 'ROUTED', 'VIEWED',
  'ACCEPTED', 'DECLINED', 'EXPIRED', 'CANCELLED',
  'QUOTED', 'CUSTOMER_CONFIRMED', 'CONVERTED_TO_BOOKING'
]);
export type LeadState = z.infer<typeof LeadStateSchema>;

export const LeadTransitionSchema = z.object({
  from: LeadStateSchema,
  to: LeadStateSchema,
  reason: z.string().optional(),
  source: z.enum(['customer', 'partner', 'admin', 'system']),
  idempotencyKey: z.string().uuid(),
});
export type LeadTransition = z.infer<typeof LeadTransitionSchema>;
```

#### shared-constants

State machine definitions as pure data, consumed by both the backend (for enforcement) and clients ( for UI rendering of valid transitions).

```typescript
// packages/shared-constants/src/state-machines/lead.ts
export const LEAD_TRANSITIONS: TransitionMap<LeadState> = {
  DRAFT:              ['SUBMITTED', 'CANCELLED'],
  SUBMITTED:          ['ROUTED', 'EXPIRED', 'CANCELLED'],
  ROUTED:             ['VIEWED', 'EXPIRED', 'CANCELLED'],
  VIEWED:             ['ACCEPTED', 'DECLINED', 'EXPIRED', 'CANCELLED'],
  ACCEPTED:           ['QUOTED', 'DECLINED', 'CANCELLED', 'CONVERTED_TO_BOOKING'],
  QUOTED:             ['CUSTOMER_CONFIRMED', 'DECLINED', 'EXPIRED', 'CANCELLED'],
  CUSTOMER_CONFIRMED: ['CONVERTED_TO_BOOKING', 'CANCELLED'],
  // Terminal states have no outgoing transitions
  DECLINED:           [],
  EXPIRED:            [],
  CANCELLED:          [],
  CONVERTED_TO_BOOKING: [],
};

export const BOOKING_TRANSITIONS: TransitionMap<BookingState> = {
  REQUESTED:          ['AWAITING_PARTNER', 'CANCELLED_BY_CUSTOMER', 'EXPIRED', 'DECLINED'],
  AWAITING_PARTNER:   ['PARTNER_ACCEPTED', 'DECLINED', 'EXPIRED', 'CANCELLED_BY_CUSTOMER'],
  PARTNER_ACCEPTED:   ['CONFIRMED', 'CANCELLED_BY_PARTNER', 'CANCELLED_BY_CUSTOMER'],
  CONFIRMED:          ['ASSIGNED', 'CANCELLED_BY_CUSTOMER', 'CANCELLED_BY_PARTNER', 'DISPUTED'],
  ASSIGNED:           ['EN_ROUTE', 'ARRIVED', 'IN_PROGRESS', 'CANCELLED_BY_PARTNER', 'NO_SHOW'],
  EN_ROUTE:           ['ARRIVED', 'IN_PROGRESS', 'CANCELLED_BY_PARTNER', 'NO_SHOW'],
  ARRIVED:            ['IN_PROGRESS', 'NO_SHOW', 'CANCELLED_BY_PARTNER'],
  IN_PROGRESS:        ['SERVICE_MARKED_COMPLETE', 'DISPUTED'],
  SERVICE_MARKED_COMPLETE: ['CUSTOMER_CONFIRMED', 'DISPUTED'],
  CUSTOMER_CONFIRMED: ['CLOSED', 'DISPUTED'],
  DISPUTED:           ['REFUND_PENDING', 'ADMIN_CLOSED', 'CLOSED'],
  REFUND_PENDING:     ['REFUNDED', 'ADMIN_CLOSED'],
  // Terminal
  CLOSED:             [],
  DECLINED:           [],
  EXPIRED:            [],
  CANCELLED_BY_CUSTOMER: [],
  CANCELLED_BY_PARTNER: [],
  NO_SHOW:            [],
  REFUNDED:           [],
  ADMIN_CLOSED:       [],
};

export const VERIFICATION_TRANSITIONS: TransitionMap<VerificationState> = {
  not_started:          ['draft'],
  draft:                ['submitted'],
  submitted:            ['automated_precheck', 'pending_human_review'],
  automated_precheck:  ['pending_human_review', 'needs_correction', 'rejected'],
  pending_human_review: ['approved', 'needs_correction', 'rejected'],
  needs_correction:    ['submitted', 'rejected'],
  // Terminal / suspended
  approved:             ['suspended', 'expired', 'revoked'],
  rejected:             ['draft'], // appeal path
  suspended:             ['approved', 'revoked'],
  expired:              ['draft'], // re-verification
  revoked:              [],
};
```

### API Surface — Versioned REST Endpoints

All endpoints are versioned (`/v1/...`) with OpenAPI generation. Idempotency keys are accepted via the `Idempotency-Key` header for create and transition operations. (Requirements 52.1, 52.2)

```mermaid
graph LR
    subgraph "Auth"
        A1[POST /v1/auth/otp/request]
        A2[POST /v1/auth/otp/verify]
        A3[POST /v1/auth/sna/initiate]
        A4[POST /v1/auth/sna/verify]
        A5[POST /v1/auth/token/refresh]
        A6[POST /v1/auth/sessions/revoke]
    end
    
    subgraph "Catalog & Search"
        C1[GET /v1/catalog/categories]
        C2[GET /v1/catalog/categories/:id]
        C3[GET /v1/catalog/services]
        C4[GET /v1/search/providers]
        C5[GET /v1/providers/:id]
        C6[GET /v1/providers/:id/reviews]
    end
    
    subgraph "Leads & Bookings"
        L1[POST /v1/leads]
        L2[GET /v1/leads/:id]
        L3[POST /v1/leads/:id/respond]
        L4[POST /v1/leads/:id/quotes]
        L5[POST /v1/callbacks]
        L6[POST /v1/bookings]
        L7[GET /v1/bookings/:id]
        L8[POST /v1/bookings/:id/transitions]
        L9[POST /v1/bookings/:id/assignments]
        L10[POST /v1/bookings/:id/work-sessions]
        L11[GET /v1/bookings/:id/arrival-qr]
        L12[POST /v1/bookings/:id/arrival-verify]
        L13[POST /v1/bookings/:id/completion-proof]
    end
    
    subgraph "Partner"
        P1[POST /v1/partner/onboarding]
        P2[GET /v1/partner/services]
        P3[POST /v1/partner/verification]
        P4[GET /v1/partner/team]
        P5[POST /v1/partner/staff]
        P6[PUT /v1/partner/availability]
        P7[GET /v1/partner/earnings]
        P8[PUT /v1/partner/duty]
        P9[POST /v1/partner/locations/active]
        P10[POST /v1/verification/driving-license/verify]
        P11[POST /v1/verification/face/liveness]
    end
    
    subgraph "Admin"
        AD1[GET /v1/admin/dashboard]
        AD2[GET /v1/admin/verification-cases]
        AD3[GET /v1/admin/partners]
        AD4[GET /v1/admin/leads]
        AD5[GET /v1/admin/bookings]
        AD6[GET /v1/admin/support]
        AD7[GET /v1/admin/audit]
    end
    
    subgraph "Chat & Notifications"
        CH1[GET /v1/chat/rooms/:id/messages]
        CH2[POST /v1/chat/rooms/:id/messages]
        N1[GET /v1/notifications]
        N2[PUT /v1/notifications/:id/read]
    end
    
    subgraph "Finance & Uploads"
        F1[POST /v1/payments/create]
        F2[POST /v1/payments/webhook]
        F3[GET /v1/wallet/balance]
        F4[POST /v1/uploads/presign]
    end
```

### Error Semantics

The API uses standard HTTP status codes with consistent error response bodies. Each error includes a machine-readable `code` and a user-friendly localized `message`. (Requirement 52.3)

```typescript
interface ApiError {
  code: string;           // e.g., 'RESERVATION_CONFLICT'
  message: string;        // localized, user-friendly
  details?: Record<string, unknown>;
  correlationId: string;
}
```

| HTTP Status | Code | When |
|---|---|---|
| 409 | `RESERVATION_CONFLICT` | Resource reservation conflicts with existing booking (Req 11.1) |
| 403 | `UNVERIFIED_SERVICE` | Partner attempts to accept a lead for an unverified category (Req 15.4) |
| 422 | `INVALID_EVIDENCE` | Verification document fails validation (Req 14) |
| 422 | `INVALID_ANSWER` | Lead answer fails questionnaire schema validation (Req 7.2) |
| 429 | `RATE_LIMITED` | Rate limit exceeded (Req 2.4, 56.3) |
| 409 | `INVALID_TRANSITION` | State machine transition not legal from current state (Req 8.1, 10.1) |
| 409 | `DUPLICATE_REQUEST` | Idempotency key collision with different payload (Req 52.1) |
| 403 | `INSUFFICIENT_PERMISSION` | RBAC check failed (Req 49.3) |
| 422 | `TWO_PERSON_APPROVAL_REQUIRED` | High-risk admin action needs second approver (Req 49.4) |

---

## Data Models

### Entity Relationship Diagram

```mermaid
erDiagram
    users ||--o{ devices : has
    users ||--o{ sessions : has
    users ||--o{ user_addresses : has
    users ||--o{ consents : has
    users ||--o{ leads : submits
    users ||--o{ bookings : creates
    users ||--o{ reviews : writes
    users ||--o{ wallet_transactions : owns
    
    users ||--o| partners : is
    partners ||--o{ partner_service_enrollments : has
    partners ||--o{ service_listings : owns
    partners ||--o{ staff : manages
    partners ||--o{ vehicles : owns
    partners ||--o{ work_schedules : has
    partners ||--o{ availability_snapshots : has
    partners ||--o{ verification_cases : undergoes
    
    organizations ||--o{ partners : has
    organizations ||--o{ organization_memberships : has
    organizations ||--o{ branches : has
    
    service_categories ||--o{ service_types : has
    service_categories ||--o{ service_question_schemas : defines
    service_categories ||--o{ service_listings : categorizes
    service_categories ||--o{ verification_requirements : requires
    service_categories ||--o{ category_policy_versions : versions
    
    service_listings ||--o{ listing_media : has
    service_listings ||--o{ pricing_rules : has
    service_listings ||--o{ service_areas : covers
    
    leads ||--o{ lead_answers : contains
    leads ||--o{ lead_routing : routed_by
    leads ||--o{ lead_responses : has
    leads ||--o{ quotes : generates
    leads ||--o{ activity_events : logs
    
    bookings ||--o{ booking_assignments : has
    bookings ||--o{ booking_status_events : logs
    bookings ||--o{ work_sessions : tracks
    bookings ||--o{ recurring_booking_plans : schedules
    
    verification_cases ||--o{ verification_documents : contains
    verification_cases ||--o{ verification_reviews : has
    verification_cases ||--o{ credential_expiries : has
    
    resource_reservations ||--o{ availability_snapshots : affects
    work_sessions ||--o{ time_adjustments : has
    
    ledger_accounts ||--o{ ledger_entries : records
    payment_intents ||--o{ payments : processes
    payments ||--o{ refunds : has
    payouts ||--|| ledger_entries : reconciles
    
    staff ||--o{ staff_skills : has
    staff ||--o{ work_schedules : has
```

### Core Entity Schemas

#### User Identity (Requirement 47.1)

```sql
-- users: authentication identity, separate from Partner account
-- phone_e164 is nullable for Customers who sign in with Google/Apple/email first (Req 2.7–2.11);
-- Partners must still verify phone during onboarding.
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  phone_e164 VARCHAR(15) UNIQUE,
  email VARCHAR(255) UNIQUE,
  email_verified_at TIMESTAMPTZ,
  full_name VARCHAR(255),
  role VARCHAR(20) NOT NULL DEFAULT 'customer', -- customer | partner | admin
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  locale VARCHAR(10) DEFAULT 'en',
  timezone VARCHAR(50) DEFAULT 'Asia/Kolkata',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT users_has_identity CHECK (
    phone_e164 IS NOT NULL OR email IS NOT NULL
  )
);

-- Linked identity providers (phone / google / apple / email) — Req 2.10
CREATE TABLE user_identity_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider VARCHAR(20) NOT NULL, -- phone | google | apple | email
  provider_subject VARCHAR(255) NOT NULL, -- E.164, email, or OIDC sub
  verified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(provider, provider_subject),
  UNIQUE(user_id, provider)
);

-- user_profiles: extended profile data (masked in admin CRM, Req 22.1)
CREATE TABLE user_profiles (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  display_name VARCHAR(255),
  avatar_url TEXT,
  date_of_birth DATE,
  gender VARCHAR(20),
  preferences JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_fingerprint VARCHAR(255) NOT NULL,
  platform VARCHAR(20) NOT NULL, -- android | ios | web
  push_token TEXT,
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, device_fingerprint)
);

CREATE TABLE sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id UUID REFERENCES devices(id),
  refresh_token_hash VARCHAR(255) NOT NULL,
  ip_address INET,
  user_agent TEXT,
  mfa_verified BOOLEAN DEFAULT false,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

#### Partner and Organization (Requirement 47.1)

```sql
-- partners: service provider account, linked to but separate from users
CREATE TABLE partners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  organization_id UUID REFERENCES organizations(id),
  partner_type VARCHAR(20) NOT NULL, -- individual | organization
  display_name VARCHAR(255) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending | needs_changes | approved | rejected
  onboarding_step VARCHAR(50) DEFAULT 'phone_verification',
  consent_accepted_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  legal_name VARCHAR(255) NOT NULL,
  org_type VARCHAR(50) NOT NULL, -- team | hospital | fleet_operator | agency
  gstin VARCHAR(15),
  pan VARCHAR(10),
  registration_number VARCHAR(100),
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- per-category enrollment: one Partner can be approved for cleaning
-- while pending for driving (Requirement 13.5)
CREATE TABLE partner_service_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES service_categories(id),
  status VARCHAR(20) NOT NULL DEFAULT 'pending', -- pending | needs_changes | approved | rejected
  enrolled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  approved_at TIMESTAMPTZ,
  UNIQUE(partner_id, category_id)
);

CREATE TABLE organization_memberships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  role VARCHAR(30) NOT NULL DEFAULT 'member', -- owner | admin | manager | staff
  permissions JSONB DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(organization_id, partner_id)
);
```

#### Service Catalog (Requirement 31)

```sql
CREATE TABLE service_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug VARCHAR(50) UNIQUE NOT NULL, -- electrical, plumbing, cleaning, car_drivers, ambulance, hospital, paint_artists, photographers, interior_designers
  display_name VARCHAR(100) NOT NULL,
  description TEXT,
  icon_url TEXT,
  sort_order INT DEFAULT 0,
  is_hidden BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Category policy versions: changes don't alter historical bookings/quotes (Req 47.3)
CREATE TABLE category_policy_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES service_categories(id),
  version INT NOT NULL,
  question_schema JSONB NOT NULL,        -- dynamic form schema
  pricing_models TEXT[] NOT NULL,         -- contact-only, fixed-price, hourly, etc.
  matching_rules JSONB DEFAULT '{}',
  eligibility_requirements JSONB DEFAULT '{}',
  verification_requirements JSONB DEFAULT '{}',
  cancellation_policy JSONB DEFAULT '{}',
  sla_config JSONB DEFAULT '{}',
  effective_from TIMESTAMPTZ NOT NULL,
  effective_to TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(category_id, version)
);

CREATE TABLE service_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES service_categories(id),
  subcategory VARCHAR(100),
  title VARCHAR(255) NOT NULL,
  description TEXT,
  pricing_model VARCHAR(30) NOT NULL,
  pricing_label VARCHAR(100),  -- "starting-at", "quote-required", etc.
  lead_sla_minutes INT,
  crew_capacity INT,
  travel_radius_km INT,
  offered_contact_methods TEXT[] DEFAULT ARRAY['call','callback'],
  is_published BOOLEAN DEFAULT false, -- only true after category approval (Req 13.4)
  catalog_version INT, -- references category_policy_versions.version
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE service_areas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id UUID NOT NULL REFERENCES service_listings(id) ON DELETE CASCADE,
  coverage_type VARCHAR(20) NOT NULL, -- polygon | pincode | radius
  geom GEOMETRY(Geography, 4326),      -- PostGIS geography for polygon/radius
  pincodes TEXT[],
  radius_km INT,
  origin_point GEOMETRY(Geography, 4326),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_service_areas_geom ON service_areas USING GIST (geom);
```

#### Staff and Capacity (Requirement 11, 19)

```sql
CREATE TABLE staff (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  organization_id UUID REFERENCES organizations(id),
  full_name VARCHAR(255) NOT NULL,
  phone_e164 VARCHAR(15),
  status VARCHAR(20) NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE staff_skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES service_categories(id),
  skill_tags TEXT[] DEFAULT '{}',
  permitted_vehicle_types TEXT[] DEFAULT '{}', -- for drivers
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE work_schedules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_type VARCHAR(10) NOT NULL, -- partner | staff
  owner_id UUID NOT NULL,
  day_of_week SMALLINT, -- 0-6, null for one-off
  start_time TIME,
  end_time TIME,
  is_available BOOLEAN DEFAULT true,
  effective_from DATE NOT NULL,
  effective_to DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- availability_snapshots: point-in-time availability (Requirement 12)
CREATE TABLE availability_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_type VARCHAR(10) NOT NULL, -- partner | staff
  owner_id UUID NOT NULL,
  status VARCHAR(20) NOT NULL, -- available | busy | reserved | offline | paused | unknown
  source VARCHAR(20) NOT NULL, -- check_in | system_derived | reported | stale
  last_updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  location_point GEOMETRY(Geography, 4326),
  CHECK (status IN ('available','busy','reserved','offline','paused','unknown'))
);

-- resource_reservations: prevent overbooking (Requirement 11.1)
CREATE TABLE resource_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID REFERENCES bookings(id),
  resource_type VARCHAR(20) NOT NULL, -- staff | vehicle | equipment
  resource_id UUID NOT NULL,
  category_id UUID NOT NULL REFERENCES service_categories(id),
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'held', -- held | confirmed | released | expired
  expires_at TIMESTAMPTZ, -- for held status; auto-expires (Req 11.2)
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_reservations_resource ON resource_reservations(resource_type, resource_id, start_time, end_time);
```

#### Lead and Callback (Requirements 7, 8, 9)

```sql
CREATE TABLE leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES users(id),
  category_id UUID NOT NULL REFERENCES service_categories(id),
  listing_id UUID REFERENCES service_listings(id),
  status VARCHAR(30) NOT NULL DEFAULT 'DRAFT',
  answers JSONB NOT NULL DEFAULT '{}',    -- schema-driven questionnaire answers (Req 7.2)
  attachments JSONB DEFAULT '[]',         -- image references
  catalog_version INT NOT NULL,           -- snapshot of category policy (Req 47.3)
  idempotency_key VARCHAR(255),
  correlation_id UUID DEFAULT gen_random_uuid(),
  submitted_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(idempotency_key)
);

CREATE TABLE lead_routing (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  partner_id UUID NOT NULL REFERENCES partners(id),
  routing_reason TEXT,
  routed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(lead_id, partner_id)
);

CREATE TABLE lead_responses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  partner_id UUID NOT NULL REFERENCES partners(id),
  response_type VARCHAR(20) NOT NULL, -- accept | decline | quote | clarify | alternate_slot
  reason TEXT,
  responded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE quotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id UUID NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  partner_id UUID NOT NULL REFERENCES partners(id),
  version INT NOT NULL DEFAULT 1,
  amount_paise BIGINT NOT NULL,
  currency VARCHAR(3) DEFAULT 'INR',
  breakdown JSONB DEFAULT '{}',
  quote_basis TEXT,
  expires_at TIMESTAMPTZ,
  customer_status VARCHAR(20), -- pending | accepted | rejected
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- callback_requests: independent lifecycle (Requirement 9)
CREATE TABLE callback_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES users(id),
  partner_id UUID NOT NULL REFERENCES partners(id),
  lead_id UUID REFERENCES leads(id),
  status VARCHAR(20) NOT NULL DEFAULT 'CALLBACK_REQUESTED',
  -- requested | acknowledged | attempted | reached | unreachable | closed
  customer_reported_outcome VARCHAR(20),
  partner_reported_outcome VARCHAR(20),
  requested_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- contact_views: disclosure event only, NOT proof of conversation (Req 6)
CREATE TABLE contact_views (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES users(id),
  partner_id UUID NOT NULL REFERENCES partners(id),
  contact_number VARCHAR(15) NOT NULL, -- business-approved number only (Req 6.3)
  viewed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

#### Booking and Work Session (Requirement 10, 18)

```sql
CREATE TABLE bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES users(id),
  partner_id UUID NOT NULL REFERENCES partners(id),
  category_id UUID NOT NULL REFERENCES service_categories(id),
  lead_id UUID REFERENCES leads(id),
  status VARCHAR(30) NOT NULL DEFAULT 'REQUESTED',
  -- Snapshot of accepted rates, terms, and party identities (Req 47.4)
  agreed_rate_paise BIGINT NOT NULL,
  agreed_terms JSONB NOT NULL,
  customer_snapshot JSONB NOT NULL, -- name, phone (masked), address
  partner_snapshot JSONB NOT NULL, -- name, contact, listing details
  catalog_version INT NOT NULL,
  scheduled_start TIMESTAMPTZ,
  scheduled_end TIMESTAMPTZ,
  actual_start TIMESTAMPTZ,
  actual_end TIMESTAMPTZ,
  completion_proof_urls TEXT[] DEFAULT '{}', -- photos at SERVICE_MARKED_COMPLETE (Req 18.6)
  idempotency_key VARCHAR(255),
  correlation_id UUID DEFAULT gen_random_uuid(),
  surge_multiplier DECIMAL(4,2) DEFAULT 1.0, -- surge pricing (Req 39.4)
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(idempotency_key)
);

CREATE TABLE booking_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES staff(id),
  vehicle_id UUID REFERENCES vehicles(id),
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(booking_id, staff_id)
);

-- immutable status events (Requirement 10.4)
CREATE TABLE booking_status_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  from_state VARCHAR(30),
  to_state VARCHAR(30) NOT NULL,
  actor_id UUID,
  actor_type VARCHAR(10), -- customer | partner | admin | system
  reason TEXT,
  source VARCHAR(20) NOT NULL,
  idempotency_key VARCHAR(255),
  correlation_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- work_sessions: timed work record (Requirement 18)
CREATE TABLE work_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  start_trigger VARCHAR(10) NOT NULL, -- manual | auto_consent
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,
  start_location GEOMETRY(Geography, 4326),
  end_location GEOMETRY(Geography, 4326),
  duration_seconds INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE time_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  work_session_id UUID NOT NULL REFERENCES work_sessions(id) ON DELETE CASCADE,
  adjusted_by UUID NOT NULL, -- admin/supervisor id
  old_duration_seconds INT NOT NULL,
  new_duration_seconds INT NOT NULL,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE recurring_booking_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id UUID NOT NULL REFERENCES users(id),
  partner_id UUID NOT NULL REFERENCES partners(id),
  category_id UUID NOT NULL REFERENCES service_categories(id),
  cadence VARCHAR(10) NOT NULL, -- hourly | weekly | monthly
  schedule JSONB NOT NULL, -- cron-like or structured schedule
  next_occurrence TIMESTAMPTZ,
  status VARCHAR(20) NOT NULL DEFAULT 'active', -- active | paused | cancelled
  crew_continuity_required BOOLEAN DEFAULT false,
  mandate_id VARCHAR(255), -- UPI e-Mandate reference (Req 40.6)
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

#### Verification (Requirement 14)

```sql
CREATE TABLE verification_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  category_id UUID NOT NULL REFERENCES service_categories(id),
  enrollment_id UUID NOT NULL REFERENCES partner_service_enrollments(id),
  status VARCHAR(30) NOT NULL DEFAULT 'not_started',
  -- not_started | draft | submitted | automated_precheck | pending_human_review
  -- | needs_correction | approved | rejected | suspended | expired | revoked
  review_methodology JSONB,
  jurisdiction VARCHAR(50),
  assigned_reviewer_id UUID REFERENCES users(id),
  secondary_reviewer_id UUID, -- for high-risk roles (Req 24.3)
  submitted_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ, -- credential re-verification (Req 14.4)
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE verification_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  verification_case_id UUID NOT NULL REFERENCES verification_cases(id) ON DELETE CASCADE,
  evidence_type VARCHAR(50) NOT NULL, -- aadhaar | pan | gstin | driving_license | facility_registration | portfolio
  document_url TEXT NOT NULL, -- signed URL to private S3 bucket
  issuer VARCHAR(100),
  issue_date DATE,
  expiry_date DATE,
  authenticity_status VARCHAR(20), -- verified | pending | failed
  ocr_data JSONB, -- extracted data from OCR
  digilocker_reference VARCHAR(255), -- DigiLocker document URI
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE verification_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  verification_case_id UUID NOT NULL REFERENCES verification_cases(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES users(id),
  decision VARCHAR(20) NOT NULL, -- approve | reject | request_corrections
  notes TEXT,
  checklist_results JSONB,
  reviewed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE credential_expiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  verification_case_id UUID NOT NULL REFERENCES verification_cases(id) ON DELETE CASCADE,
  credential_type VARCHAR(50) NOT NULL,
  expiry_date DATE NOT NULL,
  recheck_due_at TIMESTAMPTZ NOT NULL,
  notification_sent BOOLEAN DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

#### Finance and Ledger (Requirement 20, 39, 40)

```sql
-- double-entry style ledger: every entry has a debit and credit pair
CREATE TABLE ledger_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_type VARCHAR(20) NOT NULL, -- customer | partner | platform
  owner_id UUID NOT NULL,
  account_type VARCHAR(30) NOT NULL, -- wallet | earnings | platform_fee | tax | refund | escrow
  currency VARCHAR(3) DEFAULT 'INR',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(owner_type, owner_id, account_type)
);

-- immutable ledger entries (Requirement 20.3)
CREATE TABLE ledger_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  debit_account_id UUID NOT NULL REFERENCES ledger_accounts(id),
  credit_account_id UUID NOT NULL REFERENCES ledger_accounts(id),
  amount_paise BIGINT NOT NULL, -- smallest currency unit (Req 39.3)
  currency VARCHAR(3) NOT NULL DEFAULT 'INR',
  entry_type VARCHAR(30) NOT NULL, -- job_payment | platform_fee | tax | refund | wallet_credit | wallet_debit | payout | commission
  booking_id UUID REFERENCES bookings(id),
  correlation_id UUID NOT NULL,
  description TEXT,
  immutable BOOLEAN DEFAULT true, -- cannot be modified (Req 20.4)
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE payment_intents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id),
  customer_id UUID NOT NULL REFERENCES users(id),
  amount_paise BIGINT NOT NULL,
  currency VARCHAR(3) DEFAULT 'INR',
  gateway VARCHAR(30) NOT NULL, -- razorpay | juspay
  gateway_order_id VARCHAR(255),
  status VARCHAR(20) NOT NULL DEFAULT 'created',
  -- created | authorized | captured | failed | refunded
  escrow_held BOOLEAN DEFAULT false, -- regulated escrow (Req 40.4)
  idempotency_key VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(idempotency_key)
);

CREATE TABLE payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES partners(id),
  amount_paise BIGINT NOT NULL,
  currency VARCHAR(3) DEFAULT 'INR',
  bank_account_verified BOOLEAN NOT NULL, -- penny-drop verified (Req 20.5)
  status VARCHAR(20) NOT NULL DEFAULT 'pending',
  -- pending | verified | processed | failed
  gateway_payout_id VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

#### Activity Events and Audit (Requirement 8.4, 30)

```sql
-- activity_events: immutable record of all state transitions (Req 8.4)
CREATE TABLE activity_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type VARCHAR(30) NOT NULL, -- lead | booking | verification | callback | review
  entity_id UUID NOT NULL,
  actor_id UUID,
  actor_type VARCHAR(10) NOT NULL, -- customer | partner | admin | system
  from_state VARCHAR(30),
  to_state VARCHAR(30) NOT NULL,
  reason TEXT,
  source VARCHAR(20) NOT NULL,
  idempotency_key VARCHAR(255),
  correlation_id UUID NOT NULL,
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_activity_events_entity ON activity_events(entity_type, entity_id, created_at);

-- admin_audit_events: critical admin actions (Requirement 30)
CREATE TABLE admin_audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID NOT NULL REFERENCES users(id),
  action VARCHAR(50) NOT NULL, -- suspend_partner | revoke_credential | bulk_export | config_change
  target_type VARCHAR(30),
  target_id UUID,
  details JSONB,
  ip_address INET,
  user_agent TEXT,
  two_person_approved BOOLEAN DEFAULT false,
  approver_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

#### Partner Location Telemetry and Arrival Verification (Partner App Operational Workflows)

```sql
-- partner_duty_sessions: tracks when a partner was On Duty and streaming location
CREATE TABLE partner_duty_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,
  device_id UUID REFERENCES devices(id),
  total_distance_m INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- partner_location_pings: immutable log of GPS pings during duty (30s intervals)
-- Retained for 30 days per data retention policy
CREATE TABLE partner_location_pings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id UUID NOT NULL REFERENCES partners(id) ON DELETE CASCADE,
  duty_session_id UUID NOT NULL REFERENCES partner_duty_sessions(id),
  location GEOMETRY(Point, 4326) NOT NULL, -- PostGIS point
  accuracy_m FLOAT,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_location_pings_duty_session ON partner_location_pings(duty_session_id, recorded_at);
CREATE INDEX idx_location_pings_partner ON partner_location_pings(partner_id, recorded_at);

-- booking_arrival_tokens: short-lived QR tokens for arrival verification
CREATE TABLE booking_arrival_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  token_hash VARCHAR(255) NOT NULL,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  UNIQUE(booking_id)
);
CREATE INDEX idx_arrival_tokens_booking ON booking_arrival_tokens(booking_id);
CREATE INDEX idx_arrival_tokens_expires ON booking_arrival_tokens(expires_at);

-- partner_completion_proofs: photo proof at SERVICE_MARKED_COMPLETE (Req 18.6)
CREATE TABLE partner_completion_proofs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  partner_id UUID NOT NULL REFERENCES partners(id),
  image_url TEXT NOT NULL, -- signed S3 URL
  storage_key TEXT NOT NULL, -- private S3 key
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES users(id)
);
```

### State Machines

#### Lead State Machine (Requirement 8)

```mermaid
stateDiagram-v2
    [*] --> DRAFT
    DRAFT --> SUBMITTED: customer submits
    DRAFT --> CANCELLED: customer cancels
    SUBMITTED --> ROUTED: system routes to partner(s)
    SUBMITTED --> EXPIRED: SLA timeout
    ROUTED --> VIEWED: partner opens lead
    ROUTED --> EXPIRED: SLA timeout
    VIEWED --> ACCEPTED: partner accepts
    VIEWED --> DECLINED: partner declines (with reason)
    VIEWED --> EXPIRED: SLA timeout
    ACCEPTED --> QUOTED: partner sends quote
    ACCEPTED --> CONVERTED_TO_BOOKING: direct conversion
    ACCEPTED --> CANCELLED: customer cancels
    QUOTED --> CUSTOMER_CONFIRMED: customer accepts quote
    QUOTED --> DECLINED: customer rejects quote (Req 8.3)
    QUOTED --> EXPIRED: quote expires
    CUSTOMER_CONFIRMED --> CONVERTED_TO_BOOKING: system creates booking
    CUSTOMER_CONFIRMED --> CANCELLED: customer cancels
    
    DECLINED --> [*]
    EXPIRED --> [*]
    CANCELLED --> [*]
    CONVERTED_TO_BOOKING --> [*]
    
    note right of ACCEPTED
        Admin can mediate/re-route
        retaining full lineage (Req 8.5)
    end note
```

#### Booking State Machine (Requirement 10)

```mermaid
stateDiagram-v2
    [*] --> REQUESTED
    REQUESTED --> AWAITING_PARTNER: system routes
    REQUESTED --> CANCELLED_BY_CUSTOMER
    REQUESTED --> EXPIRED
    REQUESTED --> DECLINED
    AWAITING_PARTNER --> PARTNER_ACCEPTED
    AWAITING_PARTNER --> DECLINED
    AWAITING_PARTNER --> EXPIRED
    AWAITING_PARTNER --> CANCELLED_BY_CUSTOMER
    PARTNER_ACCEPTED --> CONFIRMED
    PARTNER_ACCEPTED --> CANCELLED_BY_PARTNER
    PARTNER_ACCEPTED --> CANCELLED_BY_CUSTOMER
    CONFIRMED --> ASSIGNED: staff/vehicle assigned
    CONFIRMED --> CANCELLED_BY_CUSTOMER
    CONFIRMED --> CANCELLED_BY_PARTNER
    CONFIRMED --> DISPUTED
    ASSIGNED --> EN_ROUTE: optional (car_driver/ambulance only)
    ASSIGNED --> ARRIVED
    ASSIGNED --> IN_PROGRESS
    ASSIGNED --> NO_SHOW
    EN_ROUTE --> ARRIVED
    EN_ROUTE --> IN_PROGRESS
    ARRIVED --> IN_PROGRESS: partner starts work session
    ARRIVED --> NO_SHOW
    IN_PROGRESS --> SERVICE_MARKED_COMPLETE: partner completes + uploads photo (Req 18.6)
    IN_PROGRESS --> DISPUTED
    SERVICE_MARKED_COMPLETE --> CUSTOMER_CONFIRMED: customer reviews photo + confirms
    SERVICE_MARKED_COMPLETE --> DISPUTED
    CUSTOMER_CONFIRMED --> CLOSED
    CUSTOMER_CONFIRMED --> DISPUTED
    DISPUTED --> REFUND_PENDING
    DISPUTED --> ADMIN_CLOSED
    DISPUTED --> CLOSED
    REFUND_PENDING --> REFUNDED
    REFUND_PENDING --> ADMIN_CLOSED
    
    CLOSED --> [*]
    DECLINED --> [*]
    EXPIRED --> [*]
    CANCELLED_BY_CUSTOMER --> [*]
    CANCELLED_BY_PARTNER --> [*]
    NO_SHOW --> [*]
    REFUNDED --> [*]
    ADMIN_CLOSED --> [*]
```

Key booking rules:
- `EN_ROUTE` is optional and only valid for Car Driver Services and Ambulance Directory categories (Requirement 10.6). Home service categories (electrical, plumbing, cleaning) skip `EN_ROUTE` and go directly from `ASSIGNED` to `ARRIVED`.
- Contact-first (Direct Call primary, Request Callback secondary, pending-confirmation contact case; dial alone never CONFIRMED) is the default product path for **all service categories except Hospital** (Requirement 6.4–6.6, 36.11–36.19). Hospital Discovery is informational only (facility / best services + optional enquiry; no contact-case lifecycle).
- For Ambulance Directory specifically: Direct Call / callback do **not** auto-enter the booking machine. Optional `EN_ROUTE` and live GPS apply only when a real BOOKING exists and `ambulance_full_booking_lifecycle` / `live_partner_tracking_maps` are enabled.
- `SERVICE_MARKED_COMPLETE` requires at least one completion proof photo before the transition is allowed (Requirement 18.6).
- Live GPS tracking is enabled only for `EN_ROUTE` and `IN_PROGRESS` states in Car Driver and Ambulance categories (Requirement 10.6), and remains feature-flag gated.

#### Ambulance Directory — Contact-First Flow (Requirement 36)

Ambulance Directory is a verified private-operator directory with government emergency shortcuts. Primary service is contact, not live dispatch confirmation.

```mermaid
flowchart TD
  A[Open Ambulance Directory] --> B[Resolve location: GPS / city-area / profile]
  B --> C[List owner operators: owner-driver or owner + vehicle Staff]
  C --> D{Customer action}
  D -->|Direct Call preferred| E[CONTACT_VIEW + tel dial]
  D -->|Request callback| F[Callback_Request lifecycle]
  E --> G[Contact case / LEAD pending confirmation]
  F --> G
  G --> H[Timed confirmation nudges]
  H --> I{Explicit in-app confirm?}
  I -->|No / timeout| J[Remain pending — no fake CONFIRMED / EN_ROUTE]
  I -->|Yes Customer or Partner| K[Create or link BOOKING; tag customer to partner]
  K --> L[Optional status updates + feedback/review]
  L --> M{Started but not closed past SLA?}
  M -->|Yes| N[Remind both Customer and Partner]
  M -->|No| O[Normal close / review]
```

**Truth labels**
- Contact reveal and outbound dial are disclosure events only — never proof of conversation, availability, or dispatch (Requirements 6, 10.5, 36.14–36.15).
- Phone confirmation is out-of-band; in-app status stays pending until Customer or Partner confirms.
- 112 / 108 emergency banner is always visible, including anonymous browse; no symptom description required (Requirements 36.1, 36.7, 36.8).
- Unconfirmed claims (`Available now`, ICU on wheels, doctor onboard, promised ETA) are blocked in serializers (Requirements 36.4–36.5).

**Tradeoff resolution (status silence after a call)**
1. Keep a soft contact case / LEAD in pending-confirmation — do not invent booking states from the dial.
2. Schedule `ContactConfirmationNudgeJob` at configurable intervals (Notification_Service; quiet hours apply to non-urgent nudges).
3. Either-party confirm converts to BOOKING and links `customer_id` ↔ Partner for monitoring.
4. `StuckBookingStatusReminderJob` reminds both parties when a started booking is not closed within SLA.
5. Partner feedback/review is offered only after in-app confirmation, not after dial alone.
6. Later enablement: turn on `ambulance_full_booking_lifecycle` and optionally `live_partner_tracking_maps` without changing the Direct Call first-preference default while `ambulance_contact_first` remains enabled.

#### Verification State Machine (Requirement 14)

```mermaid
stateDiagram-v2
    [*] --> not_started
    not_started --> draft: partner begins onboarding
    draft --> submitted: partner uploads evidence
    submitted --> automated_precheck: system runs checks
    submitted --> pending_human_review: skip precheck
    automated_precheck --> pending_human_review: precheck passed
    automated_precheck --> needs_correction: precheck found issues
    automated_precheck --> rejected: precheck failed critically
    pending_human_review --> approved: reviewer approves
    pending_human_review --> needs_correction: reviewer requests changes
    pending_human_review --> rejected: reviewer rejects
    needs_correction --> submitted: partner resubmits
    needs_correction --> rejected: partner abandons
    approved --> suspended: admin suspends (per-category, Req 15.4)
    approved --> expired: credential expiry (Req 14.4)
    approved --> revoked: admin revokes misleading claim (Req 14.5)
    rejected --> draft: appeal path (Req 14.1)
    suspended --> approved: admin reinstates
    suspended --> revoked: permanent revocation
    expired --> draft: re-verification cycle
    
    revoked --> [*]
```

Key verification rules:
- Per-category approval is independent: a Partner approved for cleaning can be pending for driving (Requirement 13.5, 14.3).
- Credential expiry triggers re-verification. The system proactively reminds Partners before expiry (Requirement 14.4).
- An Admin can revoke a single credential independently from deactivating the entire Partner (Requirement 14.5).
- High-risk categories (Car Driver, Ambulance) require face liveness detection and biometric template matching against government ID photos (Requirement 14.8).
- Aadhaar verification is mandatory for all Partners via DigiLocker, with OCR fallback (Requirement 14.6). The Aadhaar-verified name must match the Partner profile name.

### Domain Aggregates and Invariants

The system is organized around several key domain aggregates, each with invariants that must hold at all times:

**Lead Aggregate** — root: `Lead`. Contains `lead_answers`, `lead_routing`, `lead_responses`, `quotes`, `callback_requests`, `activity_events`.
- Invariant: State transitions follow the state machine. No illegal transition can be persisted.
- Invariant: Every transition produces an immutable `activity_event`.
- Invariant: Idempotency keys prevent duplicate submissions.

**Booking Aggregate** — root: `Booking`. Contains `booking_assignments`, `booking_status_events`, `work_sessions`, `time_adjustments`, `resource_reservations`.
- Invariant: Resource reservations are transactionally locked before confirmation. Overbooking is impossible.
- Invariant: `SERVICE_MARKED_COMPLETE` requires completion proof photos.
- Invariant: Rate snapshot (`agreed_rate_paise`, `agreed_terms`) is immutable after creation.
- Invariant: Every transition produces an immutable `booking_status_event`.

**Verification Aggregate** — root: `VerificationCase`. Contains `verification_documents`, `verification_reviews`, `credential_expiries`.
- Invariant: Per-category approval is independent of other categories.
- Invariant: A revoked credential prevents the Partner from accepting new jobs in that category.
- Invariant: Aadhaar-verified name must match Partner profile name before approval.

**Finance Aggregate** — root: `LedgerAccount`. Contains `ledger_entries`, `payment_intents`, `payments`, `refunds`, `payouts`.
- Invariant: Every entry is immutable. Ledger entries cannot be modified or deleted (Requirement 20.3, 20.4).
- Invariant: Debits equal credits (double-entry).
- Invariant: All amounts are in paise (integer), never floating-point (Requirement 39.3).
- Invariant: Payouts require penny-drop verified bank account (Requirement 20.5).

**Availability Aggregate** — root: `ResourceReservation`. Contains `availability_snapshots`, `capacity` calculations.
- Invariant: Staff reserved in one category decreases capacity in all overlapping categories (Requirement 11.5).
- Invariant: Temporary holds auto-expire and release capacity (Requirement 11.2).
- Invariant: "Available now" requires a trusted, recent check-in or system-derived free slot plus service-zone match (Requirement 12.2).

### Availability and Capacity Algorithm

The Availability module computes capacity using a transactional locking mechanism. The core algorithm for calculating available time slots is density-based (Requirement 11.6):

```typescript
// Pseudocode: density-based time slot calculation
function computeTimeSlots(query: SlotQuery): TimeSlot[] {
  const geoCluster = findProvidersInRadius(query.location, query.radiusKm, query.category);
  
  // Step 1: Find all qualified, available providers in the geo-cluster
  const availableProviders = geoCluster.filter(provider =>
    isCategoryApproved(provider, query.category) &&
    isWithinServiceArea(provider, query.location) &&
    hasCapacityForDate(provider, query.date)
  );
  
  // Step 2: For each provider, compute their free time windows
  const freeWindows = availableProviders.map(provider =>
    computeFreeWindows(provider, query.date, {
      includePrepTime: true,      // Requirement 11.4
      includeTravelBuffer: true,  // Requirement 11.4
      includeShiftLimits: true,   // Requirement 11.4
    })
  );
  
  // Step 3: Merge overlapping free windows across all providers
  // Density = number of providers available in a given time window
  const mergedWindows = mergeOverlappingWindows(freeWindows);
  
  // Step 4: Generate slots from merged windows
  // Slot size shrinks when density is low (few providers available)
  // Slot size expands when density is high (many providers available)
  const slots = mergedWindows.map(window => {
    const density = countProvidersInWindow(freeWindows, window);
    const slotDuration = computeSlotDuration(density);
    return generateSlots(window.start, window.end, slotDuration);
  });
  
  return flatten(slots);
}

// Slot duration heuristic based on supply density
function computeSlotDuration(density: number): number {
  // High density (>5 providers): 30-minute slots, many options
  // Medium density (2-5 providers): 60-minute slots
  // Low density (1 provider): 90-minute slots, fewer options
  if (density > 5) return 30;
  if (density >= 2) return 60;
  return 90;
}
```

The reservation locking mechanism:

```typescript
// Pseudocode: transactional resource reservation (Requirement 11.1)
async function reserveResources(input: ReservationInput): Promise<ResourceReservation> {
  return await db.transaction(async (trx) => {
    // SELECT ... FOR UPDATE locks the rows to prevent concurrent reservation
    const staffRows = await trx.query(
      `SELECT id FROM staff WHERE id = ANY($1) AND status = 'active' FOR UPDATE`,
      [input.staffIds]
    );
    
    // Check for conflicting reservations (with prep time, travel buffer, shift limits)
    const conflicts = await checkConflicts(trx, input.staffIds, input.timeWindow);
    if (conflicts.length > 0) {
      throw new ReservationConflictError(conflicts);
    }
    
    // Create the reservation
    const reservation = await trx.query(
      `INSERT INTO resource_reservations (...) VALUES (...) RETURNING *`,
      [input]
    );
    
    // Decrease capacity in all overlapping categories (Requirement 11.5)
    await decreaseOverlappingCapacity(trx, input.staffIds, input.timeWindow);
    
    return reservation;
  });
}
```

### Mobile App Architecture (Requirement 55)

Both the Customer App and Partner App use a feature-first module structure with clean layer separation.

```mermaid
graph TB
    subgraph "Feature Module (e.g., Lead Creation)"
        PRES[Presentation Layer<br/>Screens, Components]
        APP[Application Layer<br/>Hooks, State, Use Cases]
        DOM[Domain Layer<br/>Entities, Value Objects, Repository Interfaces]
        INFRA[Infrastructure Layer<br/>API Client, Storage, Device APIs]
    end
    
    subgraph "Shared"
        NAV[React Navigation<br/>Declarative Routing]
        STATE[Redux Toolkit<br/>Local/UI State]
        QUERY[TanStack Query<br/>Server State Cache]
        TOKENS[Design Tokens<br/>Color, Spacing, Type]
        DTOS[Shared Types<br/>DTOs, Enums, Zod]
    end
    
    PRES --> APP
    APP --> DOM
    APP --> STATE
    APP --> QUERY
    INFRA --> DOM
    INFRA --> DTOS
    PRES --> NAV
    PRES --> TOKENS
```

**Customer App feature modules:**
- `auth` — OTP/SNA login, session management
- `browse` — category selection, anonymous browsing (Req 3)
- `search` — provider search, filters, map toggle
- `provider` — provider detail, reviews, verification badges
- `lead` — requirement builder (conversational stepper), draft, submit
- `booking` — booking creation, timeline, work session tracking
- `chat` — customer-partner real-time chat, support chat
- `wallet` — wallet, coupons, referrals
- `notifications` — notification center, preferences
- `account` — profile, addresses, privacy/consent, deletion

**Partner App feature modules:**
- `auth` — OTP/SNA login, session management
- `onboarding` — phone verification, category selection, evidence upload
- `dashboard` — new leads, today's jobs, next free slot, pending payments
- `duty/` — Duty toggle, Notifee Foreground Service lifecycle, GPS streaming (30s intervals), battery optimization handlers for Xiaomi MIUI / Vivo / iQOO / Samsung, `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` permission
- `leads/` — Lead feed, instant book-now leads (immediate claim), bid/offer management, SLA countdown, Mixpanel partner funnel events
- `arrival/` — QR code scanner (ML Kit barcode, on-device), arrival token submission to `POST /v1/bookings/:id/arrival-verify`
- `job/` — Active job tracking, work session timer (manual + auto-consent), job state machine, completion photo upload with Camera2 + uCrop
- `kyc/` — Aadhaar (DigiLocker), PAN, driving license (`/verification/driving-license/verify`), face liveness (ML Kit on-device + server template match), bank account penny-drop verification — multi-step pipeline
- `availability` — toggle accepting, working hours, breaks, vacations
- `team/` — Staff roster, skills, shifts, assignments, coverage (for organization partners)
- `earnings/` — Earnings dashboard, gross service value, platform fees, payout history, bank account management, PDF invoice generation (share outside app)
- `chat/` — Customer-partner chat rooms scoped by lead/booking ID

**Key mobile decisions:**
- `expo-secure-store` for token storage (Requirement 55.3)
- `react-native-mmkv` for persistent local state
- `@react-navigation/native` with declarative routing
- TanStack Query for server state with optimistic updates
- Redux Toolkit for local UI state
- EAS Build for cloud builds, EAS Update for OTA runtime updates (Requirement 55.5)
- Interface abstractions for camera, calls, geolocation, maps, payments, notifications (Requirement 55.4)
- Retry with backoff for transient network failures (Requirement 55.3)
- Low-bandwidth design: skeleton loading, offline queue, usable recovery paths (Requirement 54.4)

### Partner App — Operational Workflows

The Partner App has fundamentally different operational characteristics from the Customer App. Partners run a persistent foreground service while On Duty, handle real-time lead dispatch, and perform on-site verification.

#### Duty State & Background GPS Streaming

The Partner App implements an explicit **On Duty / Off Duty** toggle. When a partner activates On Duty:

1. A **Notifee Foreground Service** starts with a persistent notification (Android requirement for background execution).
2. The app requests `ACCESS_BACKGROUND_LOCATION` and `FOREGROUND_SERVICE_LOCATION` permissions.
3. GPS coordinates are streamed to `POST /v1/partner/locations/active` at configurable intervals (default: every 30 seconds while On Duty).
4. The app requests `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` to prevent Android Doze Mode from killing the service.
5. OEM-specific auto-start permissions are handled for common Indian market devices (Xiaomi MIUI, Vivo, iQOO) where vendor battery killers are aggressive.

```mermaid
stateDiagram-v2
    [*] --> OffDuty : App launches
    OffDuty --> OnDuty : Partner toggles On Duty
    OnDuty --> GPSStreaming : Foreground service starts
    GPSStreaming --> LeadReceiving : Location registered in geo-cluster
    LeadReceiving --> OnDuty : No active job
    LeadReceiving --> ActiveJob : Lead accepted
    ActiveJob --> GPSStreaming : Job completed/closed
    OnDuty --> OffDuty : Partner toggles Off Duty
    GPSStreaming --> OffDuty : Foreground service stops
```

> **Important**: GPS streaming is ONLY active while the partner is explicitly On Duty. The Platform does NOT perform invisible or continuous location tracking (Req 18.5). The foreground notification ensures the partner always knows tracking is active.

#### QR Code Arrival Verification

To eliminate "fake arrival" disputes and provide immutable proof of physical on-site presence:

1. When a booking transitions to `EN_ROUTE`, the **Customer App generates a one-time QR code** tied to the booking ID and a short-lived token (expires in 15 minutes).
2. Upon arriving at the customer's location, the **Partner App scans the QR code** using Google ML Kit Barcode Scanner (on-device, no network needed for the scan itself).
3. The Partner App submits `POST /v1/bookings/:id/arrival-verify` with the scanned token.
4. The backend validates the token, records the server timestamp, and transitions the booking to `ARRIVED`.

```mermaid
sequenceDiagram
    participant CA as Customer App
    participant PA as Partner App
    participant BE as Backend API

    CA->>BE: GET /v1/bookings/:id/arrival-qr
    BE-->>CA: { qrToken, expiresAt }
    CA->>CA: Display QR code on screen
    PA->>PA: ML Kit scans QR (on-device)
    PA->>BE: POST /v1/bookings/:id/arrival-verify { qrToken }
    BE->>BE: Validate token, record timestamp
    BE-->>PA: Booking state → ARRIVED
    BE-->>CA: Push notification: "Partner has arrived"
```

This feature applies to service categories where physical arrival matters: Car Drivers, Cleaning, Electrical, Plumbing, Paint Artists, Photographers, and Interior Designers. It does NOT apply to Ambulance (dispatch model) or Hospital (directory model).

#### On-Device Face Liveness (ML Kit)

Face liveness detection during KYC runs entirely on-device using **Google ML Kit Face Detection** (no cloud API round-trip):

1. The Partner App activates the front camera and uses ML Kit's `FaceDetector` with `PERFORMANCE_MODE_FAST` and `CLASSIFICATION_MODE_ALL`.
2. Liveness signals checked: eye blink, head movement, mouth open/close — prevents photo spoofing.
3. Once liveness is confirmed locally, the app captures a selfie frame and uploads it to `POST /v1/verification/face/liveness` for server-side template matching against the government ID photo.
4. This keeps the liveness check fast and cheap (no per-API-call cost for the detection step), only uploading a single image for the final match.

#### Completion Proof with Camera + Crop

At `SERVICE_MARKED_COMPLETE`, the Partner App:

1. Opens the hardware camera via Camera2 API for maximum image quality.
2. Routes the captured image through **uCrop** for cropping and rotation (react-native-image-crop-picker or expo-image-manipulator).
3. Uploads the cropped proof image to `POST /v1/bookings/:id/completion-proof`.
4. The backend stores the image in the private S3 bucket and links it to the booking.
5. The Customer App receives a push notification to review the proof before confirming completion.

#### Partner Funnel Analytics

Partner-specific conversion events are tracked separately from marketplace health metrics, using **Mixpanel** (or an equivalent event analytics provider) to measure the partner funnel:

```
lead_received → lead_viewed → lead_accepted/declined → job_started → job_completed → review_received
```

These events inform partner coaching, churn prediction, and lead routing optimization. They are tracked in the AnalyticsModule as `partner_funnel_events` and stored in a separate table from customer-facing analytics to prevent cross-contamination.

### Admin CRM Architecture (Requirement 21-30)

The Admin CRM is a Next.js application using the App Router with nested layouts.

```mermaid
graph LR
    subgraph "App Router Layout"
        LAYOUT[Root Layout<br/>Auth Guard, RBAC]
        DASH[/dashboard]
        VERIFY[/verification]
        PARTNERS[/partners]
        LEADS[/leads]
        BOOKINGS[/bookings]
        SUPPORT[/support]
        CONFIG[/config]
        AUDIT[/audit]
        ANALYTICS[/analytics]
    end
    
    subgraph "Data Fetching"
        RSC[React Server Components<br/>Server-side fetch]
        CLIENT[Client Components<br/>TanStack Query for mutations]
    end
    
    LAYOUT --> DASH & VERIFY & PARTNERS & LEADS & BOOKINGS & SUPPORT & CONFIG & AUDIT & ANALYTICS
    RSC --> CLIENT
```

Key Admin CRM pages:
- **Command Center** (`/dashboard`) — live totals: pending KYC, active requests, unassigned requests, overdue callbacks, late bookings, complaints, category/city funnels, incident alerts. Data freshness indicators on all metrics. (Requirement 21)
- **Verification Review Console** (`/verification`) — checklist by category, side-by-side claim/document review, human review notes, evidence provenance, correction requests, time-limited approvals, secondary approval for high-risk. (Requirement 24)
- **Partner CRM** (`/partners`) — partner/org profiles, services, staff, vehicles, facilities, category eligibility, verification state, documents, expiry, revisions, suspensions, appeals. Per-category suspend while keeping other categories active. (Requirement 23)
- **Lead Routing / Booking Ops** (`/leads`, `/bookings`) — queue with category/city SLA, manual reassignment, staff capacity, failover, cancellations, no-show, refund, escalation. Never fabricate service acceptance. (Requirement 25)
- **Trust & Safety** (`/trust-safety`) — fraud signals, false listings, document tampering, copyright complaints, unsafe service complaints, abuse, safety incident audit workflows. (Requirement 26)
- **Quality / Ratings** (`/quality`) — moderation queue, verified review eligibility, appeal, suspicious review patterns, anti-bribery controls. (Requirement 27)
- **Analytics** (`/analytics`) — search-to-contact, search-to-lead, lead-to-accepted, booked-to-completed, response time percentiles, fill rate, cancellations, retention, complaints, active supply, verified supply per area, partner reliability. (Requirement 28, 65)
- **Configuration** (`/config`) — feature flags, cities, geo service zones, service questionnaires, cancellation policy, SLA, notification templates, roles, rate limits, hidden categories, legal notices. (Requirement 29)
- **Audit Trail** (`/audit`) — immutable audit events, activity timeline, operator action history. Bulk identity-document export restricted with privacy checks and access logs. (Requirement 30)

### Public Website Architecture (Requirement 46)

The Public Website is a Next.js application with SSR/SSG for SEO.

```mermaid
graph TB
    subgraph "Page Types"
        HOME[/Homepage<br/>SSG]
        SERVICE[/[service]<br/>SSG + ISR]
        CITY[/[city]/[service]<br/>SSG + ISR]
        PROVIDER[/providers/[id]<br/>SSR if consented]
        FAQ[/faq<br/>SSG]
        HOW[/how-it-works<br/>SSG]
        PARTNER[/become-a-partner<br/>SSG]
        POLICY[/policies/[slug]<br/>SSG]
    end
    
    subgraph "SEO Infrastructure"
        SMAP[Sitemap.xml<br/>Dynamic generation]
        ROBOTS[Robots.txt]
        CANON[Canonical URLs]
        OG[OpenGraph previews]
        SCHEMA[Structured Data<br/>only where accurate]
    end
    
    subgraph "Backend State"
        API[Backend API<br/>Shared with mobile apps]
    end
    
    HOME & SERVICE & CITY & PROVIDER & FAQ & HOW & PARTNER & POLICY --> API
    SMAP --> API
```

Key public website rules:
- Server-side rendering for all pages (Requirement 46.2)
- Canonical URLs to avoid duplicate content (Requirement 46.2)
- Structured data (JSON-LD) only where accurate — no fabricated reviews or star snippets (Requirement 46.3)
- No duplicate thin auto-generated city pages (Requirement 46.3)
- Browse and lead creation without installing the app (Requirement 46.4)
- Shares backend state with mobile apps — same API, same data (Requirement 46.4)
- Provider profiles shown only where the Partner has consented (Requirement 46.1)

### Third-Party Integration Architecture

All third-party integrations use the adapter pattern, allowing provider swapping without domain logic changes. In Phase 1, integrations are explicitly stubbed (Requirement 63.3).

```mermaid
graph LR
    subgraph "Domain Layer"
        DOM1[Auth Domain]
        DOM2[Verification Domain]
        DOM3[Finance Domain]
        DOM4[Notification Domain]
        DOM5[Maps Domain]
    end
    
    subgraph "Adapter Interfaces"
        SMS_IFACE[SmsProvider Interface]
        SNA_IFACE[SnaProvider Interface]
        DL_IFACE[DigiLocker Interface]
        PAY_IFACE[PaymentGateway Interface]
        PUSH_IFACE[PushProvider Interface]
        MAP_IFACE[MapsProvider Interface]
        BANK_IFACE[BankVerification Interface]
    end
    
    subgraph "Implementations"
        SMS_IMPL[SMS Provider<br/>pluggable]
        SNA_IMPL[OTPless<br/>SNA]
        DL_IMPL[DigiLocker API<br/>+ Cashfree SDK]
        PAY_IMPL[Razorpay/Juspay<br/>orchestrator]
        PUSH_IMPL[FCM<br/>+ APNs future]
        MAP_IMPL[Google Maps<br/>scoped: car_driver + ambulance]
        BANK_IMPL[Penny-Drop API]
    end
    
    subgraph "Phase 1 Stubs"
        STUB_SMS[StubSmsProvider<br/>logs to console]
        STUB_PUSH[StubPushProvider<br/>logs to console]
        STUB_PAY[StubPaymentGateway<br/>records intent, no charge]
        STUB_MAP[StubMapsProvider<br/>manual selection only]
    end
    
    DOM1 --> SMS_IFACE & SNA_IFACE
    DOM2 --> DL_IFACE & BANK_IFACE
    DOM3 --> PAY_IFACE & BANK_IFACE
    DOM4 --> SMS_IFACE & PUSH_IFACE
    DOM5 --> MAP_IFACE
    
    SMS_IFACE --> SMS_IMPL
    SNA_IFACE --> SNA_IMPL
    DL_IFACE --> DL_IMPL
    PAY_IFACE --> PAY_IMPL
    PUSH_IFACE --> PUSH_IMPL
    MAP_IFACE --> MAP_IMPL
    BANK_IFACE --> BANK_IMPL
    
    SMS_IFACE -.->|Phase 1| STUB_SMS
    PUSH_IFACE -.->|Phase 1| STUB_PUSH
    PAY_IFACE -.->|Phase 1| STUB_PAY
    MAP_IFACE -.->|Phase 1| STUB_MAP
```

**DigiLocker integration flow** (Requirement 14.6):
1. Partner initiates Aadhaar verification in the Partner App.
2. Backend creates a DigiLocker session and redirects to the DigiLocker consent page (via Cashfree RN SDK or web redirect).
3. Partner authenticates with Aadhaar OTP (DigiLocker auto-creates account if needed).
4. Partner consents to sharing Aadhaar data with Local Crew.
5. Backend retrieves the Aadhaar document and extracts the name.
6. Backend compares Aadhaar-verified name against Partner profile name. If mismatch, verification is blocked. ([DigiLocker API](https://docs.setu.co/data/digilocker/quickstart), [Cashfree DigiLocker RN SDK](https://www.cashfree.com/docs/api-reference/vrs/v2/digilocker/digilocker-sdk))

**SNA authentication flow** (Requirement 2.6):
1. Customer enters phone number.
2. Mobile app sends phone number to backend, which initiates SNA via OTPless API.
3. OTPless queries the carrier (Airtel/Jio/Vi) using the CIBA flow over cellular data.
4. Carrier verifies SIM possession — the number claimed matches the SIM in the device.
5. If confirmed, backend issues tokens without OTP. If unavailable, falls back to SMS OTP. ([OTPless SNA](https://otpless.com/products/silent-network-auth))

**UPI e-Mandate flow** (Requirement 40.6):
1. Customer subscribes to a recurring booking plan.
2. Backend creates a mandate registration via Razorpay/Juspay.
3. Customer approves the mandate in their UPI app with UPI PIN.
4. Backend stores the mandate token for future charges.
5. On each scheduled occurrence, backend charges the mandate. Customer can pause or cancel at any time. ([Razorpay UPI Autopay](https://razorpay.com/blog/master-recurring-payments-upi-autopay-guide/), [Juspay Mandates](https://juspay.io/in/docs/mandates/docs/mandates/overview))

### Vertical Slice Design (Requirement 63)

The Phase 1 vertical slice validates the core platform flow end-to-end:

```mermaid
sequenceDiagram
    participant C as Customer App
    participant API as Backend API
    participant P as Partner App
    participant A as Admin CRM
    participant DB as PostgreSQL
    
    C->>API: GET /v1/catalog/categories (anonymous)
    API->>DB: SELECT categories
    DB-->>API: categories
    API-->>C: category list
    
    C->>API: GET /v1/search/providers?category=electrical&location=...
    API->>DB: PostGIS geospatial query
    DB-->>API: providers in service area
    API-->>C: search results (with eligibility + distance)
    
    C->>API: POST /v1/auth/otp/request (phone)
    Note over C,API: Auth required before LEAD creation (Req 3.2)
    API-->>C: OTP sent (stub in Phase 1)
    C->>API: POST /v1/auth/otp/verify
    API-->>C: access + refresh tokens
    
    C->>API: POST /v1/leads (with idempotency key)
    API->>DB: INSERT lead (status=SUBMITTED)
    API->>DB: INSERT activity_event
    API->>DB: INSERT lead_routing (route to partner)
    API-->>C: lead created
    
    API->>P: Socket.io emit: new_lead notification
    P->>API: GET /v1/leads/:id
    API-->>P: lead with requirement summary + SLA
    
    P->>API: POST /v1/leads/:id/respond (accept)
    API->>DB: UPDATE lead status (VIEWED -> ACCEPTED)
    API->>DB: INSERT activity_event (immutable)
    API-->>P: lead accepted
    
    API->>C: Socket.io emit: lead_accepted
    API->>A: Socket.io emit: lead_status_changed
    
    A->>API: GET /v1/admin/leads
    API-->>A: lead with full lineage (activity events)
    
    Note over C,A: Phase 1 stubs: SMS, push, maps, payments<br/>explicitly stubbed (Req 63.3)
```

**Vertical slice constraints (Requirement 63):**
- Real database persistence and tested APIs (not mocks for core flow) (63.2)
- Third-party integrations explicitly stubbed: SMS, push, maps, payments (63.3)
- Manual verification queue before profiles go public — no auto-publishing (63.4)
- Realistic seed data with DEMO/NOT REAL markers (63.5)
- No real government ID numbers or personal medical data in seeds (63.6)

---

## Correctness Properties

These properties are the formal invariants the system must uphold at all times. They are expressed as property-based testable statements and serve as the acceptance criteria for the core domain logic.

### 1. State Machine Invariants

### Property 1: Lead state machine validity

**Validates: Requirements 8.1, 8.4, 8.5**

**Lead state machine:**

- For every `Lead`, its `status` must be a member of the defined `LeadState` enum. No value outside that enum may be persisted.
- A transition from state `S` to state `S'` is legal if and only if `S'` ∈ `LEAD_TRANSITIONS[S]`. Any attempt to persist a transition not in the map must be rejected with `INVALID_TRANSITION` and the existing state preserved.
- Every successful transition must produce exactly one immutable `activity_event` row with `entity_type = 'lead'`, `from_state`, `to_state`, `actor_type`, `source`, and a non-null `correlation_id`. No transition may succeed without this record being written in the same database transaction.
- Terminal states (`DECLINED`, `EXPIRED`, `CANCELLED`, `CONVERTED_TO_BOOKING`) have empty outgoing transition sets. Any transition attempt from a terminal state must be rejected regardless of actor type, including `system`.

### Property 2: Booking state machine validity

**Validates: Requirements 10.1, 10.4, 10.6, 18.6**

**Booking state machine:**

- For every `Booking`, its `status` must be a member of `BookingState`. The booking must never be found in a state not present in `BOOKING_TRANSITIONS`.
- `SERVICE_MARKED_COMPLETE` may only be reached if at least one row exists in `partner_completion_proofs` for the given `booking_id`. Attempting the transition without proof must return a domain error, never silently succeed.
- `EN_ROUTE` is a valid state only for bookings whose `category_id` maps to `car_drivers` or `ambulance`, and for ambulance only when `ambulance_full_booking_lifecycle` is enabled. Any booking in a home-service category (`electrical`, `plumbing`, `cleaning`, `paint_artists`, `photographers`, `interior_designers`) that attempts to enter `EN_ROUTE` must be rejected. Contact reveal / dial alone must never create an `EN_ROUTE` or `CONFIRMED` ambulance booking (Requirements 10.5, 36.14–36.19). Photographers and Interior Designers use the same contact-first Direct Call / callback pattern as car drivers and ambulance (Requirements 38A, 38B).
- Every booking status change must produce exactly one immutable row in `booking_status_events` within the same transaction as the status update.

### Property 3: Verification state machine validity

**Validates: Requirements 14.1, 14.3, 14.4, 14.5**

**Verification state machine:**

- For every `VerificationCase`, its `status` must be a member of `VerificationState`.
- Transitions follow `VERIFICATION_TRANSITIONS`. Illegal transition attempts are rejected; the current state is preserved.
- Every successful transition produces an `activity_event` with `entity_type = 'verification'`.

### 2. Financial Invariants

### Property 4: Monetary values stored as paise integers

**Validates: Requirements 20.3, 20.4, 20.5, 39.3, 40.4**

- All monetary amounts stored in the database must be integers (paise). No floating-point value may be written to `amount_paise` in `ledger_entries`, `payment_intents`, `quotes`, or `bookings.agreed_rate_paise`. Arithmetic operations on monetary values must use integer arithmetic throughout.
- For any closed financial period on a double-entry ledger account, the sum of all `debit` entries must equal the sum of all `credit` entries. `SELECT SUM(amount_paise) FROM ledger_entries WHERE debit_account_id = X` must equal `SELECT SUM(amount_paise) FROM ledger_entries WHERE credit_account_id = X` for a balanced account.
- A `Payout` record may only be created if the associated `partner_id` has `bank_account_verified = true` on the payout row. No payout may be initiated against an unverified bank account.
- Wallet credit balance for any customer must be ≥ 0 at all times. Any wallet debit that would bring the balance below zero must be rejected before the ledger entry is written.
- Ledger entries are immutable: `UPDATE` and `DELETE` on `ledger_entries` are prohibited at the application layer. Corrections are made via offsetting entries, not modifications.
- `agreed_rate_paise` on a `Booking` is frozen at creation time and may never be modified after the booking leaves `REQUESTED` state.

### 3. Availability Invariants

### Property 5: No negative capacity or double-booking

**Validates: Requirements 11.1, 11.2, 11.4, 11.5, 11.6**

- Capacity for any resource (staff member, vehicle, or equipment) must never go negative. If `available_capacity = current_capacity - reserved_capacity`, the system must reject any reservation that would produce `available_capacity < 0`.
- No two confirmed `resource_reservations` for the same `resource_type` + `resource_id` may overlap in time (i.e., their `[start_time, end_time)` intervals must not intersect). This is enforced via a `SELECT ... FOR UPDATE` lock in the reservation transaction before insertion.
- A reservation in `held` status must transition to `confirmed` or `released` within the TTL defined by `expires_at`. Background jobs must release expired held reservations and restore capacity within 1 minute of expiry. No booking can be confirmed against a reservation that has already expired.
- When a staff member is reserved for category A, their availability in all other categories with an overlapping time window is decremented by the same amount (Requirement 11.5). This decrement must be computed and applied atomically in the same reservation transaction.
- Density-based slot generation must produce no slots whose start time falls in the past.

### 4. Verification Invariants

### Property 6: Listing publication requires approved enrollment

**Validates: Requirements 13.4, 13.5, 14.3, 14.6, 14.8, 15.4**

- A `service_listing` row must have `is_published = false` unless a `partner_service_enrollments` row exists for the same `(partner_id, category_id)` with `status = 'approved'`. Any attempt to set `is_published = true` for a listing whose enrollment is not `approved` must be rejected by the domain layer, not just the API layer.
- A `VerificationCase` must not reach the `approved` state unless a `verification_documents` row exists for `evidence_type = 'aadhaar'` with `authenticity_status = 'verified'` for the same `partner_id`. Mandatory Aadhaar completion is a gate condition, not a recommendation.
- The Aadhaar-verified name extracted from the DigiLocker document must match the `full_name` on the `partners` row (case-insensitive, whitespace-normalized) before `approved` can be reached.
- A partner whose enrollment for category C has status `suspended` or `expired` must not be able to accept leads or bookings in category C. This check is performed server-side on `POST /v1/leads/:id/respond` and `POST /v1/bookings/:id/transitions`; the app UI state alone is not sufficient enforcement.
- For high-risk categories (`car_drivers`, `ambulance`), a `FaceLivenessResult` with `verified = true` must exist for the partner before the verification case can reach `approved`.

### 5. Truth Label Invariants

### Property 7: Availability freshness and completion proof gates

**Validates: Requirements 12.2, 18.6, 36, 37**

- An `availability_snapshots` row with `status = 'available'` and `source = 'check_in'` is only valid if `last_updated_at >= NOW() - INTERVAL '15 minutes'`. Any snapshot older than 15 minutes must be treated as `stale` and must not be shown as "Available Now" to customers. The API layer must enforce this window, not rely on the client to filter.
- `SERVICE_MARKED_COMPLETE` → `CUSTOMER_CONFIRMED` transition requires that at least one `partner_completion_proofs` row exists for the booking AND that the customer has had the opportunity to view the proof (notification delivered or configurable grace period elapsed). The backend must not auto-confirm without this gate.
- Arrival (`ARRIVED` state) may only be recorded if a valid `booking_arrival_tokens` row exists for the booking with `used_at IS NULL` and `expires_at > NOW()`. Token reuse (second scan of the same token) must be rejected; `used_at` is set atomically when the token is consumed.
- Contact views recorded in `contact_views` represent disclosure only — they are never used as proof that a conversation took place (Requirement 6). No downstream logic or analytics metric may treat a contact view as equivalent to a completed callback or lead conversion.

### 6. Privacy Invariants

### Property 8: Customer PII exclusion from partner and public surfaces

**Validates: Requirements 22.1, 43.5, 51, 61**

- Customer phone numbers (`phone_e164` on `users`) must not appear in `chat_messages` payloads, `activity_events.metadata`, or any API response body routed through the partner-facing or public endpoints unless the customer has explicitly shared their number in a chat message themselves.
- KYC document images (rows in `verification_documents`, files in the private S3 bucket) must not be included in application logs, error traces, analytics events, or search index payloads. Access to private S3 objects requires a time-limited signed URL generated per-request; bucket-level public access is permanently disabled.
- GPS coordinates from `partner_location_pings` must not be accessible via any API endpoint when the partner's current `partner_duty_sessions` row has `ended_at IS NOT NULL` (Off Duty). The `/v1/search/providers` endpoint must never return a partner's last-known GPS coordinate as part of the search result. PostGIS proximity queries use the partner's declared service area, not their real-time location.
- Bulk export of identity documents from the Admin CRM (`/admin/audit`) requires a logged `admin_audit_events` entry with `action = 'bulk_export'` and must enforce a privacy check that redacts government ID numbers from the export unless the requesting admin has `can_export_pii = true` on their role definition.

---

## Error Handling

### 1. API Layer

All API errors use a consistent response envelope:

```typescript
interface ApiErrorResponse {
  code: string;           // machine-readable, stable across versions; e.g. 'INVALID_TRANSITION'
  message: string;        // localized, user-friendly; never includes stack traces or SQL
  details?: Record<string, unknown>; // optional structured context (field errors, conflicting resource IDs)
  correlationId: string;  // matches the correlation_id on the server log entry for this request
}
```

HTTP status code mapping:

| Scenario | Status | `code` |
|---|---|---|
| Illegal state machine transition | 409 | `INVALID_TRANSITION` |
| Resource reservation conflict | 409 | `RESERVATION_CONFLICT` |
| Idempotency key collision (different payload) | 409 | `DUPLICATE_REQUEST` |
| Partner attempts job in unverified category | 403 | `UNVERIFIED_SERVICE` |
| RBAC check failed | 403 | `INSUFFICIENT_PERMISSION` |
| High-risk admin action without second approver | 403 | `TWO_PERSON_APPROVAL_REQUIRED` |
| Questionnaire answer fails schema validation | 422 | `INVALID_ANSWER` |
| Verification document fails validation | 422 | `INVALID_EVIDENCE` |
| Rate limit exceeded | 429 | `RATE_LIMITED` |
| Requested resource not found | 404 | `NOT_FOUND` |
| Unauthenticated request | 401 | `UNAUTHENTICATED` |
| Internal server error | 500 | `INTERNAL_ERROR` |

Rate limit responses include a `Retry-After` header containing the number of seconds until the quota resets. The `correlationId` on every error response is written to the structured log at `WARN` level (4xx) or `ERROR` level (5xx) so ops teams can search logs by ID.

### 2. State Machine Errors

When a client submits a transition that is not legal from the current state:

1. The domain layer checks the transition against the relevant `TransitionMap` before touching the database.
2. The transition is rejected; the entity's state is not modified.
3. A row is inserted into `activity_events` with `type = 'transition_rejected'`, recording the `from_state`, the attempted `to_state`, the `actor_id`, `actor_type`, `source`, and `reason = 'illegal_transition'`. This write occurs regardless of the rejection, so the audit trail captures all attempts.
4. The API returns `409 INVALID_TRANSITION` with `details: { currentState, attemptedTransition }`.

This design prevents silent state corruption and gives the operations team a queryable record of all rejected transition attempts, which surfaces partner app bugs and misuse patterns.

### 3. Third-Party Integration Failures

All third-party integrations implement the adapter pattern. Each adapter wraps the external call with retry logic, timeout, and a defined fallback:

**SMS provider failure:**
- Retry 3 times with exponential backoff (1s → 2s → 4s), jitter ±20%.
- After 3 failures, return an error to the client. The client UI shows "SMS delivery failed — please try again."
- Failure events are emitted to the domain event bus so the NotificationModule can track delivery statistics.

**SNA (Silent Network Authentication) failure:**
- SNA is attempted first. Any carrier-side failure, WiFi-only detection, unsupported carrier, or mismatch triggers an immediate fallback to SMS OTP.
- The fallback is transparent to the user: they see the OTP input screen without an error. SNA failure is logged internally for carrier reliability tracking.

**DigiLocker failure:**
- If the DigiLocker API returns a timeout or 5xx, the VerificationModule falls back to Aadhaar OCR (physical document upload).
- The fallback path is flagged in `verification_documents.authenticity_status = 'pending'` until a human reviewer confirms the OCR data. Auto-approval cannot be granted on OCR fallback alone.

**Payment webhook failure:**
- Webhooks from Razorpay/Juspay are processed idempotently: the `payment_intents.gateway_order_id` is used as the deduplication key. A webhook delivered twice produces one state transition.
- Webhook processing failures (database error, schema mismatch) place the event on a BullMQ dead-letter queue. The dead-letter queue triggers an admin alert. Ops can replay the event from the Admin CRM.
- Escrow release and payout jobs have higher retry budgets (10 attempts over 24 hours) due to their financial impact.

**Google Maps unavailable:**
- Search and ETA calculations fall back to PostGIS `ST_Distance` for proximity scoring. No live ETA is shown; the UI shows "Distance-based estimate" instead of a turn-by-turn ETA.
- This fallback is transparent to customers. Maps unavailability is tracked as a service health metric.

**Push notification failure:**
- FCM delivery failure (device offline, unregistered token) is logged and retried once after 5 minutes.
- For time-critical notifications (Partner: new lead with SLA countdown; Customer: booking ARRIVED), if push fails after one retry, the NotificationModule automatically sends an SMS via the SMS adapter as the final fallback.

### 4. Database Errors

**Reservation conflicts (concurrent booking):**
- The `SELECT ... FOR UPDATE` lock in the reservation transaction serializes concurrent requests for the same resource. The second transaction either blocks until the first commits/rolls back, or times out (configurable, default 5s).
- If the first transaction reserves the resource, the second sees the conflict check fail and throws `ReservationConflictError`, which the API translates to `409 RESERVATION_CONFLICT`.

**Deadlocks:**
- PostgreSQL deadlock detection raises an error immediately. The application layer catches deadlock errors and retries the entire transaction up to 3 times with random jitter (50ms–200ms per attempt). After 3 failed retries, the error is propagated to the client as `500 INTERNAL_ERROR` and logged at `ERROR` level with the full transaction context.

**Connection pool exhaustion:**
- A circuit breaker (implemented via `opossum` or equivalent) monitors the pool wait time. If the average wait exceeds 500ms over a 10-second window, the circuit opens and new requests receive `503 Service Unavailable` immediately rather than queuing indefinitely. This prevents cascading latency failures during traffic spikes.

### 5. Mobile App Error Handling

Every screen in both the Customer App and Partner App must implement four distinct UI states:

| State | Trigger | Behavior |
|---|---|---|
| **Loading** | Request in flight | Skeleton loaders; no spinner-only blank screens |
| **Empty** | Successful response with no data | Contextual empty-state illustration with actionable prompt (e.g., "No electricians found in your area — try expanding your search radius") |
| **Error** | Network failure, 4xx, 5xx | Inline error message with retry button; never a full-screen crash |
| **Permission denied** | 403, missing device permission | Explanation of why the permission is needed, with a deep-link to OS settings if relevant |

**Network retry behavior:**
- Mutations (POST, PATCH) use TanStack Query's retry logic: 3 automatic retries with exponential backoff (1s → 2s → 4s). Idempotency keys are generated client-side per mutation attempt and held constant across retries of the same logical operation.
- Queries (GET) retry up to 3 times on network error; on 4xx errors they do not retry.

**Token expiry:**
- Access token expiry triggers a silent refresh using the stored `refreshToken` via `POST /v1/auth/token/refresh`. This is transparent to the user.
- If the refresh fails (revoked session, expired refresh token), the app clears local credentials, preserves the current navigation state in `react-native-mmkv`, and redirects to the login screen. After successful re-login, the app restores the preserved state so the user lands back where they were.

**Offline queue (Partner App):**
- Lead acceptance and booking state transitions submitted while offline are queued in `react-native-mmkv` and replayed in order when connectivity is restored. Each queued item carries its idempotency key so server-side deduplication handles any duplicate delivery.

### 6. Background Job Failures

Background jobs run in BullMQ workers backed by Redis. Failure handling by job class:

| Job Class | Max Attempts | Backoff | On Exhaustion |
|---|---|---|---|
| Notification delivery (push/SMS) | 5 | Exponential (2s base) | Move to DLQ; log warning |
| Lead expiry (SLA timeout) | 3 | Fixed 30s | Move to DLQ; admin alert |
| Reservation expiry (capacity release) | 10 | Exponential (10s base) | PagerDuty-style alert; manual intervention required |
| Payout release (financial) | 10 | Exponential (60s base) | PagerDuty-style alert; finance team notified |
| Escrow release | 10 | Exponential (60s base) | PagerDuty-style alert; finance team notified |
| Verification reminder | 3 | Fixed 1 hour | Log; skip non-critical reminder |
| Recurring booking plan scheduler | 5 | Exponential (30s base) | Admin alert; plan paused automatically |

Dead-letter queue items appear in the Admin CRM under `/admin/jobs/failed`, where ops staff can inspect the payload, error trace, and retry history, and manually replay or discard the job.

---

## Testing Strategy

### 1. Property-Based Testing (PBT)

**Library:** `fast-check` (TypeScript)

Property-based tests generate thousands of arbitrary inputs and assert that system invariants hold for all of them. They are the primary mechanism for validating the correctness properties defined above.

**State machine transitions (Lead, Booking, Verification):**

```typescript
// fast-check: generate random sequences of transition attempts, verify only
// legal transitions succeed and illegal ones leave state unchanged
fc.assert(
  fc.property(
    fc.array(fc.constantFrom(...ALL_BOOKING_TRANSITIONS), { minLength: 1, maxLength: 20 }),
    (transitionSequence) => {
      let state: BookingState = 'REQUESTED';
      for (const transition of transitionSequence) {
        const isLegal = BOOKING_TRANSITIONS[state].includes(transition);
        const result = attemptTransition(state, transition);
        if (isLegal) {
          expect(result.success).toBe(true);
          state = transition;
        } else {
          expect(result.success).toBe(false);
          expect(result.error.code).toBe('INVALID_TRANSITION');
          // State must be preserved
          expect(result.currentState).toBe(state);
        }
      }
    }
  )
);
```

**Financial calculations — double-entry balance and paise-only arithmetic:**

Generate arbitrary sets of `LedgerEntry` inputs; assert that the debit and credit totals balance, that all amounts are integers (no fractional paise), and that wallet balance never goes negative after a sequence of credit/debit operations.

**Availability conflict detection:**

Generate sets of overlapping and non-overlapping reservation requests for the same staff member; assert that no two confirmed reservations share a time window and that the reservation service correctly identifies conflicts even with boundary-adjacent time windows (e.g., reservation ending at T and new one starting at T must be allowed; starting at T-1 must be rejected).

**Search ranking determinism:**

Generate arbitrary provider sets with varying attributes (distance, verification status, review count, freshness); assert that the ranking function produces the same ordered result for the same input and that sponsored providers always carry the `isSponsored` label in the response.

### 2. Unit Tests

Scope: NestJS service classes and domain logic, isolated from database and external adapters. Use Jest with manual mocks for repositories and adapters.

Key targets:

- **LeadService** — state machine enforcement, idempotency key deduplication, SLA expiry calculation, routing algorithm (which partners receive a given lead given category, location, and eligibility).
- **BookingService** — `SERVICE_MARKED_COMPLETE` gate (requires proof), `EN_ROUTE` category restriction, rate snapshot immutability, work session start/stop duration calculation.
- **AvailabilityService** — `computeTimeSlots` density algorithm, overlap conflict detection, capacity decrement across categories, stale snapshot detection (> 15-minute check-in window).
- **FinanceService** — paise integer enforcement, double-entry balance validation, wallet debit guard (non-negative balance), coupon application rules, surge pricing multiplier application.
- **VerificationService** — Aadhaar gate condition before `approved`, name matching logic (case-insensitive, whitespace-normalized), face liveness gate for high-risk categories, per-category independence (approving cleaning does not affect driving status).
- **SearchService** — ranking weight application, sponsored multiplier, geospatial filter logic (service area intersection), cursor pagination correctness (no duplicate or skipped results across pages).

Target: ≥ 80% branch coverage for all domain module service classes.

### 3. Integration Tests

**Setup:** Each integration test suite spins up a PostgreSQL + PostGIS instance via `testcontainers-node`. Migrations run before the suite; the database is reset between test groups (not between individual tests to keep runtime manageable).

Key integration test flows:

- **Lead lifecycle:** `POST /v1/leads` → verify `activity_event` written → `POST /v1/leads/:id/respond (accept)` → verify status = `ACCEPTED`, second `activity_event` written → `POST /v1/leads/:id/quotes` → customer accepts → verify `CONVERTED_TO_BOOKING` and booking created.
- **Reservation conflict:** Two concurrent requests to reserve the same staff member at the same time — one must succeed and one must return `409 RESERVATION_CONFLICT`. The winning reservation must hold under concurrent load (run with 10 parallel requests).
- **Verification progression:** Create partner → submit aadhaar document → automated precheck → pending_human_review → human approves → verify `is_published` on listing becomes eligible → suspend category → verify lead acceptance rejected.
- **Wallet debit guard:** Credit wallet with 100 INR → attempt debit of 101 INR → verify rejection → verify balance unchanged.
- **Arrival token lifecycle:** Generate QR token → scan once (success) → scan again (second scan rejected with `used_at` already set) → generate token past expiry → scan (rejected).
- **Stale availability:** Insert check-in snapshot → advance mock clock 16 minutes → verify API returns `stale` availability, not `available`.

### 4. API Contract Tests

**OpenAPI schema validation:** Every endpoint's request and response shapes are validated against the generated OpenAPI schema using `jest-openapi`. Tests run against a live NestJS test instance. Any drift between the implemented API and the schema fails CI.

**Consumer-driven contract tests (Pact):** The four client apps (Customer Mobile, Partner Mobile, Admin CRM, Public Website) each define Pact consumer contracts for the endpoints they call. The backend verifies these contracts as part of its CI pipeline. A backend change that breaks a client contract fails the pipeline before the change reaches staging, preventing integration surprises at the app layer.

Key contracts to maintain:

- `GET /v1/catalog/categories` — shape consumed by all four clients.
- `POST /v1/leads` — request schema and response shape consumed by Customer App and Public Website.
- `POST /v1/leads/:id/respond` — consumed by Partner App.
- `POST /v1/bookings/:id/transitions` — consumed by both mobile apps and Admin CRM.
- `GET /v1/admin/verification-cases` — consumed by Admin CRM.

### 5. End-to-End Tests

**Customer flow (Detox — React Native, Playwright — Next.js):**

The vertical slice flow is covered by a full E2E suite against a staging environment with a seeded database (all seed records carry `display_name` prefixed with `[DEMO]` per Requirement 63.5):

1. Customer opens app → browses electrical category anonymously.
2. Customer views a provider's profile.
3. Customer signs up / logs in (OTP stubbed in staging).
4. Customer submits a lead for electrical work.
5. Partner App receives the lead notification (Socket.io event).
6. Partner accepts the lead.
7. Customer sees lead status update in real time.
8. Admin CRM reflects the lead status change.
9. Booking is created; partner marks complete with photo proof.
10. Customer confirms; booking reaches `CLOSED`.

E2E tests run nightly against staging. Failures block the release pipeline.

**Failure scenarios in E2E:**
- Partner declines lead → customer sees `DECLINED` status.
- Booking disputed → admin can reach `ADMIN_CLOSED`.
- Arrival QR token expired → scan rejected, partner sees correct error.

### 6. Mobile App Testing

**Component tests (React Native Testing Library):**
- All screen components are tested in isolation with mocked API responses covering the four UI states: loading, empty, error, and permission-denied.
- State machine transition buttons render only the legal transitions from the current state (drives UI consistency with the backend state machine).

**Offline behavior tests (Partner App):**
- Network is disabled via the testing environment. Partner App submits a lead acceptance and a booking transition. Tests verify the items are queued in `react-native-mmkv`. Network is re-enabled; tests verify the queued items are replayed in order and idempotency keys are preserved.

**Foreground service tests (Android — Partner App):**
- An instrumented Detox test verifies that toggling On Duty starts the Notifee foreground service and that a persistent notification appears. Toggling Off Duty stops the service. The test checks that GPS pings are emitted at the configured interval while the service is running.

**Platform-specific battery optimization tests:**
- Tests verify that the `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` permission prompt is shown on first On Duty toggle on Android. The absence of this permission is flagged in the app UI with a remediation prompt.

### 7. Security Testing

**RBAC boundary tests:**
- Automated tests assert that a customer-scoped JWT cannot call any `/v1/partner/*` or `/v1/admin/*` endpoints. All such attempts must return `403 INSUFFICIENT_PERMISSION`.
- A partner-scoped JWT cannot call `/v1/admin/*` endpoints.
- A staff member (member of a team partner) can only retrieve `GET /v1/bookings/:id` for bookings they are assigned to; attempting to retrieve an unassigned booking returns `403`.
- Admin role with `can_export_pii = false` attempting bulk identity-document export returns `403`.

**Idempotency correctness tests:**
- Submit `POST /v1/leads` twice with the same `Idempotency-Key` header and identical payloads. Assert only one `leads` row is created and both responses return the same `id`.
- Submit `POST /v1/leads` twice with the same key but a different payload. Assert `409 DUPLICATE_REQUEST`.
- Submit `POST /v1/bookings/:id/transitions` twice concurrently with the same idempotency key. Assert exactly one `booking_status_events` row is written.

**Input validation fuzz tests:**
- Use `fast-check` to generate malformed JSON, oversized strings, negative amounts, SQL fragments, and emoji sequences as values in public endpoint bodies. Assert all requests return 400/422 (not 500) and that no crafted input reaches the database without passing Zod schema validation.

**Private data leak tests:**
- Assert that `GET /v1/search/providers` responses contain no `phone_e164`, no GPS coordinates, no `aadhaar_number`.
- Assert that `GET /v1/chat/rooms/:id/messages` responses contain no customer phone numbers in message bodies unless the customer posted them.
- Assert that application logs (captured in test via log spy) contain no S3 private bucket URLs for KYC documents.

### 8. Performance Testing

**Tooling:** k6 for load testing; Grafana for metrics visualization.

**Targets:**

| Endpoint / Operation | p95 Target | Concurrency |
|---|---|---|
| `GET /v1/search/providers` (PostGIS geospatial query) | < 500ms | 100 concurrent users |
| `POST /v1/bookings/:id/transitions` (state transition + audit write) | < 200ms | 50 concurrent users |
| Socket.io chat message delivery (2-participant room) | < 100ms p95 latency | 500 concurrent rooms |
| `POST /v1/leads` (lead creation + routing + activity_event) | < 300ms | 50 concurrent users |
| `GET /v1/catalog/categories` (cached) | < 50ms | 500 concurrent users |

**Load test scenarios:**

- **Surge scenario:** Simulate morning demand spike (8–10 AM) with 10× normal traffic on the search endpoint. Assert no degradation beyond the 500ms p95 target and no reservation conflicts introduced by race conditions.
- **Background job throughput:** Submit 1,000 leads in rapid succession and verify that all expiry jobs fire within 60 seconds of their scheduled time under normal worker load.
- **Concurrent reservation stress test:** 50 clients simultaneously attempt to reserve the same staff member. Assert exactly 1 succeeds, 49 receive `409 RESERVATION_CONFLICT`, and no row is inserted with `available_capacity < 0`.
