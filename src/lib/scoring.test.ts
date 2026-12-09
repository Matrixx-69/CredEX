import { describe, expect, it } from "vitest";
import { parseBankEmails, SIMULATED_BANK_EMAILS } from "./email-parser";
import { parseAaJsonStatement, parseCsvStatement, parsePdfLines } from "./parsers";
import { SAMPLE_PROFILES } from "./samples";
import { scoreNtcStatement } from "./scoring";

describe("CREDEX NTC Scoring Engine", () => {
  it("scores clean NTC student/freelancer and excludes refunds from recurring inflow", () => {
    const arjun = SAMPLE_PROFILES[0];
    const txns = parseCsvStatement(arjun.payload);
    expect(txns.length).toBe(24);
    expect(txns.every((t) => t.type === "CR" || t.type === "DR")).toBe(true);

    const report = scoreNtcStatement(txns);
    expect(report.signals.length).toBe(8);
    expect(report.metrics.excluded_refunds_total).toBe(650);
    expect(report.metrics.bounce_count).toBe(0);
    expect(report.metrics.monthly_emi_obligation).toBe(0);
    expect(report.reason_codes).toContain("NO_PRIOR_EMI_NEUTRAL");
    expect(report.reason_codes).toContain("REFUNDS_EXCLUDED_FROM_INFLOW");
    expect(report.credex_score).toBeGreaterThanOrEqual(75);
    expect(report.max_safe_emi).toBeGreaterThan(0);
  });

  it("flags gaming, bounces, and divides multi-month EMI properly on AA JSON", () => {
    const rohan = SAMPLE_PROFILES[1];
    const txns = parseAaJsonStatement(JSON.parse(rohan.payload));
    const report = scoreNtcStatement(txns);

    expect(report.metrics.months_covered).toBe(2);
    expect(report.metrics.total_emi_outflow).toBe(6400);
    expect(report.metrics.monthly_emi_obligation).toBe(3200);
    expect(report.metrics.bounce_count).toBe(2);
    expect(report.metrics.gaming_spend_total).toBe(9500);
    expect(report.decision_hint).toBe("DECLINE");
    expect(report.max_safe_emi).toBe(0);
    expect(report.red_flags.length).toBeGreaterThanOrEqual(2);
  });

  it("parses Indian bank PDF text lines with wrapped rows, DD-MMM-YYYY, ref numbers, and 3-column amounts", () => {
    const lines = [
      "02/11/2026 UPI/CR/PAPA ALLOWANCE 000043129812 02/11/2026 0.00 12,000.00 14,500.00",
      "04-Nov-2026 UPI/DR/PG RENT",
      "HOSTEL ROOM 204 5,500.00 9,000.00",
      "06-11-2026 UPI/DR/JIO PREPAID 299.00 DR 8,701.00",
    ];
    const txns = parsePdfLines(lines);
    expect(txns.length).toBe(3);
    expect(txns[0].type).toBe("CR");
    expect(txns[0].amount).toBe(12000);
    expect(txns[1].type).toBe("DR");
    expect(txns[1].amount).toBe(5500);
    expect(txns[2].type).toBe("DR");
    expect(txns[2].amount).toBe(299);
  });

  it("parses simulated bank alert emails and computes behavioral patterns (including late-night impulse)", () => {
    const { transactions, emails_parsed } = parseBankEmails(SIMULATED_BANK_EMAILS);
    expect(emails_parsed).toBe(12);
    expect(transactions.length).toBe(12);

    const report = scoreNtcStatement(transactions);
    expect(report.behavioral.payday_burn_rate_pct).toBeGreaterThanOrEqual(0);
    expect(report.behavioral.late_night_txns).toBe(2); // 23:45 Zomato + 00:35 Amazon
    expect(report.behavioral.recurring_merchants.length).toBeGreaterThanOrEqual(2);
    expect(report.behavioral.forecast_30d.projected_inflow).toBeGreaterThan(0);
  });
});
