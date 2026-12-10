import "../src/config/load-environment";
import { getLatestSuccessfulOwnerApplicantRegistration } from "../src/modules/prgi/signup/processes/Prgi.webapplication.signup.process";

async function main(): Promise<void> {
  const registration = await getLatestSuccessfulOwnerApplicantRegistration();
  process.stdout.write(`Verified Owner/Applicant credential for ${registration.email} in ${process.env.TEST_ENV?.toUpperCase()}\n`);
}

main().catch((error) => {
  process.stderr.write(`[CREDENTIAL CHECK] ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
