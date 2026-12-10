import "../src/config/load-environment";
import { credentialManager, type CredentialIdentity } from "../src/core/security/credential-manager";

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((value) => value.startsWith(prefix))?.slice(prefix.length).trim();
}

async function main(): Promise<void> {
  const email = option("email") || "";
  const identity = (option("identity") || "") as CredentialIdentity;
  const confirmation = option("confirm") || "";
  if (!/^\\S+@\\S+\\.\\S+$/.test(email)) throw new Error("Provide a valid --email value.");
  if (!["ownerApplicant", "invitedPublisher", "printerKeeper", "iprUser", "admin"].includes(identity)) {
    throw new Error("Provide a valid --identity: ownerApplicant, invitedPublisher, printerKeeper, iprUser or admin.");
  }
  if (confirmation !== "REMOVE") throw new Error("Removal requires --confirm=REMOVE.");
  const env = process.env.TEST_ENV || "default";
  await credentialManager.remove(email, identity, env);
  process.stdout.write(`Credential removed for ${email} | ${identity} | ${env}.\\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`[CREDENTIAL-REMOVE] ${error instanceof Error ? error.message : String(error)}\\n`);
  process.exitCode = 1;
});
