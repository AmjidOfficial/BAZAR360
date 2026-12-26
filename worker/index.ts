import { createApp } from "../server";

type WorkerEnvironment = {
  ASSETS: { fetch(request: Request): Promise<Response> };
  OTLP?: { ingest(payload: unknown): Promise<unknown> };
};

type WorkerExecutionContext = {
  waitUntil(promise: Promise<unknown>): void;
};

type WorkerRouter = {
  fetch(request: Request): Promise<Response>;
};

let appPromise: Promise<WorkerRouter> | null = null;

function getApp(env: WorkerEnvironment): Promise<WorkerRouter> {
  if (!appPromise) {
    const bindings = env as unknown as Record<string, unknown>;
    const environmentKeys = [
      "NODE_ENV",
      "GEMINI_API_KEY",
      "VITE_CLOUDINARY_CLOUD_NAME",
      "VITE_CLOUDINARY_API_KEY",
      "VITE_CLOUDINARY_UPLOAD_PRESET",
      "CLOUDINARY_API_SECRET",
      "FIREBASE_API_KEY",
      "VITE_FIREBASE_API_KEY",
      "FIREBASE_PROJECT_ID",
      "FIREBASE_DATABASE_ID",
      "FIREBASE_SERVICE_ACCOUNT_JSON",
      "FIREBASE_PROJECT_NUMBER",
      "FIREBASE_APP_IDS",
      "FIREBASE_APP_ID"
    ];

    for (const key of environmentKeys) {
      const value = bindings[key];
      if (typeof value === "string") process.env[key] = value;
    }

    appPromise = createApp({ assets: env.ASSETS }) as unknown as Promise<WorkerRouter>;
  }
  return appPromise;
}

function randomHex(bytes: number): string {
  const data = crypto.getRandomValues(new Uint8Array(bytes));
  return Array.from(data, (value) => value.toString(16).padStart(2, "0")).join("");
}

function attribute(key: string, value: string | number | boolean) {
  const encoded = typeof value === "string"
    ? { stringValue: value }
    : typeof value === "boolean"
      ? { boolValue: value }
      : { intValue: String(value) };
  return { key, value: encoded };
}

/**
 * Metadata-only GenAI request tracing.
 * Prompt text, user messages, auth headers, tool arguments and response bodies
 * are deliberately excluded from telemetry.
 */
function traceAiRequest(
  request: Request,
  response: Response,
  env: WorkerEnvironment,
  ctx: WorkerExecutionContext,
  startedAt: number
) {
  if (!env.OTLP) return;

  const url = new URL(request.url);
  const operation = url.pathname === "/api/ai/marketing-engine"
    ? "invoke_agent"
    : "chat";
  const traceId = randomHex(16);
  const spanId = randomHex(8);
  const started = BigInt(startedAt) * 1_000_000n;
  const ended = BigInt(Date.now()) * 1_000_000n;
  const conversationId = request.headers.get("x-bazar360-conversation-id") || traceId;
  const routeName = url.pathname.startsWith("/") ? url.pathname.slice(1) : url.pathname;

  const payload = {
    resourceSpans: [{
      resource: {
        attributes: [
          attribute("service.name", "bazar360-worker"),
          attribute("service.namespace", "bazar360"),
          attribute("deployment.environment.name", "production")
        ]
      },
      scopeSpans: [{
        scope: { name: "bazar360.genai", version: "1.0.0" },
        spans: [{
          traceId,
          spanId,
          name: "bazar360." + routeName.replaceAll("/", "."),
          kind: 2,
          startTimeUnixNano: started.toString(),
          endTimeUnixNano: ended.toString(),
          attributes: [
            attribute("gen_ai.operation.name", operation),
            attribute("gen_ai.agent.name", "Bazar360 Assistant"),
            attribute("gen_ai.agent.id", "bazar360-worker"),
            attribute("gen_ai.conversation.id", conversationId),
            attribute("gen_ai.system", "google"),
            attribute("gen_ai.request.model", "gemini-3.5-flash"),
            attribute("http.request.method", request.method),
            attribute("url.path", url.pathname),
            attribute("http.response.status_code", response.status),
            attribute("bazar360.telemetry.content", false)
          ],
          status: { code: response.ok ? 1 : 2 }
        }]
      }]
    }]
  };

  ctx.waitUntil(env.OTLP.ingest(payload).catch((error) => {
    console.error("[Bazar360 tracing] OTLP export failed:", error);
  }));
}

export default {
  async fetch(request: Request, env: WorkerEnvironment, ctx: WorkerExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/health") {
      return Response.json({
        ok: true,
        service: "bazar360-worker",
        timestamp: new Date().toISOString()
      });
    }

    const shouldUseRouter =
      url.pathname === "/api" ||
      url.pathname.startsWith("/api/") ||
      url.pathname.startsWith("/dealers/") ||
      url.pathname.startsWith("/showroom/") ||
      url.pathname.startsWith("/vehicle/") ||
      url.pathname === "/robots.txt" ||
      url.pathname === "/sitemap.xml";

    if (shouldUseRouter) {
      const startedAt = Date.now();
      const app = await getApp(env);
      const response = await app.fetch(request);

      if (
        response.status !== 401 &&
        response.status !== 403 &&
        (
          url.pathname === "/api/ai/marketing-engine" ||
          url.pathname === "/api/dealer/chat" ||
          url.pathname === "/api/translate"
        )
      ) {
        traceAiRequest(request, response, env, ctx, startedAt);
      }

      return response;
    }

    return env.ASSETS.fetch(request);
  }
};
