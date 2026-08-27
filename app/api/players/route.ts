import { NextResponse } from "next/server";
import { loadPlayerData } from "@/src/lib/server/data-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const result = await loadPlayerData();
  return NextResponse.json(result);
}
