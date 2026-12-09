import { analyzeBehavioralPatterns } from "./behavior";
import type {
  CategoryBreakdownItem,
  ComponentScore,
  DecisionHint,
  NormalizedTransaction,
  RiskSignal,
  RiskTier,
  ScoreAdjustment,
  StatementMetrics,
  TransactionCategory,
  UnderwriteResponse,
} from "./types";

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}

export function scoreNtcStatement(
  transactions: NormalizedTransaction[],
  options: { includeTransactions?: boolean } = {}
): UnderwriteResponse {
  if (!transactions.length) {
    throw new Error("At least one transaction is required for underwriting.");
  }

  const monthsSet = new Set(transactions.map((t) => t.date.slice(0, 7)));
  const monthsCovered = Math.max(1, monthsSet.size);

  const credits = transactions.filter((t) => t.type === "CR");
  const debits = transactions.filter((t) => t.type === "DR");

  // Exclude refunds/reversals from recurring monthly inflow
  const refunds = credits.filter((t) => t.category === "Refund / Reversal");
  const excludedRefundsTotal = refunds.reduce((s, t) => s + t.amount, 0);
  const recurringCredits = credits.filter(
    (t) => t.category !== "Refund / Reversal"
  );
  const totalRecurringInflow = recurringCredits.reduce((s, t) => s + t.amount, 0);
  const avgMonthlyInflow = totalRecurringInflow / monthsCovered;

  const totalOutflows = debits.reduce((s, t) => s + t.amount, 0);
  const avgMonthlyOutflow = totalOutflows / monthsCovered;

  const emiTxns = debits.filter((t) => t.category === "EMI / Loan");
  const totalEmiOutflow = emiTxns.reduce((s, t) => s + t.amount, 0);
  const monthlyEmiObligation = totalEmiOutflow / monthsCovered;
  const emiToInflowRatio =
    avgMonthlyInflow > 0 ? monthlyEmiObligation / avgMonthlyInflow : 0;

  const savingsTxns = debits.filter((t) => t.category === "Savings / SIP");
  const totalSavingsSip = savingsTxns.reduce((s, t) => s + t.amount, 0);

  const bounceTxns = debits.filter((t) => t.category === "Fees & Bounces");
  const bounceCount = bounceTxns.length;

  const gamingTxns = debits.filter((t) => t.category === "Gaming / High-Risk");
  const gamingSpendTotal = gamingTxns.reduce((s, t) => s + t.amount, 0);

  const billAndRentTxns = debits.filter(
    (t) => t.category === "Utilities & Bills" || t.category === "Rent / PG"
  );

  const balances = transactions.map((t) => t.balance);
  const avgBalance =
    balances.reduce((s, b) => s + b, 0) / Math.max(1, balances.length);
  const minBalance = Math.min(...balances);
  const lowBufferEvents = transactions.filter((t) => t.balance < 500).length;

  // Balance trend: compare first third vs last third average balance
  const sliceSize = Math.max(1, Math.floor(balances.length / 3));
  const earlyAvg =
    balances.slice(0, sliceSize).reduce((s, b) => s + b, 0) / sliceSize;
  const lateAvg =
    balances.slice(-sliceSize).reduce((s, b) => s + b, 0) / sliceSize;
  const trendRatio = earlyAvg > 0 ? (lateAvg - earlyAvg) / earlyAvg : 0;
  const balanceTrend: "improving" | "stable" | "declining" =
    trendRatio > 0.1 ? "improving" : trendRatio < -0.15 ? "declining" : "stable";

  // Months with at least one non-refund credit
  const activeInflowMonths = new Set(
    recurringCredits.map((t) => t.date.slice(0, 7))
  ).size;
  const inflowMonthCoverage = activeInflowMonths / monthsCovered;

  // 1. Component: Inflow Stability (max 30) — calibrated for NTC (₹5k–₹35k+/mo)
  const inflowLevelRatio = clamp(avgMonthlyInflow / 25000, 0, 1);
  const inflowCombinedRatio = clamp(
    inflowLevelRatio * 0.55 + inflowMonthCoverage * 0.45,
    0,
    1
  );
  const inflowScore = round1(inflowCombinedRatio * 30);

  // 2. Component: Cash Buffer & Survival (max 25)
  const bufferRatio =
    avgMonthlyOutflow > 0
      ? clamp(avgBalance / (avgMonthlyOutflow * 0.6), 0, 1)
      : avgBalance > 2000
        ? 1
        : 0.5;
  const lowBufferPenaltyRatio = clamp(
    1 - lowBufferEvents / Math.max(4, transactions.length * 0.35),
    0,
    1
  );
  const trendBonus =
    balanceTrend === "improving" ? 0.1 : balanceTrend === "declining" ? -0.1 : 0;
  const cashBufferRatio = clamp(
    bufferRatio * 0.6 + lowBufferPenaltyRatio * 0.4 + trendBonus,
    0,
    1
  );
  const cashBufferScore = round1(cashBufferRatio * 25);

  // 3. Component: Spend Discipline (max 25)
  const spendToInflow =
    totalRecurringInflow > 0 ? totalOutflows / totalRecurringInflow : 1.2;
  const burnRatio = clamp(1 - Math.max(0, spendToInflow - 0.65) / 0.55, 0, 1);
  const essentialShare =
    totalOutflows > 0
      ? billAndRentTxns.reduce((s, t) => s + t.amount, 0) / totalOutflows
      : 0;
  const disciplineRatio = clamp(
    burnRatio * 0.75 + clamp(essentialShare * 2, 0, 0.25),
    0,
    1
  );
  const spendDisciplineScore = round1(disciplineRatio * 25);

  // 4. Component: Commitment & Conduct (max 20)
  // NTC borrowers with 0 prior EMIs are NOT penalized; deductions apply only for high EMI, bounces, or gaming.
  const emiStress = emiToInflowRatio > 0.3 ? (emiToInflowRatio - 0.3) * 25 : 0;
  const rawConduct = clamp(20 - emiStress - bounceCount * 5, 0, 20);
  const conductScore = round1(rawConduct);

  const components: ComponentScore[] = [
    {
      key: "inflow_stability",
      label: "Inflow Stability",
      score: inflowScore,
      maxScore: 30,
      ratio: round1(inflowScore / 30),
      explanation: `${formatInr(avgMonthlyInflow)}/mo recurring inflow across ${activeInflowMonths}/${monthsCovered} months (refunds excluded).`,
    },
    {
      key: "cash_buffer",
      label: "Cash Buffer & Survival",
      score: cashBufferScore,
      maxScore: 25,
      ratio: round1(cashBufferScore / 25),
      explanation: `Avg balance ${formatInr(avgBalance)}, ${lowBufferEvents} low-buffer (<₹500) events, trend ${balanceTrend}.`,
    },
    {
      key: "spend_discipline",
      label: "Spend Discipline",
      score: spendDisciplineScore,
      maxScore: 25,
      ratio: round1(spendDisciplineScore / 25),
      explanation: `Outflow-to-inflow ratio ${Math.round(spendToInflow * 100)}%, ${billAndRentTxns.length} utility/rent payments.`,
    },
    {
      key: "commitment_conduct",
      label: "Commitment & Conduct",
      score: conductScore,
      maxScore: 20,
      ratio: round1(conductScore / 20),
      explanation:
        emiTxns.length === 0
          ? `Clean NTC profile (no prior EMI burden), ${bounceCount} bounce/penalty events.`
          : `${formatInr(monthlyEmiObligation)}/mo EMI (${Math.round(emiToInflowRatio * 100)}% of inflow), ${bounceCount} bounce events.`,
    },
  ];

  // Explicit, auditable adjustments
  const adjustments: ScoreAdjustment[] = [];
  if (totalSavingsSip > 0) {
    adjustments.push({
      code: "SAVINGS_HABIT_BONUS",
      label: "Active Savings / SIP Habit",
      delta: 3,
      reason: `${formatInr(totalSavingsSip)} allocated to SIP/FD/savings instruments.`,
    });
  }
  if (bounceCount > 0) {
    const penalty = -Math.min(15, bounceCount * 6);
    adjustments.push({
      code: "BOUNCE_PENALTY",
      label: "Bounce / Penalty Charges",
      delta: penalty,
      reason: `${bounceCount} NACH/UPI/minimum-balance penalty charge(s) detected.`,
    });
  }
  if (gamingSpendTotal > 0) {
    const gamingShare = totalOutflows > 0 ? gamingSpendTotal / totalOutflows : 0;
    const penalty = gamingShare > 0.05 ? -10 : -4;
    adjustments.push({
      code: "HIGH_RISK_GAMING",
      label: "High-Risk Gaming / Betting",
      delta: penalty,
      reason: `${formatInr(gamingSpendTotal)} (${Math.round(gamingShare * 100)}% of outflows) spent on gaming/betting apps.`,
    });
  }

  const baseTotal = components.reduce((s, c) => s + c.score, 0);
  const adjTotal = adjustments.reduce((s, a) => s + a.delta, 0);
  const credexScore = round1(clamp(baseTotal + adjTotal, 0, 100));

  const riskTier: RiskTier =
    credexScore >= 78
      ? "LOW"
      : credexScore >= 62
        ? "LOW_MODERATE"
        : credexScore >= 45
          ? "MODERATE"
          : "HIGH";

  let decisionHint: DecisionHint = "APPROVE";
  if (credexScore < 45 || bounceCount >= 2) {
    decisionHint = "DECLINE";
  } else if (credexScore < 62 || gamingSpendTotal > 0 || bounceCount === 1) {
    decisionHint = "MANUAL_REVIEW";
  } else if (credexScore < 78) {
    decisionHint = "APPROVE_WITH_CAP";
  }

  // Max Safe EMI capacity (conservative NTC affordability)
  const disposableMonthly = Math.max(
    0,
    avgMonthlyInflow - avgMonthlyOutflow * 0.75 - monthlyEmiObligation
  );
  const safetyFactor =
    credexScore >= 78 ? 0.45 : credexScore >= 62 ? 0.35 : 0.2;
  const rawSafeEmi =
    decisionHint === "DECLINE"
      ? 0
      : Math.min(
          disposableMonthly * safetyFactor,
          Math.max(0, avgMonthlyInflow * 0.35 - monthlyEmiObligation)
        );
  const maxSafeEmi = Math.max(0, Math.floor(rawSafeEmi / 100) * 100);
  const recommendedCreditLimit = maxSafeEmi * 6;

  // 8 NTC Risk Signals
  const signals: RiskSignal[] = [
    {
      id: "INFLOW_CONSISTENCY",
      title: "INFLOW CONSISTENCY",
      status:
        inflowMonthCoverage >= 0.9 && avgMonthlyInflow >= 10000
          ? "POSITIVE"
          : inflowMonthCoverage >= 0.6
            ? "NEUTRAL"
            : "WARNING",
      metric: `${formatInr(avgMonthlyInflow)}/mo`,
      detail: `${activeInflowMonths} of ${monthsCovered} months had recurring credits (allowance, stipend, or gig payouts).`,
    },
    {
      id: "MONTHLY_EMI_LOAD",
      title: "MONTHLY EMI LOAD",
      status:
        emiTxns.length === 0
          ? "NEUTRAL"
          : emiToInflowRatio <= 0.25
            ? "POSITIVE"
            : emiToInflowRatio <= 0.4
              ? "WARNING"
              : "CRITICAL",
      metric:
        emiTxns.length === 0
          ? "₹0/mo (Clean NTC)"
          : `${formatInr(monthlyEmiObligation)}/mo (${Math.round(emiToInflowRatio * 100)}%)`,
      detail:
        emiTxns.length === 0
          ? "No prior EMI obligations detected—ideal clean slate for first-time BNPL/EMI."
          : `${formatInr(totalEmiOutflow)} total EMI across ${monthsCovered} month(s).`,
    },
    {
      id: "CASH_BUFFER_DAYS",
      title: "LOW-BUFFER STRESS",
      status:
        lowBufferEvents === 0
          ? "POSITIVE"
          : lowBufferEvents <= 2
            ? "WARNING"
            : "CRITICAL",
      metric: `${lowBufferEvents} event(s) < ₹500`,
      detail: `Minimum observed balance: ${formatInr(minBalance)}; average balance: ${formatInr(avgBalance)}.`,
    },
    {
      id: "BOUNCE_CONDUCT",
      title: "BOUNCE & PENALTIES",
      status: bounceCount === 0 ? "POSITIVE" : "CRITICAL",
      metric: `${bounceCount} bounce(s)`,
      detail:
        bounceCount === 0
          ? "Zero NACH/ECS returns, cheque bounces, or minimum-balance penalty fees."
          : "Penalty or return charges detected—strong predictor of early EMI default.",
    },
    {
      id: "GAMING_EXPOSURE",
      title: "GAMING / HIGH-RISK",
      status: gamingSpendTotal === 0 ? "POSITIVE" : "CRITICAL",
      metric: gamingSpendTotal === 0 ? "₹0 detected" : formatInr(gamingSpendTotal),
      detail:
        gamingSpendTotal === 0
          ? "No outflows to fantasy sports, betting, or high-risk gaming platforms."
          : "Outflows to betting/gaming merchants detected.",
    },
    {
      id: "RECURRING_BILLS",
      title: "BILL & RENT DISCIPLINE",
      status: billAndRentTxns.length >= monthsCovered ? "POSITIVE" : "NEUTRAL",
      metric: `${billAndRentTxns.length} payment(s)`,
      detail:
        billAndRentTxns.length > 0
          ? "Consistent telecom, utility, or PG/rent payments act as positive pseudo-credit history."
          : "Few recurring utility or rent payments identified in statement.",
    },
    {
      id: "SAVINGS_HABIT",
      title: "SAVINGS / SIP HABIT",
      status: totalSavingsSip > 0 ? "POSITIVE" : "NEUTRAL",
      metric: totalSavingsSip > 0 ? formatInr(totalSavingsSip) : "None observed",
      detail:
        totalSavingsSip > 0
          ? "Active SIP, RD, or micro-savings transfers indicate forward financial planning."
          : "No SIP or savings transfers observed (common for early-stage NTC users).",
    },
    {
      id: "BALANCE_TRAJECTORY",
      title: "BALANCE TRAJECTORY",
      status:
        balanceTrend === "improving"
          ? "POSITIVE"
          : balanceTrend === "stable"
            ? "NEUTRAL"
            : "WARNING",
      metric: balanceTrend.toUpperCase(),
      detail: `Average balance moved from ${formatInr(earlyAvg)} early in period to ${formatInr(lateAvg)} recently.`,
    },
  ];

  // Auditable reason codes & red flags
  const reasonCodes: string[] = [];
  const redFlags: string[] = [];

  if (inflowMonthCoverage >= 0.8) reasonCodes.push("REGULAR_INFLOWS");
  else reasonCodes.push("IRREGULAR_INFLOWS");

  if (bounceCount === 0) reasonCodes.push("ZERO_BOUNCES");
  else {
    reasonCodes.push("BOUNCE_DETECTED");
    redFlags.push(`BOUNCE_CHARGES (${bounceCount})`);
  }

  if (emiTxns.length === 0) reasonCodes.push("NO_PRIOR_EMI_NEUTRAL");
  else if (emiToInflowRatio > 0.35) {
    reasonCodes.push("HIGH_EMI_BURDEN");
    redFlags.push(`HIGH_EMI_RATIO (${Math.round(emiToInflowRatio * 100)}%)`);
  }

  if (gamingSpendTotal > 0) {
    reasonCodes.push("GAMING_EXPOSURE");
    redFlags.push(`GAMING_SPEND (${formatInr(gamingSpendTotal)})`);
  }
  if (lowBufferEvents >= 3) {
    reasonCodes.push("FREQUENT_LOW_BUFFER");
    redFlags.push(`LOW_BALANCE_EVENTS (${lowBufferEvents})`);
  }
  if (totalSavingsSip > 0) reasonCodes.push("ACTIVE_SAVINGS_HABIT");
  if (excludedRefundsTotal > 0) reasonCodes.push("REFUNDS_EXCLUDED_FROM_INFLOW");

  // Deterministic, explainable analyst summary (zero external LLM)
  const summaryParts: string[] = [
    `NTC Cashflow Score is ${credexScore}/100 (${riskTier.replace("_", " ")} RISK), supporting a recommended starter EMI cap of ${formatInr(maxSafeEmi)}/mo (up to ${formatInr(recommendedCreditLimit)} 6-month limit).`,
    `Recurring inflows average ${formatInr(avgMonthlyInflow)}/mo across ${monthsCovered} month(s)${excludedRefundsTotal > 0 ? ` (after excluding ${formatInr(excludedRefundsTotal)} in refunds)` : ""}, with an average balance of ${formatInr(avgBalance)} (${balanceTrend} trend).`,
    redFlags.length === 0
      ? `Clean conduct profile: zero bounces, zero high-risk gaming outflows, and ${emiTxns.length === 0 ? "no prior EMI burden" : `${formatInr(monthlyEmiObligation)}/mo existing EMI`}.`
      : `Risk flags require attention before approval: ${redFlags.join(", ")}.`,
  ];

  // Category breakdown
  const catMap = new Map<
    TransactionCategory,
    { amount: number; count: number }
  >();
  for (const t of debits) {
    const prev = catMap.get(t.category) || { amount: 0, count: 0 };
    catMap.set(t.category, {
      amount: prev.amount + t.amount,
      count: prev.count + 1,
    });
  }

  const categoryBreakdown: CategoryBreakdownItem[] = Array.from(catMap.entries())
    .map(([category, data]) => ({
      category,
      amount: Math.round(data.amount),
      count: data.count,
      percentage:
        totalOutflows > 0
          ? round1((data.amount / totalOutflows) * 100)
          : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const metrics: StatementMetrics = {
    total_transactions: transactions.length,
    credit_count: credits.length,
    debit_count: debits.length,
    months_covered: monthsCovered,
    avg_monthly_inflow: Math.round(avgMonthlyInflow),
    excluded_refunds_total: Math.round(excludedRefundsTotal),
    total_outflows: Math.round(totalOutflows),
    monthly_emi_obligation: Math.round(monthlyEmiObligation),
    total_emi_outflow: Math.round(totalEmiOutflow),
    emi_to_inflow_ratio: round1(emiToInflowRatio * 100),
    total_savings_sip: Math.round(totalSavingsSip),
    avg_balance: Math.round(avgBalance),
    min_balance: Math.round(minBalance),
    low_buffer_days: lowBufferEvents,
    bounce_count: bounceCount,
    gaming_spend_total: Math.round(gamingSpendTotal),
    balance_trend: balanceTrend,
  };

  const behavioral = analyzeBehavioralPatterns(transactions, metrics);

  return {
    schema_version: "1.0",
    mode: "NTC_THIN_FILE",
    stateless: true,
    credex_score: credexScore,
    risk_tier: riskTier,
    decision_hint: decisionHint,
    max_safe_emi: maxSafeEmi,
    recommended_credit_limit: recommendedCreditLimit,
    reason_codes: reasonCodes,
    red_flags: redFlags,
    analyst_summary: summaryParts.join(" "),
    components,
    adjustments,
    signals,
    metrics,
    behavioral,
    category_breakdown: categoryBreakdown,
    ...(options.includeTransactions ? { transactions } : {}),
  };
}
