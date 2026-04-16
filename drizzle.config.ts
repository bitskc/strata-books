import type { Config } from "drizzle-kit";

export default {
  schema: "./shared/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    // drizzle-kit (push/migrate) needs the direct connection, not the pooler
    url: process.env.DATABASE_DIRECT_URL ?? process.env.DATABASE_URL!,
  },
} satisfies Config;
