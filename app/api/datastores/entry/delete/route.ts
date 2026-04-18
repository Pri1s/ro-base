import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import {
  getActiveCredentialForExperience,
  getExperienceForUser,
  touchExperienceAccess,
  persistAuditEntry,
} from "@/lib/db";

export async function DELETE(req: NextRequest) {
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

    // Fetch the current value before deleting so the audit log captures what was removed
    const searchParams = new URLSearchParams({ datastoreName, entryKey });
    const getRes = await fetch(
      `https://apis.roblox.com/datastores/v1/universes/${universeId}/standard-datastores/datastore/entries/entry?${searchParams.toString()}`,
      { method: "GET", headers: { "x-api-key": apiKey } },
    );
    const prevValue = getRes.ok ? await getRes.json().catch(() => null) : null;

    const res = await fetch(
      `https://apis.roblox.com/datastores/v1/universes/${universeId}/standard-datastores/datastore/entries/entry?${searchParams.toString()}`,
      { method: "DELETE", headers: { "x-api-key": apiKey } },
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
          entryVersion: null,
          action: "delete",
          prevValue,
          newValue: null,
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
