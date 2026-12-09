import { NextRequest, NextResponse } from "next/server";
import { authenticateApiRequest } from "@/lib/auth";
import {
  parseBankEmails,
  SIMULATED_BANK_EMAILS,
  type BankEmailMessage,
} from "@/lib/email-parser";
import { scoreNtcStatement } from "@/lib/scoring";

interface GmailMessageMeta {
  id: string;
}

interface GmailMessageFull {
  id: string;
  internalDate?: string;
  snippet?: string;
  payload?: {
    headers?: { name: string; value: string }[];
  };
}

async function fetchGmailBankEmails(
  accessToken: string
): Promise<BankEmailMessage[]> {
  const query = encodeURIComponent(
    '(debited OR credited OR "UPI Alert" OR "Avl Bal" OR "Available Balance" OR NACH) newer_than:90d'
  );
  const listRes = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${query}&maxResults=40`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (!listRes.ok) {
    throw new Error("Gmail API token expired or unauthorized. Please reconnect Gmail.");
  }

  const listData = (await listRes.json()) as { messages?: GmailMessageMeta[] };
  const ids = (listData.messages || []).slice(0, 30);
  if (!ids.length) return [];

  const fetched = await Promise.all(
    ids.map(async (m) => {
      const r = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      );
      if (!r.ok) return null;
      return (await r.json()) as GmailMessageFull;
    })
  );

  const emails: BankEmailMessage[] = [];
  for (const msg of fetched) {
    if (!msg) continue;
    const headers = msg.payload?.headers || [];
    const getHeader = (name: string) =>
      headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ||
      "";
    const subject = getHeader("Subject");
    const from = getHeader("From");
    const isoDate = msg.internalDate
      ? new Date(Number(msg.internalDate)).toISOString()
      : new Date().toISOString();

    emails.push({
      id: msg.id,
      from,
      subject,
      body: msg.snippet || "",
      receivedAt: isoDate,
    });
  }
  return emails;
}

export async function POST(req: NextRequest) {
  const auth = authenticateApiRequest(req);
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error, code: "AUTH_ERROR" },
      { status: auth.status || 401 }
    );
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }

  const mode = String(body.mode || "simulated");
  const includeTransactions = Boolean(body.include_transactions ?? true);

  try {
    let emails: BankEmailMessage[] = [];

    if (mode === "simulated") {
      emails = SIMULATED_BANK_EMAILS;
    } else if (mode === "gmail") {
      const token =
        (typeof body.access_token === "string" && body.access_token.trim()) ||
        req.cookies.get("credex_gmail_token")?.value;

      if (!token) {
        return NextResponse.json(
          {
            error:
              "Gmail is not connected. Click 'Connect Gmail' or use the Simulated Bank Inbox.",
            code: "GMAIL_NOT_CONNECTED",
          },
          { status: 401 }
        );
      }

      emails = await fetchGmailBankEmails(token);
    } else if (Array.isArray(body.emails)) {
      emails = body.emails as BankEmailMessage[];
    } else {
      return NextResponse.json(
        { error: "Invalid email sync mode.", code: "INVALID_MODE" },
        { status: 400 }
      );
    }

    const { transactions, emails_parsed } = parseBankEmails(emails);
    if (!transactions.length) {
      return NextResponse.json(
        {
          error:
            "No bank debit/credit alert emails were found in the scanned messages.",
          code: "NO_BANK_EMAILS",
        },
        { status: 422 }
      );
    }

    const report = scoreNtcStatement(transactions, { includeTransactions });

    return NextResponse.json(
      {
        source: mode === "gmail" ? "gmail_readonly" : "simulated_inbox",
        emails_scanned: emails.length,
        emails_parsed,
        report,
      },
      {
        status: 200,
        headers: { "X-Credex-Stateless": "true" },
      }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to sync bank emails.";
    return NextResponse.json(
      { error: message, code: "EMAIL_SYNC_ERROR" },
      { status: 500 }
    );
  }
}
