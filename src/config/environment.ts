
import { selectedEnvironment } from "./load-environment";

function value(name: string, fallback: string): string {
  return process.env[name]?.trim() || fallback;
}

function booleanValue(name: string, fallback: boolean): boolean {
  const raw = process.env[name];

  if (raw === undefined || raw.trim() === "") return fallback;

  if (/^(1|true|yes|on)$/i.test(raw.trim())) return true;
  if (/^(0|false|no|off)$/i.test(raw.trim())) return false;

  throw new Error(`Invalid boolean environment variable: ${name}`);
}

function positiveNumberValue(name: string, fallback: number): number {
  const raw = process.env[name];

  if (raw === undefined || raw.trim() === "") return fallback;

  const parsed = Number(raw);

  if (!Number.isFinite(parsed) || parsed <= 0) {
    throw new Error(`${name} must be a positive number.`);
  }

  return parsed;
}

export const environment = Object.freeze({
  nodeEnv: value("NODE_ENV", "development"),
  testEnv: selectedEnvironment,
  headless: booleanValue("HEADLESS", false),
  reuseAuth: booleanValue("REUSE_AUTH", true),
  isCi: booleanValue("CI", false),
  appVersion: value("APP_VERSION", "Not supplied"),
  partAHandoffPath: value(
    "PART_A_HANDOFF_PATH",
    "artifacts/invite-publisher-user.json",
  ),
  partAHandoffMaxAgeHours: positiveNumberValue(
    "PART_A_HANDOFF_MAX_AGE_HOURS",
    72,
  ),
});
