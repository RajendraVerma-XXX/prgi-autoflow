import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";

const HANDOFF_SCHEMA_VERSION = 1;

export interface RegistrationHandoff {
  schemaVersion: number;
  environment: string;
  runId: string;
  email: string;
  mobile: string;
  createdAt: string;
  filePath: string;
}

export interface HandoffValidation {
  present: boolean;
  valid: boolean;
  filePath: string;
  message: string;
  handoff?: RegistrationHandoff;
}

function currentEnvironment(): string {
  return (process.env.TEST_ENV || process.env.NODE_ENV || "development")
    .trim()
    .toLowerCase();
}

export function getHandoffPath(): string {
  return path.resolve(
    process.env.PART_A_HANDOFF_PATH ||
      path.join("artifacts", currentEnvironment(), "invite-publisher-user.json"),
  );
}

export function invalidatePartAHandoff(): void {
  const filePath = getHandoffPath();
  if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
}

export function writePartAHandoff(email: string, mobile: string): string {
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedMobile = mobile.replace(/\D/g, "");

  if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
    throw new Error("A valid publisher email is required for Part-A handoff");
  }
  if (!/^[6-9]\d{9}$/.test(normalizedMobile)) {
    throw new Error("A valid Indian mobile number is required for Part-A handoff");
  }

  const filePath = getHandoffPath();
  const directory = path.dirname(filePath);
  fs.mkdirSync(directory, { recursive: true });

  const handoff = {
    schemaVersion: HANDOFF_SCHEMA_VERSION,
    environment: currentEnvironment(),
    runId: randomUUID(),
    email: normalizedEmail,
    mobile: normalizedMobile,
    createdAt: new Date().toISOString(),
  };

  const temporaryPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  try {
    const descriptor = fs.openSync(temporaryPath, "wx", 0o600);
    try {
      fs.writeFileSync(descriptor, `${JSON.stringify(handoff, null, 2)}\n`, "utf8");
      fs.fsyncSync(descriptor);
    } finally {
      fs.closeSync(descriptor);
    }

    try {
      fs.renameSync(temporaryPath, filePath);
    } catch (error) {
      if (!fs.existsSync(filePath)) throw error;
      fs.unlinkSync(filePath);
      fs.renameSync(temporaryPath, filePath);
    }
  } finally {
    if (fs.existsSync(temporaryPath)) fs.unlinkSync(temporaryPath);
  }

  const validation = validatePartAHandoff();
  if (!validation.valid || validation.handoff?.runId !== handoff.runId) {
    throw new Error(`Part-A handoff post-write verification failed: ${validation.message}`);
  }

  return filePath;
}

export function validatePartAHandoff(): HandoffValidation {
  const filePath = getHandoffPath();
  if (!fs.existsSync(filePath)) {
    return { present: false, valid: false, filePath, message: "Part-A publisher handoff is missing" };
  }

  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(filePath, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Part-A handoff must contain a JSON object");
    }

    const data = parsed as Record<string, unknown>;
    const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
    const mobile = typeof data.mobile === "string" ? data.mobile.replace(/\D/g, "") : "";
    const createdAt = typeof data.createdAt === "string" ? data.createdAt : "";
    const environment = typeof data.environment === "string" ? data.environment.trim().toLowerCase() : "";
    const runId = typeof data.runId === "string" ? data.runId.trim() : "";
    const schemaVersion = Number(data.schemaVersion);

    if (schemaVersion !== HANDOFF_SCHEMA_VERSION) throw new Error("Unsupported Part-A handoff schema version");
    if (environment !== currentEnvironment()) throw new Error("Part-A handoff belongs to a different environment");
    if (!runId) throw new Error("Part-A handoff run ID is missing");
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new Error("Part-A handoff publisher email is missing or invalid");
    if (!/^[6-9]\d{9}$/.test(mobile)) throw new Error("Part-A handoff publisher mobile is missing or invalid");
    if (!createdAt || Number.isNaN(Date.parse(createdAt))) throw new Error("Part-A handoff timestamp is invalid");

    const maxAgeHours = Number(process.env.PART_A_HANDOFF_MAX_AGE_HOURS || 72);
    if (!Number.isFinite(maxAgeHours) || maxAgeHours <= 0) throw new Error("PART_A_HANDOFF_MAX_AGE_HOURS must be positive");

    const ageHours = (Date.now() - Date.parse(createdAt)) / 3_600_000;
    if (ageHours < -0.05) throw new Error("Part-A handoff timestamp is in the future");
    if (ageHours > maxAgeHours) throw new Error(`Part-A handoff is stale (${ageHours.toFixed(1)} hours old)`);

    return {
      present: true,
      valid: true,
      filePath,
      message: "Part-A publisher handoff is valid",
      handoff: { schemaVersion, environment, runId, email, mobile, createdAt, filePath },
    };
  } catch (error) {
    return {
      present: true,
      valid: false,
      filePath,
      message: error instanceof Error ? error.message : String(error),
    };
  }
}
