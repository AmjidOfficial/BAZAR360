type Handler = (req: any, res: any, next: (error?: unknown) => Promise<void> | void) => unknown;

type Route = {
  method: string;
  pattern: string;
  handlers: Handler[];
};

type Middleware = {
  prefix: string;
  handler: Handler;
};

function normalizePath(path: string): string {
  while (path.length > 1 && path.endsWith("/")) path = path.slice(0, -1);
  return path || "/";
}

function matchPath(pattern: string, pathname: string): Record<string, string> | null {
  const expected = normalizePath(pattern).split("/").filter(Boolean);
  const actual = normalizePath(pathname).split("/").filter(Boolean);
  if (expected.length !== actual.length) return null;

  const params: Record<string, string> = {};
  for (let index = 0; index < expected.length; index += 1) {
    const part = expected[index];
    const value = actual[index];
    if (part.startsWith(":")) {
      try {
        params[part.slice(1)] = decodeURIComponent(value);
      } catch {
        return null;
      }
    } else if (part !== value) {
      return null;
    }
  }
  return params;
}

function createResponseState() {
  let statusCode = 200;
  let body: BodyInit | null = null;
  let sent = false;
  const headers = new Headers();

  const response: any = {
    status(code: number) {
      statusCode = code;
      return response;
    },
    json(value: unknown) {
      if (sent) return response;
      headers.set("content-type", "application/json; charset=utf-8");
      body = JSON.stringify(value);
      sent = true;
      return response;
    },
    send(value: unknown) {
      if (sent) return response;
      if (typeof value === "string") {
        if (!headers.has("content-type")) headers.set("content-type", "text/html; charset=utf-8");
        body = value;
      } else if (value === null || value === undefined) {
        body = null;
      } else if (value instanceof ArrayBuffer || ArrayBuffer.isView(value) || value instanceof ReadableStream) {
        body = value as BodyInit;
      } else {
        headers.set("content-type", "application/json; charset=utf-8");
        body = JSON.stringify(value);
      }
      sent = true;
      return response;
    },
    header(name: string, value: string | number) {
      headers.set(name, String(value));
      return response;
    },
    set(nameOrHeaders: string | Record<string, string>, value?: string | number) {
      if (typeof nameOrHeaders === "string") {
        if (value !== undefined) headers.set(nameOrHeaders, String(value));
      } else {
        for (const [name, headerValue] of Object.entries(nameOrHeaders)) {
          headers.set(name, String(headerValue));
        }
      }
      return response;
    },
    get headersSent() {
      return sent;
    }
  };

  return {
    response,
    get sent() { return sent; },
    toResponse() {
      return new Response(body, { status: statusCode, headers });
    }
  };
}

export default function express() {
  const routes: Route[] = [];
  const middlewares: Middleware[] = [];

  const app: any = {
    use(pathOrHandler: string | Handler, maybeHandler?: Handler) {
      if (typeof pathOrHandler === "string") {
        if (maybeHandler) middlewares.push({ prefix: normalizePath(pathOrHandler), handler: maybeHandler });
      } else {
        middlewares.push({ prefix: "/", handler: pathOrHandler });
      }
      return app;
    },
    get(path: string | string[], ...handlers: Handler[]) {
      addRoute("GET", path, handlers);
      return app;
    },
    post(path: string | string[], ...handlers: Handler[]) {
      addRoute("POST", path, handlers);
      return app;
    },
    patch(path: string | string[], ...handlers: Handler[]) {
      addRoute("PATCH", path, handlers);
      return app;
    },
    delete(path: string | string[], ...handlers: Handler[]) {
      addRoute("DELETE", path, handlers);
      return app;
    },
    async fetch(request: Request): Promise<Response> {
      const url = new URL(request.url);
      const pathname = normalizePath(url.pathname);
      const method = request.method.toUpperCase();
      const matched = routes
        .filter((route) => route.method === method || (method === "HEAD" && route.method === "GET"))
        .map((route) => ({ route, params: matchPath(route.pattern, pathname) }))
        .find((entry) => entry.params !== null);

      if (!matched || !matched.params) {
        return new Response("Not Found", { status: 404 });
      }

      const req: any = {
        rawRequest: request,
        method,
        path: pathname,
        url: pathname + url.search,
        originalUrl: request.url,
        headers: Object.fromEntries(request.headers.entries()),
        query: Object.fromEntries(url.searchParams.entries()),
        params: matched.params,
        body: {},
        header(name: string) {
          return request.headers.get(name) || undefined;
        },
        get(name: string) {
          return request.headers.get(name) || undefined;
        }
      };

      const state = createResponseState();
      const applicableMiddleware = middlewares
        .filter(({ prefix }) => prefix === "/" || pathname === prefix || pathname.startsWith(prefix + "/"))
        .map(({ handler }) => handler);
      const handlers = [...applicableMiddleware, ...matched.route.handlers];

      const dispatch = async (index: number, error?: unknown): Promise<void> => {
        if (error) throw error;
        if (state.sent || index >= handlers.length) return;

        let nextCalled = false;
        let nextPromise: Promise<void> | undefined;
        const next = (nextError?: unknown) => {
          if (nextCalled) return nextPromise;
          nextCalled = true;
          nextPromise = dispatch(index + 1, nextError);
          return nextPromise;
        };

        await handlers[index](req, state.response, next);
        if (nextPromise) await nextPromise;
      };

      try {
        await dispatch(0);
      } catch (error) {
        console.error("[Bazar360 Worker router]", error);
        if (!state.sent) {
          state.response.status(500).json({ success: false, error: "Internal server error." });
        }
      }

      if (!state.sent) state.response.status(404).send("Not Found");
      const response = state.toResponse();
      if (method === "HEAD") {
        return new Response(null, { status: response.status, headers: response.headers });
      }
      return response;
    }
  };

  function addRoute(method: string, path: string | string[], handlers: Handler[]) {
    const patterns = Array.isArray(path) ? path : [path];
    for (const pattern of patterns) {
      routes.push({ method, pattern: normalizePath(pattern), handlers });
    }
  }

  return app;
}
