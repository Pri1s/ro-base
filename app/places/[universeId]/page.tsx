import { notFound, redirect } from "next/navigation";
import { EditorWorkspace } from "@/components/EditorWorkspace";
import { getAuthSession } from "@/lib/auth";
import { getExperienceForUser } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function PlaceEditorPage({
  params,
}: {
  params: { universeId: string };
}) {
  const session = await getAuthSession();

  if (!session?.user?.id) {
    redirect("/");
  }

  const experience = await getExperienceForUser(session.user.id, params.universeId);

  if (!experience) {
    notFound();
  }

  return (
    <EditorWorkspace
      experienceId={experience.id}
      placeName={experience.name}
      universeId={params.universeId}
    />
  );
}
