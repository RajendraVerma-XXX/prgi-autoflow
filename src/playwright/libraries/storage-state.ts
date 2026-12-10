import fs from "fs";
import path from "path";

const STORAGE_STATE_PATH = path.resolve(
  process.cwd(),
  "artifacts",
  "storageState.json"
);

const EMPTY_STORAGE_STATE = {
  cookies: [] as any[],
  origins: [] as any[]
};

export function ensureStorageState(): string {
  const dir = path.dirname(STORAGE_STATE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  let isValid = false;

  if (fs.existsSync(STORAGE_STATE_PATH)) {
    try {
      const raw = fs.readFileSync(STORAGE_STATE_PATH, "utf8").trim();
      if (raw) {
        const parsed = JSON.parse(raw);
        if (
          parsed &&
          typeof parsed === "object" &&
          Array.isArray(parsed.cookies) &&
          Array.isArray(parsed.origins)
        ) {
          isValid = true;
        }
      }
    } catch {
      // corrupted → will recreate
    }
  }

  if (!isValid) {
    console.warn(
      `[STORAGE-STATE] Invalid or missing file. Recreating empty storage state at:\n${STORAGE_STATE_PATH}`
    );
    fs.writeFileSync(
      STORAGE_STATE_PATH,
      JSON.stringify(EMPTY_STORAGE_STATE, null, 2),
      "utf8"
    );
  }

  return STORAGE_STATE_PATH;
}