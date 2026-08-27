import { NextResponse } from "next/server";
import { syncEspnDraft } from "@/src/lib/server/providers/espn";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const result = await syncEspnDraft();
  return NextResponse.json(result);
}
