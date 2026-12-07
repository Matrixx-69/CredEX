import { describe, expect, it } from "vitest";
import { parseAaJsonStatement, parseCsvStatement } from "./parsers";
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
});
