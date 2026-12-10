# PRGI Workflow Execution Modes

Every registered workflow can be run in either independent or dependency-aware mode. Independent mode runs only the selected workflow and preserves its business preconditions (for example, Part-A still requires the matching completed Owner Profile; Part-B still requires a valid Part-A handoff and invited publisher credentials). Dependency-aware mode resolves and executes prerequisite workflows first.

## Generic commands

```bash
npm run workflow:independent -- --workflow=publisher-profile --env=uat
npm run workflow:dependent -- --workflow=publisher-profile --env=uat
npm run workflow:independent -- --workflow=registration-part-a --env=uat
npm run workflow:dependent -- --workflow=registration-part-a --env=uat
npm run workflow:independent -- --workflow=registration-part-b --env=uat
npm run workflow:dependent -- --workflow=registration-part-b --env=uat
```

Replace `uat` with `mou` to select the MOU environment.

## Part-A and Part-B shortcuts

Independent Part-A:

```bash
npm run registration:a:independent -- --env=uat
```

Dependency-aware Part-A (Signup -> Owner Profile -> Part-A):

```bash
npm run registration:a:dependent -- --env=uat
```

Independent Part-B (requires a previously completed Part-A handoff, activated invited publisher account, and credentials in Windows Credential Manager):

```bash
npm run registration:b:independent -- --env=uat
```

Dependency-aware Part-B: runs Signup -> Owner Profile -> Part-A, pauses for invited publisher activation, securely enrolls the invited publisher password, then runs Part-B:

```bash
npm run registration:b:dependent -- --env=uat
```

## Important semantics

- Independent means no prerequisite workflow is automatically executed. It does not disable the selected workflow's data, identity, profile, handoff, or credential checks.
- Dependent means prerequisites are executed in topological order.
- Part-B dependent mode has an explicit human activation gate because the invited publisher must activate their account outside the automation. The actual password is entered through a hidden terminal prompt and stored in Windows Credential Manager; it is not written to `.env`, JSON handoff, or logs.
- Do not use synthetic `TEST ONLY` fixtures for an actual submission. The `.env.uat` and `.env.mou` defaults are test fixtures intended only for test environments.


## Every registered workflow: independent and dependent commands

The package now exposes a pair of commands for every workflow ID in `src/config/workflows.ts`.

Examples:

```powershell
npm run workflow:signup:independent -- --env=uat
npm run workflow:signup:dependent -- --env=uat
npm run workflow:publisher-profile:independent -- --env=uat
npm run workflow:publisher-profile:dependent -- --env=uat
npm run workflow:printer-keeper:independent -- --env=uat
npm run workflow:printer-keeper:dependent -- --env=uat
npm run workflow:new-edition:independent -- --env=uat
npm run workflow:new-edition:dependent -- --env=uat
npm run workflow:regularity:independent -- --env=uat
npm run workflow:regularity:dependent -- --env=uat
npm run workflow:scanner:independent -- --env=uat
npm run workflow:scanner:dependent -- --env=uat
```

Use the same naming pattern for the remaining IDs: `workflow:<workflow-id>:independent` and `workflow:<workflow-id>:dependent`. The workflow runner reads dependencies from the central TypeScript workflow registry rather than maintaining a second hard-coded workflow allow-list.

For dependency paths that include Registration Part-B, dependent mode runs Signup -> Owner Profile -> Part-A, pauses for the invited Publisher to activate, securely enrolls that Publisher's credentials, then runs Part-B and each downstream workflow in topological order. It does not rerun already completed prerequisites between steps. Independent mode always executes only the selected workflow.

## Current downstream dependency chain

- Signup -> Publisher Profile -> Registration Part-A -> Registration Part-B
- Registration Part-B -> Printer/Keeper -> Submit SA
- Registration Part-B -> New Edition -> New Edition Printer -> New Edition Printer Approval / Owner eSign
- Registration Part-B -> Revise Registration
- Registration Part-B -> Regularity
- Registration Part-B -> Help Desk -> Help Desk Grievance
- Registration Part-B -> Owner Transfer
- Registration Part-B -> Ceasing
- Registration Part-B -> New Edition Registration
- Registration Part-B -> Printer Publisher Submit -> Printer Publisher DM Approval

Scanner and legacy application-specific workflows remain independently executable and do not invent registration prerequisites.

## Publisher Profile post-eSign update

After the initial Confirm & E-sign callback, the Publisher Profile workflow now:
1. Closes transient portal dialogs with a short bounded retry, while preserving Confirm & E-sign and OTP dialogs.
2. Returns to the Owner Profile and waits for its actual route/fields rather than adding long fixed sleeps.
3. Enables Address Proof and selects Aadhaar.
4. Detects an existing Aadhaar/address-proof attachment and skips re-upload when one is already present.
5. Uploads the configured Aadhaar file only when missing.
6. Ensures the Government Organization `No` radio selection and the required profile checkbox state.
7. Completes the affidavit acknowledgement and Update action, then checks the portal confirmation with a bounded 12-second poll.

Configure `PUBLISHER_PROFILE_AADHAAR_FILE` in `.env.uat` and `.env.mou`. The included path is a watermarked test fixture; replace it with an authorized document for your test account. Never use `TEST ONLY` fixtures for actual submissions.


## Execution safety and credential reuse

- The workflow-mode runner creates `artifacts/workflow-runner.lock` before execution and removes it after completion. A second runner is rejected while another workflow is active. If a process is forcibly terminated, the next run checks the recorded PID and clears only a stale lock.
- Independent mode prints only the selected workflow in its execution plan and separately identifies prerequisites that it will not execute.
- Dependent mode checks for a successful Owner/Applicant account and verifies its environment-scoped Windows Credential Manager entry before deciding to run Signup. If a valid account already exists, Signup is reused and not repeated. If no valid account exists, the required Signup prerequisite is executed.
- Publisher Profile now uses the same shared login-form discovery, credential verification, response monitoring, and authentication confirmation routine used by Signup. This removes the separate, narrower login implementation that previously failed to detect some portal login forms.
- Do not launch another workflow in a second terminal while the runner is active. The lock is intentional protection for shared artifacts and credential metadata.
