export type TransactionType = "CR" | "DR";

export type TransactionCategory =
  | "Inflow / Allowance"
  | "Gig / Stipend"
  | "Refund / Reversal"
  | "EMI / Loan"
  | "Rent / PG"
  | "Utilities & Bills"
  | "Groceries & Food"
  | "Shopping"
  | "Savings / SIP"
  | "Cash / ATM"
  | "Gaming / High-Risk"
  | "Fees & Bounces"
  | "Transfers / UPI"
  | "Miscellaneous";

export interface RawTransactionInput {
  date: string;
  timestamp?: string;
  description: string;
  type?: TransactionType;
  amount: number;
  balance?: number;
}

export interface NormalizedTransaction {
  date: string;
  timestamp?: string;
  description: string;
  type: TransactionType;
  amount: number;
  balance: number;
  category: TransactionCategory;
  flags: string[];
}

export type RiskTier = "LOW" | "LOW_MODERATE" | "MODERATE" | "HIGH";
export type DecisionHint =
  | "APPROVE"
  | "APPROVE_WITH_CAP"
  | "MANUAL_REVIEW"
  | "DECLINE";

export type SignalStatus = "POSITIVE" | "NEUTRAL" | "WARNING" | "CRITICAL";

export interface RiskSignal {
  id: string;
  title: string;
  status: SignalStatus;
  metric: string;
  detail: string;
}

export interface ComponentScore {
  key: string;
  label: string;
  score: number;
  maxScore: number;
  ratio: number;
  explanation: string;
}

export interface ScoreAdjustment {
  code: string;
  label: string;
  delta: number;
  reason: string;
}

export interface CategoryBreakdownItem {
  category: TransactionCategory;
  amount: number;
  percentage: number;
  count: number;
}

export interface StatementMetrics {
  total_transactions: number;
  credit_count: number;
  debit_count: number;
  months_covered: number;
  avg_monthly_inflow: number;
  excluded_refunds_total: number;
  total_outflows: number;
  monthly_emi_obligation: number;
  total_emi_outflow: number;
  emi_to_inflow_ratio: number;
  total_savings_sip: number;
  avg_balance: number;
  min_balance: number;
  low_buffer_days: number;
  bounce_count: number;
  gaming_spend_total: number;
  balance_trend: "improving" | "stable" | "declining";
}

export interface BehavioralAnomaly {
  date: string;
  description: string;
  amount: number;
  reason: string;
  severity: "WARNING" | "CRITICAL";
}

export interface BehavioralProfile {
  archetype: string;
  payday_burn_rate_pct: number;
  payday_burn_status: "DISCIPLINED" | "MODERATE" | "HIGH_BURN";
  weekend_spend_pct: number;
  late_night_txns: number | null;
  late_night_spend: number | null;
  subscription_creep_pct: number;
  recurring_merchants: string[];
  anomalies: BehavioralAnomaly[];
  forecast_30d: {
    projected_inflow: number;
    projected_outflow: number;
    projected_surplus: number;
    confidence: "HIGH" | "MEDIUM" | "LOW";
  };
  behavioral_notes: string[];
}

export interface UnderwriteResponse {
  schema_version: "1.0";
  mode: "NTC_THIN_FILE";
  stateless: true;
  credex_score: number;
  risk_tier: RiskTier;
  decision_hint: DecisionHint;
  max_safe_emi: number;
  recommended_credit_limit: number;
  reason_codes: string[];
  red_flags: string[];
  analyst_summary: string;
  components: ComponentScore[];
  adjustments: ScoreAdjustment[];
  signals: RiskSignal[];
  metrics: StatementMetrics;
  behavioral: BehavioralProfile;
  category_breakdown: CategoryBreakdownItem[];
  transactions?: NormalizedTransaction[];
}

export type InputFormat = "csv" | "aa_json" | "pdf" | "json" | "email";
