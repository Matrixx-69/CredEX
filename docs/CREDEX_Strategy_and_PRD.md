# CREDEX (NTC) — Strategy, Market Research & Product Requirements Document (PRD)

> This document synthesizes the existing **CREDEX-NTC** codebase (`credex-ntc` v1.0.0) with market research on India's Account Aggregator (AA), New-to-Credit (NTC) underwriting, and RBI Digital Lending landscape.

---

## 1. Main Idea

**CREDEX** is a **stateless, deterministic, and explainable cashflow & affordability underwriting API** built specifically for **18+ New-to-Credit (NTC) borrowers** in India (college students, gig/platform workers, freelancers, and early-career earners).

Instead of relying on traditional credit bureau history (where NTC users return `NH` / `NA`) or opaque black-box machine learning models, CREDEX ingests raw bank transaction data—via **RBI Account Aggregator (`aa_json`)**, **CSV**, **PDF**, or **structured JSON**—and returns an instant, auditable creditworthiness & affordability decision in a single API call (`POST /api/v1/score`) alongside an interactive **Analyst Sandbox Dashboard**.

### Core Capabilities (Observed in v1.0 Prototype)
* **Zero External AI/LLM Dependencies:** 100% rule-based, deterministic, and reproducible scoring.
* **Stateless Execution (`stateless: true`):** Processes statements in-memory without persisting borrower PII or transaction histories.
* **Multi-Format Ingestion:** Supports RBI Account Aggregator FIP JSON (`Account.Transactions.Transaction`), bank CSVs, client-side PDF extraction (`pdfjs-dist`), and normalized JSON arrays.
* **NTC-Specific Decisioning:** Outputs a `credex_score` (0–100), `risk_tier` (`LOW`, `LOW_MODERATE`, `MODERATE`, `HIGH`), `decision_hint` (`APPROVE`, `APPROVE_WITH_CAP`, `MANUAL_REVIEW`, `DECLINE`), `max_safe_emi` (in ₹), and `recommended_credit_limit` (`max_safe_emi * 6`).

---

## 2. Competition Analysis

India's cashflow underwriting and Account Aggregator analytics stack has several established incumbents and infrastructure players. CREDEX competes in a focused wedge rather than trying to be an all-in-one enterprise LOS.

| Competitor | Positioning & Target | Core Strengths | Key Limitations for NTC / Digital Lenders | How CREDEX Differentiates |
| :--- | :--- | :--- | :--- | :--- |
| **Perfios** | Enterprise BSA & DPI heavyweight (large private/PSU banks, top NBFCs) | Deepest legacy bank PDF/OCR coverage, strong Fraud Control Unit (FCU) for tampering, GST/ITR suite | Heavy enterprise sales cycles, custom pricing, built around traditional salaried/MSME profiles | Lightweight, developer-first API with **NTC-native calibration** (₹5k–₹35k+/mo inflows, zero-EMI clean slate) |
| **FinBox** (*BankConnect*) | Full-stack embedded lending & LOS/BRE infrastructure | Tightly couples AA/PDF parsing with LOS, Business Rule Engine, and origination workflows | Bundled platform lock-in; overkill for lenders who already have an LOS and only need an NTC scoring engine | Pure-play **stateless underwriting microservice** that plugs into any existing LOS/BRE in minutes |
| **ScoreMe Solutions** | Automated financial evaluation SaaS (retail & MSME) | Broad BSA + ITR + GST + KYC suite; cash-flow visibility and irregularity flags | Broad MSME/retail focus rather than Gen-Z / gig-worker behavioral signals | Purpose-built taxonomy for **student allowances, gig payouts, BNPL EMIs, and gaming/betting risk** |
| **Setu** *(Pine Labs)* | Developer-centric API & AA middleware | Excellent AA consent/data-pipe UX and developer experience | Primarily a data-pipe/connectivity layer; lenders still have to build their own NTC underwriting logic | **Opinionated underwriting intelligence** on top of AA JSON (scores, safe EMI, risk signals out of the box) |
| **TransUnion CIBIL** (*CreditVision NTC*) | Credit bureau NTC lookalike scoring (100–200 scale) | Ubiquitous bureau distribution; uses macro-behavioral & enquiry lookalike modeling | Backward-looking/proxy-based; cannot see real-time UPI cashflows, savings habits, or current month affordability | **Real-time cashflow affordability** (`max_safe_emi`) using live bank/AA transactions |

---

## 3. Which Problem It Solves

1. **The "NH / NA" Credit Invisibility Trap:**
   * Roughly **~20% of retail loan inquiries** in India come from New-to-Credit consumers, and **50–60%** of them are young (< 25–30 years old) in Tier-2/Tier-3 cities.
   * Traditional bureaus mark them `NH` (No History) or `NA`, causing automatic rejections despite steady family allowances, freelance/gig income, or disciplined UPI spending.
2. **Misaligned Legacy Underwriting Models:**
   * Conventional Bank Statement Analyzers (BSAs) are calibrated for salaried ₹50,000+/mo borrowers. They often misclassify UPI P2P allowances, treat refunds/cashbacks as recurring income, or penalize applicants who have zero prior EMIs.
3. **Regulatory Pressure Against Black-Box & Proxy Underwriting:**
   * Under **RBI Digital Lending Directions** and tightened **Default Loss Guarantee (DLG)** norms, Regulated Entities (Banks/NBFCs) cannot outsource credit appraisal to DLG guarantees or opaque black-box models. Every decline or limit cap must be backed by auditable, explainable risk logic.
4. **High Early-Default Blind Spots in Youth/Gig Cohorts:**
   * First-time borrowers have higher first-payment default risk when lenders miss behavioral red flags—specifically **real-money gaming/betting outflows** (Dream11, MPL, WinZO, Stake), **NACH/ECS/minimum-balance bounces**, and **chronic low-buffer stress** (`< ₹500` balance events).

---

## 4. Unique Idea (USP)

CREDEX's defensible wedge is **Explainable, Stateless, NTC-Native Cashflow Underwriting**:

1. **100% Deterministic & Auditable Rubric (Zero LLM/Black-Box):**
   * Every score is the exact sum of 4 transparent components (100 points total) plus explicit adjustments:
     * **Inflow Stability (30 pts):** Calibrated for NTC bands (₹5k–₹35k+/mo) and month-over-month inflow consistency, automatically **excluding refunds/reversals** from income.
     * **Cash Buffer & Survival (25 pts):** Measures average balance vs. monthly burn, `< ₹500` low-buffer stress events, and balance trend (`improving` / `stable` / `declining`).
     * **Spend Discipline (25 pts):** Evaluates outflow-to-inflow burn ratio and essential spend share (rent/PG, utilities).
     * **Commitment & Conduct (20 pts):** **Zero prior EMIs are NOT penalized** (treated as a clean NTC slate); deductions apply only for high EMI-to-inflow stress (> 30%) or bounces.
     * **Explicit Adjustments:** `SAVINGS_HABIT_BONUS` (+3 for SIP/FD/Mutual Fund habits), `BOUNCE_PENALTY` (-6 per bounce, up to -15), `HIGH_RISK_GAMING` (-4 to -10 based on share of outflows).
2. **India-First NTC Transaction Taxonomy:**
   * Built-in regex categorization tailored to Indian youth & gig life: allowances (`PAPA`, `MOTHER`, `POCKET MONEY`), gig platforms (`UPWORK`, `FIVERR`, `SWIGGY PARTNER`, `ZOMATO PARTNER`, `UBER PAYOUT`, `RAPIDO`), BNPL/starter credit (`SNAPMINT`, `LAZYPAY`, `SIMPL`, `KREDITBEE`, `SLICE`), PG/hostels (`ZOLO`, `STANZA`, `COLIVE`, `NOBROKER`), SIPs (`GROWW`), and gaming (`DREAM11`, `MPL`, `WINZO`, `STAKE`).
3. **Stateless Privacy-by-Design (`stateless: true`):**
   * No borrower PII or raw bank statements are stored on CREDEX servers—simplifying **DPDP Act** compliance and vendor security reviews for regulated NBFCs and banks.
4. **Actionable Affordability, Not Just a Score:**
   * Directly computes conservative `max_safe_emi` (capped at ≤ 35% of monthly inflow minus existing EMIs, scaled by risk tier) and `recommended_credit_limit` (`max_safe_emi * 6`), paired with **8 structured Risk Signals**, `reason_codes`, `red_flags`, and a human-readable `analyst_summary`.

---

## 5. Type of Business Model

### Primary Model: **B2B API-as-a-Service (Fintech Infrastructure)**
CREDEX sells underwriting intelligence via REST API to **Regulated Entities (NBFCs, Banks)** and **Lending Service Providers (LSPs)** targeting thin-file/NTC segments:
* **Target Customers:**
  * Student & EdTech financing platforms (tuition/laptop/upskilling EMIs)
  * Starter credit card & secured/FD-backed card issuers
  * Gig-worker & blue-collar micro-credit NBFCs
  * Consumer durable & e-commerce BNPL lenders
* **Revenue & Pricing Structure:**
  1. **Developer Sandbox (Free):** Built-in sandbox key (`cx_sandbox_ntc_2026`), rate-limited (e.g., 60 req/min), synthetic sample profiles for instant POC testing.
  2. **Growth Tier (Pay-Per-API-Call / Usage-Based):** Per-statement-scored pricing (e.g., ₹10–₹25 per underwriting call depending on monthly volume) with zero setup fee.
  3. **Enterprise Tier (Annual Volume Slab + SaaS License):** Committed annual volume slabs, custom lender rule-weight calibration, dedicated VPC/on-prem container deployment, and SLA support.

### Secondary Expansion Model: **B2B2C "Credit Readiness Passport" (Future)**
* An embeddable white-label widget for partner apps allowing NTC users to pre-check their `max_safe_emi` and eligibility *before* triggering a formal loan application—reducing lender CAC and protecting borrowers from unnecessary hard bureau inquiries.

---

## 6. Product Requirements Document (PRD)

### 6.1 Product Vision & Goals
* **Vision:** Become the default, zero-black-box underwriting layer for first-time credit in India.
* **v1.0 Goal (Current Baseline):** Provide a deployable, stateless Next.js API + Analyst Sandbox that ingests AA JSON / CSV / PDF statements and returns explainable NTC scores and safe EMI limits in < 500ms.
* **v2.0 Goal (Production Scale):** Achieve enterprise-grade AA connectivity, PDF tampering/FCU checks, self-transfer deduplication, and configurable lender risk policies.

### 6.2 User Personas
1. **Risk / Credit Policy Head (NBFC):** Needs transparent, RBI-auditable rules, tunable risk thresholds, and clear `reason_codes` / `red_flags` to defend approval/decline decisions.
2. **Backend / LOS Engineer (Fintech/LSP):** Needs a clean, stateless REST API (`POST /api/v1/score`), predictable JSON schema (`schema_version: "1.0"`), and instant sandbox testing.
3. **Credit Analyst (Manual Review Team):** Needs an interactive dashboard to inspect `MANUAL_REVIEW` cases, filter categorized transactions, and read an `analyst_summary` without manual Excel calculations.

### 6.3 Functional Requirements

#### FR-1: Statement Ingestion & Normalization
* **FR-1.1:** `POST /api/v1/score` must accept `format: "aa_json"` (RBI AA FIP schema), `format: "csv"`, or raw `transactions: RawTransactionInput[]`.
* **FR-1.2:** Normalize dates to `YYYY-MM-DD`, strip currency symbols (`₹`, `$`, commas), and standardize `type` to `CR` | `DR`.
* **FR-1.3:** Support client-side/server-side PDF bank statement text extraction (via `pdfjs-dist` in v1.0; OCR/template fallback in v2.0).

#### FR-2: NTC Transaction Categorization
* **FR-2.1:** Classify credits into `Refund / Reversal` (flagged `EXCLUDED_FROM_INCOME`), `Gig / Stipend`, `Inflow / Allowance`, or `Miscellaneous`.
* **FR-2.2:** Classify debits into `Fees & Bounces` (`BOUNCE_OR_PENALTY`), `Gaming / High-Risk` (`HIGH_RISK_GAMING`), `EMI / Loan`, `Rent / PG`, `Utilities & Bills`, `Groceries & Food`, `Shopping`, `Savings / SIP`, `Cash / ATM`, `Transfers / UPI`, or `Miscellaneous`.
* **FR-2.3 (v2.0):** Detect and exclude **internal self-transfers** (e.g., user transferring between their own two bank accounts) to prevent artificial inflow inflation.

#### FR-3: Deterministic Scoring & Affordability Engine
* **FR-3.1:** Compute 4 weighted `ComponentScore`s (`inflow_stability` /30, `cash_buffer` /25, `spend_discipline` /25, `commitment_conduct` /20).
* **FR-3.2:** Apply explicit `ScoreAdjustment`s (`SAVINGS_HABIT_BONUS`, `BOUNCE_PENALTY`, `HIGH_RISK_GAMING`) and clamp final `credex_score` to `0–100`.
* **FR-3.3:** Map score + behavioral triggers to `risk_tier` and `decision_hint` (`DECLINE` if score < 45 or `bounce_count >= 2`; `MANUAL_REVIEW` if score < 62, gaming > 0, or 1 bounce; `APPROVE_WITH_CAP` if score < 78; `APPROVE` if >= 78).
* **FR-3.4:** Calculate `max_safe_emi` (rounded down to nearest ₹100) and `recommended_credit_limit` (`max_safe_emi * 6`).

#### FR-4: Explainability & Analyst Dashboard
* **FR-4.1:** Return 8 structured `RiskSignal`s, `reason_codes`, `red_flags`, `category_breakdown`, `metrics`, and `analyst_summary`.
* **FR-4.2:** Optionally include normalized `transactions` when `include_transactions: true` (omitted by default for lean B2B payloads).
* **FR-4.3:** Provide a web UI (`Dashboard.tsx`) with tabs for Score Overview, Risk Signals, Category Breakdown, Transaction Explorer (searchable/filterable), and Live API/cURL Inspector.

#### FR-5: Authentication & Rate Limiting
* **FR-5.1:** Authenticate via `x-api-key` header (supporting `CREDEX_API_KEYS` env var + built-in sandbox key `cx_sandbox_ntc_2026`).
* **FR-5.2:** Enforce per-key rate limits and return `X-Credex-Stateless`, `X-Credex-Key-Tier`, `X-RateLimit-Limit`, and `X-RateLimit-Remaining` response headers.

### 6.4 Non-Functional Requirements
* **Statelessness & Privacy:** Zero database persistence of raw transaction payloads or PII in the core scoring path.
* **Performance:** P95 API latency `< 300ms` for AA JSON / CSV payloads up to 2,000 transactions.
* **Reliability & Auditability:** Unit-tested scoring invariants (`vitest`) ensuring identical inputs always produce identical outputs.
* **Deployment:** Cloud-native Next.js deployment (Vercel / Netlify / Dockerized Node.js).

### 6.5 API Contract Summary
* `GET /api/v1/health` — Returns engine status and version.
* `POST /api/v1/score` — Accepts `{ format, data, include_transactions }` or `{ Account: ... }`; returns `UnderwriteResponse` (`schema_version: "1.0"`).

### 6.6 Phased Roadmap

| Phase | Scope | Key Deliverables |
| :--- | :--- | :--- |
| **v1.0 (Current)** | Core Engine & Sandbox | Deterministic 100-pt NTC scorer, AA JSON / CSV / PDF parsing, 14-category Indian taxonomy, `max_safe_emi`, Next.js Analyst Dashboard, `vitest` suite |
| **v1.5 (Next)** | Fraud & Edge-Case Hardening | Self-transfer detection, salary/allowance periodicity variance check, PDF metadata tampering flags, multi-bank statement merge |
| **v2.0 (Scale)** | Enterprise & AA Integration | Direct AA TSP webhook connector (Finvu/Setu/Anumati), lender-configurable BRE weights via JSON policy, KFS-ready affordability export, SOC2/DPDP audit logs |

### 6.7 Success Metrics (KPIs)
* **API Integration Time:** `< 30 minutes` from sandbox key to first `POST /api/v1/score` call.
* **Categorization Coverage:** `> 90%` of UPI/bank narrations classified outside `Miscellaneous`.
* **Approval Lift vs. Bureau-Only:** `25–40%` incremental approval of creditworthy NTC applicants while keeping early delinquency (30+ DPD) within lender target thresholds.
* **P95 Latency:** `< 300ms` per statement.

### 6.8 Risks & Mitigations
* **Risk: Unstructured/scanned bank PDFs fail client-side parsing.** -> *Mitigation:* Prioritize RBI AA JSON as primary rail; add server-side OCR/bank-template fallback in v1.5.
* **Risk: Borrowers gaming inflows via circular UPI transfers.** -> *Mitigation:* Implement self-transfer & circular-credit detection (matching debits/credits of similar amounts within 24–48h) in v1.5.
* **Risk: Regulatory shifts in RBI Digital Lending / AA guidelines.** -> *Mitigation:* Maintain strict statelessness, zero contact/SMS scraping, and 100% explainable rule outputs.
