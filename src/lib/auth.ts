import type { NextRequest } from "next/server";

const DEFAULT_SANDBOX_KEY = "cx_sandbox_ntc_2026";
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 60;

const buckets = new Map<string, { count: number; resetAt: number }>();

function getAllowedKeys(): Set<string> {
  const envKeys = (process.env.CREDEX_API_KEYS || "")
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
  return new Set([DEFAULT_SANDBOX_KEY, ...envKeys]);
}

export interface AuthResult {
  ok: boolean;
  status?: number;
  error?: string;
  keyId?: string;
  remaining?: number;
}

export function authenticateApiRequest(req: NextRequest): AuthResult {
  const headerKey =
    req.headers.get("x-api-key") ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    "";

  const apiKey = headerKey.trim();
  if (!apiKey) {
    return {
      ok: false,
      status: 401,
      error:
        "Missing API key. Pass x-api-key header (sandbox key: cx_sandbox_ntc_2026).",
    };
  }

  const allowed = getAllowedKeys();
  if (!allowed.has(apiKey)) {
    return {
      ok: false,
      status: 403,
      error: "Invalid API key.",
    };
  }

  const now = Date.now();
  const entry = buckets.get(apiKey);
  if (!entry || now > entry.resetAt) {
    buckets.set(apiKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return {
      ok: true,
      keyId: apiKey === DEFAULT_SANDBOX_KEY ? "sandbox" : "live",
      remaining: RATE_LIMIT_MAX - 1,
    };
  }

  if (entry.count >= RATE_LIMIT_MAX) {
    return {
      ok: false,
      status: 429,
      error: "Rate limit exceeded (60 requests/min). Retry shortly.",
    };
  }

  entry.count += 1;
  return {
    ok: true,
    keyId: apiKey === DEFAULT_SANDBOX_KEY ? "sandbox" : "live",
    remaining: RATE_LIMIT_MAX - entry.count,
  };
}
