"use client";

import { signIn } from "next-auth/react";

export function RobloxSignInButton() {
  return (
    <button
      className="group inline-flex items-center gap-3 rounded-2xl border border-blue-100 bg-white px-5 py-3 text-sm font-semibold text-gray-800 shadow-sm transition hover:border-blue-200 hover:shadow-md"
      onClick={() => void signIn("roblox", { callbackUrl: "/places" })}
      type="button"
    >
      {/* Roblox logo */}
      <svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
        <rect x="3.5" y="0.5" width="11" height="11" rx="1.5" transform="rotate(15 3.5 0.5)" fill="#1D75E0" />
        <rect x="5" y="7" width="8" height="8" rx="1.5" transform="rotate(15 5 7)" fill="#155FC0" opacity="0.5" />
      </svg>
      Sign in with Roblox
      {/* Arrow */}
      <svg
        width="14"
        height="14"
        viewBox="0 0 14 14"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="text-blue-400 transition-transform group-hover:translate-x-0.5"
        aria-hidden="true"
      >
        <path d="M2 7h10M8 3.5L12 7l-4 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  );
}
