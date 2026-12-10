import "../src/config/load-environment";
import readline from "node:readline";
import { credentialManager } from "../src/core/security/credential-manager";

type KeyInfo = { ctrl?: boolean; meta?: boolean; name?: string };

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find(value => value.startsWith(prefix))?.slice(prefix.length).trim();
}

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
  const identity = option("identity") || "ownerApplicant";
  if (identity !== "ownerApplicant" && identity !== "printerKeeper" && identity !== "admin") {
    throw new Error("Signup template identity must be ownerApplicant, printerKeeper or admin.");
  }
  const password = await readHidden(`Enter the new-account password template for ${identity}: `);
  const confirmation = await readHidden("Confirm password: ");
  if (password.length < 8) throw new Error("Password must contain at least 8 characters.");
  if (password !== confirmation) throw new Error("Password confirmation does not match. Nothing was saved.");
  const environment = process.env.TEST_ENV || "default";
  await credentialManager.saveTemplate(identity, password, environment);
  const verified = await credentialManager.getTemplate(identity, environment);
  if (verified !== password) throw new Error("Credential template verification failed.");
  process.stdout.write(`Secure password template saved and verified for ${identity} (${environment}). Password was not displayed.\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`[CREDENTIAL-MANAGER] ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
