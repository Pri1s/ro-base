import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { getActiveCredentialForExperience, touchExperienceAccess } from "@/lib/db";

export async function GET(req: NextRequest) {
  const universeId = req.headers.get("x-universe-id");

  if (!universeId) {
    return NextResponse.json({ error: "Missing x-universe-id" }, { status: 400 });
  }

  const session = await getAuthSession();
  const userId = session?.user?.id;

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const apiKey = await getActiveCredentialForExperience(userId, universeId);

    if (!apiKey) {
      return NextResponse.json({ error: "Experience not found." }, { status: 404 });
    }

    const res = await fetch(
      `https://apis.roblox.com/datastores/v1/universes/${universeId}/standard-datastores`,
      { method: "GET", headers: { "x-api-key": apiKey } },
    );
    const data = await res.json();
    await touchExperienceAccess(userId, universeId);

    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ error: "Failed to reach Roblox API" }, { status: 500 });
  }
}
