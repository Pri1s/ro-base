import { redirect } from "next/navigation";
import { RobloxSignInButton } from "@/components/RobloxSignInButton";
import { getAuthSession, isAuthConfigured } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await getAuthSession();

  if (session?.user?.id) {
    redirect("/places");
  }

  const authConfigured = isAuthConfigured();

  return (
    <main className="min-h-screen bg-gradient-to-b from-[#eef6ff] via-white to-[#f4f9ff] px-6">
      {/* Header */}
      <header className="mx-auto flex max-w-5xl items-center justify-between py-6">
        <span className="text-lg font-bold tracking-tight text-[#1D75E0]">RoBase</span>
        <span className="text-sm text-gray-400">DataStore editor for Roblox</span>
      </header>

      {/* Hero */}
      <section className="mx-auto mt-20 max-w-3xl text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.26em] text-[#1D75E0]">RoBase</p>
        <h1 className="mt-5 text-6xl font-bold tracking-tight text-gray-900 sm:text-7xl">
          Edit DataStores
          <br />
          with{" "}
          <span className="italic text-[#1D75E0]">Confidence</span>
        </h1>
        <p className="mt-6 text-lg leading-8 text-gray-500">
          Sign in once, attach your universes, and manage DataStores from any device.
          <br />
          API keys stay encrypted on the server — they never touch the browser.
        </p>
      </section>

      {/* Sign-in CTA */}
      <div className="mx-auto mt-10 flex flex-col items-center gap-3">
        <RobloxSignInButton />
        {!authConfigured && (
          <p className="text-xs text-amber-500">
            Auth env vars not configured — sign-in will fail until they are set.
          </p>
        )}
      </div>

      {/* Feature cards */}
      <div className="mx-auto mt-20 max-w-4xl grid gap-4 sm:grid-cols-3">
        <div className="rounded-3xl bg-blue-50 p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-300">
            Identity
          </p>
          <p className="mt-3 text-base font-semibold text-gray-900">Roblox OAuth</p>
          <p className="mt-2 text-sm leading-6 text-gray-500">
            Persistent user identity instead of one browser session.
          </p>
        </div>
        <div className="rounded-3xl bg-blue-50 p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-300">
            Storage
          </p>
          <p className="mt-3 text-base font-semibold text-gray-900">Multi-place vault</p>
          <p className="mt-2 text-sm leading-6 text-gray-500">
            One account can manage multiple universes with separate keys.
          </p>
        </div>
        <div className="rounded-3xl bg-blue-50 p-6">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-blue-300">
            Security
          </p>
          <p className="mt-3 text-base font-semibold text-gray-900">Server-only keys</p>
          <p className="mt-2 text-sm leading-6 text-gray-500">
            Keys are encrypted at rest and resolved only inside proxy routes.
          </p>
        </div>
      </div>

      {/* How it works */}
      <div className="mx-auto mt-8 mb-20 max-w-4xl">
        <div className="rounded-3xl border border-blue-100 bg-white p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-blue-300">
            How it works
          </p>
          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            <div className="flex gap-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-[#1D75E0]">
                1
              </span>
              <div>
                <p className="text-sm font-semibold text-gray-900">Sign in with Roblox</p>
                <p className="mt-1 text-sm leading-6 text-gray-500">
                  RoBase links your identity via OAuth and stores the user record in Supabase.
                </p>
              </div>
            </div>
            <div className="flex gap-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-[#1D75E0]">
                2
              </span>
              <div>
                <p className="text-sm font-semibold text-gray-900">Add a place</p>
                <p className="mt-1 text-sm leading-6 text-gray-500">
                  Enter a universe ID and Open Cloud key. It&apos;s verified, encrypted, and saved
                  server-side.
                </p>
              </div>
            </div>
            <div className="flex gap-4">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-[#1D75E0]">
                3
              </span>
              <div>
                <p className="text-sm font-semibold text-gray-900">Edit safely</p>
                <p className="mt-1 text-sm leading-6 text-gray-500">
                  The editor sends only the universe ID. Proxy routes decrypt the key server-side
                  and forward requests to Roblox.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
