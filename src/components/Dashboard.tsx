"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, Check, Copy, Search } from "lucide-react";
import { ScoreGauge } from "./ScoreGauge";
import type { SignalStatus, UnderwriteResponse } from "@/lib/types";

type TabId = "score" | "signals" | "breakdown" | "transactions" | "api";

interface DashboardProps {
  report: UnderwriteResponse;
  filename: string;
  formatLabel: string;
  apiKey: string;
  showApiTab?: boolean;
  onReset: () => void;
}

function formatInr(val: number): string {
  return `₹${Math.round(val).toLocaleString("en-IN")}`;
}

function statusBadgeClass(status: SignalStatus): string {
  if (status === "POSITIVE") return "green";
  if (status === "CRITICAL") return "red";
  if (status === "WARNING") return "amber";
  return "";
}

function decisionBadgeClass(hint: UnderwriteResponse["decision_hint"]): string {
  if (hint === "APPROVE") return "green";
  if (hint === "APPROVE_WITH_CAP") return "amber";
  if (hint === "MANUAL_REVIEW") return "yellow";
  return "red";
}

export function Dashboard({
  report,
  filename,
  formatLabel,
  apiKey,
  showApiTab = false,
  onReset,
}: DashboardProps) {
  const [activeTab, setActiveTab] = useState<TabId>("score");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"ALL" | "CR" | "DR">("ALL");
  const [copiedJson, setCopiedJson] = useState(false);
  const [copiedCurl, setCopiedCurl] = useState(false);

  const txns = report.transactions || [];
  const filteredTxns = useMemo(() => {
    const q = search.trim().toLowerCase();
    return txns.filter((t) => {
      if (typeFilter !== "ALL" && t.type !== typeFilter) return false;
      if (!q) return true;
      return (
        t.description.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.date.includes(q)
      );
    });
  }, [txns, search, typeFilter]);

  const apiPayloadJson = useMemo(() => {
    const { transactions: _omit, ...b2bPayload } = report;
    return JSON.stringify(b2bPayload, null, 2);
  }, [report]);

  const curlSnippet = useMemo(() => {
    return `curl -X POST https://your-domain.com/api/v1/score \\
  -H "Content-Type: application/json" \\
  -H "x-api-key: ${apiKey || "cx_sandbox_ntc_2026"}" \\
  -d '{
    "format": "aa_json",
    "include_transactions": false,
    "data": { "Account": { "Transactions": { "Transaction": [] } } }
  }'`;
  }, [apiKey]);

  const copyText = async (text: string, which: "json" | "curl") => {
    await navigator.clipboard.writeText(text);
    if (which === "json") {
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1800);
    } else {
      setCopiedCurl(true);
      setTimeout(() => setCopiedCurl(false), 1800);
    }
  };

  return (
    <section>
      <div className="dash-header">
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span className="badge amber font-mono">{formatLabel}</span>
          <span className="font-mono" style={{ fontSize: 13 }}>
            {filename}
          </span>
          <span style={{ color: "var(--ink3)", fontSize: 12 }}>
            · {report.metrics.total_transactions} transactions ·{" "}
            {report.metrics.months_covered} month(s)
          </span>
        </div>
        <button type="button" className="btn" onClick={onReset}>
          <ArrowLeft size={14} /> New Statement
        </button>
      </div>

      {/* Top Underwriting Decision Strip */}
      <div className="grid-4" style={{ marginBottom: 16 }}>
        <div className="panel" style={{ padding: 14 }}>
          <div className="font-mono" style={{ fontSize: 10, color: "var(--ink3)" }}>
            NTC CASHFLOW SCORE
          </div>
          <div className="font-display" style={{ fontSize: 30, fontWeight: 800, color: "var(--amber)" }}>
            {report.credex_score} <span style={{ fontSize: 14, color: "var(--ink3)" }}>/ 100</span>
          </div>
        </div>
        <div className="panel" style={{ padding: 14 }}>
          <div className="font-mono" style={{ fontSize: 10, color: "var(--ink3)" }}>
            MAX SAFE EMI / MO
          </div>
          <div className="font-display" style={{ fontSize: 30, fontWeight: 800, color: "var(--green)" }}>
            {formatInr(report.max_safe_emi)}
          </div>
        </div>
        <div className="panel" style={{ padding: 14 }}>
          <div className="font-mono" style={{ fontSize: 10, color: "var(--ink3)" }}>
            6-MO STARTER LIMIT
          </div>
          <div className="font-display" style={{ fontSize: 30, fontWeight: 800 }}>
            {formatInr(report.recommended_credit_limit)}
          </div>
        </div>
        <div className="panel" style={{ padding: 14 }}>
          <div className="font-mono" style={{ fontSize: 10, color: "var(--ink3)" }}>
            DECISION HINT
          </div>
          <div style={{ marginTop: 8 }}>
            <span className={`badge font-mono ${decisionBadgeClass(report.decision_hint)}`}>
              {report.decision_hint}
            </span>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="tabs" role="tablist">
        {(
          [
            ["score", "Score"],
            ["signals", `Signals (${report.signals.length})`],
            ["breakdown", "Breakdown"],
            ["transactions", `Transactions (${txns.length})`],
            ...(showApiTab ? ([["api", "API & cURL"]] as [TabId, string][]) : []),
          ] as [TabId, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            className={`tab-btn font-mono ${activeTab === id ? "active" : ""}`}
            onClick={() => setActiveTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: SCORE */}
      {activeTab === "score" && (
        <div className="grid-2">
          <div className="panel" style={{ padding: 20 }}>
            <div className="panel-title font-mono" style={{ marginBottom: 14 }}>
              Score & Deterministic Memo
            </div>
            <ScoreGauge score={report.credex_score} riskTier={report.risk_tier} />
            <p
              style={{
                marginTop: 18,
                padding: 14,
                borderRadius: 6,
                background: "var(--bg3)",
                border: "1px solid var(--border)",
                fontSize: 13,
                color: "var(--ink2)",
              }}
            >
              {report.analyst_summary}
            </p>
            <div style={{ marginTop: 14 }}>
              <div className="font-mono" style={{ fontSize: 10, color: "var(--ink3)", marginBottom: 6 }}>
                AUDITABLE REASON CODES (RBI-READY)
              </div>
              <div className="badge-row">
                {report.reason_codes.map((code) => (
                  <span key={code} className="badge font-mono">
                    {code}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="panel" style={{ padding: 20 }}>
            <div className="panel-title font-mono" style={{ marginBottom: 14 }}>
              Explainable Formula (30 + 25 + 25 + 20 ± Adj)
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
              {report.components.map((c) => {
                const pct = Math.round((c.score / c.maxScore) * 100);
                const color =
                  pct >= 70 ? "var(--green)" : pct >= 45 ? "var(--amber)" : "var(--red)";
                return (
                  <div key={c.key}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: 12,
                        marginBottom: 5,
                      }}
                    >
                      <span style={{ fontWeight: 600 }}>{c.label}</span>
                      <span className="font-mono" style={{ color }}>
                        {c.score} / {c.maxScore}
                      </span>
                    </div>
                    <div className="progress-track">
                      <div
                        className="progress-fill"
                        style={{ width: `${pct}%`, background: color }}
                      />
                    </div>
                    <div style={{ fontSize: 11, color: "var(--ink3)", marginTop: 4 }}>
                      {c.explanation}
                    </div>
                  </div>
                );
              })}
            </div>

            {report.adjustments.length > 0 && (
              <div style={{ marginTop: 18, paddingTop: 14, borderTop: "1px solid var(--border)" }}>
                <div className="font-mono" style={{ fontSize: 10, color: "var(--ink3)", marginBottom: 8 }}>
                  EXPLICIT ADJUSTMENTS
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {report.adjustments.map((adj) => (
                    <div
                      key={adj.code}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 10,
                        fontSize: 12,
                        padding: "8px 10px",
                        borderRadius: 5,
                        background: "var(--bg3)",
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 600 }}>{adj.label}</div>
                        <div style={{ fontSize: 11, color: "var(--ink3)" }}>{adj.reason}</div>
                      </div>
                      <span
                        className={`badge font-mono ${adj.delta >= 0 ? "green" : "red"}`}
                        style={{ alignSelf: "center" }}
                      >
                        {adj.delta >= 0 ? `+${adj.delta}` : adj.delta}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: 8 SIGNALS */}
      {activeTab === "signals" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="grid-2">
            {report.signals.map((sig) => (
              <div key={sig.id} className="panel" style={{ padding: 16 }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                    marginBottom: 8,
                  }}
                >
                  <span className="font-mono" style={{ fontSize: 11, color: "var(--ink3)" }}>
                    {sig.title}
                  </span>
                  <span className={`badge font-mono ${statusBadgeClass(sig.status)}`}>
                    {sig.status}
                  </span>
                </div>
                <div className="font-display" style={{ fontSize: 22, fontWeight: 700, marginBottom: 4 }}>
                  {sig.metric}
                </div>
                <p style={{ fontSize: 12, color: "var(--ink2)" }}>{sig.detail}</p>
              </div>
            ))}
          </div>

          <div className="panel" style={{ padding: 18 }}>
            <div className="panel-title font-mono" style={{ marginBottom: 12 }}>
              Spend Category Distribution
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {report.category_breakdown.map((item) => (
                <div key={item.category}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: 12,
                      marginBottom: 4,
                    }}
                  >
                    <span>
                      {item.category}{" "}
                      <span style={{ color: "var(--ink3)" }}>({item.count} txns)</span>
                    </span>
                    <span className="font-mono">
                      {formatInr(item.amount)} ({item.percentage}%)
                    </span>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill"
                      style={{
                        width: `${Math.min(100, item.percentage)}%`,
                        background:
                          item.category === "Gaming / High-Risk" ||
                          item.category === "Fees & Bounces"
                            ? "var(--red)"
                            : "var(--amber)",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: BREAKDOWN */}
      {activeTab === "breakdown" && (
        <div className="panel" style={{ padding: 20 }}>
          <div className="panel-title font-mono" style={{ marginBottom: 14 }}>
            Statement Underwriting Metrics
          </div>
          <div className="grid-3">
            {[
              ["Avg Monthly Recurring Inflow", formatInr(report.metrics.avg_monthly_inflow)],
              ["Excluded Refunds / Reversals", formatInr(report.metrics.excluded_refunds_total)],
              ["Total Outflows", formatInr(report.metrics.total_outflows)],
              ["Monthly EMI Obligation", formatInr(report.metrics.monthly_emi_obligation)],
              ["Total EMI Outflow", formatInr(report.metrics.total_emi_outflow)],
              ["EMI-to-Inflow Ratio", `${report.metrics.emi_to_inflow_ratio}%`],
              ["Average Balance", formatInr(report.metrics.avg_balance)],
              ["Minimum Balance", formatInr(report.metrics.min_balance)],
              ["Low-Buffer Events (< ₹500)", String(report.metrics.low_buffer_days)],
              ["Bounce / Penalty Count", String(report.metrics.bounce_count)],
              ["Gaming / High-Risk Spend", formatInr(report.metrics.gaming_spend_total)],
              ["Balance Trend", report.metrics.balance_trend.toUpperCase()],
            ].map(([label, value]) => (
              <div
                key={label}
                style={{
                  padding: 12,
                  borderRadius: 6,
                  background: "var(--bg3)",
                  border: "1px solid var(--border)",
                }}
              >
                <div style={{ fontSize: 11, color: "var(--ink3)" }}>{label}</div>
                <div className="font-mono" style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>
                  {value}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: TRANSACTIONS */}
      {activeTab === "transactions" && (
        <div className="panel">
          <div
            className="panel-head"
            style={{ flexWrap: "wrap", justifyContent: "space-between" }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Search size={14} color="var(--ink3)" />
              <input
                type="text"
                className="input-field font-mono"
                placeholder="Search narration, category, date..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ minWidth: 220 }}
              />
            </div>
            <div className="badge-row">
              {(["ALL", "CR", "DR"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`tab-btn font-mono ${typeFilter === t ? "active" : ""}`}
                  style={{ padding: "5px 10px", fontSize: 11 }}
                  onClick={() => setTypeFilter(t)}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div className="table-wrap">
            <table className="txn-table font-mono">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Description</th>
                  <th>Type</th>
                  <th>Amount</th>
                  <th>Balance</th>
                  <th>Category</th>
                </tr>
              </thead>
              <tbody>
                {filteredTxns.map((t, i) => (
                  <tr key={`${t.date}-${i}`}>
                    <td>{t.date}</td>
                    <td className="desc" style={{ fontFamily: "var(--font-barlow), sans-serif" }}>
                      {t.description}
                    </td>
                    <td>
                      <span className={`badge ${t.type === "CR" ? "green" : ""}`}>
                        {t.type}
                      </span>
                    </td>
                    <td style={{ color: t.type === "CR" ? "var(--green)" : "var(--ink)" }}>
                      {t.type === "CR" ? "+" : "-"}
                      {formatInr(t.amount)}
                    </td>
                    <td>{formatInr(t.balance)}</td>
                    <td>
                      <span
                        className={`badge ${
                          t.category === "Gaming / High-Risk" ||
                          t.category === "Fees & Bounces"
                            ? "red"
                            : t.category === "Refund / Reversal"
                              ? "yellow"
                              : ""
                        }`}
                      >
                        {t.category}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="intake-foot font-mono">
            <span>
              Showing {filteredTxns.length} of {txns.length} transactions
            </span>
          </div>
        </div>
      )}

      {/* TAB 5: API & CURL */}
      {activeTab === "api" && (
        <div className="grid-2">
          <div className="panel" style={{ padding: 16 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 10,
              }}
            >
              <span className="panel-title font-mono">
                POST /api/v1/score — Raw B2B JSON Response
              </span>
              <button
                type="button"
                className="btn"
                style={{ padding: "5px 10px", fontSize: 11 }}
                onClick={() => copyText(apiPayloadJson, "json")}
              >
                {copiedJson ? <Check size={13} /> : <Copy size={13} />}
                {copiedJson ? "Copied" : "Copy JSON"}
              </button>
            </div>
            <pre className="code-block font-mono">{apiPayloadJson}</pre>
          </div>

          <div className="panel" style={{ padding: 16 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 10,
              }}
            >
              <span className="panel-title font-mono">
                cURL Integration Snippet
              </span>
              <button
                type="button"
                className="btn"
                style={{ padding: "5px 10px", fontSize: 11 }}
                onClick={() => copyText(curlSnippet, "curl")}
              >
                {copiedCurl ? <Check size={13} /> : <Copy size={13} />}
                {copiedCurl ? "Copied" : "Copy cURL"}
              </button>
            </div>
            <pre className="code-block font-mono">{curlSnippet}</pre>
            <div
              style={{
                marginTop: 14,
                padding: 12,
                borderRadius: 6,
                background: "var(--bg3)",
                border: "1px solid var(--border)",
                fontSize: 12,
                color: "var(--ink2)",
              }}
            >
              <strong>Stateless Guarantee:</strong>{" "}
              <code>POST /api/v1/score</code> processes statements in memory and
              returns only the underwriting decision JSON. Zero PII or bank
              statements are persisted.
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
