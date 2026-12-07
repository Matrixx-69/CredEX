import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    {
      status: "online",
      engine: "credex-ntc-deterministic-v1",
      stateless: true,
      external_ai_dependencies: "none",
      timestamp: new Date().toISOString(),
    },
    {
      status: 200,
      headers: {
        "X-Credex-Stateless": "true",
      },
    }
  );
}
