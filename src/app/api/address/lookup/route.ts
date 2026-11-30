import { NextRequest, NextResponse } from "next/server";

import { lookupAddress } from "@/lib/providers/official";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const step = Number(params.get("step"));
  const query = params.get("q") ?? "";
  const path = (params.get("path") ?? "").split(",").filter(Boolean);

  if (!Number.isInteger(step) || step < 0 || step > 2) {
    return NextResponse.json({ error: "Невірний крок пошуку" }, { status: 400 });
  }

  try {
    const choices = await lookupAddress(step, path, query);
    return NextResponse.json({ choices }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Довідник адрес недоступний" },
      { status: 502 },
    );
  }
}
