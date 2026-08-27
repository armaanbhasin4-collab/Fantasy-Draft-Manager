import { NextResponse } from "next/server";
import { refreshPlayerData } from "@/src/lib/server/data-cache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  const result = await refreshPlayerData();
  return NextResponse.json(result);
}
