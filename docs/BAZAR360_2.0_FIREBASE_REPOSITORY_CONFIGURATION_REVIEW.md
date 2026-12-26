# Bazar360 2.0 Repository-Only Firebase Configuration Review

**Repository:** `AmjidOfficial/BAZAR360`  
**Reviewed ref:** default branch at time of review  
**Review type:** Static review of checked-in configuration and rules  
**Live deployment status:** Not verified

## 1. Firebase identity and deployment wiring

| File | Checked-in value | Finding |
|---|---|---|
| `.firebaserc` | Default project: `bazar360-2026` | Local Firebase CLI default points to this project. |
| `firebase.json` | Firestore database: `ai-studio-bazar360online-90162156-c190-465e-a44d-d2853657a61e` | Rules and indexes are attached to an explicitly named database. Confirm this database exists in the target project. |
| `.github/workflows/firebase-deploy.yml` | `projectId: bazar360-2026` | GitHub Hosting deployment targets the same project ID as .firebaserc. |
| `firebase.json` Hosting | Publishes `dist`; all routes rewrite to `/index.html` | Static SPA hosting. No Hosting rewrite to Functions or Cloud Run is configured here. |
| `package.json` | Build runs Vite and bundles `server.ts` to `dist/server.cjs` | Bundling the Express server does not make Firebase Hosting execute it. |
| `functions/package.json` | Node 20; Functions build/deploy scripts | A Functions codebase exists, but the reviewed firebase.json does not show a Functions source/deployment configuration. Verify deployment workflow and deployed Functions separately. |

## 2. Critical configuration observations

### 2.1 Hosting and Express runtime are disconnected

The root build produces a browser app and a server bundle. Firebase Hosting serves the `dist` directory and rewrites requests to `index.html`. There is no Hosting rewrite targeting a Functions or Cloud Run service.

**Decision:** Treat the current Hosting setup as static SPA hosting. Do not rely on Express routes, server middleware or API endpoints being live through this Hosting config. Move trusted operations to deployed Firebase Functions or another verified server runtime.

### 2.2 Firestore database targeting must be made explicit

The checked-in `firebase.json` associates the rules and indexes with the named database. The deployment workflow specifies only the project ID. This may be valid with the Firebase CLI, but the intended database must be verified before any rules or indexes deployment.

**Decision:** Add a documented deployment command and CI validation that explicitly targets the intended project and database. Never deploy rules from a developer's implicit default project.

### 2.3 Storage rules have broad access

In `storage.rules`:

- A global match grants read/write to two hard-coded email identities across every Storage path.
- Showroom logos and banners can be written by any signed-in user.
- Vehicle images, videos, inspection reports and advertisement images can be written by any signed-in user.
- The documents path allows reads to any signed-in user, not just the owner or authorized staff.
- The showroom vehicle media path checks owner ID but does not model active showroom membership.

**Decision:** Replace global email exceptions with server-managed admin claims. Check showroom membership and ownership per path. Restrict private documents to the owner and narrowly authorized staff. Validate content type, size and path ownership.

### 2.4 Firestore rules still need hardening

The checked-in master `firestore.rules` is safer than the V2/V3 variants previously reviewed because it uses a default-deny catch-all and has participant checks for conversations. However, these issues remain:

- Dealer and listing list rules allow queries with no explicit limit.
- Dealer review creation checks only basic author/rating types. It does not bind the author to the authenticated UID or enforce a rating range.
- Service booking creation does not require authentication or bind the submitted user ID to the authenticated UID.
- Notification creation permits signed-in clients to create records without proving the recipient is the caller or a trusted backend.
- Audit log creation by signed-in clients means these records cannot be treated as trusted security evidence.
- Listing updates must protect ownership and assignment fields from client-side transfer or tampering.
- Admin status may come from token role strings or an admin document. Use one server-managed role authority and a documented claim lifecycle.

**Decision:** Build a single canonical ruleset and emulator tests before deployment. Keep public listing/showroom reads separate from private user, booking, messaging and admin data.

## 3. Index and query observations

The checked-in `firestore.indexes.json` contains composite indexes for:

- Listings by verification and creation time.
- Listings by dealer, status and creation time.
- Listings by dealer, status and price.
- Listings by dealer and creation time.
- Listings by creator and creation time.
- Legacy `vehicles` queries by owner, status, brand/price and city.
- Showrooms by verification and creation time, and owner UID and creation time.

This indicates a mixed legacy data vocabulary: `listings`, `vehicles`, `dealers` and `showrooms`. The index file does not prove that all these collections are actively used.

**Decision:** Inventory query call sites before removing indexes or migrating collections. Use query telemetry and production collection counts where available.

## 4. CI/CD observations

The checked-in workflow:

- Runs on pushes to `main`.
- Uses Node.js 22 and `npm install`.
- Builds with Vite and esbuild.
- Injects Firebase web config and Gemini key from GitHub Actions secrets.
- Deploys Firebase Hosting to project `bazar360-2026`.

The Functions package specifies Node 20 and has its own build/deploy scripts. The reviewed workflow does not run Functions build/tests or deploy Functions.

**Decision:** Split CI into explicit web and Functions jobs. Use `npm ci` with a committed lockfile, run type checks/tests/build, validate rules with Firebase Emulator Suite, and deploy Functions only through a reviewed workflow. Keep production deploy approval gated.

## 5. Immediate remediation backlog

| Priority | Task | Safe completion evidence |
|---|---|---|
| P0 | Confirm the named Firestore database is the intended production database | Firebase project/database inventory and owner confirmation |
| P0 | Replace Storage global email override and broad write/read permissions | Rules tests for visitor, buyer, seller, showroom owner, manager, member and admin |
| P0 | Fix unauthenticated service booking creation and protect booking reads/updates | Emulator tests proving owner/assignee-only access |
| P0 | Protect notification recipients and make audit logs backend-only | Rules tests and trusted server write path |
| P1 | Enforce maximum query limits and ownership-safe listing updates | Rules tests and query audit |
| P1 | Unify admin role source with server-managed claims | Admin claim issuance/revocation tests |
| P1 | Wire Functions deployment and server runtime deliberately | CI deployment evidence and live health checks |
| P1 | Add emulator rules tests to CI | Reproducible green CI run |
| P2 | Reconcile legacy `vehicles` vs `listings` and `dealers` vs `showrooms` | Query call-site inventory and migration mapping |
| P2 | Review cache headers for fingerprinted vs non-fingerprinted assets | Build output and browser cache validation |

## 6. What can and cannot be concluded

### Confirmed from repository files

- The checked-in default Firebase project is `bazar360-2026`.
- GitHub Hosting workflow targets `bazar360-2026`.
- Hosting serves the Vite build as a static SPA.
- The checked-in Firestore config names a specific database ID.
- Storage rules include global email-based access and broad signed-in-user write/read paths.
- The root build bundles an Express server, but Firebase Hosting config does not route traffic to it.
- The Functions package has a separate Node 20 runtime and deploy script.

### Not confirmed by repository files

- Whether the checked-in rules are the currently deployed rules.
- Whether the named Firestore database is the database used by the live website.
- Whether Cloud Functions are deployed independently through another workflow or manually.
- Whether Cloudinary presets, Firebase Auth providers, App Check enforcement, IAM or service accounts are correctly configured.
- Whether any listed weakness has been exploited.

## 7. Safe next implementation sequence

1. Keep production untouched.
2. Add Firebase Emulator Suite tests for the existing rules to capture current behavior.
3. Draft hardened Firestore and Storage rules in a separate change.
4. Test the new rules against all user roles and expected query shapes.
5. Add a CI job that runs rules tests without production credentials.
6. Validate the intended project and database in a non-production environment.
7. Deploy only after explicit review, backup and rollback preparation.

**No Firebase rules, indexes, project settings, Hosting configuration or production data were changed during this review.**
