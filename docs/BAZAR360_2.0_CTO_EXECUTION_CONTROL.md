# Bazar360 2.0 - CTO Execution Control

**Repository:** `AmjidOfficial/BAZAR360`  
**Working branch:** `docs/bazar360-2.0-architecture`  
**Status:** Execution baseline, not a production release approval.

## Product outcome

Deliver a Pakistan-first, multi-category marketplace with automotive as the flagship category. The product must work well on mobile and desktop, support English and Urdu (including RTL), and provide an installable PWA plus a planned native mobile experience.

## Operating rules

1. Keep the current production experience available while the rebuild is developed and validated.
2. Treat Firestore as the current canonical data store until a documented migration decision is approved. Do not run two competing sources of truth.
3. Never deploy rules, indexes, functions, hosting changes, or data migrations to production without a reviewed diff, backup or export, staging test, explicit approval, and rollback plan.
4. Do not delete existing assets, code, repositories, or data as part of cleanup until usage and ownership are verified.
5. A passing CI workflow is not proof that all security properties pass. Known-vulnerability tests must be clearly reported and converted into passing tests after fixes.
6. Keep credentials and secrets out of source control. Use server-side secret storage for privileged operations.
7. Build features around complete user journeys, not just screens or components.

## Delivery gates

| Gate | Scope | Exit criteria |
|---|---|---|
| G0 - Baseline | Repo, build, runtime, Firebase project/database, hosting and functions inventory | Reproducible build; verified deployment target; backup and rollback plan |
| G1 - Security | Firestore and Storage rules, trusted roles, showroom membership, uploads, callable functions | Emulator tests pass for allowed and denied paths; no client-controlled privilege escalation |
| G2 - Data contracts | Collection/path inventory, schemas, indexes, ownership model, migration map | Every app read/write maps to a documented contract and authorization rule |
| G3 - Core marketplace | Browse, search, category, listing detail, seller profile, post/edit ad, enquiry, favourites | Tested buyer and seller journeys on mobile and desktop |
| G4 - Showrooms | Owner, manager and member roles; inventory, leads, profile, QR and public page | Cross-showroom isolation proven by tests |
| G5 - UX and accessibility | Responsive design, simple onboarding/posting, English/Urdu RTL, accessibility and performance | Usability and performance checks meet agreed targets |
| G6 - PWA and mobile | Installability, offline behavior, push strategy, Android/iOS app | Release builds and device test matrix pass |
| G7 - Launch | SEO, analytics, monitoring, support, backups, incident and rollback runbooks | Launch checklist signed off; staged rollout and rollback verified |

## Initial verified findings

- The repository uses React, TypeScript, Vite, Firebase Authentication, Firestore and Firebase Storage, with Cloud Functions code and Cloudinary integration.
- The current Hosting configuration serves a static SPA. The checked-in Hosting rewrite sends routes to `/index.html`; it does not route requests to the Express server bundle.
- The client initializes Firestore with a named database ID from `firebase-applet-config.json`, while the emulator test harness uses the default database. These are separate environments and must not be confused.
- The Firestore rules currently allow any signed-in user to create `auditLogs` records. These records cannot be treated as trusted audit evidence.
- The Storage rules include a global privileged-email override and allow any signed-in user to write showroom logos/banners, vehicle media, inspection reports and advertisement images. This is broader than a showroom membership model.
- The Storage document read rule allows any signed-in user to read files under other users' document folders. This must be reviewed before production use.
- Listing updates currently permit changes to ownership-related fields such as `dealerId` and `assignedSalesRepId` within the allowed update field list. Authorization must bind old and new ownership and membership.
- The checked-in schema map describes `vehicles` and `showrooms`, while the active rules and observed application code use `listings` and `dealers`. The canonical data model needs to be derived from all app call sites and live data, not assumed from this schema map alone.
- The latest Firebase Security Rules Tests workflow run #7 completed successfully. The suite includes expected-failure tests documenting current gaps. Green workflow status means the harness completed, not that all known vulnerabilities are fixed.

## Immediate engineering sequence

1. Inventory every Firestore collection/document path and Storage object path used by the application, including reads, writes, listeners, callable functions and background triggers.
2. Map each path to its real document fields, owner, showroom membership and intended public/private access.
3. Add positive and negative emulator tests for each path before writing replacement rules.
4. Draft hardened Firestore and Storage rules under `security/drafts/`; do not replace active root rules yet.
5. Convert known-gap expected-failure tests into ordinary passing tests as each issue is fixed.
6. Add a reproducible build/typecheck/lint/test workflow and verify the hosting/server deployment architecture.
7. Only then begin the incremental feature rebuild, preserving working domain logic and data.

## Decisions still requiring evidence

- Confirm the intended production Firebase project and named Firestore database. Do not infer this from the emulator config.
- Confirm whether Express is intentionally deployed somewhere outside Firebase Hosting. The checked-in Hosting config does not serve it.
- Confirm current production Storage bucket and Cloudinary upload mode/preset restrictions.
- Confirm the actual role source of truth and showroom team membership document structure.
- Confirm the canonical collection names and field contracts from app call sites and production exports.

## Release rule

No production deployment is authorized by this document. Production changes require a separate review and explicit approval.
