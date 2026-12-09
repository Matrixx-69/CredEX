"use client";

import { useEffect, useRef, useState } from "react";
import {
  Code2,
  FileUp,
  KeyRound,
  Mail,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { Dashboard } from "@/components/Dashboard";
import { extractTransactionsFromPdf } from "@/lib/pdf-client";
import { SAMPLE_PROFILES, type SampleProfile } from "@/lib/samples";
import type { UnderwriteResponse } from "@/lib/types";

export default function HomePage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [engineOnline, setEngineOnline] = useState<boolean | null>(null);
  const [devMode, setDevMode] = useState(false);
  const [intakeMode, setIntakeMode] = useState<"file" | "email">("file");
  const [emailStatus, setEmailStatus] = useState<{
    oauth_configured: boolean;
    gmail_connected: boolean;
  }>({ oauth_configured: false, gmail_connected: false });
  const [apiKey, setApiKey] = useState("cx_sandbox_ntc_2026");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  const [report, setReport] = useState<UnderwriteResponse | null>(null);
  const [activeFile, setActiveFile] = useState<{
    filename: string;
    formatLabel: string;
  } | null>(null);

  useEffect(() => {
    fetch("/api/v1/health")
      .then((res) => setEngineOnline(res.ok))
      .catch(() => setEngineOnline(false));

    fetch("/api/v1/email/status")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          setEmailStatus({
            oauth_configured: Boolean(data.oauth_configured),
            gmail_connected: Boolean(data.gmail_connected),
          });
        }
      })
      .catch(() => {});

    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      if (params.get("email_connected") === "1") {
        setIntakeMode("email");
      }
    }
  }, []);

  async function handleEmailSync(mode: "simulated" | "gmail") {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/email/sync", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey.trim(),
        },
        body: JSON.stringify({ mode, include_transactions: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Email sync failed (${res.status})`);
      }
      setReport(data.report as UnderwriteResponse);
      setActiveFile({
        filename:
          mode === "gmail"
            ? `gmail_inbox (${data.emails_parsed} bank alerts)`
            : `simulated_bank_inbox (${data.emails_parsed} alerts)`,
        formatLabel: mode === "gmail" ? "GMAIL SYNC" : "EMAIL DEMO",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to sync emails.");
    } finally {
      setLoading(false);
    }
  }

  async function callScoreApi(body: Record<string, unknown>, filename: string, formatLabel: string) {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/score", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey.trim(),
        },
        body: JSON.stringify({ ...body, include_transactions: true }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `API returned ${res.status}`);
      }

      setReport(data as UnderwriteResponse);
      setActiveFile({ filename, formatLabel });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to process statement.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSample(sample: SampleProfile) {
    await callScoreApi(
      {
        format: sample.format,
        data: sample.format === "aa_json" ? JSON.parse(sample.payload) : sample.payload,
      },
      sample.filename,
      sample.format === "aa_json" ? "AA JSON" : "CSV"
    );
  }

  async function handleFile(file: File) {
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!["csv", "json", "pdf"].includes(ext)) {
      setError("Please upload a .csv, .json (Account Aggregator), or digital .pdf bank statement.");
      return;
    }

    setError(null);
    if (ext === "pdf") {
      setLoading(true);
      try {
        const transactions = await extractTransactionsFromPdf(file);
        await callScoreApi({ transactions }, file.name, "PDF (LOCAL)");
      } catch (err) {
        setLoading(false);
        setError(
          err instanceof Error
            ? err.message
            : "Could not parse PDF locally. Try CSV or Account Aggregator JSON."
        );
      }
      return;
    }

    const text = await file.text();
    if (ext === "json") {
      try {
        const parsed = JSON.parse(text);
        await callScoreApi({ format: "aa_json", data: parsed }, file.name, "AA JSON");
      } catch {
        setError("Invalid JSON file.");
      }
      return;
    }

    await callScoreApi({ format: "csv", data: text }, file.name, "CSV");
  }

  return (
    <div>
      {/* Topbar */}
      <header className="topbar">
        <div className="container topbar-inner">
          <div className="brand">
            <div className="brand-mark font-mono">CX</div>
            <span className="brand-name font-display">CREDEX</span>
            <span className="brand-tag font-mono">NTC UNDERWRITING API</span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button
              type="button"
              className={`tab-btn font-mono ${devMode ? "active" : ""}`}
              style={{ padding: "5px 10px", fontSize: 11, display: "inline-flex", alignItems: "center", gap: 5 }}
              onClick={() => setDevMode((v) => !v)}
              title="Toggle API Key & cURL Developer View"
            >
              <Code2 size={13} />
              {devMode ? "DEV MODE: ON" : "DEV MODE"}
            </button>
            <div
              className={`status-pill font-mono ${
                engineOnline === false ? "offline" : ""
              }`}
            >
              <span className="status-dot" />
              {engineOnline === null
                ? "CHECKING ENGINE..."
                : engineOnline
                  ? "ENGINE ONLINE · ZERO AI API"
                  : "ENGINE OFFLINE"}
            </div>
          </div>
        </div>
      </header>

      <main className="container">
        {report && activeFile ? (
          <Dashboard
            key={activeFile.filename + report.credex_score}
            report={report}
            filename={activeFile.filename}
            formatLabel={activeFile.formatLabel}
            apiKey={apiKey}
            showApiTab={devMode}
            onReset={() => {
              setReport(null);
              setActiveFile(null);
              setError(null);
            }}
          />
        ) : (
          <>
            {/* Compact Hero so CTA stays above the fold */}
            <section className="hero">
              <div className="eyebrow font-mono">
                NEW-TO-CREDIT (18+) UNDERWRITING ENGINE
              </div>
              <h1 className="hero-title font-display">
                CASHFLOW <span>CREDIT SCORE.</span>
              </h1>
              <p className="hero-sub">
                Score 18+ thin-file and first-time EMI borrowers with zero CIBIL
                history. Deterministic, RBI-explainable underwriting from{" "}
                <strong>CSV</strong>, <strong>Account Aggregator JSON</strong>
                , or <strong>Digital PDF</strong>—with{" "}
                <strong>Max Safe EMI</strong> output.
              </p>

              <div className="kpi-strip">
                <div className="kpi-item">
                  <div className="kpi-val font-display">8 Signals</div>
                  <div className="kpi-lbl font-mono">NTC Risk Checks</div>
                </div>
                <div className="kpi-item">
                  <div className="kpi-val font-display">CSV + AA + PDF</div>
                  <div className="kpi-lbl font-mono">Input Formats</div>
                </div>
                <div className="kpi-item">
                  <div className="kpi-val font-display">&lt;1s</div>
                  <div className="kpi-lbl font-mono">Deterministic API</div>
                </div>
                <div className="kpi-item">
                  <div className="kpi-val font-display">0 Stored</div>
                  <div className="kpi-lbl font-mono">Stateless & Zero AI</div>
                </div>
              </div>

              {/* Intake Sandbox Panel */}
              <div className="panel">
                <div className="panel-head" style={{ flexWrap: "wrap" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <button
                      type="button"
                      className={`tab-btn font-mono ${intakeMode === "file" ? "active" : ""}`}
                      style={{ padding: "5px 11px", fontSize: 11 }}
                      onClick={() => {
                        setIntakeMode("file");
                        setError(null);
                      }}
                    >
                      Statement Upload
                    </button>
                    <button
                      type="button"
                      className={`tab-btn font-mono ${intakeMode === "email" ? "active" : ""}`}
                      style={{
                        padding: "5px 11px",
                        fontSize: 11,
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 5,
                      }}
                      onClick={() => {
                        setIntakeMode("email");
                        setError(null);
                      }}
                    >
                      <Mail size={12} /> Email Connect
                    </button>
                  </div>
                  <div className="badge-row font-mono">
                    <span className="badge amber">CSV</span>
                    <span className="badge green">AA JSON</span>
                    <span className="badge">PDF</span>
                    <span className="badge amber">EMAIL + AI</span>
                  </div>
                </div>

                {intakeMode === "file" ? (
                  <div
                    className={`dropzone ${dragging ? "dragging" : ""}`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragging(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) void handleFile(file);
                    }}
                  >
                    <FileUp
                      size={28}
                      color="var(--amber)"
                      style={{ margin: "0 auto 8px" }}
                    />
                    <div
                      className="font-display"
                      style={{ fontSize: 22, fontWeight: 700 }}
                    >
                      DROP BANK STATEMENT OR AA JSON HERE
                    </div>
                    <p style={{ fontSize: 13, color: "var(--ink2)", marginTop: 4 }}>
                      Supports Indian bank CSVs, RBI Account Aggregator JSON, and
                      digital PDFs (parsed locally in-browser).
                    </p>

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".csv,.json,.pdf"
                      hidden
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleFile(file);
                        e.target.value = "";
                      }}
                    />

                    <div className="btn-row">
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={loading}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        {loading ? "Scoring..." : "Select Statement File"}
                      </button>
                      {SAMPLE_PROFILES.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          className="btn"
                          disabled={loading}
                          onClick={() => void handleSample(s)}
                        >
                          <Zap size={14} color="var(--amber)" />
                          {s.label}
                        </button>
                      ))}
                    </div>

                    {error && (
                      <div
                        className="font-mono"
                        style={{
                          marginTop: 14,
                          padding: "9px 12px",
                          borderRadius: 5,
                          background: "var(--red-dim)",
                          border: "1px solid rgba(255,69,69,0.4)",
                          color: "var(--red)",
                          fontSize: 12,
                        }}
                      >
                        ⚠ {error}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="dropzone">
                    <Mail
                      size={28}
                      color="var(--amber)"
                      style={{ margin: "0 auto 8px" }}
                    />
                    <div
                      className="font-display"
                      style={{ fontSize: 22, fontWeight: 700 }}
                    >
                      AUTO-READ BANK ALERT EMAILS
                    </div>
                    <p
                      style={{
                        fontSize: 13,
                        color: "var(--ink2)",
                        marginTop: 4,
                        maxWidth: 580,
                        marginInline: "auto",
                      }}
                    >
                      Connect a read-only Gmail inbox (<code>gmail.readonly</code>)
                      or test with our simulated bank inbox. CREDEX extracts debit/credit
                      alerts &amp; timestamps in memory—zero emails are stored.
                    </p>

                    <div className="btn-row">
                      {emailStatus.gmail_connected ? (
                        <>
                          <button
                            type="button"
                            className="btn btn-primary"
                            disabled={loading}
                            onClick={() => void handleEmailSync("gmail")}
                          >
                            <Sparkles size={14} />
                            {loading ? "Scanning Gmail..." : "Scan Gmail & Score"}
                          </button>
                          <button
                            type="button"
                            className="btn"
                            onClick={async () => {
                              await fetch("/api/v1/email/disconnect", {
                                method: "POST",
                              });
                              setEmailStatus((s) => ({
                                ...s,
                                gmail_connected: false,
                              }));
                            }}
                          >
                            Disconnect Gmail
                          </button>
                        </>
                      ) : (
                        <a
                          href="/api/v1/email/auth"
                          className="btn btn-primary"
                          style={{ textDecoration: "none" }}
                          onClick={(e) => {
                            if (!emailStatus.oauth_configured) {
                              e.preventDefault();
                              setError(
                                "Live Gmail OAuth requires GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET env vars on your server. Use the Simulated Bank Inbox button to test right now!"
                              );
                            }
                          }}
                        >
                          <Mail size={14} />
                          Connect Gmail (Read-Only)
                        </a>
                      )}

                      <button
                        type="button"
                        className="btn"
                        disabled={loading}
                        onClick={() => void handleEmailSync("simulated")}
                      >
                        <Zap size={14} color="var(--amber)" />
                        Test Simulated Bank Inbox (12 Alerts)
                      </button>
                    </div>

                    {error && (
                      <div
                        className="font-mono"
                        style={{
                          marginTop: 14,
                          padding: "9px 12px",
                          borderRadius: 5,
                          background: "var(--red-dim)",
                          border: "1px solid rgba(255,69,69,0.4)",
                          color: "var(--red)",
                          fontSize: 12,
                        }}
                      >
                        ⚠ {error}
                      </div>
                    )}
                  </div>
                )}

                <div className="intake-foot font-mono">
                  {devMode ? (
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <KeyRound size={13} color="var(--amber)" />
                      <span>x-api-key:</span>
                      <input
                        type="password"
                        className="input-field font-mono"
                        value={apiKey}
                        onChange={(e) => setApiKey(e.target.value)}
                        style={{ width: 195, padding: "4px 8px", fontSize: 11 }}
                        aria-label="API Key"
                      />
                    </div>
                  ) : (
                    <span>Sandbox mode active · Toggle DEV MODE to inspect API key & cURL</span>
                  )}
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <ShieldCheck size={14} color="var(--green)" />
                    <span>Stateless · No PII persisted · Zero Claude/LLM API</span>
                  </div>
                </div>
              </div>
            </section>
          </>
        )}

        <footer className="footer font-mono">
          <span>CREDEX · NTC CASHFLOW UNDERWRITING</span>
          <span>
            Explainable Reason Codes · DPDP-Friendly Stateless API · Built for
            BNPL & Starter-EMI Lenders
          </span>
        </footer>
      </main>
    </div>
  );
}
