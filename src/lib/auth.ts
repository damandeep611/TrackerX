import { db } from "@/db/drizzle";
import { account, session, user, verification } from "@/db/schema/auth-schema";
import { authRateLimitStorage } from "@/lib/rate-limit";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: {
      user: user,
      session: session,
      account: account,
      verification: verification,
    },
  }),

  // Better Auth's default limits (production only), counted in Postgres so every server shares them.
  rateLimit: { customStorage: authRateLimitStorage },

  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID as string,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
    },
  },
});