/**
 * Cloudflare-compatible Firebase Admin subset.
 *
 * The official firebase-admin package depends on gRPC and is not suitable for
 * Workers. This adapter uses Firebase Auth and Firestore REST APIs instead.
 * It intentionally implements only the methods used by server.ts.
 */
import { getRuntimeEnv } from "./env";

type Json = Record<string, any>;
type QueryFilter = { field: string; op: string; value: any };
type QueryOrder = { field: string; direction: "ASCENDING" | "DESCENDING" };

const API_KEY = () => getRuntimeEnv("FIREBASE_API_KEY") || getRuntimeEnv("VITE_FIREBASE_API_KEY") || "";
const PROJECT_ID = () => getRuntimeEnv("FIREBASE_PROJECT_ID") || "bazar360-2026";
const DATABASE_ID = () => (globalThis as any).__bazar360DatabaseId || getRuntimeEnv("FIREBASE_DATABASE_ID") || "ai-studio-bazar360online-90162156-c190-465e-a44d-d2853657a61e";
const SERVICE_ACCOUNT = () => {
  const raw = getRuntimeEnv("FIREBASE_SERVICE_ACCOUNT_JSON");
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is not configured in Cloudflare Worker secrets.");
  const account = JSON.parse(raw) as { client_email: string; private_key: string; project_id?: string };
  if (!account.client_email || !account.private_key) {
    throw new Error("Firebase service-account JSON is missing its client_email or private_key.");
  }
  if (account.project_id && account.project_id !== PROJECT_ID()) {
    throw new Error("Firebase service-account project_id does not match FIREBASE_PROJECT_ID.");
  }
  return account;
};

let cachedToken: { token: string; expiresAt: number; account: string } | null = null;

function base64Url(input: string | Uint8Array): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function pemToBytes(pem: string): Uint8Array {
  const body = pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  const binary = atob(body);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function googleAccessToken(): Promise<string> {
  const account = SERVICE_ACCOUNT();
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000 && cachedToken.account === account.client_email) {
    return cachedToken.token;
  }

  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64Url(JSON.stringify({
    iss: account.client_email,
    scope: "https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/cloud-platform https://www.googleapis.com/auth/identitytoolkit",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600
  }));
  const unsigned = header + "." + claims;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToBytes(account.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned)));
  const assertion = unsigned + "." + base64Url(signature);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion
    })
  });
  if (!response.ok) throw new Error("Google service-account token exchange failed: " + await response.text());
  const result = await response.json() as { access_token: string; expires_in: number };
  cachedToken = { token: result.access_token, expiresAt: Date.now() + result.expires_in * 1000, account: account.client_email };
  return result.access_token;
}

function encodeValue(value: any): Json {
  if (value === null || value === undefined) return { nullValue: "NULL_VALUE" };
  if (typeof value === "string") return { stringValue: value };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") return Number.isInteger(value)
    ? { integerValue: String(value) }
    : { doubleValue: value };
  if (value instanceof Date) return { timestampValue: value.toISOString() };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encodeValue) } };
  if (typeof value === "object" && value.__fieldValue === "increment") {
    return { integerValue: "0" };
  }
  return { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([key, item]) => [key, encodeValue(item)])) } };
}

function decodeValue(value: any): any {
  if (!value || typeof value !== "object") return null;
  if ("nullValue" in value) return null;
  if ("stringValue" in value) return value.stringValue;
  if ("booleanValue" in value) return value.booleanValue;
  if ("integerValue" in value) return Number(value.integerValue);
  if ("doubleValue" in value) return value.doubleValue;
  if ("timestampValue" in value) return value.timestampValue;
  if ("arrayValue" in value) return (value.arrayValue.values || []).map(decodeValue);
  if ("mapValue" in value) return decodeFields(value.mapValue.fields || {});
  return null;
}

function decodeFields(fields: Json = {}): Json {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, decodeValue(value)]));
}

function encodeFields(data: Json): Json {
  return Object.fromEntries(Object.entries(data).filter(([, value]) => value !== undefined).map(([key, value]) => [key, encodeValue(value)]));
}

function documentName(path: string): string {
  return `projects/${PROJECT_ID()}/databases/${DATABASE_ID()}/documents/${path.split("/").map(encodeURIComponent).join("/")}`;
}

function firestoreUrl(path: string): string {
  return "https://firestore.googleapis.com/v1/" + path;
}

async function firestoreFetch(path: string, init: RequestInit = {}): Promise<any> {
  const token = await googleAccessToken();
  const response = await fetch(firestoreUrl(path), {
    ...init,
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
      ...(init.headers || {})
    }
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Firestore REST request failed (" + response.status + "): " + await response.text());
  if (response.status === 204) return null;
  return response.json();
}

function snapshot(doc: any): any {
  const exists = !!doc;
  const id = exists ? doc.name.split("/").pop() : "";
  const data = exists ? decodeFields(doc.fields || {}) : undefined;
  return {
    id,
    exists,
    data: () => data,
    ref: null
  };
}

class QuerySnapshot {
  docs: any[];
  empty: boolean;
  size: number;
  constructor(documents: any[]) {
    this.docs = documents.map(snapshot);
    this.empty = this.docs.length === 0;
    this.size = this.docs.length;
  }
  forEach(callback: (doc: any) => void) { this.docs.forEach(callback); }
}

class DocumentReference {
  path: string;
  id: string;
  constructor(path: string) {
    this.path = path;
    this.id = path.split("/").pop() || "";
  }
  collection(name: string) { return new CollectionReference(this.path + "/" + name); }
  async get() {
    const doc = await firestoreFetch(documentName(this.path));
    const result = snapshot(doc);
    result.ref = this;
    return result;
  }
  async set(data: Json, options?: { merge?: boolean }) {
    const fields = encodeFields(data);
    const name = documentName(this.path);
    if (options?.merge) {
      const params = new URLSearchParams();
      Object.keys(fields).forEach((field) => params.append("updateMask.fieldPaths", field));
      await firestoreFetch(name + "?" + params.toString(), { method: "PATCH", body: JSON.stringify({ fields }) });
      return;
    }
    await firestoreFetch(name, { method: "PATCH", body: JSON.stringify({ fields }) });
  }
  async update(data: Json) {
    const increments = Object.entries(data).filter(([, value]) => value && value.__fieldValue === "increment");
    const regular = Object.fromEntries(Object.entries(data).filter(([, value]) => !(value && value.__fieldValue === "increment")));
    const name = documentName(this.path);
    if (increments.length === 0) {
      const fields = encodeFields(regular);
      const params = new URLSearchParams();
      Object.keys(fields).forEach((field) => params.append("updateMask.fieldPaths", field));
      await firestoreFetch(name + "?" + params.toString(), { method: "PATCH", body: JSON.stringify({ fields }) });
      return;
    }
    const fields = encodeFields(regular);
    const write: Json = { update: { name, fields } };
    write.updateMask = { fieldPaths: Object.keys(fields) };
    write.updateTransforms = increments.map(([fieldPath, value]) => ({
      fieldPath,
      increment: encodeValue(value.value)
    }));
    await firestoreFetch(`projects/${PROJECT_ID()}/databases/${DATABASE_ID()}/documents:commit`, {
      method: "POST",
      body: JSON.stringify({ writes: [write] })
    });
  }
  async delete() {
    const token = await googleAccessToken();
    const response = await fetch(firestoreUrl(documentName(this.path)), {
      method: "DELETE",
      headers: { Authorization: "Bearer " + token }
    });
    if (!response.ok && response.status !== 404) throw new Error("Firestore delete failed: " + await response.text());
  }
}

class QueryReference {
  collectionPath: string;
  filters: QueryFilter[] = [];
  orders: QueryOrder[] = [];
  maxResults?: number;
  constructor(path: string) { this.collectionPath = path; }
  where(field: string, op: string, value: any) {
    const next = this.clone();
    next.filters.push({ field, op, value });
    return next;
  }
  orderBy(field: string, direction: "asc" | "desc" = "asc") {
    const next = this.clone();
    next.orders.push({ field, direction: direction === "desc" ? "DESCENDING" : "ASCENDING" });
    return next;
  }
  limit(count: number) {
    const next = this.clone();
    next.maxResults = count;
    return next;
  }
  clone() {
    const next = new QueryReference(this.collectionPath);
    next.filters = [...this.filters];
    next.orders = [...this.orders];
    next.maxResults = this.maxResults;
    return next;
  }
  async get(): Promise<QuerySnapshot> {
    const pathSegments = this.collectionPath.split("/");
    const collectionId = pathSegments.pop()!;
    const parent = `projects/${PROJECT_ID()}/databases/${DATABASE_ID()}/documents${pathSegments.length ? "/" + pathSegments.join("/") : ""}`;
    const structuredQuery: Json = { from: [{ collectionId }] };
    if (this.filters.length === 1) {
      const filter = this.filters[0];
      const opMap: Record<string, string> = {
        "==": "EQUAL", "!=": "NOT_EQUAL", "<": "LESS_THAN", "<=": "LESS_THAN_OR_EQUAL",
        ">": "GREATER_THAN", ">=": "GREATER_THAN_OR_EQUAL", "array-contains": "ARRAY_CONTAINS"
      };
      structuredQuery.where = { fieldFilter: { field: { fieldPath: filter.field }, op: opMap[filter.op] || "EQUAL", value: encodeValue(filter.value) } };
    } else if (this.filters.length > 1) {
      structuredQuery.where = { compositeFilter: { op: "AND", filters: this.filters.map((filter) => ({
        fieldFilter: {
          field: { fieldPath: filter.field },
          op: ({ "==": "EQUAL", "array-contains": "ARRAY_CONTAINS" } as Record<string, string>)[filter.op] || "EQUAL",
          value: encodeValue(filter.value)
        }
      })) } };
    }
    if (this.orders.length) structuredQuery.orderBy = this.orders.map((order) => ({ field: { fieldPath: order.field }, direction: order.direction }));
    if (this.maxResults) structuredQuery.limit = this.maxResults;
    const result = await firestoreFetch(parent + ":runQuery", {
      method: "POST",
      body: JSON.stringify({ structuredQuery })
    });
    return new QuerySnapshot((result || []).map((entry: any) => entry.document).filter(Boolean));
  }
}

class CollectionReference extends QueryReference {
  doc(id?: string) {
    const safeId = id || crypto.randomUUID().replace(/-/g, "").slice(0, 20);
    return new DocumentReference(this.collectionPath + "/" + safeId);
  }
}

export function getApps(): any[] { return []; }
export function initializeApp(_options?: any): any { return {}; }
export function getApp(): any { return {}; }

export function getFirestore(_app?: any, databaseId?: string): any {
  if (databaseId) {
    // databaseId is supplied by the existing applet configuration.
    (globalThis as any).__bazar360DatabaseId = databaseId;
  }
  return { collection: (name: string) => new CollectionReference(name) };
}

export const FieldValue = {
  increment(value: number) {
    return { __fieldValue: "increment", value };
  }
};

let cachedFirebaseAuthKeys: { keys: Json[]; expiresAt: number } | null = null;

async function getFirebaseAuthJwks(): Promise<Json[]> {
  if (cachedFirebaseAuthKeys && cachedFirebaseAuthKeys.expiresAt > Date.now()) {
    return cachedFirebaseAuthKeys.keys;
  }
  const response = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
  if (!response.ok) throw new Error("Unable to fetch Firebase Authentication public keys.");
  const body = await response.json() as { keys: Json[] };
  cachedFirebaseAuthKeys = {
    keys: body.keys || [],
    expiresAt: Date.now() + 6 * 60 * 60 * 1000
  };
  return cachedFirebaseAuthKeys.keys;
}

async function verifyFirebaseIdToken(idToken: string): Promise<Json> {
  const parts = idToken.split(".");
  if (parts.length !== 3) throw new Error("Malformed Firebase ID token.");
  const header = decodeBase64UrlJson(parts[0]);
  const claims = decodeBase64UrlJson(parts[1]);
  if (header.alg !== "RS256" || header.typ !== "JWT" || typeof header.kid !== "string") {
    throw new Error("Unsupported Firebase ID token header.");
  }

  let keys = await getFirebaseAuthJwks();
  let jwk = keys.find((key) => key.kid === header.kid);
  if (!jwk) {
    cachedFirebaseAuthKeys = null;
    keys = await getFirebaseAuthJwks();
    jwk = keys.find((key) => key.kid === header.kid);
  }
  if (!jwk) throw new Error("Unknown Firebase ID token signing key.");

  const publicKey = await crypto.subtle.importKey(
    "jwk",
    jwk as JsonWebKey,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );
  const signature = parts[2].replace(/-/g, "+").replace(/_/g, "/");
  const paddedSignature = signature + "=".repeat((4 - signature.length % 4) % 4);
  const signatureBytes = Uint8Array.from(atob(paddedSignature), (char) => char.charCodeAt(0));
  const validSignature = await crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    publicKey,
    signatureBytes,
    new TextEncoder().encode(parts[0] + "." + parts[1])
  );
  if (!validSignature) throw new Error("Invalid Firebase ID token signature.");

  const projectId = PROJECT_ID();
  const now = Math.floor(Date.now() / 1000);
  if (claims.iss !== "https://securetoken.google.com/" + projectId) throw new Error("Invalid Firebase ID token issuer.");
  if (claims.aud !== projectId) throw new Error("Invalid Firebase ID token audience.");
  if (typeof claims.exp !== "number" || claims.exp <= now) throw new Error("Expired Firebase ID token.");
  if (typeof claims.iat !== "number" || claims.iat > now + 300) throw new Error("Invalid Firebase ID token issue time.");
  if (typeof claims.auth_time !== "number" || claims.auth_time > now + 300) throw new Error("Invalid Firebase ID token authentication time.");
  if (typeof claims.sub !== "string" || !claims.sub || claims.sub.length > 128) throw new Error("Invalid Firebase ID token subject.");

  return { ...claims, uid: claims.sub, sub: claims.sub };
}

export function getAuth(): any {
  return {
    async verifyIdToken(idToken: string) {
      return verifyFirebaseIdToken(idToken);
    },
    async setCustomUserClaims(uid: string, claims: Json) {
      const token = await googleAccessToken();
      const response = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:update?key=${API_KEY()}`, {
        method: "POST",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: JSON.stringify({ localId: uid, customAttributes: JSON.stringify(claims) })
      });
      if (!response.ok) throw new Error("Unable to update Firebase custom claims: " + await response.text());
    }
  };
}

let cachedAppCheckKeys: { keys: Json[]; expiresAt: number } | null = null;

function decodeBase64UrlJson(part: string): Json {
  const normalized = part.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  return JSON.parse(atob(padded));
}

async function getAppCheckJwks(): Promise<Json[]> {
  if (cachedAppCheckKeys && cachedAppCheckKeys.expiresAt > Date.now()) {
    return cachedAppCheckKeys.keys;
  }
  const response = await fetch("https://firebaseappcheck.googleapis.com/v1/jwks", {
    headers: { Accept: "application/json" }
  });
  if (!response.ok) throw new Error("Unable to fetch Firebase App Check public keys.");
  const body = await response.json() as { keys: Json[] };
  cachedAppCheckKeys = {
    keys: body.keys || [],
    // Firebase rotates these keys infrequently. Refresh at least every six hours.
    expiresAt: Date.now() + 6 * 60 * 60 * 1000
  };
  return cachedAppCheckKeys.keys;
}

export function getAppCheck(): any {
  return {
    async verifyToken(token: string) {
      const parts = token.split(".");
      if (parts.length !== 3) throw new Error("Malformed Firebase App Check token.");

      const header = decodeBase64UrlJson(parts[0]);
      const claims = decodeBase64UrlJson(parts[1]);
      if (header.alg !== "RS256" || header.typ !== "JWT" || typeof header.kid !== "string") {
        throw new Error("Unsupported Firebase App Check token header.");
      }

      let keys = await getAppCheckJwks();
      let jwk = keys.find((key) => key.kid === header.kid);
      if (!jwk) {
        cachedAppCheckKeys = null;
        keys = await getAppCheckJwks();
        jwk = keys.find((key) => key.kid === header.kid);
      }
      if (!jwk) throw new Error("Unknown Firebase App Check signing key.");

      const publicKey = await crypto.subtle.importKey(
        "jwk",
        jwk as JsonWebKey,
        { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
        false,
        ["verify"]
      );
      const signature = parts[2].replace(/-/g, "+").replace(/_/g, "/");
      const paddedSignature = signature + "=".repeat((4 - signature.length % 4) % 4);
      const signatureBytes = Uint8Array.from(atob(paddedSignature), (char) => char.charCodeAt(0));
      const validSignature = await crypto.subtle.verify(
        "RSASSA-PKCS1-v1_5",
        publicKey,
        signatureBytes,
        new TextEncoder().encode(parts[0] + "." + parts[1])
      );
      if (!validSignature) throw new Error("Invalid Firebase App Check token signature.");

      const projectNumber = getRuntimeEnv("FIREBASE_PROJECT_NUMBER") || "396120823798";
      const expectedIssuer = "https://firebaseappcheck.googleapis.com/" + projectNumber;
      const expectedAudience = "projects/" + projectNumber;
      const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
      const now = Math.floor(Date.now() / 1000);

      if (claims.iss !== expectedIssuer) throw new Error("Invalid Firebase App Check token issuer.");
      if (!audience.includes(expectedAudience)) throw new Error("Invalid Firebase App Check token audience.");
      if (typeof claims.exp !== "number" || claims.exp <= now) throw new Error("Expired Firebase App Check token.");
      if (typeof claims.iat !== "number" || claims.iat > now + 300) throw new Error("Invalid Firebase App Check token issue time.");
      if (typeof claims.sub !== "string" || !claims.sub) throw new Error("Missing Firebase App Check app ID.");

      const allowedAppIds = (getRuntimeEnv("FIREBASE_APP_IDS") || getRuntimeEnv("FIREBASE_APP_ID") || "")
        .split(",")
        .map((appId) => appId.trim())
        .filter(Boolean);
      if (allowedAppIds.length && !allowedAppIds.includes(claims.sub)) {
        throw new Error("Firebase App Check token belongs to an unapproved app.");
      }

      return {
        appId: claims.sub,
        sub: claims.sub,
        issuer: claims.iss,
        audience,
        ...claims
      };
    }
  };
}
