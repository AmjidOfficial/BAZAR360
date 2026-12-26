# Bazar360 Cloudflare Workers migration

## Architecture

- React 19 + Vite builds the browser app into `dist/`.
- Cloudflare Workers Static Assets serves the SPA and its assets.
- The Worker routes `/api/*`, `/robots.txt`, and `/sitemap.xml` to the existing Express API using Cloudflare's Node HTTP bridge.
- Firebase Authentication and Firestore remain the identity and data systems.
- `worker/firebase-admin-compat.ts` replaces the Node-only Firebase Admin SDK calls used by the Express API with Firebase Auth and Firestore REST requests.
- Gemini and Cloudinary remain external services. Their private credentials are Worker secrets.
- Metadata-only GenAI request spans are exported through the Cloudflare OTLP binding. Prompt and response content is not recorded.

## Required GitHub Actions secrets

Add these to **GitHub → Settings → Secrets and variables → Actions**:

- `CLOUDFLARE_API_TOKEN`: token with permission to edit Workers scripts for the target account.
- `CLOUDFLARE_ACCOUNT_ID`: Cloudflare account ID.
- Existing Firebase client build secrets: `FIREBASE_API_KEY`, `FIREBASE_AUTH_DOMAIN`, `FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`, `FIREBASE_MESSAGING_SENDER_ID`, `FIREBASE_APP_ID`, and `RECAPTCHA_SITE_KEY`.

## Required Cloudflare Worker secrets

Set these on the `bazar360` Worker in **Settings → Variables and Secrets** or with Wrangler:

```bash
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put FIREBASE_SERVICE_ACCOUNT_JSON
npx wrangler secret put CLOUDINARY_API_SECRET
```

For `FIREBASE_SERVICE_ACCOUNT_JSON`, paste the full JSON key for a dedicated Firebase service account. Grant only the permissions needed for Firestore data access, Firebase Authentication user updates, and App Check token verification. Do not commit the JSON key to GitHub.

The public Firebase Web API key is configured as `FIREBASE_API_KEY` in `wrangler.jsonc`. This is a client identifier, not a private service-account credential.

## Local development

```bash
npm install
npm run dev
```

This runs the Express API and Vite middleware on port 3000.

To run the Worker locally:

```bash
npm run build
npx wrangler@4.172.0 dev
```

Copy `.dev.vars.example` to `.dev.vars`, fill in the local secret values, and never commit the real file.

## Tracing setup

In the Cloudflare dashboard, open the `bazar360` Worker and enable Agent Tracing under Observability settings. The Wrangler config adds the `OTLP` binding. The Worker exports request-level GenAI spans for the marketing, dealer chat, and translation endpoints. These spans contain route, status, model, agent, and conversation metadata only. They do not include user prompts, responses, tokens, or authorization headers.

## Deployment

The `.github/workflows/deploy-cloudflare.yml` workflow validates pull requests and deploys only pushes to `main`. The previous Firebase Hosting workflow is kept as a manual rollback path.

Before switching `bazar360.online` to the Worker:

1. Add the required Worker secrets.
2. Confirm the GitHub Actions secrets are present.
3. Deploy and test the `workers.dev` hostname first.
4. Test login, registration, Firestore reads/writes, AI endpoints, Cloudinary deletion, feed actions, and sitemap output.
5. Add `bazar360.online` as a Worker Custom Domain only after those tests pass.

Do not remove the existing Firebase Hosting deployment until the Worker passes the production acceptance checks and the domain has been moved successfully.

## Security notes

- Never expose `GEMINI_API_KEY`, `CLOUDINARY_API_SECRET`, or the Firebase service-account JSON to the browser.
- The Worker records trace metadata only. It does not export prompts, user messages, request bodies, tool payloads, or model responses.
- Keep Firebase Firestore Security Rules enabled. The service account bypasses those rules, so Worker authorization checks must remain strict.
- The Firebase REST adapter is intentionally limited to the Firestore/Auth methods currently used in `server.ts`. Add tests before extending it.
