"use client";

import { signOut } from "next-auth/react";

interface SignOutButtonProps {
  className?: string;
  label?: string;
}

export function SignOutButton({
  className = "",
  label = "Sign out",
}: SignOutButtonProps) {
  return (
    <button
      className={className}
      onClick={() => void signOut({ callbackUrl: "/" })}
      type="button"
    >
      {label}
    </button>
  );
}
