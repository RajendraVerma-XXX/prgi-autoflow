# PRGI project full-chain audit and one-command runner

## Corrections

1. Fixed the workflow dependency graph: `publisher-profile` now has an execution dependency on `signup`; Part-A depends on Publisher Profile; Part-B depends on Part-A. The dependency-aware chain therefore resolves in the intended order.
2. Added `Scripts/run-registration-chain.cjs` and package commands for UAT/MOU. One command executes Signup -> Owner Profile -> Part-A, pauses for invited publisher activation and hidden credential enrollment, then executes Part-B. It stops immediately on a failed stage.
3. Added a typed confirmation before any synthetic test document can be used. The runner validates every configured upload path and file signature before opening the portal.
4. Generated valid-format synthetic PDF and PNG assets with visible `TEST ONLY - NOT VALID FOR SUBMISSION` watermarks. PDFs are exactly 131,072 bytes (128 KiB); PNGs are exactly 65,536 bytes (64 KiB).
5. Replaced the old 1x1 generated Part-A PNG with separate configured assets for ID proof (PDF), address proof (PDF), applicant image (PNG), and affidavit (PDF).
6. Publisher Profile now selects a PNG/JPEG fixture for image/photo file inputs and a PDF/image document configured for document inputs; it no longer blindly uploads the same PDF to every file input.
7. Part-B affidavit path is configurable and validates PDF signature and EOF marker before upload.
8. Added a guard that rejects watermarked synthetic documents whenever `PRGI_TEST_MODE` is disabled.
9. Added project validation for all configured workflow spec paths, package script targets, required chain dependencies, environment paths, data-file references, and upload fixture signatures.
10. Removed stale package scripts that referenced missing validation/audit/reset scripts and added working `validate:project`, `validate:all`, and registration-chain commands.
11. Part-A login now waits for manual CAPTCHA completion in headed mode before clicking Login.


12. Publisher Profile now reuses Signup's shared login implementation and resolves the latest successful Owner/Applicant record with explicit environment scoping.
13. Added a secure Owner/Applicant credential preflight. Dependent workflows reuse an existing successful account rather than repeating Signup and generating duplicate UAT registrations.
14. Added a process-level workflow runner lock to reject overlapping independent/dependent runs and protect shared credential metadata and handoff artifacts.
15. Corrected independent-mode execution-plan output so it clearly distinguishes the selected workflow from prerequisites that are intentionally skipped.

## Test assets

- `test-data/assets/test-only-owner-profile.pdf`
- `test-data/assets/test-only-id-proof.pdf`
- `test-data/assets/test-only-address-proof.pdf`
- `test-data/assets/sample-affidavit.pdf`
- `test-data/assets/sample-affidavit-copy.pdf`
- `test-data/assets/sample-doc.pdf`
- `test-data/assets/sample-doc.png`
- `test-data/assets/test-only-applicant-image.png`
- `test-data/sample-affidavit.pdf` (legacy New Edition path)

These are synthetic fixtures for UAT/MOU automation testing only. They are not legal, identity, address, affidavit, or applicant documents and must never be used for an actual application submission.

## Validation results

- `npm run validate:all`: PASS after the authentication reuse, credential preflight, and execution-lock changes.
- Project package-script targets and workflow spec paths: PASS.
- Workflow dependency chain and handoff/credential invariants: PASS.
- Data-file references in `test-data/*.ts`: PASS.
- TypeScript syntax/transpilation: PASS for 361 TypeScript files.
- Relative import resolution: PASS for 371 source/script/data files; zero missing relative imports.
- PDF/PNG signatures and exact fixture sizes: PASS.
- Full `tsc --noEmit -p tsconfig.json`: BLOCKED because this container has no installed `@types/node` or project `node_modules`.
- `npm ci --ignore-scripts --prefer-offline`: timed out in this environment; dependencies could not be installed here.
- Live UAT browser execution: NOT RUN. OTP, CAPTCHA, eSign, account activation, portal validation and real submission require the user's authorized UAT session.
- Workflow lock behavior: PASS using two simultaneous runner processes; the second process was rejected and the lock was removed after the first process completed.
- Full TypeScript typecheck: NOT VERIFIED in this environment because dependency installation did not complete; changed TypeScript files passed syntax transpilation.

## Run

Install dependencies once:

```bash
npm ci
```

Then run the complete registration chain with one command:

```bash
npm run prgi:registration:chain -- --env=uat
```

The command requires the user to type `TEST` because the included UAT/MOU environment files point to synthetic test fixtures. It pauses after Part-A for invited publisher activation, then securely prompts for the activated publisher password and continues to Part-B.

For an actual application submission, set `PRGI_TEST_MODE=false`, configure all upload paths to genuine authorized documents, and confirm `REAL` when prompted. The project blocks known watermarked test fixtures in that mode.
