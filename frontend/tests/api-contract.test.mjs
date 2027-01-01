import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { proxyRequest, _resetRateLimitForTests } from "../lib/backend-proxy.mjs";

const read = (relativePath) => readFileSync(fileURLToPath(new URL(relativePath, import.meta.url)), "utf8");
const backendMain = read("../../backend/app/main.py");
const backendSchemas = read("../../backend/app/schemas.py");
const proxySource = read("../lib/backend-proxy.mjs");
const dashboard = read("../app/dashboard/page.tsx");
const contractDoc = read("../../docs/API_CONTRACTS.md");

const originalFetch = globalThis.fetch;
const originalEnv = { ...process.env };

function setupProxyEnv() {
  _resetRateLimitForTests();
  process.env.NODE_ENV = "production";
  process.env.BACKEND_API_URL = "https://api.example.test";
  process.env.SAATHI_API_AUTH_TOKEN = "x".repeat(40);
  process.env.UPSTASH_REDIS_REST_URL = "https://saathi-test.upstash.io";
  process.env.UPSTASH_REDIS_REST_TOKEN = "test-only-token-not-a-secret";
  process.env.SAATHI_TRUSTED_CLIENT_IP_HEADER = "x-real-ip";
  process.env.SAATHI_HOUSEHOLD_FEATURES_ENABLED = "true";
}

function makeRequest(path, init = {}) {
  return new Request(`https://web.example.test/backend/${path}`, {
    ...init,
    headers: { "x-real-ip": "192.0.2.25", ...(init.headers || {}) },
  });
}

test.afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const key of [
    "NODE_ENV",
    "BACKEND_API_URL",
    "SAATHI_API_AUTH_TOKEN",
    "UPSTASH_REDIS_REST_URL",
    "UPSTASH_REDIS_REST_TOKEN",
    "SAATHI_TRUSTED_CLIENT_IP_HEADER",
    "SAATHI_HOUSEHOLD_FEATURES_ENABLED",
  ]) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
  _resetRateLimitForTests();
});

test("every proxy-allowlisted route and method exists in FastAPI backend", () => {
  const postMatches = [...proxySource.matchAll(/"((?:api|health)\/[^"]+)":\s*\{\s*method:\s*"([A-Z]+)"/g)];
  assert.ok(postMatches.length >= 9, "expected backend proxy POST policy entries");

  for (const [, routePath, method] of postMatches) {
    const pattern = new RegExp(`@app\\.${method.toLowerCase()}\\(\\s*"/${routePath}"[,)]`);
    assert.match(backendMain, pattern, `missing backend route decorator: ${method} /${routePath}`);
  }

  const readSetMatch = proxySource.match(/const READ_ROUTES = new Set\(\[([^\]]+)\]\)/);
  assert.ok(readSetMatch, "expected READ_ROUTES allowlist in backend-proxy.mjs");
  const readRoutes = [...readSetMatch[1].matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  assert.ok(readRoutes.length >= 6, "expected backend proxy GET allowlist entries");

  for (const routePath of readRoutes) {
    const pattern = new RegExp(`@app\\.get\\(\\s*"/${routePath}"[,)]`);
    assert.match(backendMain, pattern, `missing backend GET route decorator: GET /${routePath}`);
  }
});

test("proxy preserves backend error envelopes and no-store headers", async () => {
  setupProxyEnv();
  const cases = [
    [401, "api_authentication_required"],
    [403, "memory_consent_required"],
    [422, "invalid_task_timezone"],
    [429, "rate_limited"],
    [502, "voice_provider_error"],
    [503, "household_features_disabled"],
  ];

  for (const [status, detail] of cases) {
    globalThis.fetch = async () => Response.json({ detail }, { status });
    const response = await proxyRequest(makeRequest("health/ready"), ["health", "ready"], {
      rateLimitFetchImpl: async () => Response.json({ result: 1 }),
    });
    assert.equal(response.status, status);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.deepEqual(await response.json(), { detail });
  }
});

test("dashboard response fields align with backend ConversationResponse schema", () => {
  assert.match(backendMain, /@app\.post\("\/api\/v1\/agent",\s*response_model=ConversationResponse[,)]/);
  assert.match(backendMain, /@app\.post\("\/api\/v1\/conversation",\s*response_model=ConversationResponse[,)]/);
  assert.match(backendMain, /@app\.post\("\/api\/v1\/voice\/turn",\s*response_model=VoiceTurnResponse[,)]/);

  for (const field of ["reply", "intent", "source", "sources", "escalated", "escalation_reason"]) {
    assert.match(backendSchemas, new RegExp(`\\b${field}:`), `missing ${field} in ConversationResponse`);
    assert.match(dashboard, new RegExp(`\\b${field}\\??:`), `missing ${field} in dashboard type`);
  }
});

test("API contracts document covers error classes, versioning, and deprecation sunset policy", () => {
  for (const heading of [
    "## Machine-Checkable Contract Artifact",
    "### Success (`200 OK`)",
    "### Validation & Request Errors",
    "### Authorization & Isolation Errors",
    "### Rate-Limit Errors",
    "### Provider, Timeout & Configuration Errors",
    "## Compatibility & Versioning Policy",
    "## Deprecation & Sunset Policy",
  ]) {
    assert.ok(contractDoc.includes(heading), `docs/API_CONTRACTS.md missing section: ${heading}`);
  }
  assert.ok(contractDoc.includes("python scripts/export_openapi.py --check"));
  assert.ok(contractDoc.includes("60 days"));
});

test("every proxy-generated error status and key proxy-owned error code is documented", () => {
  const statusSet = new Set();
  for (const match of proxySource.matchAll(/errorResponse\(([^,]+),/g)) {
    for (const codeMatch of match[1].matchAll(/\b([45]\d{2})\b/g)) {
      statusSet.add(codeMatch[1]);
    }
  }
  for (const match of proxySource.matchAll(/status:\s*([45]\d{2})\b/g)) {
    statusSet.add(match[1]);
  }
  const uniqueStatuses = [...statusSet].sort();
  assert.ok(uniqueStatuses.includes("408"), "expected proxy 408 body timeout handling");
  assert.ok(uniqueStatuses.includes("502"), "expected proxy 502 error handling");
  assert.ok(uniqueStatuses.includes("504"), "expected proxy 504 timeout handling");

  for (const status of uniqueStatuses) {
    assert.ok(contractDoc.includes(`\`${status}`), `docs/API_CONTRACTS.md missing proxy status: ${status}`);
  }
  for (const code of [
    "request_body_timeout",
    "backend_redirect_rejected",
    "backend_response_too_large",
    "backend_unavailable",
    "backend_timeout",
  ]) {
    assert.ok(contractDoc.includes(`\`${code}\``), `docs/API_CONTRACTS.md missing proxy error code: ${code}`);
  }
});
