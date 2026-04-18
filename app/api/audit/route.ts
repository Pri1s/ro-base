import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { listAuditForExperience } from "@/lib/db";

export async function GET(req: NextRequest) {
  const experienceId = req.nextUrl.searchParams.get("experienceId");

  if (!experienceId) {
    return NextResponse.json({ error: "Missing experienceId query parameter." }, { status: 400 });
  }

  const session = await getAuthSession();
  const userId = session?.user?.id;

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const entries = await listAuditForExperience(userId, experienceId);
    return NextResponse.json({ entries }, { status: 200 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load audit log." },
      { status: 500 },
    );
  }
}
