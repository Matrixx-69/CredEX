import { NextResponse } from "next/server";

export async function POST() {
  const res = NextResponse.json({ disconnected: true });
  res.cookies.delete("credex_gmail_token");
  return res;
}
