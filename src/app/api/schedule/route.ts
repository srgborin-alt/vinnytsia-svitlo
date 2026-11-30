import { NextRequest, NextResponse } from "next/server";

import { getSchedule } from "@/lib/schedule";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const force = request.nextUrl.searchParams.get("force") === "1";
  const payload = await getSchedule(force);
  return NextResponse.json(payload, { headers: { "Cache-Control": "no-store" } });
}
