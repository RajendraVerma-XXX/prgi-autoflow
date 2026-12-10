import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export interface PublisherProfileCompletion {
  email: string;
  completedAt: string;
  environment: string;
  baseUrl: string;
}

function normalizeEmail(email: string): string {
  const normalized = email.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(normalized)) {
    throw new Error("A valid invited publisher email is required for profile completion state.");
  }
  return normalized;
}

function environment(): string {
  return (process.env.TEST_ENV || process.env.NODE_ENV || "development").trim().toLowerCase();
}

function baseUrl(): string {
  return (process.env.BASE_URL || "").trim().replace(/\/$/, "").toLowerCase();
}

function statePath(email: string): string {
  const key = crypto.createHash("sha256").update(normalizeEmail(email)).digest("hex");
  return path.resolve(process.cwd(), "artifacts", "workflow-context", "publisher-profiles", `${key}.json`);
}

export function hasPublisherProfileCompleted(email: string): boolean {
  const filePath = statePath(email);
  if (!fs.existsSync(filePath)) return false;
  try {
    const state = JSON.parse(fs.readFileSync(filePath, "utf8")) as PublisherProfileCompletion;
    return state.email?.trim().toLowerCase() === normalizeEmail(email)
      && state.environment === environment()
      && state.baseUrl === baseUrl()
      && Boolean(state.completedAt && !Number.isNaN(Date.parse(state.completedAt)));
  } catch {
    return false;
  }
}

export function markPublisherProfileCompleted(email: string): PublisherProfileCompletion {
  const normalizedEmail = normalizeEmail(email);
  const completion: PublisherProfileCompletion = {
    email: normalizedEmail,
    completedAt: new Date().toISOString(),
    environment: environment(),
    baseUrl: baseUrl(),
  };
  const filePath = statePath(normalizedEmail);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.${process.pid}.tmp`;
  fs.writeFileSync(temporaryPath, JSON.stringify(completion, null, 2), { encoding: "utf8", mode: 0o600 });
  fs.renameSync(temporaryPath, filePath);
  return completion;
}
