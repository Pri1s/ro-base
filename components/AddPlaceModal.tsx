"use client";

import { useEffect, useState } from "react";
import { addExperience, type ExperienceSummary } from "@/lib/roblox";

interface AddPlaceModalProps {
  onClose: () => void;
  onExperienceAdded: (experience: ExperienceSummary) => void;
}

interface SubmitState {
  error: string | null;
  loading: boolean;
  verifiedName: string | null;
}

export function AddPlaceModal({ onClose, onExperienceAdded }: AddPlaceModalProps) {
  const [universeId, setUniverseId] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [showApiKey, setShowApiKey] = useState(false);
  const [submitState, setSubmitState] = useState<SubmitState>({
    error: null,
    loading: false,
    verifiedName: null,
  });

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleEscape);

    return () => {
      window.removeEventListener("keydown", handleEscape);
    };
  }, [onClose]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setSubmitState({ error: null, loading: true, verifiedName: null });

    try {
      const experience = await addExperience({ apiKey, universeId });

      setSubmitState({
        error: null,
        loading: false,
        verifiedName: experience.name,
      });
      onExperienceAdded(experience);
      onClose();
    } catch (error) {
      setSubmitState({
        error: error instanceof Error ? error.message : "Failed to add experience.",
        loading: false,
        verifiedName: null,
      });
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-950/40 px-5">
      <div className="w-full max-w-xl rounded-[28px] border border-gray-200 bg-white shadow-2xl">
        <div className="border-b border-gray-200 px-6 py-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-gray-400">
                Add Experience
              </p>
              <h2 className="mt-2 text-2xl font-semibold text-gray-900">
                Connect a Roblox experience
              </h2>
              <p className="mt-2 text-sm leading-6 text-gray-500">
                RoBase verifies the universe ID and API key server-side, then stores the key
                encrypted so it never returns to the browser.
              </p>
            </div>
            <button
              className="rounded-xl border border-gray-200 px-3 py-2 text-sm font-medium text-gray-500 transition hover:bg-gray-50 hover:text-gray-900"
              onClick={onClose}
              type="button"
            >
              Close
            </button>
          </div>
        </div>

        <form className="space-y-5 px-6 py-6" onSubmit={(event) => void handleSubmit(event)}>
          <div className="space-y-2">
            <label className="text-sm font-semibold text-gray-900" htmlFor="universe-id">
              Universe ID
            </label>
            <input
              autoComplete="off"
              className="w-full rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900 outline-none transition focus:border-[#1A91D1] focus:bg-white"
              id="universe-id"
              onChange={(event) => setUniverseId(event.target.value)}
              placeholder="1234567890"
              type="text"
              value={universeId}
            />
            <p className="text-xs leading-5 text-gray-400">
              Found in the Creator Dashboard experience URL.
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-semibold text-gray-900" htmlFor="api-key">
              Open Cloud API key
            </label>
            <div className="flex gap-3">
              <input
                autoComplete="off"
                className="min-w-0 flex-1 rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-900 outline-none transition focus:border-[#1A91D1] focus:bg-white"
                id="api-key"
                onChange={(event) => setApiKey(event.target.value)}
                placeholder="Paste a DataStore-enabled API key"
                type={showApiKey ? "text" : "password"}
                value={apiKey}
              />
              <button
                className="rounded-2xl border border-gray-200 px-4 py-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
                onClick={() => setShowApiKey((v) => !v)}
                type="button"
              >
                {showApiKey ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          {submitState.error ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {submitState.error}
            </div>
          ) : null}

          {submitState.verifiedName ? (
            <div className="rounded-2xl border border-[#B8D8F0] bg-[#EDF5FA] px-4 py-3 text-sm text-[#15527A]">
              Verified experience: {submitState.verifiedName}
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              className="rounded-2xl border border-gray-200 px-4 py-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-50"
              onClick={onClose}
              type="button"
            >
              Cancel
            </button>
            <button
              className="rounded-2xl bg-[#1A91D1] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#1577AD] disabled:bg-[#86C3E8]"
              disabled={!universeId.trim() || !apiKey.trim() || submitState.loading}
              type="submit"
            >
              {submitState.loading ? "Verifying..." : "Add experience"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
