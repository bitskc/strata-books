import type { StorageDriver } from "./types";
import { LocalStorageDriver } from "./local";
import { SupabaseStorageDriver } from "./supabase";
import { R2StorageDriver } from "./r2";

export * from "./types";
export * from "./keys";

/**
 * Select the storage driver from STORAGE_DRIVER (default "local").
 * Cached per-process. Falls back to local if a driver fails to construct
 * (e.g. Supabase env missing), logging the reason.
 */
let cached: StorageDriver | null = null;

function construct(): StorageDriver {
  const driver = (process.env.STORAGE_DRIVER ?? "local").toLowerCase();
  switch (driver) {
    case "supabase":
      return new SupabaseStorageDriver();
    case "r2":
      return new R2StorageDriver();
    case "local":
      return new LocalStorageDriver();
    default:
      console.warn(`[storage] Unknown STORAGE_DRIVER "${driver}"; using local.`);
      return new LocalStorageDriver();
  }
}

export function getStorage(): StorageDriver {
  if (cached) return cached;
  try {
    cached = construct();
  } catch (err) {
    console.error(
      `[storage] Failed to init "${process.env.STORAGE_DRIVER}" driver; ` +
        `falling back to local. ${(err as Error).message}`
    );
    cached = new LocalStorageDriver();
  }
  return cached;
}

/** Test-only: reset the cached driver so env changes take effect. */
export function __resetStorageForTests() {
  cached = null;
}
