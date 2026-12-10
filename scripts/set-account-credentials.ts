import "../src/config/load-environment";
import readline from "node:readline";
import { credentialManager, type CredentialIdentity } from "../src/core/security/credential-manager";

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((value) => value.startsWith(prefix))?.slice(prefix.length).trim();
}

type KeyInfo = { ctrl?: boolean; meta?: boolean; name?: string };

function readHidden(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    if (!input.isTTY || typeof input.setRawMode !== "function") {
      reject(new Error("Credential enrollment requires an interactive terminal."));
      return;
    }
    process.stdout.write(prompt);
    readline.emitKeypressEvents(input);
    input.setRawMode(true);
    input.resume();
    input.setEncoding("utf8");
    let value = "";
    const cleanup = () => {
      input.removeListener("keypress", onKeypress);
      input.setRawMode(false);
      process.stdout.write("\n");
    };
    const onKeypress = (character: string, key: KeyInfo) => {
      if (key?.ctrl && key.name === "c") {
        cleanup();
        reject(new Error("Credential enrollment cancelled."));
        return;
      }
      if (key?.name === "return" || key?.name === "enter") {
        cleanup();
        resolve(value);
        return;
      }
      if (key?.name === "backspace") {
        value = value.slice(0, -1);
        return;
      }
      if (!key?.ctrl && !key?.meta && character && character >= " ") value += character;
    };
    input.on("keypress", onKeypress);
  });
}

async function main(): Promise<void> {
  const email = option("email") || "";
  const mobile = option("mobile") || "";
  const identity = (option("identity") || "ownerApplicant") as CredentialIdentity;
  const allowed: CredentialIdentity[] = ["ownerApplicant", "invitedPublisher", "printerKeeper", "iprUser", "admin"];
  if (!allowed.includes(identity)) throw new Error(`Unsupported identity. Use: ${allowed.join(", ")}`);
  if (!/^\S+@\S+\.\S+$/.test(email.trim())) throw new Error("Provide a valid --email value.");
  const password = await readHidden(`Enter the ${identity} password for ${email}: `);
  const confirmation = await readHidden("Confirm password: ");
  if (!password || password.length < 8) throw new Error("Password must contain at least 8 characters.");
  if (password !== confirmation) throw new Error("Password confirmation does not match. Nothing was saved.");
  await credentialManager.save({ email, mobile, password, identity, environment: process.env.TEST_ENV });
  const saved = await credentialManager.get(email, identity, process.env.TEST_ENV);
  if (saved.email !== email.trim().toLowerCase() || saved.password !== password || saved.identity !== identity) {
    throw new Error("Credential verification failed.");
  }
  process.stdout.write(`Credentials securely saved and verified for ${email} (${identity}, ${process.env.TEST_ENV || "default"}). Password was not displayed.\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`[CREDENTIAL-MANAGER] ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
