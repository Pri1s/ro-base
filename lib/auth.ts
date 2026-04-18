import "server-only";

import type { NextAuthOptions } from "next-auth";
import { getServerSession } from "next-auth/next";
import type { OAuthConfig } from "next-auth/providers/oauth";
import { upsertUser, getUserByRobloxId } from "@/lib/db";

interface RobloxProfile {
  sub: string;
  preferred_username?: string;
  name?: string;
  picture?: string;
  email?: string;
}

function getAuthEnvironment() {
  return {
    clientId: process.env.ROBLOX_CLIENT_ID ?? "",
    clientSecret: process.env.ROBLOX_CLIENT_SECRET ?? "",
  };
}

export function isAuthConfigured(): boolean {
  const env = getAuthEnvironment();
  return Boolean(
    process.env.NEXTAUTH_SECRET &&
      process.env.NEXTAUTH_URL &&
      env.clientId &&
      env.clientSecret &&
      process.env.SUPABASE_URL &&
      process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
}

function RobloxProvider(): OAuthConfig<RobloxProfile> {
  const env = getAuthEnvironment();
  return {
    id: "roblox",
    name: "Roblox",
    type: "oauth",
    issuer: "https://apis.roblox.com/oauth/",
    wellKnown: "https://apis.roblox.com/oauth/.well-known/openid-configuration",
    authorization: { params: { scope: "openid profile" } },
    checks: ["pkce", "state", "nonce"],
    idToken: true,
    client: {
      id_token_signed_response_alg: "ES256",
    },
    clientId: env.clientId,
    clientSecret: env.clientSecret,
    profile(profile) {
      return {
        id: profile.sub,
        name: profile.name ?? profile.preferred_username ?? "Roblox User",
        image: profile.picture ?? null,
        email: profile.email ?? null,
      };
    },
  };
}

export function createAuthOptions(): NextAuthOptions {
  return {
    session: { strategy: "jwt" },
    providers: [RobloxProvider()],
    pages: { signIn: "/" },
    callbacks: {
      async signIn({ profile }) {
        const robloxProfile = profile as RobloxProfile | undefined;
        if (!robloxProfile?.sub) {
          console.error("Roblox sign-in denied: missing profile.sub");
          return false;
        }

        try {
          await upsertUser({
            robloxUserId: robloxProfile.sub,
            robloxUsername: robloxProfile.preferred_username ?? null,
            robloxDisplayName: robloxProfile.name ?? null,
            robloxAvatarUrl: robloxProfile.picture ?? null,
            email: robloxProfile.email ?? null,
          });
          return true;
        } catch (error) {
          console.error("Roblox sign-in denied during user upsert", error);
          return false;
        }
      },

      async jwt({ token, account, profile }) {
        // On first sign-in, resolve and cache our internal UUID
        if (account?.provider === "roblox" && profile) {
          const robloxProfile = profile as RobloxProfile;
          try {
            const user = await getUserByRobloxId(robloxProfile.sub);
            if (user) {
              token.userId = user.id;
            }
          } catch (error) {
            console.error("Roblox JWT callback failed to resolve user", error);
          }
        }
        return token;
      },

      session({ session, token }) {
        if (session.user && token.userId) {
          session.user.id = token.userId as string;
        }
        return session;
      },
    },
  };
}

export async function getAuthSession() {
  if (!isAuthConfigured()) return null;
  return getServerSession(createAuthOptions());
}
