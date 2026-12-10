import "../src/config/load-environment";
import { credentialManager, type CredentialIdentity } from "../src/core/security/credential-manager";

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((value) => value.startsWith(prefix))?.slice(prefix.length).trim();
}

async function main(): Promise<void> {
  const email = option("email") || "";
  const identity = (option("identity") || "") as CredentialIdentity;
  if (!/^\\S+@\\S+\\.\\S+$/.test(email)) throw new Error("Provide a valid --email value.");
  if (!["ownerApplicant", "invitedPublisher", "printerKeeper", "iprUser", "admin"].includes(identity)) {
    throw new Error("Provide a valid --identity: ownerApplicant, invitedPublisher, printerKeeper, iprUser or admin.");
  }
  const credential = await credentialManager.get(email, identity, process.env.TEST_ENV);
  process.stdout.write(`Credential verified: ${credential.email} | ${credential.identity} | ${credential.environment}. Password was not displayed.\\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`[CREDENTIAL-CHECK] ${error instanceof Error ? error.message : String(error)}\\n`);
  process.exitCode = 1;
});
