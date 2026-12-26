# Bazar360 2.0 Firestore Schema and Migration Map

**Status:** Preliminary, inferred from repository source  
**Canonical source decision:** Firebase remains the proposed backend until production exports and all repository variants are reconciled.  
**Important:** This is not a verified production schema. Collection names and fields below are observed in source types, service code or checked-in rules. Actual live documents may differ.

## 1. Evidence and confidence

| Evidence | Confidence | What it proves |
|---|---|---|
| TypeScript interfaces in `src/types.ts` | Medium | Intended application data shape, not necessarily every stored field |
| Firestore service methods in `src/lib/dbService.ts` and related services | Medium | Some collection names and read/write behavior |
| Checked-in `firestore.rules` | Medium | Intended access rules in that repository only; not proof of deployed rules |
| Firestore indexes/config | Low to medium | Query patterns anticipated by a particular repo |
| Production export and deployed rules | Not yet available | Required to confirm live schema, field usage and security |

## 2. Collection map

| Collection / path | Evidence | Likely purpose | Migration treatment |
|---|---|---|---|
| `listings/{listingId}` | CarListing type; dbService listing fetch, lookup, dealer filtering and pagination; rules | Public marketplace inventory | Preserve IDs where safe. Normalize legacy fields, validate owner and approval state. |
| `dealers/{dealerId}` | Dealer type; dbService constant `DEALERS_COLLECTION`; rules | Showroom/dealer public profile | Map to proposed `showrooms`. Preserve legacy dealer ID as `legacySourceId`. |
| `users/{uid}` | UserProfile; dbService constant `USERS_COLLECTION`; rules | User profile and account preferences | Split public profile from restricted private data. Preserve Firebase Auth UID. |
| `profiles/{uid}` | Checked-in rules and source compatibility references | Alternate/legacy profile record | Investigate overlap with users. Do not merge until field precedence is documented. |
| `leads/{leadId}` | Lead type and rules | Buyer inquiries and seller CRM | Map to proposed `leads`. Resolve guest leads and identity rules. |
| `bargains/{bargainId}` | Checked-in rules and bargain-related type fields | Offer/counter-offer flow | Investigate exact shape and lifecycle before migration. |
| `conversations/{conversationId}` | Conversation type and rules | Private chat thread | Preserve IDs and participant mapping. Validate every member before migration. |
| `conversations/{conversationId}/messages/{messageId}` | Messaging types and nested rules | Chat messages | Preserve ordering/timestamps and sender identity. Quarantine orphan messages. |
| `notifications/{notificationId}` | UserNotification type and rules | User notifications | Map to proposed notifications. Verify recipient UID and payload privacy. |
| `service_bookings/{bookingId}` | ServiceBooking type and rules | Service requests/bookings | Map to proposed serviceBookings. Restrict public writes and all public reads. |
| `favorites`, `recentViews` | Checked-in rules; saved item methods in profile service | User saved items and browsing history | Inspect exact top-level vs nested paths. Map to owner-scoped subcollections or normalized records. |
| `users/{uid}/saved_searches/{searchId}` | userProfileService update path | Saved search and alert preferences | Preserve user ownership and alert settings. |
| `users/{uid}/activity_logs/{logId}` | userProfileService read path | User activity history | Review retention and privacy; avoid migrating unnecessary analytics. |
| `visitor_logs`, `visitors`, `search_logs`, `activity_logs` | V3 checked-in rules and VisitorLog type/service | Anonymous and product analytics | Do not migrate raw data by default. Define purpose, retention and aggregation first. |
| `showroomStaff/{id}` | V3 rules and showroom team requirements | Showroom staff membership | Reconcile with Dealer.teamMembers and proposed `showroomMembers`. Avoid duplicate authority. |
| `vehicleImages/{id}`, `vehicleVideos/{id}` | V3 rules | Media metadata or media records | Determine whether these duplicate listing media arrays and Cloudinary metadata. |
| `ratings/{id}`, dealer review subcollections | Rules and Review type | Ratings and reviews | Normalize to proposed reviews after duplicate and author checks. |
| `supportTickets/{id}` | V3 rules | Support requests | Preserve only after private access and retention policy are set. |
| `payments/{id}`, `subscriptions/{id}` | V3 rules; project requirements | Payment and plan records | Treat as financial records. Verify provider references and reconcile with payment provider before migration. |
| `advertisements/{id}` | V3 rules | Promoted placements/ads | Clarify whether this is marketplace inventory, paid promotion or both. |
| `analytics/{id}`, `showroom_analytics/{id}` | V3 rules and analytics types | Platform/showroom reporting | Prefer aggregates. Validate source events and remove public access. |
| `system/{docId}`, `settings/{docId}`, `seo/{docId}` | Rules and branding listener | Platform configuration, branding and SEO | Separate public configuration from secrets and admin-only settings. |
| `admin_actions/{id}`, `auditLogs/{id}`, `systemLogs/{id}` | Rules and admin source | Administrative event history | Preserve only trusted events. Client-created logs are not reliable audit evidence. |
| `suggestions/{id}` | Rules | User suggestions/feedback | Add input validation, abuse controls and moderation. |
| `posts/{id}` and comments/likes subcollections | V2/V3 rules | Community/social feed | Confirm product scope. Keep only if user journey and moderation are supported. |

## 3. Proposed canonical Bazar360 2.0 model

The following is a target model, not a claim about current production collections.

| Target collection | Purpose | Key ownership rule |
|---|---|---|
| `users/{uid}` | Minimal public profile and account state | User owns editable public profile fields; roles are server-managed |
| `userPrivate/{uid}` | Private contact, verification and sensitive profile data | User and explicitly authorized backend/admin only |
| `categories/{categoryId}` | Marketplace category tree | Admin-managed |
| `taxonomyMakes/{makeId}` | Automotive make/model/variant taxonomy | Admin-managed |
| `listings/{listingId}` | Shared listing core plus versioned category attributes | Seller or active showroom member; moderation fields server-controlled |
| `showrooms/{showroomId}` | Public showroom profile | Owner and permitted members for allowed fields |
| `showroomMembers/{membershipId}` | Explicit user/showroom role relationship | Owner/admin manages membership; member cannot grant own role |
| `favorites/{uid}/items/{listingId}` | Saved listings | UID-scoped |
| `savedSearches/{searchId}` | Saved search definitions and alerts | Owner UID-scoped |
| `reviews/{reviewId}` | Verified reviews | Author-bound, moderated |
| `leads/{leadId}` | Inquiries and CRM lifecycle | Buyer, assigned showroom team and authorized admin |
| `conversations/{conversationId}` | Conversation metadata | Participant-only |
| `messages/{messageId}` or nested messages | Message content | Participant-only |
| `notifications/{notificationId}` | Private user notifications | Recipient-only; trusted creation |
| `moderationReports/{reportId}` | Reports and moderation cases | Reporter and moderation team under controlled access |
| `auditLogs/{eventId}` | Trusted security/admin audit trail | Backend write-only; authorized audit read |
| `serviceBookings/{bookingId}` | Service booking workflow | Customer and assigned service provider |
| `plans/{planId}` | Public plan catalogue | Admin-managed |
| `subscriptions/{subscriptionId}` | Subscription state | Backend/provider managed |
| `paymentEvents/{eventId}` | Immutable payment provider events | Verified backend only |

## 4. Listing document strategy

Keep common fields stable across categories:

- `schemaVersion`
- `categoryId`
- `sellerUid`
- `showroomId` (optional)
- `title`, `description`, `price`, `currency`
- `location` with city/province/country identifiers
- `media[]` with URL, provider asset ID, type, dimensions and sort order
- `status`, `moderationStatus`, `publishedAt`, `createdAt`, `updatedAt`
- server-managed verification and moderation metadata

Automotive-specific attributes belong in a validated versioned object, for example `attributes.automotive`: make, model, variant, year, mileageKm, fuel, transmission, engineCC, condition, assembly type, registration city, document type and token tax state.

Do not put private seller contact details, CNIC or internal moderation notes in a public listing document. Public phone display should use an explicit privacy setting and controlled API response.

## 5. Migration mapping rules

1. **Back up first.** Export Firestore data, deployed rules, indexes and Storage metadata. Store checksums and export timestamps.
2. **Identify the live project.** Confirm Firebase project ID, database ID, Hosting site, Functions region and Cloudinary account.
3. **Inventory actual data.** Count documents per collection, sample field types, null rates, duplicate IDs, orphan references and timestamp formats.
4. **Freeze the target schema.** Publish versioned Zod schemas and explicit old-to-new field mappings.
5. **Preserve identity.** Keep Firebase Auth UIDs. Preserve document IDs when collision-safe; record source repo, source path and source ID in migration metadata.
6. **Separate private data.** Move CNIC, private email/phone, internal notes and sensitive verification data to restricted records.
7. **Normalize ownership.** Resolve legacy `dealerId`, `ownerUid`, `createdBy`, `assignedSalesRepId` and `ownerId` into one seller/showroom ownership model.
8. **Reconcile media.** Match Cloudinary public IDs to listing/showroom records. Do not copy public URLs without confirming the asset exists and is owned by the account.
9. **Dry run.** Write to a staging project only. Produce per-collection source/target counts and rejected-record reports.
10. **Verify.** Compare counts, sample documents, references, media and user journeys. Require zero unexplained losses.
11. **Cut over gradually.** Use controlled read migration or staged traffic. Keep a documented rollback path.
12. **Retain source exports.** Do not delete legacy collections or repositories until business and technical sign-off.

## 6. Security blockers before migration

- V2 checked-in rules allow unauthenticated creation of `listings`.
- V3 checked-in rules include broad public writes/reads and `|| true` conditions on sensitive paths.
- V3 messaging rules do not consistently prove conversation membership for nested messages.
- V3 service booking rules permit public create and update.
- V2/V3 client-side role fields and broad profile subcollection rules need a single server-managed role model.
- Master rules have a stronger default-deny pattern but still need fixes for bookings, notifications, audit logs, review validation and immutable ownership fields.
- Storage showroom media writes need showroom membership checks rather than any-signed-in-user access or hard-coded email exceptions.

These findings apply to the checked-in files only. Verify deployed rules before deciding whether production is exposed.

## 7. Required production evidence

- Firebase project ID and Firestore database ID.
- Export of deployed Firestore rules and Storage rules.
- Firestore collection/document export or approved metadata-only inventory.
- Deployed indexes and Functions/Cloud Run inventory.
- Firebase Auth provider settings and custom-claims strategy.
- Cloudinary upload preset settings and account ownership.
- Current production deployment commit and Hosting configuration.

## 8. Sign-off checklist

- [ ] Production project and database confirmed.
- [ ] Deployed rules compared with repository rules.
- [ ] Full collection inventory completed.
- [ ] PII and sensitive fields classified.
- [ ] Source-to-target mappings approved.
- [ ] Ownership and role mapping approved.
- [ ] Media reconciliation completed.
- [ ] Staging dry run passed.
- [ ] Security rules tests passed for visitor, buyer, seller, owner, manager, member, moderator and admin.
- [ ] Rollback plan tested.
- [ ] Business owner approves cutover.

## Audit boundary

This document is a planning map based on source code and checked-in rules. It is not a production database export, a complete schema guarantee or a live security assessment. Do not use it as a migration script without the production evidence and sign-offs above.
