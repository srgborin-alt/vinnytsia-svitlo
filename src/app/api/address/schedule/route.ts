import { NextRequest, NextResponse } from "next/server";

import { getAddressSchedule, OfficialUnavailableError } from "@/lib/providers/official";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const address = request.nextUrl.searchParams.get("address") ?? "";

  try {
    const result = await getAddressSchedule(address);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const status = error instanceof OfficialUnavailableError ? 502 : 400;
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Не вдалося отримати графік" },
      { status },
    );
  }
}
