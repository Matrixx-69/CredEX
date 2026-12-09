import { categorizeTransaction } from "./categorizer";
import type {
  InputFormat,
  NormalizedTransaction,
  RawTransactionInput,
  TransactionType,
} from "./types";

function parseAmount(raw: string | number | undefined | null): number {
  if (typeof raw === "number") return Number.isFinite(raw) ? Math.abs(raw) : 0;
  if (!raw) return 0;
  const cleaned = String(raw).replace(/[₹$,\s]/g, "").trim();
  const num = Number.parseFloat(cleaned);
  return Number.isFinite(num) ? Math.abs(num) : 0;
}

export function normalizeDate(raw: string): string {
  const s = String(raw || "").trim();
  if (!s) return new Date().toISOString().slice(0, 10);

  // ISO format YYYY-MM-DD or timestamp
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;

  // DD/MM/YYYY or DD-MM-YYYY
  const dmyMatch = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, "0");
    const month = dmyMatch[2].padStart(2, "0");
    const year = dmyMatch[3].length === 2 ? `20${dmyMatch[3]}` : dmyMatch[3];
    return `${year}-${month}-${day}`;
  }

  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return s;
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function normalizeTransactions(
  rows: RawTransactionInput[]
): NormalizedTransaction[] {
  let runningBalance = 0;
  return rows
    .filter((r) => r.amount > 0 && r.description.trim().length > 0)
    .map((r) => {
      const type: TransactionType = r.type === "CR" ? "CR" : "DR";
      const balance =
        typeof r.balance === "number" && Number.isFinite(r.balance)
          ? r.balance
          : (runningBalance += type === "CR" ? r.amount : -r.amount);

      if (typeof r.balance === "number" && Number.isFinite(r.balance)) {
        runningBalance = r.balance;
      }

      const { category, flags } = categorizeTransaction(r.description, type);
      return {
        date: normalizeDate(r.date),
        ...(r.timestamp ? { timestamp: r.timestamp } : {}),
        description: r.description.trim(),
        type,
        amount: Math.round(r.amount * 100) / 100,
        balance: Math.round(balance * 100) / 100,
        category,
        flags,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function parseCsvStatement(csvText: string): NormalizedTransaction[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length < 2) {
    throw new Error("CSV must contain a header row and at least one transaction.");
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const idx = {
    date: headers.findIndex((h) => /date|txn\s*date|timestamp/.test(h)),
    desc: headers.findIndex((h) =>
      /desc|narration|particular|remark|merchant|details/.test(h)
    ),
    debit: headers.findIndex((h) => /debit|withdrawal|dr\b|outflow/.test(h)),
    credit: headers.findIndex((h) => /credit|deposit|cr\b|inflow/.test(h)),
    amount: headers.findIndex((h) => /^amount$|txn\s*amount/.test(h)),
    type: headers.findIndex((h) => /^type$|dr\/cr|txn\s*type/.test(h)),
    balance: headers.findIndex((h) => /bal|closing/.test(h)),
  };

  if (idx.date === -1 || idx.desc === -1) {
    throw new Error(
      "CSV header must include Date and Description/Narration columns."
    );
  }

  const rawRows: RawTransactionInput[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    if (cols.length < 3) continue;

    const date = cols[idx.date] || "";
    const description = cols[idx.desc] || "";
    if (!date || !description) continue;

    let type: TransactionType = "DR";
    let amount = 0;

    if (idx.debit !== -1 || idx.credit !== -1) {
      const drAmt = idx.debit !== -1 ? parseAmount(cols[idx.debit]) : 0;
      const crAmt = idx.credit !== -1 ? parseAmount(cols[idx.credit]) : 0;
      if (crAmt > 0) {
        type = "CR";
        amount = crAmt;
      } else {
        type = "DR";
        amount = drAmt;
      }
    } else if (idx.amount !== -1) {
      amount = parseAmount(cols[idx.amount]);
      const rawType = idx.type !== -1 ? (cols[idx.type] || "").toUpperCase() : "";
      type = rawType.startsWith("C") ? "CR" : "DR";
    }

    const balance =
      idx.balance !== -1 && cols[idx.balance] !== undefined
        ? Number.parseFloat(cols[idx.balance].replace(/[₹$,\s]/g, ""))
        : undefined;

    if (amount > 0) {
      rawRows.push({
        date,
        description,
        type,
        amount,
        balance: Number.isFinite(balance) ? balance : undefined,
      });
    }
  }

  if (rawRows.length === 0) {
    throw new Error("No valid transactions found in CSV.");
  }

  return normalizeTransactions(rawRows);
}

interface AaTransactionNode {
  type?: string;
  amount?: string | number;
  narration?: string;
  description?: string;
  transactionTimestamp?: string;
  valueDate?: string;
  date?: string;
  currentBalance?: string | number;
  balance?: string | number;
}

export function parseAaJsonStatement(payload: unknown): NormalizedTransaction[] {
  const obj = payload as Record<string, unknown>;
  let txList: AaTransactionNode[] = [];

  // RBI Account Aggregator standard shape: Account.Transactions.Transaction[]
  const account = obj?.Account as Record<string, unknown> | undefined;
  const txContainer = account?.Transactions as Record<string, unknown> | undefined;
  if (Array.isArray(txContainer?.Transaction)) {
    txList = txContainer.Transaction as AaTransactionNode[];
  } else if (Array.isArray(obj?.transactions)) {
    txList = obj.transactions as AaTransactionNode[];
  } else if (Array.isArray(payload)) {
    txList = payload as AaTransactionNode[];
  }

  if (!txList.length) {
    throw new Error(
      "Could not find transactions array in Account Aggregator JSON payload."
    );
  }

  const rawRows: RawTransactionInput[] = txList.map((t) => {
    const rawType = String(t.type || "").toUpperCase();
    const type: TransactionType =
      rawType === "CREDIT" || rawType === "CR" ? "CR" : "DR";
    const amount = parseAmount(t.amount);
    const balRaw = t.currentBalance ?? t.balance;
    const balance =
      balRaw !== undefined ? Number.parseFloat(String(balRaw).replace(/[₹$,\s]/g, "")) : undefined;

    return {
      date: String(t.transactionTimestamp || t.valueDate || t.date || ""),
      timestamp: t.transactionTimestamp ? String(t.transactionTimestamp) : undefined,
      description: String(t.narration || t.description || "UPI Transaction"),
      type,
      amount,
      balance: Number.isFinite(balance) ? balance : undefined,
    };
  });

  const normalized = normalizeTransactions(rawRows);
  if (!normalized.length) {
    throw new Error("No valid transactions found in JSON payload.");
  }
  return normalized;
}

/**
 * Parses text lines extracted from a digital Indian bank statement PDF.
 * Merges multi-line wrapped rows, supports DD/MM/YYYY, DD-MM-YYYY, DD-MMM-YYYY,
 * DD MMM YYYY, YYYY-MM-DD, optional value-dates, ref numbers, and 1–3 decimal amount columns.
 */
export function parsePdfLines(lines: string[]): NormalizedTransaction[] {
  const datePrefixRe =
    /^(\d{4}-\d{2}-\d{2}|\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}|\d{1,2}[\s\-][A-Za-z]{3}[\s\-]\d{2,4})\b\s*(.*)$/;

  // Step 1: Merge continuation lines onto their preceding date-prefixed row
  const mergedRows: string[] = [];
  for (const raw of lines) {
    const clean = raw.replace(/\s+/g, " ").trim();
    if (!clean) continue;
    if (datePrefixRe.test(clean)) {
      mergedRows.push(clean);
    } else if (mergedRows.length > 0) {
      // Avoid merging page footers / summary headers into the last row
      if (!/^(page\s+\d+|opening\s+balance|closing\s+balance|statement\s+of)/i.test(clean)) {
        mergedRows[mergedRows.length - 1] += " " + clean;
      }
    }
  }

  const rawRows: RawTransactionInput[] = [];
  const decimalAmtRe = /(?:₹|INR)?\s*([\d,]+\.\d{2})\s*(CR|DR)?/gi;

  for (const row of mergedRows) {
    const dateMatch = row.match(datePrefixRe);
    if (!dateMatch) continue;

    const [, date, rest] = dateMatch;
    const matches = Array.from(rest.matchAll(decimalAmtRe));
    if (matches.length === 0) continue;

    // Description is everything before the first decimal amount
    const firstAmtIdx = matches[0].index ?? rest.length;
    const desc = rest
      .slice(0, firstAmtIdx)
      .replace(/\b\d{1,2}[\/\-]\d{1,2}[\/\-]\d{2,4}\b/g, "")
      .replace(/\b\d{1,2}[\s\-][A-Za-z]{3}[\s\-]\d{2,4}\b/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!desc) continue;

    const tokens = matches.map((m) => ({
      value: parseAmount(m[1]),
      tag: m[2]?.toUpperCase(),
    }));

    let amount = 0;
    let balance: number | undefined;
    let type: TransactionType | undefined;

    if (tokens.length >= 3) {
      const dr = tokens[tokens.length - 3].value;
      const cr = tokens[tokens.length - 2].value;
      balance = tokens[tokens.length - 1].value;
      if (cr > 0 && dr === 0) {
        type = "CR";
        amount = cr;
      } else if (dr > 0 && cr === 0) {
        type = "DR";
        amount = dr;
      } else {
        amount = cr > 0 ? cr : dr;
      }
    } else if (tokens.length === 2) {
      amount = tokens[0].value;
      balance = tokens[1].value;
      if (tokens[0].tag === "CR") type = "CR";
      else if (tokens[0].tag === "DR") type = "DR";
    } else {
      amount = tokens[0].value;
      if (tokens[0].tag === "CR") type = "CR";
      else if (tokens[0].tag === "DR") type = "DR";
    }

    if (!type) {
      const isCredit =
        /\b(cr|credit|salary|stipend|refund|deposit|allowance|payout|neft\s*cr|imps\s*cr|upi\/cr)\b/i.test(
          desc
        );
      type = isCredit ? "CR" : "DR";
    }

    if (amount > 0) {
      rawRows.push({
        date,
        description: desc,
        type,
        amount,
        balance,
      });
    }
  }

  if (rawRows.length === 0) {
    throw new Error(
      "Could not extract tabular transactions from this PDF (scanned/image PDFs are not supported yet). Try CSV or Account Aggregator JSON."
    );
  }

  return normalizeTransactions(rawRows);
}

export function detectFormatAndParse(
  content: string,
  hint?: InputFormat
): NormalizedTransaction[] {
  const trimmed = content.trim();
  if (hint === "aa_json" || hint === "json" || trimmed.startsWith("{") || trimmed.startsWith("[")) {
    return parseAaJsonStatement(JSON.parse(trimmed));
  }
  return parseCsvStatement(trimmed);
}
