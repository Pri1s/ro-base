import { NextRequest, NextResponse } from "next/server";
import { getAuthSession } from "@/lib/auth";
import { deleteExperienceForUser } from "@/lib/db";

export async function DELETE(
  _req: NextRequest,
  { params }: { params: { universeId: string } },
) {
  const session = await getAuthSession();
  const userId = session?.user?.id;

  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const deleted = await deleteExperienceForUser(userId, params.universeId);

    if (!deleted) {
      return NextResponse.json({ error: "Experience not found." }, { status: 404 });
    }

    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to delete experience." },
      { status: 500 },
    );
  }
}
