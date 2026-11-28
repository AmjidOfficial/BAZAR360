# Bazar360 2.0 Security Rules Test Plan and Remediation Specification

**Branch:** `docs/bazar360-2.0-architecture`  
**Scope:** Firestore and Firebase Storage rules in the master repository  
**Status:** Test specification only. No rules have been changed or deployed.

## 1. Confirmed repository configuration

The repository contains matching project/database identifiers in:

- `.firebaserc`: project `bazar360-2026`
- `firebase-applet-config.json`: project `bazar360-2026`, database `ai-studio-bazar360online-90162156-c190-465e-a44d-d2853657a61e`
- `firebase.json`: Firestore rules and indexes are configured for database `ai-studio-bazar360online-90162156-c190-465e-a44d-d2853657a61e`
- `.github/workflows/firebase-deploy.yml`: Hosting deploy targets `bazar360-2026`

This confirms that the repository's own project and database configuration is internally aligned. It does **not** prove that these are the live production deployment settings or that the checked-in rules are deployed.

## 2. Test tooling status

The root package currently has no dedicated test script and no `@firebase/rules-unit-testing` dependency. The current `npm run lint` is TypeScript no-emit checking, not linting or security testing.

Recommended test stack:

- `@firebase/rules-unit-testing` for authenticated/unauthenticated Firestore and Storage rule tests.
- Firebase Emulator Suite for isolated local execution.
- Vitest for test runner and assertions.
- CI must run emulator tests against the exact rules files proposed for deployment.

Do not add a new test dependency or regenerate the lockfile by hand. Install the chosen versions in a clean checkout and commit the generated, reviewed lockfile with the test implementation.

## 3. Required identity fixtures

| Fixture | Auth state | Claims / data |
|---|---|---|
| Visitor | Unauthenticated | No UID |
| Buyer A | Authenticated | UID buyer-a |
| Buyer B | Authenticated | UID buyer-b |
| Private seller | Authenticated | UID seller-a |
| Showroom owner | Authenticated | UID owner-a; owns showroom-a |
| Showroom manager | Authenticated | UID manager-a; active manager membership in showroom-a |
| Showroom member | Authenticated | UID member-a; limited active membership in showroom-a |
| Other showroom owner | Authenticated | UID owner-b; owns showroom-b only |
| Moderator | Authenticated | Server-issued moderator claim |
| Admin | Authenticated | Server-issued admin claim |
| Suspended user | Authenticated | UID suspended-a; suspended account state |

The test harness must seed membership and admin records using privileged test setup, not client writes.

## 4. Firestore test matrix

Every row must include both allowed and denied assertions. Test document reads, collection queries, creates, updates and deletes where applicable.

| Collection/path | Visitor | Buyer / owner | Showroom team | Other tenant | Moderator/admin |
|---|---|---|---|---|---|
| `listings/{id}` public approved listing | Read only | Read; create own listing if supported | Create/update only within active membership and allowed fields | Cannot update/delete another tenant's listing | Moderation fields only via trusted admin path |
| `dealers/{id}` public showroom | Read only | Read; cannot edit | Owner manages profile; manager/member only permitted fields | Cannot edit another showroom | Admin moderation |
| `users/{uid}` | No private read | Own profile only | No access unless explicit business need | Cannot read another user's private profile | Restricted admin access |
| `profiles/{uid}` | Deny | Own only | Deny by default | Deny | Explicit admin access |
| `leads/{id}` | Guest creation only if supported by abuse controls | Buyer sees own lead | Assigned showroom roles see only their tenant leads | Deny | Authorized support/admin |
| `bargains/{id}` | Deny | Buyer and seller participants only | Only assigned showroom participants | Deny | Authorized dispute handling |
| `conversations/{id}` | Deny | Participants only | Participants only | Deny | Support access only with audited workflow |
| `conversations/{id}/messages/{id}` | Deny | Participants only; sender UID must match | Participants only | Deny | Audited support access |
| `notifications/{id}` | Deny | Recipient read/update/delete only | No cross-user access | Deny | Trusted backend creates |
| `service_bookings/{id}` | No direct write unless explicitly designed guest endpoint | Authenticated customer can create own booking | Assigned provider can process allowed workflow fields | Cannot read/update | Admin support |
| `auditLogs/{id}` | Deny | Deny | Deny | Deny | Backend writes; authorized audit read |
| `systemLogs/{id}` | Deny | Deny | Deny | Deny | Backend/admin only |
| `searchHistory/{id}` | Deny | Own records only | Own records only | Deny | Admin only where necessary |
| `suggestions/{id}` | Validated create only if anonymous feedback remains supported | Validated create | Validated create | No read | Admin review |
| `posts/{id}` and comments | Public read only if published | Author-bound create/update | Author-bound create/update | Cannot edit another author's content | Moderation |

### Mandatory negative tests

1. A user cannot set their own role to admin or moderator.
2. A user cannot create a listing with another user's UID as seller.
3. A user cannot change listing owner, showroom ID, assigned sales rep, verified state or moderation status through a normal update.
4. A showroom manager/member cannot access another showroom's private inventory or leads.
5. A buyer cannot read another buyer's lead, booking, notification or saved search.
6. A non-participant cannot read a conversation or nested message.
7. A message sender cannot spoof another participant's UID.
8. A client cannot create arbitrary audit/system log records.
9. A client cannot create a notification for another user.
10. A client cannot update booking status, assigned provider or internal notes outside its permitted workflow.
11. A query without the required tenant filter or maximum limit must not expose tenant data.
12. Suspended users cannot create listings, leads, messages or uploads.

## 5. Storage test matrix

| Path | Public read | Owner | Active showroom member | Unrelated signed-in user |
|---|---|---|---|---|
| `profile-photos/{uid}/...` | Yes, if intended | Write own image only | No | No |
| `showroom-logos/{showroomId}/...` | Yes | Owner write | Only role with media permission | No |
| `showroom-banners/{showroomId}/...` | Yes | Owner write | Only role with media permission | No |
| `vehicle-images/{listingId}/...` | Yes for published media | Listing owner write | Active assigned showroom member with permission | No |
| `vehicle-videos/{listingId}/...` | Yes for published media | Listing owner write | Active assigned showroom member with permission | No |
| `documents/{uid}/...` | No | Own read/write | Explicit verified staff only if required | No |
| `inspection-reports/{listingId}/...` | No by default | Listing owner if permitted | Assigned service staff | No |
| `advertisements/{adId}/...` | Yes for published media | Admin/ad manager only | No | No |
| `blog-images/{blogId}/...` | Yes for published media | Editor/admin only | No | No |
| `temporary/{uid}/...` | No | Own read/write | No | No |

For every upload path, test:

- Wrong MIME type is denied.
- File over the configured size limit is denied.
- Missing content type is denied.
- User cannot write to another user's UID or another showroom/listing ID.
- Delete permission follows the same ownership policy as upload.
- Private documents and reports are not publicly readable.
- No hard-coded email address grants global Storage access.

Storage rules alone cannot inspect file contents deeply. Use server-side scanning/validation for high-risk document workflows where required.

## 6. Remediation specification before writing replacement rules

### Identity and roles

- Use one canonical server-managed role source, preferably custom claims issued by trusted Admin SDK code.
- Define role values in lowercase stable identifiers, such as `admin`, `moderator`, `showroom_owner`, `showroom_manager`, `showroom_member`, `seller`, `buyer`.
- Never allow users to write their own role, status, verification state, permissions or ownership fields.
- Document claim revocation and token refresh behavior.
- Avoid email string checks as authorization.

### Listings

- Separate public listing fields from internal moderation fields.
- Require authenticated ownership on seller-created listings.
- For showroom listings, verify active membership in the referenced showroom and a role permission.
- Make owner UID and showroom ID immutable after creation except through a trusted transfer workflow.
- Keep verification, approval, moderation, ranking and analytics fields server-managed.
- Require bounded queries and matching query constraints for list access.

### Leads and bookings

- Decide whether guest submissions are required. If yes, expose them through a rate-limited trusted endpoint rather than broad direct client writes.
- Bind authenticated submissions to `request.auth.uid`.
- Do not expose customer phone/email to unrelated showroom users.
- Model assignment explicitly and validate allowed status transitions.
- Keep internal notes and staff-only fields private.

### Notifications and audit logs

- Notifications must be created by trusted backend code, or strictly constrain client creation to the authenticated recipient and a safe field allowlist.
- Audit logs must be backend-write-only. Client-created audit events are untrusted telemetry, not security evidence.
- Keep logs immutable and prevent client update/delete.

### Storage

- Remove the global hard-coded email override.
- Resolve showroom/listing ownership from trusted Firestore records and active memberships.
- Use exact path patterns and narrow per-path rules.
- Apply content type and size restrictions consistently.
- Keep private verification documents private.

## 7. CI acceptance gate

Before any rules deployment, CI must:

1. Install from the committed lockfile with `npm ci`.
2. Start Firestore and Storage emulators with the candidate rules.
3. Run all positive and negative authorization tests.
4. Fail if any test is skipped or emulator fails to start.
5. Run TypeScript checks and application build separately.
6. Publish test output as a CI artifact.
7. Deploy only from a reviewed protected branch with explicit environment approval.

## 8. Release gates

- [ ] Candidate Firestore rules reviewed.
- [ ] Candidate Storage rules reviewed.
- [ ] All role fixtures and tenant fixtures seeded.
- [ ] Firestore allow/deny matrix passes.
- [ ] Storage allow/deny matrix passes.
- [ ] No role escalation path found in tests.
- [ ] No cross-showroom data access found in tests.
- [ ] Production rules exported and compared immediately before release.
- [ ] Backup/export and rollback plan approved.
- [ ] Deployment project and database explicitly confirmed.
- [ ] Post-deploy smoke tests passed.

## 9. Current blocker and safety boundary

The repository contains enough information to write a candidate ruleset, but it does not define every production document shape, showroom membership path, role claim lifecycle or guest booking flow. Writing final replacement rules without those facts could lock out legitimate users or leave a hidden path open.

This document therefore defines the tests and policy required before the implementation. It does not claim tests have run. No dependency, lockfile, application source, Firebase rule, index, project setting or production data was changed.
