# Bazar360 Cloudflare Workers migration

## Architecture

- React 19 + Vite builds the browser app into `dist/`.
- Cloudflare Workers Static Assets serves the SPA and its assets.
- The Worker uses a lightweight native router for `/api/*`, `/robots.txt`, `/sitemap.xml`, and dealer/vehicle share URLs. It reuses the existing API handlers without loading Express in production. Local development still uses Express. Dealer and vehicle pages receive server-rendered social metadata from Firestore.
- Firebase Authentication and Firestore remain the identity and data systems.
- `worker/firebase-admin-compat.ts` replaces the Node-only Firebase Admin SDK calls used by the Express API with Firebase Auth and Firestore REST requests.
- Gemini and Cloudinary remain external services. Their private credentials are Worker secrets.
- Metadata-only GenAI request spans are exported through the Cloudflare OTLP binding. Prompt and response content is not recorded.

## GitHub Actions

The repository workflow validates pull requests with TypeScript, Vite, and a Wrangler dry run. It does not deploy production. The existing Firebase Hosting workflow remains manual-only as a static frontend fallback.

Keep the existing Firebase client build secrets in **GitHub → Settings → Secrets and variables → Actions**: `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`, `FIREBASE_MESSAGING_SENDER_ID`, `FIREBASE_APP_ID`, and `RECAPTCHA_SITE_KEY`.

No Cloudflare API token is needed in GitHub when using Cloudflare Workers Builds.

## Required Cloudflare Worker secrets

Set these on the `bazar360` Worker in **Settings → Variables and Secrets** or with Wrangler:

```bash
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put FIREBASE_SERVICE_ACCOUNT_JSON
npx wrangler secret put CLOUDINARY_API_SECRET
```

For `FIREBASE_SERVICE_ACCOUNT_JSON`, paste the full JSON key for a dedicated Firebase service account. Grant it the minimum IAM permissions needed for Firestore data access (for example, `roles/datastore.user`) and Firebase Authentication user updates (the `firebaseauth.users.update` permission, typically through `roles/firebaseauth.admin`). App Check tokens are verified locally against Firebase's rotating public keys, so no App Check Admin permission is needed. Do not commit the JSON key to GitHub.

The public Firebase Web API key is configured as `FIREBASE_API_KEY` in `wrangler.jsonc`. This is a client identifier, not a private service-account credential. The current App Check allowlist is `FIREBASE_APP_ID`; when adding native apps, set `FIREBASE_APP_IDS` to a comma-separated list of approved Firebase app IDs.

## Local development

For the Node + Vite development server, copy `.env.example` to `.env` and add the Firebase service-account JSON, Gemini key, and reCAPTCHA site key. Then run:

```bash
npm install
npm run dev
```

This runs the Express API and Vite middleware on port 3000.

To run the actual Worker locally, copy `.dev.vars.example` to `.dev.vars`, fill in the Worker secrets, and run:

```bash
npm run build
npm run preview
```

Never commit `.env` or `.dev.vars`.

## Tracing setup

In the Cloudflare dashboard, open the `bazar360` Worker and enable Agent Tracing under Observability settings. The Wrangler config adds the `OTLP` binding. The Worker exports request-level GenAI spans for the marketing, dealer chat, and translation endpoints. These spans contain route, status, model, agent, and conversation metadata only. They do not include user prompts, responses, tokens, or authorization headers.

## Cloudflare Workers Builds deployment

Use Cloudflare as the single production deploy system:

1. Open **Workers & Pages → bazar360 → Settings → Builds**.
2. Connect `AmjidOfficial/BAZAR360` if it is not already connected.
3. Set the production branch to `main`.
4. Set the root directory to `/`.
5. Set the build command to `npm run build`.
6. Set the deploy command to `npm run deploy`. This pins Wrangler to the version required for OTLP tracing.
7. Leave the output directory unset. Wrangler reads `dist/` from `wrangler.jsonc`.
8. Add the Worker secrets listed above in **Settings → Variables and Secrets**.
9. Add the build-time variable `VITE_RECAPTCHA_SITE_KEY` under the Workers Builds environment variables. This is required to initialize Firebase App Check in the browser. Make sure the reCAPTCHA key allows both the temporary `workers.dev` test hostname and `bazar360.online`. Without the site key, production API calls fail closed. If you change Cloudinary's public configuration, also set `VITE_CLOUDINARY_CLOUD_NAME`, `VITE_CLOUDINARY_UPLOAD_PRESET`, and `VITE_CLOUDINARY_API_KEY` as build variables.

Do not also enable a second automatic deployment workflow. GitHub Actions validates pull requests; Cloudflare Workers Builds deploys the main branch. The Firebase Hosting workflow is manual-only for a static frontend fallback. It does not restore the Worker API, so do not treat it as a full application rollback.

Before switching `bazar360.online` to the Worker:

1. Add the required Worker secrets.
2. Confirm `VITE_RECAPTCHA_SITE_KEY` is set in the Cloudflare Workers Builds production environment.
3. Deploy and test the `workers.dev` hostname first.
4. Test login, registration, Firestore reads/writes, AI endpoints, Cloudinary upload/delete, feed actions, sitemap output, and dealer/vehicle social-preview metadata.
5. Add `bazar360.online` as a Worker Custom Domain only after those tests pass.

Do not remove the existing Firebase Hosting deployment until the Worker passes the production acceptance checks and the domain has been moved successfully.

## Security notes

- Never expose `GEMINI_API_KEY`, `CLOUDINARY_API_SECRET`, or the Firebase service-account JSON to the browser.
- The Worker records trace metadata only. It does not export prompts, user messages, request bodies, tool payloads, or model responses.
- Keep Firebase Firestore Security Rules enabled. The service account bypasses those rules, so Worker authorization checks must remain strict.
- The Firebase REST adapter is intentionally limited to the Firestore/Auth methods currently used in `server.ts`. Add tests before extending it.
