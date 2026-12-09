import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const oauthConfigured = Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET
  );
  const connected = Boolean(req.cookies.get("credex_gmail_token")?.value);

  return NextResponse.json({
    oauth_configured: oauthConfigured,
    gmail_connected: connected,
    simulated_inbox_available: true,
  });
}
