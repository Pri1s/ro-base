import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import {
  getActiveCredentialForExperience,
  getExperienceForUser,
  touchExperienceAccess,
  persistAuditEntry,
} from "@/lib/db";

export async function POST(req: NextRequest) {
  const universeId = req.headers.get("x-universe-id");
  const datastoreName = req.headers.get("x-datastore-name");
  const entryKey = req.headers.get("x-entry-key");

  if (!universeId || !datastoreName || !entryKey) {
    return NextResponse.json({ error: "Missing required headers" }, { status: 400 });
  }

  const session = await getAuthSession();
  const userId = session?.user?.id;

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const [apiKey, experience] = await Promise.all([
      getActiveCredentialForExperience(userId, universeId),
      getExperienceForUser(userId, universeId),
    ]);

    if (!apiKey || !experience) {
      return NextResponse.json({ error: "Experience not found." }, { status: 404 });
    }

    const requestBody = await req.json();
    const searchParams = new URLSearchParams({ datastoreName, entryKey });
    const currentRes = await fetch(
      `https://apis.roblox.com/datastores/v1/universes/${universeId}/standard-datastores/datastore/entries/entry?${searchParams.toString()}`,
      { method: "GET", headers: { "x-api-key": apiKey } },
    );
    const prevValue = currentRes.ok ? await currentRes.json().catch(() => null) : null;
    const res = await fetch(
      `https://apis.roblox.com/datastores/v1/universes/${universeId}/standard-datastores/datastore/entries/entry?${searchParams.toString()}`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-api-key": apiKey },
        body: JSON.stringify(requestBody),
      },
    );
    const data = await res.json();

    if (res.ok) {
      await Promise.all([
        touchExperienceAccess(userId, universeId),
        persistAuditEntry({
          experienceId: experience.id,
          universeId,
          datastoreName,
          datastoreScope: "global",
          entryKey,
          entryVersion: typeof data?.version === "string" ? data.version : null,
          action: "edit",
          prevValue,
          newValue: requestBody,
          entryUserIds: null,
          entryAttributes: null,
          actorUserId: userId,
        }),
      ]);
    }

    return NextResponse.json(data, { status: res.status });
  } catch {
    return NextResponse.json({ error: "Failed to reach Roblox API" }, { status: 500 });
  }
}
