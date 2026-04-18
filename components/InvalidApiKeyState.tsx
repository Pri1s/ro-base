"use client";

import { useRouter } from "next/navigation";

interface InvalidApiKeyStateProps {
  detail?: string;
}

export function InvalidApiKeyState({ detail }: InvalidApiKeyStateProps) {
  const router = useRouter();

  function handleReset() {
    router.replace("/places");
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-6 py-16">
      <div className="w-full max-w-lg rounded-3xl border border-red-200 bg-white p-8 shadow-sm">
        <div className="flex items-start gap-4">
          <div className="mt-1 h-3 w-3 rounded-full bg-red-500" />
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">
              Your API key is invalid or has expired.
            </h1>
            <p className="mt-3 text-sm leading-6 text-gray-500">
              {detail ??
                "RoBase could not authenticate with Roblox using the encrypted API key stored for this place."}
            </p>
            <button
              className="mt-6 rounded-xl bg-[#1A91D1] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#1577AD]"
              onClick={handleReset}
              type="button"
            >
              Back to places
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
