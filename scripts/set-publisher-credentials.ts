import "../src/config/load-environment";
import readline from "node:readline";
import { validatePartAHandoff } from "../src/modules/prgi/registration/part-a/handoff";
import { credentialVault } from "../src/core/security/credential-vault";

function readOption(name: string): string | undefined {
  const prefix = `--${name}=`;
  const value = process.argv.slice(2).find((argument) => argument.startsWith(prefix));
  return value?.slice(prefix.length).trim();
}

type KeyInfo = { ctrl?: boolean; meta?: boolean; name?: string };

function readHidden(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const input = process.stdin;
    const output = process.stdout;

    if (!input.isTTY || typeof input.setRawMode !== "function") {
      reject(new Error("Publisher credential setup requires an interactive terminal so the password can be entered without echo."));
      return;
    }

    output.write(prompt);
    readline.emitKeypressEvents(input);
    input.setRawMode(true);
    input.resume();
    input.setEncoding("utf8");

    let value = "";
    const cleanup = () => {
      input.removeListener("keypress", onKeypress);
      input.setRawMode(false);
      output.write("\n");
    };

    const onKeypress = (character: string, key: KeyInfo) => {
      if (key?.ctrl && key.name === "c") {
        cleanup();
        reject(new Error("Credential setup cancelled."));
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
      if (!key?.ctrl && !key?.meta && character && character >= " ") {
        value += character;
      }
    };

    input.on("keypress", onKeypress);
  });
}

async function main(): Promise<void> {
  const validation = validatePartAHandoff();
  if (!validation.valid || !validation.handoff) {
    throw new Error(`Cannot save publisher credentials: ${validation.message}`);
  }

  const handoff = validation.handoff;
  const email = (readOption("email") || handoff.email).trim().toLowerCase();
  const mobile = (readOption("mobile") || handoff.mobile).replace(/\D/g, "");

  if (email !== handoff.email) {
    throw new Error(`Credential email must exactly match the latest Part-A invited publisher: ${handoff.email}`);
  }
  if (mobile !== handoff.mobile) {
    throw new Error("Credential mobile must exactly match the latest Part-A publisher handoff.");
  }

  const password = await readHidden("Enter the activated publisher account password: ");
  const confirmation = await readHidden("Confirm publisher account password: ");

  if (!password || password.length < 8) {
    throw new Error("Publisher password must contain at least 8 characters.");
  }
  if (password !== confirmation) {
    throw new Error("Password confirmation does not match. No credentials were saved.");
  }

  await credentialVault.save({
    email,
    mobile,
    password,
    identity: "invitedPublisher",
    createdAt: new Date().toISOString(),
  });

  const saved = await credentialVault.get(email, "invitedPublisher", process.env.TEST_ENV);
  if (saved.email.trim().toLowerCase() !== email || saved.mobile.replace(/\D/g, "") !== mobile || saved.password !== password) {
    throw new Error("Credential vault verification failed. Part-B must not be started.");
  }

  process.stdout.write(`Publisher credentials securely saved and verified for ${email}. Password was not displayed.\n`);
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`[PUBLISHER-CREDENTIALS] ${message}\n`);
  process.exitCode = 1;
});
