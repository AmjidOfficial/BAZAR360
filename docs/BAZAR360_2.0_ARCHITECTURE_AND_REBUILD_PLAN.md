# Bazar360 2.0 Architecture & Rebuild Plan

**Status:** Approved direction, architecture baseline  
**Branch:** docs/bazar360-2.0-architecture  
**Date:** 2026-11-28

## 1. Product decisions

| Area | Decision |
|---|---|
| Product | Complete multi-category marketplace. Automotive is the flagship category and first deep vertical. |
| Platforms | Responsive web, installable PWA, Android app, and iOS app. |
| Code strategy | Hybrid rebuild. Preserve proven domain logic and data; replace weak architecture, unsafe flows, and poor UX. |
| Experience | Simple and familiar, with a calm premium automotive feel. Do not copy another brand's identity or protected assets. |
| Market | Pakistan first, with English and Urdu support and PKR as the default currency. |

## 2. Target architecture

### Applications and shared code

- Web: Next.js App Router, React, TypeScript and Tailwind CSS.
- Mobile: Expo + React Native for Android and iOS.
- Shared packages: domain types, validation schemas, permissions, API client, design tokens, analytics event names and business rules.
- Identity: Firebase Authentication.
- Database: Existing Firebase Firestore project, retained during migration.
- Trusted backend: Firebase Cloud Functions 2nd gen for secure business actions, triggers, scheduled work and integrations. Use Cloud Run only for services that need a long-running process or separate runtime.
- Media: Keep Cloudinary during the first rebuild. Move privileged upload signing to server-side functions. Never expose private API secrets in client code.
- Hosting: Run a Next.js SSR/SEO deployment proof of concept before choosing Firebase App Hosting or Vercel. Keep current production hosting unchanged until the new deployment passes release gates.
- Monitoring: Structured server logs, mobile crash reporting, performance monitoring and error alerts.
- Testing: Vitest, Firebase Emulator Suite, Playwright for web and Maestro or Detox for mobile.

### Why this approach

The current repository is a React 19 + Vite + TypeScript app using Firebase Auth/Firestore and Cloudinary. It contains useful marketplace and showroom logic. A full rewrite would risk losing working flows and historical data.

The current project also has a deployment mismatch: the build creates an Express server bundle, while the documented Firebase Hosting workflow publishes static files and does not run that Express server. Server-side middleware and API routes in that bundle must not be treated as live production protection.

Next.js gives public listing and showroom pages a stronger path to server rendering, metadata and search indexing. Expo gives us real Android and iOS apps without forcing the web experience into a mobile wrapper. Shared packages keep important business rules consistent.

### System overview

    Bazar360 Web (Next.js)       Bazar360 Mobile (Expo)
               |                          |
               +------ Shared domain -----+
                          |
                 Trusted backend layer
                Firebase Functions v2
                          |
          +---------------+----------------+
          |               |                |
      Firebase Auth   Firestore        Cloudinary
                                      Media CDN
          |
     Notifications / Analytics / Search /
       Payments (later, after provider review)

Clients must not assign roles, approve listings, set payment state, bypass moderation or write audit records. Those actions belong in trusted server code and security rules.

## 3. Repository structure target

Use a monorepo only after the current repository has been inventoried and a clean migration branch is ready.

    apps/
      web/                 Next.js public marketplace and dashboards
      mobile/              Expo Android/iOS app
      functions/           Firebase Functions v2
    packages/
      domain/              Shared types and business rules
      schemas/             Zod request and document schemas
      api-client/          Typed client for trusted backend operations
      design-tokens/       Shared colours, spacing and typography
      ui-web/              Web-only accessible UI components
      analytics/           Shared event names and safe event helpers
      config/              Shared lint, TypeScript and test config
    docs/
      architecture/
      product/
      security/
      migration/

Do not move files blindly. First map imports, lazy imports, dynamic imports, routes, Firestore paths, Cloudinary usage, environment variables and deployment workflows. Preserve the current app in its own branch or tag as a rollback point.

## 4. Product modules

### Marketplace foundation
- Home feed and category landing pages
- Category and location discovery
- Search, filters, sorting and saved searches
- Listing detail pages and image galleries
- Simple ad posting and editing
- Seller profiles, contact options, favorites and sharing
- Reporting, moderation, listing status and expiry

### Automotive flagship
- Makes, models, variants, body types and fuel types
- Vehicle condition, year, mileage, engine capacity and transmission
- Price, location, documents and ownership details
- Vehicle comparison
- Dealer/showroom storefronts and verified seller labels
- Inventory management, leads and QR-enabled vehicle pages
- Services and bookings as a later automotive module

### Other marketplace categories
Launch with a controlled category catalogue, not a large unstructured list. Initial candidates: cars, motorcycles, property, mobiles, electronics, home and furniture, fashion, jobs and services. Each category gets a shared listing core plus category-specific validated attributes.

### Trust and communication
- User verification and account status
- Listing review and moderation queue
- Seller ratings and reviews with abuse controls
- Buyer-to-seller inquiries and conversations
- Notifications and saved searches
- Report/block tools and audit trail

### Showroom business tools
- Showroom profile and public mini-site
- Owner, manager and member roles
- Team invitations and access removal
- Inventory, leads, reviews and business cards
- QR codes and showroom analytics
- Strict tenant separation between showrooms

## 5. Identity, roles and access

Use stable role identifiers in code, not display labels. A user may also have scoped memberships in one or more showrooms.

| Role | Scope | Main permissions |
|---|---|---|
| Visitor | Public | Browse public listings and showrooms |
| Buyer | Own account | Save, contact, report and review when eligible |
| Individual Seller | Own listings | Create and manage own listings |
| Showroom Owner | One showroom | Manage showroom, team, inventory and leads |
| Showroom Manager | Assigned showroom | Manage permitted inventory and leads |
| Showroom Member | Assigned showroom | Limited actions set by owner |
| Moderator | Platform | Review reports and moderate listings |
| Support | Platform, limited | Support tools without unrestricted data access |
| Admin | Platform | Approved platform operations |
| Super Admin | Platform | Highest-level access with audited actions |

Security rules:
1. Every private record must have an owner UID or a showroom/tenant ID.
2. Showroom members can only access records for showrooms where they have an active membership and required permission.
3. A showroom owner cannot read another showroom's private leads, staff, analytics or settings.
4. Client-side role checks only control the UI. They are never the security boundary.
5. Trusted functions verify the Firebase ID token, derive the UID from the token, check current role/membership, validate input and write audit events.
6. Privileged role assignment, moderation decisions, payment status and account suspension must never be accepted from arbitrary client fields.
7. Firestore rules must default-deny and be tested in the Firebase Emulator Suite.
8. Avoid storing sensitive identity data unless there is a clear legal and product need. Restrict access and define retention rules.

## 6. Data architecture

Retain Firestore initially. Do not migrate databases until collection audits, query patterns, indexes, security rules and data volume are understood.

### Proposed canonical collections

| Collection | Purpose | Key relationships |
|---|---|---|
| users | Account profile and preferences | Firebase Auth UID |
| userPrivate | Private contact and verification data | UID; user-only/server access |
| categories | Category catalogue and schema versions | Parent category |
| taxonomyMakes | Automotive makes/models/variants | Category and parent IDs |
| listings | Marketplace ads across categories | sellerUid, categoryId, optional showroomId |
| showrooms | Public and private showroom profile | ownerUid |
| showroomMembers | Membership and permission records | showroomId, uid |
| favorites | Saved listings | uid, listingId |
| savedSearches | Search alerts and saved filters | uid |
| reviews | Seller/showroom reviews | authorUid, targetId |
| leads | Buyer inquiries and sales pipeline | listingId, sellerUid, showroomId |
| conversations | Conversation metadata | participant UIDs |
| messages | Private messages, usually a subcollection | conversationId, senderUid |
| notifications | User notification inbox | recipientUid |
| moderationReports | User reports and moderation work | reporterUid, targetId |
| auditLogs | Security and business action trail | actorUid, targetId |
| serviceBookings | Automotive service requests | userUid, providerId |
| plans | Subscription plan definitions | planId |
| subscriptions | User/showroom subscription state | ownerId, planId |
| paymentEvents | Verified payment provider events | provider event ID |

### Listing document shape

A listing uses a stable shared core and a category-specific attributes object.

    type ListingStatus =
      | "draft" | "pending_review" | "active"
      | "rejected" | "sold" | "expired" | "archived";

    interface Listing {
      id: string;
      sellerUid: string;
      showroomId?: string;
      categoryId: string;
      schemaVersion: number;
      title: string;
      description: string;
      price: { amount: number; currency: "PKR" };
      location: {
        countryCode: "PK";
        province?: string;
        city: string;
        area?: string;
      };
      media: Array<{
        url: string;
        publicId: string;
        type: "image" | "video";
        order: number;
      }>;
      attributes: Record<string, string | number | boolean | string[]>;
      status: ListingStatus;
      moderation: {
        reviewedAt?: Timestamp;
        reviewedBy?: string;
        reasonCode?: string;
      };
      createdAt: Timestamp;
      updatedAt: Timestamp;
      publishedAt?: Timestamp;
      expiresAt?: Timestamp;
    }

For vehicles, attributes will have a versioned schema for make, model, variant, year, mileage, engine capacity, fuel, transmission, body type, condition and documents. Do not store category attributes as arbitrary unvalidated client input.

This is a target model, not a command to rename live collections immediately. Build a source-to-target mapping before any migration.

## 7. API and business operation boundaries

Use typed, validated operations for actions that need trust or multi-document consistency.

Initial operation groups:
- Accounts: register profile, update safe profile fields, close account.
- Listings: create draft, submit for review, approve/reject, publish, edit, mark sold and expire.
- Showrooms: create, update, invite member, change permissions and remove member.
- Leads: create inquiry, assign, update stage and add internal note.
- Messaging: create conversation, send message, mark read and report/block.
- Moderation: report target, review case, take action and appeal.
- Billing: create checkout, verify provider callback and update subscription from trusted event.
- Search: validate filters, return paginated results and record safe analytics.

For each operation: authenticate, authorize, validate, rate-limit where needed, perform the transaction, emit an audit event and return a typed result. Never trust client-supplied price totals, role values, seller IDs, payment status or showroom membership.

## 8. Design system and experience

### Visual direction
- Primary text: charcoal #1D1D1F
- Secondary text: #8E8E93
- Primary action: orange #FF4500
- Surface: white #FFFFFF
- Use a quiet neutral background, clear borders, generous spacing and restrained shadows.
- Typography: SF Pro Display where available, with a strong system sans-serif fallback.
- Keep approved Bazar360 logo files unchanged. Do not redraw, stretch or recolour approved brand marks without approval.

### UX rules
- Registration should ask only for what is needed to start.
- Ad posting should be a short guided flow with save-as-draft and clear progress.
- Show category-specific fields only after category selection.
- Search filters must be fast, understandable and mobile-friendly.
- Show real listing counts from the database. Never hard-code inventory numbers.
- Keep price, location, condition and seller identity easy to scan.
- Use accessible contrast, keyboard support, screen-reader labels and clear error messages.
- English and Urdu layouts must be tested, including right-to-left rendering.
- Avoid heavy animation and oversized media that slow down mobile devices.

### Core screens
1. Home and category discovery
2. Search results with filters and sorting
3. Listing detail
4. Create/edit listing
5. Sign up, sign in and account recovery
6. Buyer/seller dashboard
7. Public seller profile
8. Showroom storefront and inventory
9. Showroom team and permissions
10. Leads and conversations
11. Notifications and saved searches
12. Moderation/admin workspace
13. Help, safety and legal pages

## 9. Migration strategy

Use an incremental strangler approach. The existing production app remains available while new modules are built and verified.

1. Freeze destructive changes. Create a tagged backup of the current production baseline.
2. Inventory every route/view, component, Firestore collection, subcollection, field, index, rule, Cloudinary flow, environment variable and external integration.
3. Classify each feature: keep, refactor, replace, retire or investigate.
4. Record source-to-target field mappings and identify duplicate or conflicting records.
5. Build read-only migration scripts first. Produce counts, samples and mismatch reports.
6. Build the new identity and listing foundations against a staging Firebase project or isolated test namespace.
7. Migrate a small, reversible sample and validate counts, ownership, media links and permissions.
8. Run old and new read paths side by side where safe. Do not dual-write until conflict handling and rollback are designed.
9. Migrate feature groups in order: accounts, categories/listings, seller/showrooms, leads/messages, reviews/favorites, notifications and analytics.
10. Switch traffic gradually. Keep a tested rollback path.
11. Do not delete old repositories, collections or assets until the new system is live, backups are verified and final approval is given.

## 10. Delivery phases

### Phase 0 — Baseline and discovery
- Compare all Bazar360 repositories and relevant design/source projects.
- Complete full source tree and commit history comparison.
- Map every existing feature and data collection.
- Inspect live deployment, Firebase rules/indexes, App Check, auth providers and Cloudinary configuration.
- Run a clean install, type check and production build in a real checkout.
- Deliver a feature inventory, risk register, migration map and test baseline.

**Exit gate:** No unknown critical data path or production dependency.

### Phase 1 — Foundations
- Create the new workspace and shared packages.
- Set up environments, secrets, CI, linting and test runners.
- Implement auth, user profile, role/membership model and audit logging.
- Write and emulator-test default-deny Firestore rules.
- Create design tokens and core accessible components.

**Exit gate:** Secure sign-in, authorization tests and CI checks pass.

### Phase 2 — Marketplace MVP
- Home, category pages, search, filters and listing details.
- Create/edit/publish listing flow with moderation.
- Seller profiles, favorites, contact/inquiry and basic notifications.
- SEO metadata and share previews for public listing pages.

**Exit gate:** A user can register, publish an approved listing, discover it, contact the seller and manage it on web and mobile-sized screens.

### Phase 3 — Automotive and showroom flagship
- Vehicle taxonomy and advanced filters.
- Vehicle comparison.
- Showroom pages, inventory, team roles and QR codes.
- Leads pipeline, reviews and showroom analytics.

**Exit gate:** Showroom tenant isolation and owner/manager/member permission tests pass.

### Phase 4 — PWA and native mobile
- PWA install, offline-friendly shell and safe caching.
- Expo Android/iOS app with shared domain and API packages.
- Push notifications, deep links, camera/gallery uploads and app lifecycle handling.
- App store readiness and device testing.

**Exit gate:** Critical user journeys pass on supported browsers and real Android/iOS devices.

### Phase 5 — Trust, growth and monetization
- Moderation tools, fraud/spam controls and rate limits.
- Verified seller/showroom flows.
- Subscription plans and payment provider integration after legal and provider review.
- Saved search alerts, analytics and campaign tools.

**Exit gate:** Payment state is server-verified and moderation actions are fully audited.

### Phase 6 — Launch and scale
- Performance, accessibility, SEO and security review.
- Load tests for search, listing reads, media and messaging.
- Backup/restore drill and incident runbooks.
- Production data migration and staged rollout.
- Monitor errors, conversion and listing quality after release.

**Exit gate:** Every release check has evidence-backed PASS status. Blocked checks remain blocked, never assumed to pass.

## 11. Quality and release gates

A release is not production-ready until all applicable checks pass:

- Clean dependency install and reproducible production build.
- Type check, lint and unit tests.
- Firebase rules tests for public, owner, member, moderator and admin access.
- Tenant isolation tests across two or more showrooms.
- Auth, account recovery and session tests.
- Listing create/edit/review/publish/sold/expiry tests.
- Media type, size, upload failure and signed-upload tests.
- Web E2E tests at 320, 360, 390, 430, 768, 1024, 1280 and 1440 px.
- Android and iOS smoke tests on real devices.
- Accessibility and English/Urdu RTL checks.
- SEO checks for public category, listing and showroom pages.
- Performance checks on a throttled mobile connection.
- Backup and rollback test.
- Deployed commit matches the tested commit.

## 12. Risks and controls

| Risk | Control |
|---|---|
| Existing production data is damaged during migration | Backups, dry runs, sampled migration and count reconciliation |
| Client-side roles are treated as security | Server authorization and default-deny Firestore rules |
| Express API is assumed to run on static hosting | Move trusted operations to deployed Functions/Cloud Run and verify endpoints |
| Feature loss during hybrid rebuild | Feature inventory, acceptance tests and migration matrix |
| Duplicate or inconsistent listing data | Canonical schema, schema versions and migration reports |
| Media links break | Preserve Cloudinary public IDs, test transformations and retain rollback |
| Native apps delay web launch | Ship web/PWA foundation first, then native apps against stable APIs |
| Search and Firestore costs grow | Query design, pagination, indexes, caching and usage monitoring |
| Too many categories weaken quality | Controlled category rollout and category-specific validation |

## 13. First execution backlog

The next engineering work should be done in this order:

1. Complete repository comparison for main, V3, BAZAR360.V2.0, automotive-marketplace-platform and active Lovable projects.
2. Produce a route/component/feature inventory from the actual source.
3. Produce a Firestore collection and field inventory, including every read/write call and security-rule match.
4. Confirm the exact live Firebase project, named database, Hosting configuration, Functions status and Cloudinary upload mode.
5. Run build/type checks from a clean checkout and record actual output.
6. Create the detailed migration matrix and data backup plan.
7. Prototype Next.js public listing/showroom SEO and Expo authentication against a staging environment.
8. Finalize hosting and deployment after the prototype proves the chosen setup.

## 14. Non-negotiable project rules

- Do not change or delete production data without a backup and a verified rollback plan.
- Do not delete source repositories before migration is complete and explicit approval is given.
- Do not claim a feature, test, security control or deployment is complete without evidence.
- Do not hard-code counts, prices, ratings, reviews or availability that should come from data.
- Do not expose secrets in client bundles or commit environment files.
- Do not trust client role strings or client payment status.
- Do not silently remove existing useful features.
- Keep approved logo assets intact.
- Prefer small, reviewable pull requests with tests and clear rollback notes.
- Keep this document updated when an architecture decision changes.

---

**Current implementation status:** This document records the approved target architecture and rebuild plan. It does not mean the new platform has been implemented, deployed or security-tested. The existing production application remains the source of truth until migration and release gates are complete.
