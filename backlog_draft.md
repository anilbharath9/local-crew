# Local Crew Platform and Launch Recommendations

## 1. Should You Build Mobile Apps, Websites, or Both?

**Recommendation:** Build two mobile applications and two web applications, all powered by one shared backend.

### Central Backend and Database

Use a central backend and database as the single source of truth for:

- Customers
- Partners
- Services
- Bookings
- Operations

### Platform Architecture Diagram

```mermaid
flowchart TB
    Backend[(Central Backend and Database<br/>Single source of truth for customers, partners,<br/>services, bookings, and operations)]

    Backend --> Customer[Customer App<br/>Android → iOS]
    Backend --> Partner[Partner App<br/>Android → iOS]
    Backend --> Admin[Admin CRM<br/>Responsive Web]
    Backend --> Website[Public Website<br/>SEO + Service Discovery]

    classDef backend fill:#111111,stroke:#555555,color:#ffffff,stroke-width:2px;
    classDef application fill:#111111,stroke:#444444,color:#ffffff,stroke-width:1px;

    class Backend backend;
    class Customer,Partner,Admin,Website application;
```

### Applications

- **Customer app:** Android first, with iOS support planned
- **Partner app:** Android first, with iOS support planned
- **Admin CRM:** Responsive web application
- **Public website:** SEO and service discovery

### Platform Recommendations

| Platform | Priority | Purpose |
| --- | --- | --- |
| Customer Android app | Essential | Find, contact, book, and review service providers |
| Partner Android app | Essential | Manage leads, jobs, availability, team members, and earnings |
| Admin CRM web app | Essential | Manage verification, monitoring, complaints, analytics, and operations |
| Public website | Strongly recommended | Support Google Search discovery, service listings, and customer acquisition |
| Customer and partner iOS apps | Phase 2 | Reuse most of the shared Flutter mobile codebase |

Flutter is a strong fit for the customer and partner applications because it supports Android and iOS from a shared codebase and enables consistent experiences across different screen sizes.

A separate Next.js public website is also recommended for search-friendly, shareable service and provider pages.

## 2. Recommended Launch Capabilities for the Seven Services

Not every service category should use the same booking workflow.

| Service category | Recommended initial capability |
| --- | --- |
| Electrical works | Contact, quotation, booking, and work timer |
| Plumbing | Contact, booking, and work timer |
| Cleaning and appliance care | One-time and recurring bookings with team-capacity management |
| Car drivers | Verified driver directory, vehicle-class matching, and scheduled booking |
| Ambulance operators | Verified directory, direct calls, and non-emergency enquiries |
| Hospitals | Verified facility directory, contact details, and appointment enquiries |
| Artists | Portfolio, enquiry, quotation, and event booking |

## Safety, Regulatory, and Privacy Considerations

Ambulance and hospital categories require additional safeguards. The platform must clearly display India's emergency response number, **112**, and must not represent itself as a live emergency-dispatch service unless that capability is formally implemented and authorized.

Ambulance onboarding and verification should account for applicable requirements, including relevant vehicle and ambulance standards such as AIS-125. These requirements must be validated against current official guidance before launch.

The product and technical architecture should also include a privacy and compliance review against India's Digital Personal Data Protection framework. This review must cover consent, purpose limitation, data minimization, retention, access controls, user rights, and incident response.

# Local Crew — Development Kickoff

Act as my Principal Software Architect, Senior Flutter Engineer, Backend Architect, Full-Stack Developer, UI/UX Designer, Security Engineer, QA Lead, and DevOps Lead.

I am building **Local Crew**, an India-first, location-based multi-service marketplace.

Read the attached `Local Crew_Master_Development_Prompt.md` completely. Treat it as the primary product specification.

## Technology and platforms

- Customer Android application using Flutter, designed for future iOS support.
- Partner Android application using Flutter, designed for future iOS support.
- Admin CRM using Next.js and TypeScript.
- Customer-facing SEO website using Next.js.
- Shared backend using NestJS, PostgreSQL and PostGIS.
- Modular architecture with reusable components, strong typing, secure APIs and automated tests.

## Product requirements

Implement seven service categories: electrical works, plumbing, cleaning and appliance care, car drivers, ambulance operators, hospitals, and artists.

Design a unified discovery and lead-management engine with category-specific verification, service forms, quotation workflows, availability rules and booking processes.

Customers must be able to find nearby eligible providers, view contacts and reviews, request callbacks and manage bookings.

Partners must be able to manage verification, incoming leads, jobs, teams, availability, working timers, earnings and reviews.

Administrators must be able to manage onboarding, verification, CRM records, bookings, complaints, partner performance, operational metrics and system settings.

Do not confuse contact disclosure, lead acceptance and confirmed bookings.

## First execution task

Before building application screens, produce a complete engineering foundation:

1. Product requirements document and launch scope.
2. System architecture and repository structure.
3. Database ERD and domain models.
4. Customer, partner and admin workflows.
5. API specifications.
6. Verification and availability state machines.
7. UI/UX design system and screen inventory.
8. Security, privacy and compliance review.
9. Implementation milestones and dependency sequence.
10. Acceptance criteria and automated testing strategy.

After the architecture is documented, implement a fully working vertical slice:

**Customer searches → selects provider → submits requirement → partner receives lead → accepts/rejects → admin observes the complete process.**

Use real database persistence and tested backend APIs. Stub third-party integrations explicitly rather than pretending they work.

Implement the remaining services and capabilities incrementally according to the master specification. Keep Android and iOS compatibility in mind from day one.

Do not invent regulatory approvals, live ambulance dispatch, verified medical capacity, payments or identity verification.

For each implementation milestone, explain what was actually built, which tests ran, what remains incomplete and what must be implemented next.

**Start by analyzing the attached specification and producing the technical architecture and Phase 1 implementation plan.**