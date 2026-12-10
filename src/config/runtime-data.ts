import fs from "node:fs";
import path from "node:path";

export const RUNTIME_OVERRIDES_PATH = path.resolve(
  process.env.PRGI_RUNTIME_OVERRIDES_PATH || path.join(process.cwd(), "test-data", "runtime-overrides.json"),
);

export function readRuntimeOverrides(): Record<string, unknown> {
  if (!fs.existsSync(RUNTIME_OVERRIDES_PATH)) return {};
  const raw = fs.readFileSync(RUNTIME_OVERRIDES_PATH, "utf8").trim();
  if (!raw) return {};
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(`[PRGI DATA] Runtime overrides must contain a JSON object: ${RUNTIME_OVERRIDES_PATH}`);
  }
  return parsed as Record<string, unknown>;
}

export function mergeRuntimeOverrides<T>(defaults: T, overrides: unknown): T {
  if (Array.isArray(defaults)) {
    return (Array.isArray(overrides) ? overrides : defaults) as T;
  }
  if (defaults && typeof defaults === "object") {
    if (!overrides || typeof overrides !== "object" || Array.isArray(overrides)) return defaults;
    const result: Record<string, unknown> = { ...(defaults as Record<string, unknown>) };
    for (const [key, value] of Object.entries(overrides as Record<string, unknown>)) {
      result[key] = key in result ? mergeRuntimeOverrides(result[key], value) : value;
    }
    return result as T;
  }
  return overrides === undefined ? defaults : overrides as T;
}

export function saveRuntimeOverrides(value: unknown): void {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Runtime test data must be a JSON object.");
  }
  const serialized = `${JSON.stringify(value, null, 2)}\n`;
  const parsed = JSON.parse(serialized) as Record<string, unknown>;
  const tempPath = `${RUNTIME_OVERRIDES_PATH}.tmp`;
  fs.mkdirSync(path.dirname(RUNTIME_OVERRIDES_PATH), { recursive: true });
  fs.writeFileSync(tempPath, serialized, { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tempPath, RUNTIME_OVERRIDES_PATH);
  if (!parsed || typeof parsed !== "object") throw new Error("Unable to validate runtime test data.");
}
