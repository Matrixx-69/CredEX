import { NextRequest, NextResponse } from "next/server";
import { authenticateApiRequest } from "@/lib/auth";
import {
  normalizeTransactions,
  parseAaJsonStatement,
  parseCsvStatement,
} from "@/lib/parsers";
import { scoreNtcStatement } from "@/lib/scoring";
import type { RawTransactionInput } from "@/lib/types";

export async function POST(req: NextRequest) {
  const auth = authenticateApiRequest(req);
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error, code: "AUTH_ERROR" },
      { status: auth.status || 401 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON request body.", code: "INVALID_JSON" },
      { status: 400 }
    );
  }

  const includeTransactions = Boolean(body.include_transactions);
  const format = String(body.format || "").toLowerCase();

  try {
    let transactions;

    if (format === "csv" && typeof body.data === "string") {
      transactions = parseCsvStatement(body.data);
    } else if (format === "aa_json" && body.data !== undefined) {
      const payload =
        typeof body.data === "string" ? JSON.parse(body.data) : body.data;
      transactions = parseAaJsonStatement(payload);
    } else if (Array.isArray(body.transactions)) {
      transactions = normalizeTransactions(
        body.transactions as RawTransactionInput[]
      );
    } else if (body.Account !== undefined) {
      transactions = parseAaJsonStatement(body);
    } else {
      return NextResponse.json(
        {
          error:
            "Unsupported payload. Provide { format: 'csv'|'aa_json', data } or { transactions: [...] } or an RBI Account Aggregator Account object.",
          code: "UNSUPPORTED_PAYLOAD",
        },
        { status: 400 }
      );
    }

    const result = scoreNtcStatement(transactions, { includeTransactions });

    return NextResponse.json(result, {
      status: 200,
      headers: {
        "X-Credex-Stateless": "true",
        "X-Credex-Key-Tier": auth.keyId || "sandbox",
        "X-RateLimit-Limit": "60",
        "X-RateLimit-Remaining": String(auth.remaining ?? 59),
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to underwrite statement.";
    return NextResponse.json(
      { error: message, code: "PARSE_OR_SCORING_ERROR" },
      { status: 422 }
    );
  }
}
