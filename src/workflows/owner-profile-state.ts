import fs from "node:fs";
import path from "node:path";

export interface OwnerProfileCompletion {
  email: string;
  completedAt: string;
  baseUrl: string;
}

const STATE_PATH = path.resolve(process.cwd(), "artifacts", "workflow-context", "owner-profile-completed.json");

function normalizedBaseUrl(): string {
  return (process.env.BASE_URL || "").trim().replace(/\/$/, "").toLowerCase();
}

export function markOwnerProfileCompleted(email: string): OwnerProfileCompletion {
  const normalizedEmail = email.trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
    throw new Error("[OWNER PROFILE] Cannot record completion without a valid Owner/Applicant email.");
  }
  const completion: OwnerProfileCompletion = {
    email: normalizedEmail,
    completedAt: new Date().toISOString(),
    baseUrl: normalizedBaseUrl(),
  };
  fs.mkdirSync(path.dirname(STATE_PATH), { recursive: true });
  const temporaryPath = `${STATE_PATH}.tmp`;
  fs.writeFileSync(temporaryPath, JSON.stringify(completion, null, 2), { encoding: "utf8", mode: 0o600 });
  fs.renameSync(temporaryPath, STATE_PATH);
  return completion;
}

export function requireOwnerProfileCompleted(email: string): OwnerProfileCompletion {
  const normalizedEmail = email.trim().toLowerCase();
  if (!fs.existsSync(STATE_PATH)) {
    throw new Error("[REGISTRATION PART-A] Owner/Applicant profile has not been completed. Run 'publisher-profile' after Signup and before Registration Part-A.");
  }
  let completion: OwnerProfileCompletion;
  try {
    completion = JSON.parse(fs.readFileSync(STATE_PATH, "utf8")) as OwnerProfileCompletion;
  } catch {
    throw new Error("[REGISTRATION PART-A] Owner profile completion record is invalid. Run 'publisher-profile' again.");
  }
  if (completion.email?.trim().toLowerCase() !== normalizedEmail) {
    throw new Error("[REGISTRATION PART-A] Owner profile completion belongs to a different Signup account. Complete the profile for the latest Owner/Applicant account first.");
  }
  if ((completion.baseUrl || "").toLowerCase() !== normalizedBaseUrl()) {
    throw new Error("[REGISTRATION PART-A] Owner profile was completed in a different environment. Complete Publisher Profile in the currently selected environment.");
  }
  return completion;
}
