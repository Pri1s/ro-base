"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AddPlaceModal } from "@/components/AddPlaceModal";
import { SignOutButton } from "@/components/SignOutButton";
import { deleteExperience, listExperiences, type ExperienceSummary } from "@/lib/roblox";

function formatLastAccessed(timestamp: string | null): string {
  if (!timestamp) {
    return "Never opened";
  }

  const date = new Date(timestamp);

  if (Number.isNaN(date.getTime())) {
    return "Recently used";
  }

  return `Last opened ${date.toLocaleDateString()} at ${date.toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
  })}`;
}

export function PlacesGrid() {
  const [experiences, setExperiences] = useState<ExperienceSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [deletingUniverseId, setDeletingUniverseId] = useState<string | null>(null);

  useEffect(() => {
    let isActive = true;

    async function loadExperiences() {
      setLoading(true);
      setError(null);

      try {
        const next = await listExperiences();

        if (!isActive) return;
        setExperiences(next);
      } catch (loadError) {
        if (!isActive) return;
        setError(loadError instanceof Error ? loadError.message : "Failed to load experiences.");
      } finally {
        if (isActive) setLoading(false);
      }
    }

    void loadExperiences();

    return () => {
      isActive = false;
    };
  }, []);

  async function handleDeleteExperience(universeId: string) {
    setDeletingUniverseId(universeId);

    try {
      await deleteExperience(universeId);
      setExperiences((current) => current.filter((exp) => exp.universeId !== universeId));
    } catch (deleteError) {
      setError(
        deleteError instanceof Error ? deleteError.message : "Failed to delete experience.",
      );
    } finally {
      setDeletingUniverseId(null);
    }
  }

  return (
    <>
      <main className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(26,145,209,0.14),_transparent_34%),linear-gradient(180deg,_#f8faff_0%,_#f0f4f9_100%)]">
        <div className="mx-auto flex min-h-screen w-full max-w-7xl flex-col px-6 py-8 sm:px-8">
          <header className="rounded-[32px] border border-gray-200 bg-white/90 px-6 py-5 shadow-[0_24px_80px_-48px_rgba(15,23,42,0.45)] backdrop-blur">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gray-400">
                  RoBase
                </p>
                <h1 className="mt-2 text-3xl font-semibold tracking-tight text-gray-900">
                  Your Experiences
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-gray-500">
                  Keep each Roblox experience in one persistent workspace. API keys stay
                  encrypted on the server and are resolved only when a DataStore request runs.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  className="rounded-2xl bg-[#1A91D1] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#1577AD]"
                  onClick={() => setShowAddModal(true)}
                  type="button"
                >
                  Add Experience
                </button>
                <SignOutButton className="rounded-2xl border border-gray-200 px-5 py-3 text-sm font-semibold text-gray-700 transition hover:bg-gray-50" />
              </div>
            </div>
          </header>

          {error ? (
            <div className="mt-6 rounded-3xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">
              {error}
            </div>
          ) : null}

          <section className="mt-8 flex-1">
            {loading ? (
              <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div
                    className="h-[260px] animate-pulse rounded-[28px] border border-gray-200 bg-white/80"
                    key={index}
                  />
                ))}
              </div>
            ) : experiences.length === 0 ? (
              <div className="flex min-h-[420px] items-center justify-center rounded-[36px] border border-dashed border-gray-300 bg-white/75 px-8 text-center">
                <div className="max-w-lg">
                  <p className="text-xs font-semibold uppercase tracking-[0.22em] text-gray-400">
                    Empty Workspace
                  </p>
                  <h2 className="mt-3 text-3xl font-semibold tracking-tight text-gray-900">
                    Add your first experience to start editing DataStores
                  </h2>
                  <p className="mt-4 text-sm leading-6 text-gray-500">
                    Connect any Roblox universe with a DataStore-enabled Open Cloud API key.
                    RoBase will verify it before saving anything.
                  </p>
                  <button
                    className="mt-8 rounded-2xl bg-[#1A91D1] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#1577AD]"
                    onClick={() => setShowAddModal(true)}
                    type="button"
                  >
                    Add your first experience
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                {experiences.map((exp) => (
                  <article
                    className="group overflow-hidden rounded-[30px] border border-gray-200 bg-white shadow-[0_24px_80px_-56px_rgba(15,23,42,0.5)] transition hover:-translate-y-0.5 hover:border-[#B8D8F0] hover:shadow-[0_32px_100px_-52px_rgba(26,145,209,0.32)]"
                    key={exp.id}
                  >
                    <Link className="block" href={`/places/${exp.universeId}`}>
                      <div className="aspect-[16/9] bg-gray-100">
                        {exp.thumbnailUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            alt={`${exp.name ?? exp.universeId} thumbnail`}
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.02]"
                            src={exp.thumbnailUrl}
                          />
                        ) : (
                          <div className="flex h-full items-center justify-center bg-gradient-to-br from-[#D9EDF9] to-[#F0F6FB]">
                            <span className="text-sm font-semibold uppercase tracking-[0.22em] text-[#1A91D1]">
                              No thumbnail
                            </span>
                          </div>
                        )}
                      </div>
                    </Link>

                    <div className="space-y-5 px-5 py-5">
                      <div>
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <h2 className="text-xl font-semibold tracking-tight text-gray-900">
                              {exp.name ?? `Universe ${exp.universeId}`}
                            </h2>
                            <p className="mt-2 font-mono text-xs text-gray-400">
                              Universe {exp.universeId}
                            </p>
                          </div>
                          <span className="rounded-full bg-[#EDF5FA] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#15527A]">
                            Ready
                          </span>
                        </div>
                        <p className="mt-4 text-sm leading-6 text-gray-500">
                          {formatLastAccessed(exp.lastAccessedAt)}
                        </p>
                      </div>

                      <div className="flex items-center justify-between gap-3 border-t border-gray-100 pt-4">
                        <Link
                          className="rounded-2xl bg-gray-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-gray-800"
                          href={`/places/${exp.universeId}`}
                        >
                          Open editor
                        </Link>
                        <button
                          className="rounded-2xl border border-red-200 px-4 py-2.5 text-sm font-semibold text-red-700 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-60"
                          disabled={deletingUniverseId === exp.universeId}
                          onClick={() => void handleDeleteExperience(exp.universeId)}
                          type="button"
                        >
                          {deletingUniverseId === exp.universeId ? "Removing..." : "Remove"}
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>

      {showAddModal ? (
        <AddPlaceModal
          onClose={() => setShowAddModal(false)}
          onExperienceAdded={(exp) =>
            setExperiences((current) => [exp, ...current.filter((e) => e.id !== exp.id)])
          }
        />
      ) : null}
    </>
  );
}
