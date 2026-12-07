"use client";

import type { RiskTier } from "@/lib/types";

interface ScoreGaugeProps {
  score: number;
  riskTier: RiskTier;
}

export function ScoreGauge({ score, riskTier }: ScoreGaugeProps) {
  const clamped = Math.max(0, Math.min(100, score));
  // Overhead semicircle: left (180 deg) to right (0 deg), centered at (110, 110)
  const cx = 110;
  const cy = 110;
  const r = 82;
  const angleRad = Math.PI - (clamped / 100) * Math.PI;
  const needleX = cx + (r - 12) * Math.cos(angleRad);
  const needleY = cy - (r - 12) * Math.sin(angleRad);

  const tierColor =
    riskTier === "LOW"
      ? "#00c97a"
      : riskTier === "LOW_MODERATE"
        ? "#f5c842"
        : riskTier === "MODERATE"
          ? "#f0a500"
          : "#ff4545";

  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      <svg
        viewBox="0 0 220 130"
        width="220"
        height="130"
        aria-label={`CREDEX Score ${clamped} out of 100`}
      >
        {/* Background track */}
        <path
          d="M 28 110 A 82 82 0 0 1 192 110"
          fill="none"
          stroke="#202534"
          strokeWidth="14"
          strokeLinecap="round"
        />
        {/* Red zone (0 - 45%) */}
        <path
          d="M 28 110 A 82 82 0 0 1 97.1 29.0"
          fill="none"
          stroke="#ff4545"
          strokeWidth="14"
          strokeLinecap="round"
          opacity="0.35"
        />
        {/* Amber zone (45 - 75%) */}
        <path
          d="M 97.1 29.0 A 82 82 0 0 1 168.0 52.0"
          fill="none"
          stroke="#f0a500"
          strokeWidth="14"
          opacity="0.35"
        />
        {/* Green zone (75 - 100%) */}
        <path
          d="M 168.0 52.0 A 82 82 0 0 1 192 110"
          fill="none"
          stroke="#00c97a"
          strokeWidth="14"
          strokeLinecap="round"
          opacity="0.35"
        />
        {/* Needle */}
        <line
          x1={cx}
          y1={cy}
          x2={needleX}
          y2={needleY}
          stroke={tierColor}
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle cx={cx} cy={cy} r="6" fill={tierColor} />
        <text
          x={cx}
          y={cy - 22}
          textAnchor="middle"
          fill="#e8eaf0"
          fontSize="30"
          fontWeight="800"
          fontFamily="var(--font-barlow-condensed), sans-serif"
        >
          {clamped}
        </text>
      </svg>
      <span
        className={`badge font-mono ${
          riskTier === "LOW"
            ? "green"
            : riskTier === "HIGH"
              ? "red"
              : "amber"
        }`}
      >
        {riskTier.replace("_", " ")} RISK
      </span>
    </div>
  );
}
