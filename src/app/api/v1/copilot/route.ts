import { NextRequest, NextResponse } from "next/server";
import { authenticateApiRequest } from "@/lib/auth";
import type { UnderwriteResponse } from "@/lib/types";

function localCopilotAnswer(
  question: string,
  report: UnderwriteResponse
): string {
  const q = question.toLowerCase();
  const b = report.behavioral;
  const m = report.metrics;

  if (/emi|limit|afford|loan|approve|amount|how much/.test(q)) {
    return `Recommended max safe EMI is ₹${report.max_safe_emi.toLocaleString("en-IN")}/mo (6-month starter limit: ₹${report.recommended_credit_limit.toLocaleString("en-IN")}) with decision hint ${report.decision_hint}. This is based on ₹${m.avg_monthly_inflow.toLocaleString("en-IN")}/mo recurring inflow, ₹${m.monthly_emi_obligation.toLocaleString("en-IN")}/mo existing EMI, and a projected 30-day surplus of ₹${b.forecast_30d.projected_surplus.toLocaleString("en-IN")}.`;
  }

  if (/risk|flag|bounce|gaming|why|reject|decline|warn/.test(q)) {
    if (report.red_flags.length === 0) {
      return `No critical red flags were detected (0 bounces, ₹0 high-risk gaming). Key positive reason codes: ${report.reason_codes.join(", ")}.`;
    }
    return `Detected ${report.red_flags.length} risk flag(s): ${report.red_flags.join(", ")}. Behavioral archetype is "${b.archetype}" with ${b.anomalies.length} flagged transaction anomaly(ies).`;
  }

  if (/behav|burn|night|weekend|pattern|habit|forecast/.test(q)) {
    return `Behavioral archetype: "${b.archetype}". Payday burn rate is ${b.payday_burn_rate_pct}% within 72 hours (${b.payday_burn_status}), weekend spend share is ${b.weekend_spend_pct}%, and 30-day projected surplus is ₹${b.forecast_30d.projected_surplus.toLocaleString("en-IN")} (${b.forecast_30d.confidence} confidence).`;
  }

  return `${report.analyst_summary} Behavioral archetype: ${b.archetype} (Payday burn: ${b.payday_burn_rate_pct}%, 30d surplus forecast: ₹${b.forecast_30d.projected_surplus.toLocaleString("en-IN")}).`;
}

export async function POST(req: NextRequest) {
  const auth = authenticateApiRequest(req);
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error, code: "AUTH_ERROR" },
      { status: auth.status || 401 }
    );
  }

  let body: { question?: string; report?: UnderwriteResponse };
  try {
    body = (await req.json()) as {
      question?: string;
      report?: UnderwriteResponse;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON." }, { status: 400 });
  }

  const question = (body.question || "").trim();
  const report = body.report;
  if (!question || !report) {
    return NextResponse.json(
      { error: "Provide both 'question' and 'report'." },
      { status: 400 }
    );
  }

  // Strip raw transactions before sending any context to an optional external LLM
  const { transactions: _omit, ...safeContext } = report;
  const systemPrompt =
    "You are CREDEX Underwriting Copilot for Indian NTC (18+) BNPL/EMI lenders. Answer in 2-3 concise sentences using ONLY the provided JSON metrics. Never invent numbers.";

  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${geminiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: `${systemPrompt}\n\nUnderwriting JSON:\n${JSON.stringify(safeContext)}\n\nQuestion: ${question}`,
                  },
                ],
              },
            ],
          }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: { content?: { parts?: { text?: string }[] } }[];
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) {
          return NextResponse.json({ answer: text, provider: "gemini" });
        }
      }
    } catch {
      // Fall through to Groq or local deterministic copilot
    }
  }

  const groqKey = process.env.GROQ_API_KEY;
  if (groqKey) {
    try {
      const res = await fetch(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${groqKey}`,
          },
          body: JSON.stringify({
            model: "llama-3.1-8b-instant",
            messages: [
              { role: "system", content: systemPrompt },
              {
                role: "user",
                content: `Underwriting JSON:\n${JSON.stringify(safeContext)}\n\nQuestion: ${question}`,
              },
            ],
            temperature: 0.2,
            max_tokens: 220,
          }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: { message?: { content?: string } }[];
        };
        const text = data.choices?.[0]?.message?.content?.trim();
        if (text) {
          return NextResponse.json({ answer: text, provider: "groq" });
        }
      }
    } catch {
      // Fall through to local deterministic copilot
    }
  }

  return NextResponse.json({
    answer: localCopilotAnswer(question, report),
    provider: "local_deterministic",
  });
}
