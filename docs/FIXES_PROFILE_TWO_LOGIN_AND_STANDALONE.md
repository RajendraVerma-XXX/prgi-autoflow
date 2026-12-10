# PRGI Publisher Profile and Independent Registration Fixes

## Implemented

- Profile automation now models two authenticated passes: first login completes initial profile fields, address proof, nominee details and initial non-affidavit uploads, then saves and completes eSign.
- The initial upload scan defers affidavit inputs so the profile document is not mistakenly attached as the affidavit.
- Second login/session reopens the profile, optionally enters Change/Edit mode, uploads the configured affidavit PDF, checks the affidavit acknowledgement and clicks Update. The workflow requires portal success confirmation before recording profile completion.
- Owner/Applicant second login uses the saved Signup account. Invited Publisher second login uses the exact Part-A handoff email and the activated publisher's credential-vault password; it never uses the applicant password.
- eSign detection recognizes a Confirm & E-sign action outside a dialog as well as a dialog or CDAC page. Entry detection was reduced from 60 seconds to 25 seconds and reports a failure rather than falsely passing.
- Native browser dialogs are accepted and transient HTML dialogs are closed before login/profile navigation; actual username/password login forms are preserved.
- Reduced per-character typing delays and page-ready waits to reduce unnecessary profile runtime.
- Added independent Part-A and Part-B npm commands using `--no-deps`; required profile/handoff/credential preconditions remain enforced.
- Removed Playwright project-level auto-dependencies for independently invoked Publisher Profile and Part-B projects. Workflow dependencies remain available for full-chain orchestration.

## Configuration

`PUBLISHER_PROFILE_AFFIDAVIT_FILE` is configured in `.env.uat` and `.env.mou`, pointing to `test-data/assets/sample-affidavit.pdf`. This is a synthetic test fixture and must not be used for an actual submission. Replace it with the authorized affidavit and disable test mode for real submission.

## Independent commands

```bash
npm run test:registration-a
npm run test:registration-b
```

Part-A requires a matching successful Owner Profile completion record. Part-B requires a valid Part-A handoff and the invited Publisher's real credentials in Windows Credential Manager.

## Validation

- `npm run validate:all`: PASS.
- TypeScript syntax/transpilation of four changed TypeScript files: PASS.
- Full `tsc --noEmit -p tsconfig.test.json`: BLOCKED because `@types/node` is not installed in this environment (TS2688).
- Live UAT browser execution: NOT RUN. eSign popup behavior, OTP/CAPTCHA and portal confirmation still require a real UAT run.
