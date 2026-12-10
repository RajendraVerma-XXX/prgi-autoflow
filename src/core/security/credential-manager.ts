import keytar from "keytar";

const SERVICE = "PRGI-Automation";
const ACCOUNT_PREFIX = "identity:";
const TEMPLATE_PREFIX = "template:";

export type CredentialIdentity =
  | "ownerApplicant"
  | "invitedPublisher"
  | "printerKeeper"
  | "iprUser"
  | "admin"
  | "legacy"
  | "signupTemplate";

export type CredentialEnvironment = "uat" | "mou" | "default";

export interface ManagedCredentials {
  email: string;
  mobile: string;
  password: string;
  identity: CredentialIdentity;
  environment: CredentialEnvironment;
  createdAt: string;
  updatedAt: string;
}

function normalizeEmail(email: string): string {
  const value = String(email || "").trim().toLowerCase();
  if (!/^\S+@\S+\.\S+$/.test(value)) throw new Error("A valid account email is required.");
  return value;
}

function normalizeMobile(mobile: string): string {
  const digits = String(mobile || "").replace(/\D/g, "");
  return digits.length === 12 && digits.startsWith("91") ? digits.slice(2) : digits;
}

export function resolveConfiguredCredentialIdentity(fallback: CredentialIdentity): CredentialIdentity {
  const configured = String(process.env.PRGI_CREDENTIAL_IDENTITY || "").trim();
  if (!configured) return fallback;
  const allowed: CredentialIdentity[] = ["ownerApplicant", "invitedPublisher", "printerKeeper", "iprUser", "admin"];
  if (!allowed.includes(configured as CredentialIdentity)) {
    throw new Error(`Invalid PRGI_CREDENTIAL_IDENTITY "${configured}". Allowed values: ${allowed.join(", ")}.`);
  }
  return configured as CredentialIdentity;
}

export function resolveCredentialEnvironment(value?: string): CredentialEnvironment {
  const environment = String(value || process.env.TEST_ENV || "").trim().toLowerCase();
  if (environment === "uat" || environment === "mou") return environment;
  if (!environment || environment === "default" || environment === "development" || environment === "test") return "default";
  throw new Error(`Unsupported credential environment "${environment}". Use uat or mou.`);
}

function accountFor(email: string, environment: CredentialEnvironment): string {
  return `${ACCOUNT_PREFIX}${environment}:${normalizeEmail(email)}`;
}

function validatePayload(value: unknown, expectedEmail: string, expectedIdentity: CredentialIdentity, expectedEnvironment: CredentialEnvironment): ManagedCredentials {
  if (!value || typeof value !== "object") throw new Error("Stored credentials are invalid.");
  const record = value as Partial<ManagedCredentials>;
  const email = normalizeEmail(String(record.email || ""));
  const identity = record.identity;
  const environment = resolveCredentialEnvironment(record.environment);
  if (email !== expectedEmail) throw new Error("Stored credential email does not match the requested account.");
  if (identity !== expectedIdentity) throw new Error(`Credential identity mismatch for ${email}. Expected ${expectedIdentity}; found ${identity || "untyped"}. Re-enroll the account.`);
  if (environment !== expectedEnvironment) throw new Error(`Credential environment mismatch for ${email}. Expected ${expectedEnvironment}; found ${environment}.`);
  if (typeof record.password !== "string" || !record.password.trim()) throw new Error("Stored credential password is empty.");
  return {
    email,
    mobile: normalizeMobile(String(record.mobile || "")),
    password: record.password,
    identity,
    environment,
    createdAt: String(record.createdAt || new Date().toISOString()),
    updatedAt: String(record.updatedAt || record.createdAt || new Date().toISOString()),
  };
}

export const credentialManager = {
  async saveTemplate(identity: CredentialIdentity, password: string, environment?: string): Promise<void> {
    if (!password?.trim()) throw new Error("Credential template password cannot be empty.");
    const env = resolveCredentialEnvironment(environment);
    await keytar.setPassword(SERVICE, `${TEMPLATE_PREFIX}${env}:${identity}`, password);
  },

  async getTemplate(identity: CredentialIdentity, environment?: string): Promise<string> {
    const env = resolveCredentialEnvironment(environment);
    const password = await keytar.getPassword(SERVICE, `${TEMPLATE_PREFIX}${env}:${identity}`);
    if (!password) throw new Error(`No secure password template is enrolled for ${identity} in ${env}.`);
    return password;
  },

  async hasTemplate(identity: CredentialIdentity, environment?: string): Promise<boolean> {
    const env = resolveCredentialEnvironment(environment);
    return Boolean(await keytar.getPassword(SERVICE, `${TEMPLATE_PREFIX}${env}:${identity}`));
  },

  async save(credentials: Omit<ManagedCredentials, "createdAt" | "updatedAt" | "environment" | "identity"> & {
    createdAt?: string;
    identity: CredentialIdentity;
    environment?: string;
  }): Promise<void> {
    const email = normalizeEmail(credentials.email);
    if (!credentials.password?.trim()) throw new Error("Account password cannot be empty.");
    if (!credentials.identity || credentials.identity === "legacy" || credentials.identity === "signupTemplate") {
      throw new Error("A concrete account identity is required. Legacy and template identities cannot be used for account credentials.");
    }
    const environment = resolveCredentialEnvironment(credentials.environment);
    const now = new Date().toISOString();
    const payload: ManagedCredentials = {
      email,
      mobile: normalizeMobile(credentials.mobile || ""),
      password: credentials.password,
      identity: credentials.identity,
      environment,
      createdAt: credentials.createdAt || now,
      updatedAt: now,
    };
    await keytar.setPassword(SERVICE, accountFor(email, environment), JSON.stringify(payload));
  },

  async get(emailValue: string, expectedIdentity: CredentialIdentity, environment?: string): Promise<ManagedCredentials> {
    if (!expectedIdentity || expectedIdentity === "legacy" || expectedIdentity === "signupTemplate") {
      throw new Error("A concrete expected credential identity is required.");
    }
    const email = normalizeEmail(emailValue);
    const env = resolveCredentialEnvironment(environment);
    const stored = await keytar.getPassword(SERVICE, accountFor(email, env));
    if (!stored) throw new Error(`Credentials are not enrolled in Windows Credential Manager for ${email} (${expectedIdentity}, ${env}).`);
    let parsed: unknown;
    try {
      parsed = JSON.parse(stored);
    } catch {
      throw new Error("Stored credentials could not be parsed. Re-enroll this account using the central credential command.");
    }
    return validatePayload(parsed, email, expectedIdentity, env);
  },

  async exists(emailValue: string, expectedIdentity: CredentialIdentity, environment?: string): Promise<boolean> {
    try {
      await credentialManager.get(emailValue, expectedIdentity, environment);
      return true;
    } catch {
      return false;
    }
  },

  async remove(emailValue: string, expectedIdentity: CredentialIdentity, environment?: string): Promise<void> {
    const email = normalizeEmail(emailValue);
    const env = resolveCredentialEnvironment(environment);
    const stored = await keytar.getPassword(SERVICE, accountFor(email, env));
    if (!stored) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(stored);
    } catch {
      throw new Error("Stored credential is malformed; refusing to delete without identity verification.");
    }
    const record = parsed as Partial<ManagedCredentials>;
    if (record.identity !== expectedIdentity || record.environment !== env || normalizeEmail(String(record.email || "")) !== email) {
      throw new Error("Credential removal refused because identity or environment does not match.");
    }
    await keytar.deletePassword(SERVICE, accountFor(email, env));
  },
};
