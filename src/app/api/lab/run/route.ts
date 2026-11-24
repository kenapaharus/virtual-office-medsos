import { NextResponse } from "next/server";
import { fetchLiveLabSnapshot } from "@/lib/liveLabEngine";

export const dynamic = "force-dynamic";

export async function POST() {
  const snapshot = await fetchLiveLabSnapshot(true);
  return NextResponse.json({
    ok: true,
    ...snapshot,
  });
}

export async function GET() {
  const snapshot = await fetchLiveLabSnapshot(false);
  return NextResponse.json({
    ok: true,
    ...snapshot,
  });
}
