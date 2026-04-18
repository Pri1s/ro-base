import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { listExperiencesForUser, saveExperienceForUser } from "@/lib/db";
import { encrypt } from "@/lib/encryption";

interface AddExperienceRequestBody {
  apiKey?: string;
  universeId?: string;
}

interface RobloxGamesResponse {
  data?: Array<{ name?: string }>;
}

interface RobloxThumbnailResponse {
  data?: Array<{ imageUrl?: string }>;
}

async function fetchExperienceMetadata(universeId: string): Promise<{
  name: string | null;
  thumbnailUrl: string | null;
}> {
  const [gameResponse, thumbnailResponse] = await Promise.all([
    fetch(`https://games.roblox.com/v1/games?universeIds=${encodeURIComponent(universeId)}`),
    fetch(
      `https://thumbnails.roblox.com/v1/games/icons?universeIds=${encodeURIComponent(universeId)}&returnPolicy=PlaceHolder&size=512x512&format=Png&isCircular=false`,
    ),
  ]);

  const gamePayload = gameResponse.ok
    ? ((await gameResponse.json()) as RobloxGamesResponse)
    : null;
  const thumbnailPayload = thumbnailResponse.ok
    ? ((await thumbnailResponse.json()) as RobloxThumbnailResponse)
    : null;

  return {
    name: gamePayload?.data?.[0]?.name ?? null,
    thumbnailUrl: thumbnailPayload?.data?.[0]?.imageUrl ?? null,
  };
}

export async function GET() {
  const session = await getAuthSession();
  const userId = session?.user?.id;

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const experiences = await listExperiencesForUser(userId);
    return NextResponse.json({ experiences }, { status: 200 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to load experiences." },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  const session = await getAuthSession();
  const userId = session?.user?.id;

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let requestBody: AddExperienceRequestBody;
  try {
    requestBody = (await req.json()) as AddExperienceRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
  }

  const apiKey = requestBody.apiKey?.trim();
  const universeId = requestBody.universeId?.trim();

  if (!apiKey || !universeId) {
    return NextResponse.json(
      { error: "Universe ID and API key are required." },
      { status: 400 },
    );
  }

  try {
    const validationResponse = await fetch(
      `https://apis.roblox.com/datastores/v1/universes/${encodeURIComponent(universeId)}/standard-datastores`,
      { method: "GET", headers: { "x-api-key": apiKey } },
    );

    if (!validationResponse.ok) {
      const errorPayload = await validationResponse.json().catch(() => null);
      const errorMessage =
        typeof errorPayload?.message === "string"
          ? errorPayload.message
          : typeof errorPayload?.error === "string"
            ? errorPayload.error
            : "Roblox rejected this universe ID or API key.";
      return NextResponse.json({ error: errorMessage }, { status: validationResponse.status });
    }

    const metadata = await fetchExperienceMetadata(universeId);
    const experience = await saveExperienceForUser({
      apiKeyEncrypted: encrypt(apiKey),
      credentialLabel: `Universe ${universeId}`,
      name: metadata.name,
      thumbnailUrl: metadata.thumbnailUrl,
      universeId,
      userId,
    });

    return NextResponse.json({ experience }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to add experience." },
      { status: 500 },
    );
  }
}
