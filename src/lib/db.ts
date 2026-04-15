import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "../../shared/schema";

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL must be set.");
}

const globalForPg = globalThis as unknown as { pgPool: pg.Pool | undefined };

function getSslConfig(connectionString: string): pg.PoolConfig["ssl"] {
  try {
    const { hostname } = new URL(connectionString);
    const isLocal =
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1";

    // Local Supabase/Postgres does not require SSL.
    if (isLocal) return false;
  } catch {
    // Fall through to SSL-enabled default for non-URL strings.
  }

  // Hosted Supabase connections require SSL.
  return { rejectUnauthorized: false };
}

export const pool =
  globalForPg.pgPool ??
  new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: getSslConfig(process.env.DATABASE_URL),
  });

if (process.env.NODE_ENV !== "production") {
  globalForPg.pgPool = pool;
}

export const db = drizzle(pool, { schema });
