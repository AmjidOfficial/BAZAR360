# Bazar360 2.0 Feature Preservation Matrix

**Status:** Preliminary source audit  
**Baseline repository:** `AmjidOfficial/BAZAR360`  
**Compared repositories:** `BAZAR360.V2.0`, `Bazar360.online-V3`, `automotive-marketplace-platform`  
**Important:** A source file or type proves that a feature was designed or implemented in code. It does not prove that the full user journey works in production.

## Decision key

- **KEEP**: preserve the product capability and its user value.
- **REFACTOR**: keep the capability, replace unsafe or brittle implementation.
- **INVESTIGATE**: source evidence is incomplete or competing versions exist.
- **REPLACE**: rebuild the implementation on the approved Bazar360 2.0 architecture.
- **RETIRE**: only after usage, data and owner approval. No feature is approved for retirement by this document.

## Feature matrix

| Area | Evidence in source | Decision | Required Bazar360 2.0 treatment |
|---|---|---|---|
| Public vehicle marketplace | `src/types.ts` CarListing; `src/lib/dbService.ts` listing fetch, lookup, dealer filtering and pagination | KEEP + REFACTOR | Preserve listing discovery. Replace broad collection reads and client-side filtering with indexed, paginated query APIs. |
| Vehicle details and specifications | CarListing includes make, model, year, PKR price, mileage, fuel, transmission, condition, engine CC, registration, tax and media fields | KEEP + REFACTOR | Use versioned category attributes and validated schemas. Keep automotive-specific Pakistan fields. |
| Vehicle image/video/PDF media | CarListing Cloudinary IDs, folder metadata, video and PDF fields; `cloudinaryService.ts` | KEEP + REFACTOR | Preserve media galleries and document attachments. Use signed, scoped uploads, strict size/type limits and ownership checks. |
| Dealer/showroom profiles | Dealer type includes owner UID, branding, location, contact, ratings, inventory count, gallery and themes | KEEP + REFACTOR | Preserve public showroom pages. Separate public profile data from private owner and team data. |
| Showroom team and permissions | ShowroomMember type includes role and permissions; source includes team members | KEEP + REFACTOR | Formalize owner, manager and member roles. Enforce access on the server and in database/storage rules. |
| User accounts and profiles | UserProfile includes role, status, contact, location, language, theme, privacy and notification preferences | KEEP + REFACTOR | Preserve profile options. Move sensitive fields such as CNIC and private contact data to restricted records. Never trust client-set roles. |
| Leads and inquiries | Lead type includes customer, showroom, vehicle, message, status and legacy fields | KEEP + REFACTOR | Preserve lead capture and CRM flow. Validate identity, recipient, consent and allowed status transitions. |
| Bargaining / offers | Lead status values include countered/rejected; bargaining-related types and collections appear in rules | INVESTIGATE + KEEP | Confirm actual buyer/seller negotiation flow and data shape before final schema. |
| Conversations and messages | Conversation and DirectMessage types; Firestore conversation rules differ by repo | KEEP + REFACTOR | Preserve messaging. Require participant membership on every conversation and message read/write. |
| Favorites and saved searches | User profile service references saved searches; repository rules include favorites and recent views | KEEP + REFACTOR | Preserve saved items and alerts. Scope each record to its owner and add indexes/retention rules. |
| Reviews and ratings | Review and DetailedReview types; dealer review subcollections | KEEP + REFACTOR | Preserve trust signals. Verify reviewer identity, rating range, duplicate policy and moderation. |
| Service marketplace and bookings | ServiceBooking type includes inspection, excise, detailing, PPF, financing and sell-for-you | KEEP + REFACTOR | Preserve service discovery and booking. Public submission must not allow public reads or arbitrary updates. |
| Admin and moderation | AdminDashboard source and admin-related collections/rules | KEEP + REFACTOR | Preserve moderation and support tools. Use server-verified roles, immutable audit events and least privilege. |
| Visitor analytics | VisitorLog, RegisteredUserLog, BargainOwnerLog types; visitor tracking service | INVESTIGATE + REFACTOR | Keep privacy-safe product analytics. Do not expose visitor identifiers, contact data or raw activity logs publicly. |
| SEO and public discovery | SEO-related types and repository docs/config | KEEP + REFACTOR | Preserve indexable listing/showroom pages, metadata, canonical URLs and sitemap generation. Verify live routes. |
| QR codes and business cards | Mentioned in project requirements and showroom design docs; implementation not fully verified in this pass | INVESTIGATE | Map exact components, generation logic and storage before migration. |
| PWA and offline behavior | Manifest/service worker referenced in repository inventory | KEEP + INVESTIGATE | Preserve installability. Test caching, update lifecycle and stale listing behavior. |
| English / Urdu and RTL | User profile has preferredLanguage; design requirements specify Urdu/RTL | KEEP + REPLACE | Build a complete localization layer with RTL layout tests, not scattered string checks. |
| Other marketplace categories | IndustryConfig currently lists Automotive, Footwear and Apparel | KEEP + REFACTOR | Use category-driven schemas and filters. Automotive remains the flagship, not a hard-coded platform limit. |
| Mobile apps | Approved product direction requires Android and iOS; no complete native app verified in the audited source | REPLACE | Build Expo apps on shared domain schemas and API client. Do not assume the web UI is a native app. |

## Confirmed source-level data concepts

The master repository's shared types show these concepts:

- Listing: identity, title, make/model/year, price in PKR, mileage, condition, vehicle specs, seller/showroom association, approval and availability states, media references.
- Dealer/showroom: owner, name, slug, location, contacts, branding, theme, gallery, social links, reviews and inventory counts.
- User: identity, contact, role/status, showroom association, language/theme, privacy and notification settings.
- Lead: customer details, vehicle/showroom references, inquiry content and CRM status.
- Service booking: service type, customer contact, vehicle details, requested date and workflow status.
- Visitor and activity analytics: visitor/session context, search/filter actions and event types.

These are code-level types, not a verified production database export.

## Feature acceptance gates

A feature is considered preserved only after all applicable checks pass:

1. A user can complete the full journey on mobile and desktop.
2. The expected data is written once and can be read by the correct users.
3. Unauthorized users cannot read or change private records.
4. Media uploads, replacements and deletion respect ownership.
5. Loading, empty, error and offline states are usable.
6. English and Urdu layouts work, including RTL.
7. Analytics events do not expose private information.
8. Automated tests cover normal, invalid and unauthorized cases.

## Open questions before feature sign-off

- Which repository is the current production source of truth?
- Which features are actively used by real buyers, sellers and showroom teams?
- Are bargains, QR cards, video listings and service bookings live or prototypes?
- Which Firebase project and Cloudinary account serve production?
- Are any collections consumed by external tools, reports or integrations?

## Audit boundary

This matrix is based on checked-in source and project requirements. It is not a live production feature test. Do not delete, migrate or retire data based only on this document.
