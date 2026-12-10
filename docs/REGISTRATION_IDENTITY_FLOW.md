# Signup, Registration Part-A and Part-B identity flow

## Account roles

- Signup creates and authenticates the applicant/owner account. Its email/mobile/role/status metadata is retained in the signup registry; its password is stored in Windows Credential Manager.
- Registration Part-A selects the latest successfully registered and authenticated Owner/Applicant account from Signup and retrieves its password from Windows Credential Manager. It then invites a separate publisher account.
- Registration Part-B authenticates as that invited publisher account.

The applicant password must never be reused as the invited publisher password.

## Publisher identity contract

Registration Part-A now uses the same `TEST_DATA.publisher.email` and `TEST_DATA.publisher.mobile` in both the Part-A publisher details and the Invite Publisher operation. A duplicate/invalid invitation is treated as a hard failure; the workflow no longer silently changes the email/mobile after the Part-A form has already been submitted.

The handoff is written only after the invitation submission step and contains only publisher email, mobile and timestamp. It does not contain a password, OTP or token. The handoff path is environment-specific (`artifacts/mou` or `artifacts/uat`). Part-A invalidates the previous handoff at the beginning of a new run so a failed run cannot accidentally reuse an earlier publisher identity.

Registration Part-B validates the Part-A handoff, retrieves credentials for that exact email from Windows Credential Manager, checks the stored email and (when present) mobile against the handoff, and uses the handoff email/mobile in the Part-B form. The static `test-data/invitePublisher.ts` identity is no longer used by the Part-B workflow.

## Credential provisioning boundary

The invitation workflow in this source does not create or receive the invited publisher's password. The publisher must complete the portal's actual activation/password-creation process first. The resulting publisher credentials must then be provisioned into Windows Credential Manager using the existing `credentialVault.save` API before Part-B runs. Part-B intentionally fails closed when that credential is absent or does not match the Part-A handoff.

Signup credentials and Part-A applicant authentication use the same secure credential vault service, keyed by account email. The applicant password is never copied to the invited publisher identity. Signup JSON/Excel exports and newly written signup artifacts contain metadata only; legacy plaintext passwords are stripped from the signup registry on read, and the legacy Excel export is removed during that migration.

## Verification

The changed TypeScript files passed a TypeScript transpilation syntax check. Full type-checking and live UAT/MOU execution were not run because this source archive does not include `node_modules` or an authenticated PRGI test environment.

## Secure invited-publisher credential enrollment

Part-A intentionally stores only the invited publisher's email and mobile. It does not invent or copy a password. After the invited publisher completes the portal's activation process and chooses their real password, run this command from the project root in an interactive Windows terminal:

`npm run publisher:credentials`

The command reads the latest valid Part-A handoff, requires the email and mobile to match it exactly, prompts for the activated publisher password without echoing it, confirms the password, stores it in Windows Credential Manager through `keytar`, and reads it back to verify the stored value. It never writes the password to the handoff JSON, `.env` files, logs, or command-line arguments.

Only after this step succeeds should Registration Part-B be run. If the portal uses a different activation process, complete that process first; this command stores credentials but does not activate accounts or bypass portal OTP/CAPTCHA.


## Mandatory first-time Owner/Applicant sequence

The required order is Signup → Owner/Applicant Publisher Profile → Registration Part-A → invited Publisher activation/credential enrollment → Registration Part-B. Signup stores the Owner/Applicant account in the secure credential vault. Publisher Profile logs in with that account and records a completion marker bound to the normalized email and selected BASE_URL only after the profile process returns successfully. Registration Part-A validates that marker against the latest successful Signup Owner/Applicant identity before opening the application. This guard also applies when `--no-deps` is supplied, so bypassing dependency resolution cannot bypass the profile prerequisite.

`registration-part-a` depends on `publisher-profile` for normal dependency-aware runs. `publisher-profile` deliberately does not execute Signup as a dependency, because doing so would create another account; it uses the latest successful Signup credentials already saved by the Signup workflow.

Recommended commands for a first-time account:

```bash
npx tsx src/index.ts run --workflow=signup --no-deps --env=uat
npx tsx src/index.ts run --workflow=publisher-profile --no-deps --env=uat
npx tsx src/index.ts run --workflow=registration-part-a --no-deps --env=uat
```

If running Part-A without `--no-deps`, the engine automatically runs Publisher Profile first. If the profile is not complete for the latest Signup identity and current environment, Part-A stops before entering the registration form.
