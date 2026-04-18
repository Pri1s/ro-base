import NextAuth from "next-auth/next";
import { NextRequest, NextResponse } from "next/server";
import { createAuthOptions, isAuthConfigured } from "@/lib/auth";

async function handleAuth(req: NextRequest, context: { params: { nextauth: string[] } }) {
  if (!isAuthConfigured()) {
    return NextResponse.json(
      { error: "Authentication is not configured." },
      { status: 500 },
    );
  }

  const handler = NextAuth(createAuthOptions());
  return handler(req, context);
}

export { handleAuth as GET, handleAuth as POST };
