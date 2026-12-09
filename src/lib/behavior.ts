import type {
  BehavioralAnomaly,
  BehavioralProfile,
  NormalizedTransaction,
  StatementMetrics,
} from "./types";

function dayDiff(dateA: string, dateB: string): number {
  const a = new Date(dateA).getTime();
  const b = new Date(dateB).getTime();
  if (Number.isNaN(a) || Number.isNaN(b)) return 999;
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

function median(nums: number[]): number {
  if (!nums.length) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

export function analyzeBehavioralPatterns(
  transactions: NormalizedTransaction[],
  metrics: StatementMetrics
): BehavioralProfile {
  const debits = transactions.filter((t) => t.type === "DR");
  const credits = transactions.filter(
    (t) => t.type === "CR" && t.category !== "Refund / Reversal"
  );

  // 1. Payday Burn Rate: % of major inflows (>= ₹2,000) spent within 3 days
  const majorInflows = credits.filter((c) => c.amount >= 2000);
  let totalMajorInflow = 0;
  let spentWithin3Days = 0;

  for (const inf of majorInflows) {
    totalMajorInflow += inf.amount;
    const windowDebits = debits.filter((d) => {
      const diff = dayDiff(inf.date, d.date);
      return diff >= 0 && diff <= 3;
    });
    const windowSum = windowDebits.reduce((s, d) => s + d.amount, 0);
    spentWithin3Days += Math.min(inf.amount, windowSum);
  }

  const paydayBurnPct =
    totalMajorInflow > 0
      ? Math.min(100, Math.round((spentWithin3Days / totalMajorInflow) * 100))
      : 0;
  const paydayBurnStatus: BehavioralProfile["payday_burn_status"] =
    paydayBurnPct >= 75
      ? "HIGH_BURN"
      : paydayBurnPct >= 50
        ? "MODERATE"
        : "DISCIPLINED";

  // 2. Weekend Cash-Drain (%)
  const totalDebitAmt = debits.reduce((s, d) => s + d.amount, 0);
  const weekendAmt = debits
    .filter((d) => {
      const day = new Date(d.date).getDay();
      return day === 0 || day === 6;
    })
    .reduce((s, d) => s + d.amount, 0);
  const weekendSpendPct =
    totalDebitAmt > 0 ? Math.round((weekendAmt / totalDebitAmt) * 100) : 0;

  // 3. Late-Night Impulse (23:00 - 04:00) when timestamps exist (AA JSON / Email)
  const timestampedDebits = debits.filter(
    (d) => d.timestamp && /T\d{2}:\d{2}/.test(d.timestamp)
  );
  let lateNightTxns: number | null = null;
  let lateNightSpend: number | null = null;

  if (timestampedDebits.length > 0) {
    const night = timestampedDebits.filter((d) => {
      const dt = new Date(d.timestamp!);
      if (Number.isNaN(dt.getTime())) return false;
      const hour = dt.getHours();
      return hour >= 23 || hour < 4;
    });
    lateNightTxns = night.length;
    lateNightSpend = Math.round(night.reduce((s, d) => s + d.amount, 0));
  }

  // 4. Subscription & EMI Creep (recurring merchants across transactions)
  const merchantCounts = new Map<string, { count: number; total: number }>();
  for (const d of debits) {
    if (
      d.category === "Utilities & Bills" ||
      d.category === "EMI / Loan" ||
      d.category === "Savings / SIP"
    ) {
      const key = d.description
        .replace(/UPI\/DR\/|IMPS\/DR\/|NEFT\/DR\//gi, "")
        .split(/[\s\/\-]+/)
        .slice(0, 2)
        .join(" ")
        .toUpperCase();
      const prev = merchantCounts.get(key) || { count: 0, total: 0 };
      merchantCounts.set(key, {
        count: prev.count + 1,
        total: prev.total + d.amount,
      });
    }
  }

  const recurringMerchants = Array.from(merchantCounts.entries())
    .filter(([, v]) => v.count >= 2)
    .map(([k]) => k);

  const recurringMonthlySpend =
    Array.from(merchantCounts.entries())
      .filter(([, v]) => v.count >= 2)
      .reduce((s, [, v]) => s + v.total, 0) / Math.max(1, metrics.months_covered);

  const subscriptionCreepPct =
    metrics.avg_monthly_inflow > 0
      ? Math.round((recurringMonthlySpend / metrics.avg_monthly_inflow) * 100)
      : 0;

  // 5. Statistical Anomaly Detection (outlier spends & sharp balance drops)
  const anomalies: BehavioralAnomaly[] = [];
  const medDebit = median(debits.map((d) => d.amount));

  for (const d of debits) {
    if (d.category === "Gaming / High-Risk") {
      anomalies.push({
        date: d.date,
        description: d.description,
        amount: d.amount,
        reason: "High-risk gaming/betting merchant outflow",
        severity: "CRITICAL",
      });
    } else if (d.category === "Fees & Bounces") {
      anomalies.push({
        date: d.date,
        description: d.description,
        amount: d.amount,
        reason: "Return/bounce or minimum-balance penalty",
        severity: "CRITICAL",
      });
    } else if (
      medDebit > 0 &&
      d.amount > medDebit * 2.8 &&
      d.category !== "Rent / PG" &&
      d.category !== "Savings / SIP"
    ) {
      anomalies.push({
        date: d.date,
        description: d.description,
        amount: d.amount,
        reason: `Outlier spend (${(d.amount / medDebit).toFixed(1)}x median debit)`,
        severity: "WARNING",
      });
    }
  }

  // 6. 30-Day Cashflow Forecast
  const avgMonthlyOutflow = Math.round(
    totalDebitAmt / Math.max(1, metrics.months_covered)
  );
  const projectedInflow = metrics.avg_monthly_inflow;
  const projectedOutflow = avgMonthlyOutflow;
  const projectedSurplus = projectedInflow - projectedOutflow;
  const confidence: BehavioralProfile["forecast_30d"]["confidence"] =
    metrics.months_covered >= 3
      ? "HIGH"
      : metrics.months_covered === 2
        ? "MEDIUM"
        : "LOW";

  // 7. Behavioral Archetype & Notes
  let archetype = "Balanced NTC Earner";
  if (metrics.bounce_count > 0 || metrics.gaming_spend_total > 0) {
    archetype = "High-Risk Impulse";
  } else if (paydayBurnPct >= 75) {
    archetype = "Payday Sprinter";
  } else if (metrics.total_savings_sip > 0 && paydayBurnPct < 55) {
    archetype = "Disciplined Saver";
  } else if (metrics.low_buffer_days >= 2) {
    archetype = "Thin-Buffer Juggler";
  }

  const notes: string[] = [];
  notes.push(
    `Payday Burn Rate: ${paydayBurnPct}% of major inflows are spent within 72 hours (${paydayBurnStatus.toLowerCase().replace("_", " ")}).`
  );
  notes.push(
    `Weekend Spend Share: ${weekendSpendPct}% of total debits occur on Sat/Sun.`
  );
  if (lateNightTxns !== null) {
    notes.push(
      `Late-Night Activity (11 PM–4 AM): ${lateNightTxns} transaction(s) totaling ₹${(lateNightSpend || 0).toLocaleString("en-IN")}.`
    );
  }
  if (recurringMerchants.length > 0) {
    notes.push(
      `Recurring Commitments: ${recurringMerchants.join(", ")} (${subscriptionCreepPct}% of monthly inflow).`
    );
  }

  return {
    archetype,
    payday_burn_rate_pct: paydayBurnPct,
    payday_burn_status: paydayBurnStatus,
    weekend_spend_pct: weekendSpendPct,
    late_night_txns: lateNightTxns,
    late_night_spend: lateNightSpend,
    subscription_creep_pct: subscriptionCreepPct,
    recurring_merchants: recurringMerchants,
    anomalies: anomalies.slice(0, 6),
    forecast_30d: {
      projected_inflow: projectedInflow,
      projected_outflow: projectedOutflow,
      projected_surplus: projectedSurplus,
      confidence,
    },
    behavioral_notes: notes,
  };
}
