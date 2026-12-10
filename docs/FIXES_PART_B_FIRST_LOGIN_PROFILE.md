# Part-B First-Login Publisher Profile Fix

## Change

Registration Part-B now completes the invited publisher's Owner/Publisher Profile on the first successful login before opening the Registration List.

- Part-B retrieves credentials only for the exact publisher email in the Part-A handoff and validates the mobile number.
- After authentication, it checks a profile-completion state keyed to the invited publisher email, environment, and BASE_URL.
- If no matching completion state exists, it explicitly opens `OWNER_PROFILE_URL`, confirms the portal did not redirect back to login, and invokes the same current Publisher Profile process used by the standalone Publisher Profile workflow.
- The completion state is written only after the profile automation returns successfully and the session remains authenticated.
- Subsequent Part-B retries for the same publisher/environment do not rerun the first-login profile update.
- The legacy Part-B import of `publisher-profile/processes/profile-flow` was replaced with `publisher-profile.process`, which exports the current `publisher-profile-flow` implementation and its configured upload-path validation.

## Validation performed

- Focused registration-chain structural validation: PASS (15 required files and credential/handoff invariants).
- TypeScript transpilation/syntax validation: PASS for the three changed TypeScript files.
- Relative import target checks: PASS for all changed imports.
- Full TypeScript project build: NOT RUN; dependency installation is not available in this working environment.
- Live UAT execution: NOT RUN; must be verified against the UAT portal with the invited publisher's real activated account, OTP/CAPTCHA/eSign steps, and valid supporting documents.

## Run

After Part-A has completed and the invited publisher has activated their account and stored their actual credentials in Windows Credential Manager:

```bash
npx tsx src/index.ts run --workflow=registration-part-b --no-deps --env=uat
```

On the first successful login, Part-B runs the publisher profile process and only then proceeds to the Registration List and Part-B form. If the profile process fails, Part-B stops and does not continue to registration submission.
