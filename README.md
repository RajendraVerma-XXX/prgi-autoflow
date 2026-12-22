PRGI first-time registration chain
One-time setup
Extract this project into a new folder.
Install dependencies once: npm ci.
Keep the project root as the current terminal directory.
Review .env.uat and verify BASE_URL points to the intended UAT portal.
One command
Run the entire first-time chain with one command:

npm run prgi:registration:chain -- --env=uat
For MOU use npm run prgi:registration:chain -- --env=mou.

The runner executes the following stages and stops immediately on a failed stage:

Signup (including manual OTP/CAPTCHA where the portal requires it).
Owner/Applicant Publisher Profile (login, profile fields, upload, save, eSign).
Registration Part-A (including its submission and invited-publisher handoff).
Pause for the user to activate the invited publisher account through the portal invitation.
Securely enroll the activated invited publisher password into Windows Credential Manager.
Registration Part-B (publisher login, first-login Publisher Profile if incomplete, then Part-B).
The browser is launched headed. OTP, CAPTCHA, Aadhaar/eSign and publisher activation are external portal checkpoints and must be completed by the authorized user. The runner cannot bypass them.

Test documents
test-data/assets contains valid-format, fixed-size synthetic fixtures:

PDF fixtures: exactly 131,072 bytes (128 KiB) each.
PNG fixtures: exactly 65,536 bytes (64 KiB) each.
Profile upload selection maps image/photo inputs to the PNG fixture and document inputs to the PDF fixture.
Every fixture is visibly watermarked TEST ONLY - NOT VALID FOR SUBMISSION. The UAT/MOU env files point to these fixtures and set PRGI_TEST_MODE=true. The chain runner requires typing TEST before it will upload them. These fixtures are only for validating UAT/MOU upload controls and automation wiring. Never use them for an actual legal or government submission.

Before an actual submission, set PRGI_TEST_MODE=false, replace every PART_A_*_FILE, PUBLISHER_PROFILE_UPLOAD_FILE, and PART_B_AFFIDAVIT_FILE value with genuine authorized files of the required type, and use the runner's REAL confirmation.

Validation
npm run validate:all
This checks configured workflow specs, package script targets, dependency order, handoff/credential invariants, and test fixture signatures. It does not prove the live portal accepted the data. Verify the final application status and acknowledgement/reference number in the portal.

Publisher Profile two-login scenario
The Owner/Applicant and invited Publisher profile flow is split into two authenticated passes:

First login: complete the initial profile fields, address proof, nominee details, initial documents, save, and complete the first eSign flow.
Second login/session: reopen the profile, upload the configured affidavit PDF, check the affidavit acknowledgement, click Update, and require a portal success message before marking the profile complete.
Configure PUBLISHER_PROFILE_AFFIDAVIT_FILE in .env.uat or .env.mou. The default UAT/MOU test fixture is test-data/assets/sample-affidavit.pdf and is watermarked test data only. Replace it with an authorized affidavit for a real submission and disable test mode.

Run Registration modules independently
Part-A can be started independently after the matching Owner Profile completion record exists:

npm run test:registration-a
Part-B can be started independently after a valid Part-A handoff exists and the invited Publisher account is activated with credentials stored in Windows Credential Manager:

npm run test:registration-b
These commands use --no-deps; they do not automatically rerun Signup, Publisher Profile, or Part-A. Required identity, handoff, and profile-completion validations remain enforced.
