import { normalizeTransactions } from "./parsers";
import type { NormalizedTransaction, RawTransactionInput } from "./types";

export interface BankEmailMessage {
  id: string;
  from: string;
  subject: string;
  body: string;
  receivedAt: string; // ISO timestamp
}

const AMOUNT_RE =
  /(?:Rs\.?|INR|₹)\s*([\d,]+(?:\.\d{1,2})?)/i;
const BALANCE_RE =
  /(?:Avl\.?\s*Bal(?:ance)?|Available\s*Bal(?:ance)?|Bal(?:ance)?)\s*(?:is|:)?\s*(?:Rs\.?|INR|₹)?\s*([\d,]+(?:\.\d{1,2})?)/i;
const ACCOUNT_PHRASE_RE = /\b(?:from|in|to)\s+A\/c\s+[A-Z0-9*X]+/gi;
const MERCHANT_RE =
  /(?:towards|to|at|from|by|Info[:\s]+)\s+([A-Za-z0-9][A-Za-z0-9\s\/\.\-\*@]{2,38})(?=\s+(?:on|via|Ref|UPI|Avl|Available|Bal|$))/i;

function parseNum(s: string): number {
  const n = Number.parseFloat(s.replace(/,/g, ""));
  return Number.isFinite(n) ? n : 0;
}

export function parseBankEmails(
  emails: BankEmailMessage[]
): { transactions: NormalizedTransaction[]; emails_parsed: number } {
  const rawRows: RawTransactionInput[] = [];

  for (const email of emails) {
    const text = `${email.subject} ${email.body}`.replace(/\s+/g, " ").trim();

    const isCredit =
      /\b(credited|received|deposited|refunded|payout)\b/i.test(text);
    const isDebit =
      /\b(debited|spent|withdrawn|paid|deducted|charged|bounce|penalty)\b/i.test(
        text
      );

    if (!isCredit && !isDebit) continue;

    // Extract transaction amount (first Rs/INR/₹ match that isn't the balance)
    const balMatch = text.match(BALANCE_RE);
    const textWithoutBal = balMatch
      ? text.replace(balMatch[0], " ")
      : text;

    const amtMatch = textWithoutBal.match(AMOUNT_RE);
    if (!amtMatch) continue;

    const amount = parseNum(amtMatch[1]);
    if (amount <= 0) continue;

    const balance = balMatch ? parseNum(balMatch[1]) : undefined;
    const cleanedForMerchant = textWithoutBal.replace(ACCOUNT_PHRASE_RE, " ").replace(/\s+/g, " ");
    const merchMatch = cleanedForMerchant.match(MERCHANT_RE);
    const description = merchMatch
      ? merchMatch[1].trim()
      : email.subject.replace(/^Fwd:\s*|^Re:\s*/i, "").slice(0, 48);

    rawRows.push({
      date: email.receivedAt.slice(0, 10),
      timestamp: email.receivedAt,
      description,
      type: isCredit && !isDebit ? "CR" : "DR",
      amount,
      balance,
    });
  }

  return {
    transactions: normalizeTransactions(rawRows),
    emails_parsed: rawRows.length,
  };
}

export const SIMULATED_BANK_EMAILS: BankEmailMessage[] = [
  {
    id: "em-1",
    from: "alerts@hdfcbank.net",
    subject: "HDFC Bank: Rs 12,000.00 credited to A/c XX4410",
    body: "Dear Customer, Rs. 12,000.00 has been credited to your account XX4410 from PAPA ALLOWANCE on 2026-10-02. Avl Bal: Rs. 14,500.00",
    receivedAt: "2026-10-02T10:15:00+05:30",
  },
  {
    id: "em-2",
    from: "alerts@hdfcbank.net",
    subject: "UPI Alert: Rs 6,000.00 debited",
    body: "Rs. 6,000.00 debited from A/c XX4410 towards PG RENT HOSTEL on 2026-10-04. Available Balance: Rs. 8,500.00",
    receivedAt: "2026-10-04T11:30:00+05:30",
  },
  {
    id: "em-3",
    from: "alerts@hdfcbank.net",
    subject: "HDFC Bank: Rs 1,500.00 debited via UPI",
    body: "INR 1,500.00 debited from A/c XX4410 to GROWW SIP MUTUAL FUND on 2026-10-07. Avl Bal: Rs. 7,000.00",
    receivedAt: "2026-10-07T09:10:00+05:30",
  },
  {
    id: "em-4",
    from: "alerts@hdfcbank.net",
    subject: "UPI Alert: Rs 480.00 debited",
    body: "Rs. 480.00 debited from A/c XX4410 to ZOMATO ORDER on 2026-10-11. Avl Bal: Rs. 6,520.00",
    receivedAt: "2026-10-11T23:45:00+05:30",
  },
  {
    id: "em-5",
    from: "alerts@hdfcbank.net",
    subject: "Credit Alert: Rs 8,500.00 received",
    body: "INR 8,500.00 credited to A/c XX4410 from UPWORK FREELANCE PAYOUT on 2026-10-15. Avl Bal: Rs. 15,020.00",
    receivedAt: "2026-10-15T16:20:00+05:30",
  },
  {
    id: "em-6",
    from: "alerts@hdfcbank.net",
    subject: "UPI Alert: Rs 299.00 debited",
    body: "Rs. 299.00 debited from A/c XX4410 to JIO PREPAID RECHARGE on 2026-10-18. Avl Bal: Rs. 14,721.00",
    receivedAt: "2026-10-18T14:00:00+05:30",
  },
  {
    id: "em-7",
    from: "alerts@hdfcbank.net",
    subject: "HDFC Bank: Rs 12,000.00 credited to A/c XX4410",
    body: "Rs. 12,000.00 has been credited to A/c XX4410 from PAPA ALLOWANCE on 2026-11-02. Avl Bal: Rs. 26,721.00",
    receivedAt: "2026-11-02T10:05:00+05:30",
  },
  {
    id: "em-8",
    from: "alerts@hdfcbank.net",
    subject: "UPI Alert: Rs 6,000.00 debited",
    body: "Rs. 6,000.00 debited from A/c XX4410 towards PG RENT HOSTEL on 2026-11-04. Avl Bal: Rs. 20,721.00",
    receivedAt: "2026-11-04T12:15:00+05:30",
  },
  {
    id: "em-9",
    from: "alerts@hdfcbank.net",
    subject: "HDFC Bank: Rs 1,500.00 debited via UPI",
    body: "INR 1,500.00 debited from A/c XX4410 to GROWW SIP MUTUAL FUND on 2026-11-07. Avl Bal: Rs. 19,221.00",
    receivedAt: "2026-11-07T09:12:00+05:30",
  },
  {
    id: "em-10",
    from: "alerts@hdfcbank.net",
    subject: "UPI Alert: Rs 1,290.00 debited",
    body: "Rs. 1,290.00 debited from A/c XX4410 to AMAZON SHOPPING on 2026-11-14. Avl Bal: Rs. 17,931.00",
    receivedAt: "2026-11-14T00:35:00+05:30",
  },
  {
    id: "em-11",
    from: "alerts@hdfcbank.net",
    subject: "Credit Alert: Rs 9,200.00 received",
    body: "INR 9,200.00 credited to A/c XX4410 from FIVERR GIG PAYOUT on 2026-11-16. Avl Bal: Rs. 27,131.00",
    receivedAt: "2026-11-16T18:40:00+05:30",
  },
  {
    id: "em-12",
    from: "alerts@hdfcbank.net",
    subject: "UPI Alert: Rs 299.00 debited",
    body: "Rs. 299.00 debited from A/c XX4410 to JIO PREPAID RECHARGE on 2026-11-18. Avl Bal: Rs. 26,832.00",
    receivedAt: "2026-11-18T15:10:00+05:30",
  },
];
