# Bazar360 2.0 — Phase 0 Technical Audit (Preliminary)

**Audit date:** 2026-11-28  
**Canonical repository under review:** \`AmjidOfficial/BAZAR360\`  
**Audit branch:** \`docs/bazar360-2.0-architecture\`  
**Status:** Preliminary source audit. Not a live penetration test or production configuration verification.

## 1. Executive summary

The hybrid rebuild remains the right strategy. The repositories contain valuable marketplace, automotive, showroom, CRM, messaging, media and localization work. They also contain major differences in framework, data layer and security posture.

The most important finding is that the V3 repository's checked-in Firestore rules contain multiple broad public write grants. The V2 rules also allow unauthenticated listing creation. The master repository has stronger controls in some areas, but still has risky write paths and Storage ownership gaps that need a focused rules review.

The master deployment workflow builds an Express server bundle but deploys Firebase Hosting static assets. The Hosting configuration serves \`dist\` and rewrites requests to \`index.html\`; it does not start the Express server. Therefore, Express middleware and endpoints must not be assumed to protect the deployed site.

**No application code, production data, Firebase rules, Cloudinary settings, hosting configuration or repositories were changed by this audit.**

## 2. Repository inventory

GitHub metadata and recursive file trees were inspected for these repositories:

| Repository | Visibility | Default branch | Tracked files in recursive tree | Initial role |
|---|---|---:|---:|---|
| \`BAZAR360\` | Public | main | 408 | Current master candidate |
| \`BAZAR360.V2.0\` | Private | main | 236 | AI Studio/V2 feature candidate |
| \`Bazar360.online-V3\` | Public | main | 214 | V3 feature candidate |
| \`automotive-marketplace-platform\` | Private | main | 45 | Next.js automotive UI prototype |

The main repository has a large number of TypeScript/TSX files plus many patch scripts and generated/legacy assets. The V2 repository has an \`app/\` directory alongside \`src/\`, so it needs a route and ownership map before any merge. The automotive Next.js repository is a smaller, separate implementation.

The file counts are Git tree blob counts, not counts of active source modules. They do not prove which files are used at runtime.

## 3. Stack comparison

### Master BAZAR360
- React 19, TypeScript, Vite 6, Tailwind CSS 4.
- Firebase Authentication and Firestore.
- Firebase App Check initialization in the client.
- Cloudinary media integration.
- Express server source and a server bundle build step.
- Firebase Hosting deployment workflow.

### BAZAR360.V2.0
- React 19, TypeScript, Vite 6, Tailwind CSS 4.
- Firebase client/Admin dependencies and Firebase Functions source.
- Express server source.
- Contains \`app/api\`, \`app/actions\`, \`app/showroom\` and \`app/dealers\` alongside the Vite app.
- The V2 Firestore rules differ from the master and V3 rules.

### Bazar360.online-V3
- Similar React/Vite/Express/Firebase/Cloudinary stack to master.
- Different \`App.tsx\`, \`firebase.ts\`, \`dbService.ts\`, rules, indexes and dependency declarations.
- Its README claims stronger security than the checked-in rules support. Treat source rules as the evidence, not the README claims.

### automotive-marketplace-platform
- Next.js 16, React 19, Tailwind CSS 4.
- Separate App Router routes for browse, post, vehicle details and showrooms.
- Its README describes a v0-linked starter project.
- Initial file tree contains a local data module and sample vehicle images. No production database/auth integration was confirmed in the files inspected.

## 4. Findings and risk register

Severity reflects the potential impact if the checked-in rules/code are deployed as written. It is not a statement that a live exploit has been reproduced.

### P0 — Release blocker: V3 Firestore rules grant public writes

File: \`Bazar360.online-V3/firestore.rules\`

The checked-in rules include public read/write access for collections such as:
- \`visitors\`, \`visitor_logs\`, \`search_logs\`, \`activity_logs\`
- \`recentViews\`, \`favorites\`, \`lead_actions\`
- \`showrooms\`, \`showroomStaff\`, \`vehicles\`, \`vehicleImages\`, \`vehicleVideos\`
- \`chats\`, \`supportTickets\`, \`payments\`, \`subscriptions\`, \`advertisements\`
- \`analytics\`, \`showroom_analytics\`, \`seo\`

Other broad grants include:
- \`service_bookings\`: public create and update.
- \`system\` and \`settings\`: write condition includes \`|| true\`.
- \`ratings\`: write condition includes \`|| true\`.
- \`admin_actions\`: any signed-in user can read and write.
- \`conversations/{id}/messages\`: any signed-in user can read/create messages without proving parent conversation membership.

These are serious access-control weaknesses in the checked-in V3 rules. Do not deploy these rules to production. If these rules are currently deployed to any production Firebase project, treat that as an urgent incident: preserve logs, inspect affected data, restrict access using a reviewed ruleset and rotate any exposed credentials as needed.

### P0 — Release blocker: V2 permits unauthenticated listing creation

File: \`BAZAR360.V2.0/firestore.rules\`

The V2 \`listings/{listingId}\` create rule checks listing shape and ID but does not require \`isSignedIn()\` or verify seller/showroom ownership. An unauthenticated client could therefore attempt to create vehicle listing documents if these rules were deployed.

The same file also allows public \`suggestions\` writes and uses an email allowlist for admin status. This needs replacement with server-managed custom claims or a protected admin-membership record, plus explicit audit tests.

### P1 — High: Master Firestore rules need hardening

File: \`BAZAR360/firestore.rules\`

Positive controls:
- A default-deny catch-all exists.
- User profile reads are restricted to the owner/admin.
- Conversations and nested messages have participant checks in the main rules.
- Listing and dealer updates include ownership checks and allowed-field lists.

Risks requiring repair and emulator tests:
- \`service_bookings\` permits create without requiring authentication or tying \`userId\` to the authenticated UID, while the document contains names, phone numbers and booking details.
- \`notifications\` permits any signed-in user to create a notification document without verifying the recipient identity or allowed fields.
- \`auditLogs\` permits any signed-in user to create arbitrary audit records, so it is not a trusted audit trail.
- \`dealers\` and \`listings\` list rules allow a missing query limit; they do not enforce a maximum in that case.
- \`dealers\` review creation checks only basic author/rating types, not reviewer identity, rating range or duplicate review constraints.
- Listing updates permit a broad field set including ownership-related fields such as \`dealerId\` and \`assignedSalesRepId\`; immutability and transfer rules need to be explicit.
- Several rules use role strings from token claims or a separate admin document. The final role source and claim lifecycle need a single documented policy.

### P1 — High: Firebase Storage rules do not enforce showroom ownership consistently

File: \`BAZAR360/storage.rules\`

The checked-in rules include a global override for two hard-coded email identities that grants read/write across all Storage paths. Showroom logo/banner and vehicle media paths allow writes from any signed-in user rather than checking the showroom owner or an active showroom membership. This conflicts with the approved tenant-isolation model.

Replace email-based global access with server-managed claims and narrow path-level rules. Validate content type and size on every upload path. Test owner, manager, member, unrelated signed-in user and visitor cases.

### P1 — High: Express APIs are not part of the configured Firebase Hosting runtime

Files: \`package.json\`, \`firebase.json\`, \`.github/workflows/firebase-deploy.yml\`, \`server.ts\`

Evidence:
- \`npm run build\` runs Vite and bundles \`server.ts\` to \`dist/server.cjs\`.
- The Firebase Hosting config publishes \`dist\` and rewrites all paths to \`/index.html\`.
- The GitHub workflow runs \`npm run build\` and deploys through the Firebase Hosting action.
- No Hosting rewrite to a Cloud Function or Cloud Run service is present in the inspected config.
- The server bundle is generated but the Hosting deployment does not start it.

This means server endpoints and Express middleware cannot be relied on in the Firebase Hosting deployment unless a separate server deployment exists and is verified. The current Vercel workflow is manual and marked as not configured until secrets are added.

Action: move trusted endpoints to deployed Firebase Functions/Cloud Run or adopt a hosting platform that runs the Next.js/server runtime. Verify actual deployed endpoints and revision before release.

### P1 — High: Cloudinary upload path needs abuse controls

File: \`src/lib/cloudinaryService.ts\`

The client code contains the Cloudinary cloud name, API key and upload preset and performs direct unsigned uploads. A Cloudinary API key is not a private secret, but an unsigned preset can be abused if it is publicly enabled without strict restrictions.

Action:
- Review the live preset configuration in Cloudinary.
- Restrict allowed formats, size, resource types, folders and transformations.
- Add upload rate limits and server-side authorization/signing for user-specific folders.
- Keep the API secret server-side only.
- Confirm deletion requests are authenticated and the target public ID belongs to the requesting user/showroom.

No Cloudinary account settings were accessed during this audit.

### P2 — Medium: Build and dependency quality are not yet proven

Files: \`package.json\`, \`functions/package.json\`, GitHub workflows.

- Root \`npm run lint\` is a TypeScript no-emit check, not a full lint suite.
- Root build bundles a server file even when deployment is static Hosting.
- Root and Functions packages use different Node engine expectations (workflow uses Node 22; Functions package specifies Node 20).
- Dependencies include overlapping animation libraries and a wide set of UI/data packages. Do not remove them until import and runtime usage is measured.
- No successful clean install, type check, production build, unit test, rules test or browser E2E run was performed in this audit session.

### P2 — Medium: Source and documentation drift

- Master README/AGENTS describe React/Vite/Firebase, but some docs and workflows refer to other hosting or server modes.
- V3 README describes zero-trust controls that conflict with broad grants in its Firestore rules.
- V2 has both \`app/\` and \`src/\` route/component structures.
- The automotive Next.js project is a separate prototype and must not be treated as production-ready without backend, auth, security and real-data integration.

## 5. Valuable features to preserve

The master and V3 source trees indicate these feature areas should be inventoried and tested before any replacement:
- Vehicle listings, detailed specifications, search and filters.
- Dealer/showroom profiles and public storefront pages.
- Showroom members, roles and permissions.
- User profiles, authentication and English/Urdu localization.
- Leads, bargains, contact flows and notifications.
- Conversations and messaging.
- Reviews, favorites and recent views.
- Admin dashboards and listing moderation.
- Auto services and service bookings.
- Cloudinary media, watermarking, image optimization and QR/business-card tools.
- PWA manifest/service worker and responsive navigation.
- SEO metadata and sitemap generation.

Feature presence in the tree is not proof that every flow works. Each item needs a route, data-path and acceptance-test record.

## 6. Architecture comparison and recommendation

The separate Next.js automotive project is a useful UI/route reference, but its current inspected data layer appears to be local/sample data. It is not a replacement for the master marketplace's domain logic.

Keep Firebase as the initial canonical backend for Bazar360 2.0 until a full comparison of Firebase collections/rules and Supabase migrations/RLS from the Lovable Automotive Hub is complete. Do not mix Firestore and Supabase as two live sources of truth.

Recommended sequence:
1. Preserve all repository heads and source history.
2. Repair and test the canonical security model before moving user traffic.
3. Build the new Next.js public marketplace against a staging Firebase project.
4. Build the Expo app against the same typed backend operations.
5. Migrate data with dry runs, count reconciliation and rollback.
6. Keep the current production app online until the replacement passes release gates.

## 7. What remains unverified

- Whether the V2 or V3 Firestore rules are deployed to any live Firebase project.
- Whether the master checked-in rules exactly match the deployed rules.
- Actual live Firebase project/database, Hosting site, Functions deployments, App Check enforcement and Auth provider settings.
- Live Cloudinary unsigned preset restrictions and API secret exposure.
- Current production data shape, document counts, PII exposure and audit log integrity.
- Complete feature-level comparison of all repositories and all Lovable projects.
- Clean local install, build, tests and browser/device behavior.
- Production domain response and deployed commit correspondence.

## 8. Phase 0 next actions

1. Confirm which Firebase project and Firestore database currently serve production.
2. Export current deployed Firestore and Storage rules without changing them.
3. Compare deployed rules to each repository's checked-in rules.
4. Run Emulator Suite tests for unauthenticated, buyer, seller, showroom owner, manager, member, moderator and admin.
5. Inventory every Firestore read/write path and match it to a rule.
6. Inventory Storage paths and Cloudinary upload/delete call sites.
7. Compare master and V3 source trees and commit histories, then compare unique V2 and Next.js features.
8. Run a clean install/build/test in a local checkout or CI runner with secrets removed from logs.
9. Produce the final keep/refactor/replace/retire matrix and migration data map.

## 9. Audit decision

**Do not begin production data migration or deploy new rules from V2/V3.** The V3 rules have multiple broad public grants, and V2 listing creation is not protected by authentication. First establish which rules are live, then test and repair the canonical ruleset in a staging project.

This is a preliminary code audit. It is not a live security assessment, and no claim is made that an issue has been exploited or that a live production system is currently exposed.
