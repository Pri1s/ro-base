import { redirect } from "next/navigation";
import { PlacesGrid } from "@/components/PlacesGrid";
import { getAuthSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function PlacesPage() {
  const session = await getAuthSession();

  if (!session?.user?.id) {
    redirect("/");
  }

  return <PlacesGrid />;
}
