const fs = require('node:fs');
const path = require('node:path');

const root = process.cwd();
const requiredFiles = [
  'src/modules/prgi/signup/specs/signup.spec.ts',
  'src/modules/prgi/signup/workflows/Prgi_webapplication_signup.workflow.ts',
  'src/modules/prgi/publisher-profile/processes/publisher-profile-flow.ts',
  'src/modules/prgi/publisher-profile/workflows/publisher_profile.workflow.ts',
  'src/workflows/owner-profile-state.ts',
  'src/workflows/publisher-profile-state.ts',
  'src/modules/prgi/publisher-profile/processes/publisher-profile.process.ts',
  'src/config/workflows.ts',
  'src/modules/prgi/registration/part-a/specs/Registration-PartA.spec.ts',
  'src/modules/prgi/registration/part-a/handoff.ts',
  'src/modules/prgi/registration/part-a/pages/part-a.page.ts',
  'src/modules/prgi/registration/part-b/specs/Registration-PartB.spec.ts',
  'src/modules/prgi/registration/part-b/workflows/Registration_PartB.workflow.ts',
  'src/core/security/credential-manager.ts',
  'src/core/security/credential-vault.ts',
  'Scripts/set-publisher-credentials.ts',
  'Scripts/set-account-credentials.ts',
  'Scripts/set-signup-template.ts',
  'Scripts/check-account-credentials.ts',
  'Scripts/check-owner-applicant-credentials.ts',
  'Scripts/remove-account-credentials.ts'
];

const missing = requiredFiles.filter((file) => !fs.existsSync(path.join(root, file)));
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const credentialCommand = packageJson.scripts?.['publisher:credentials'];
const issues = [];

if (missing.length) issues.push(`Missing required files: ${missing.join(', ')}`);
if (credentialCommand !== 'tsx Scripts/set-publisher-credentials.ts') {
  issues.push('publisher:credentials package command is missing or incorrect.');
}
if (packageJson.scripts?.['credentials:set'] !== 'tsx Scripts/set-account-credentials.ts') {
  issues.push('credentials:set package command is missing or incorrect.');
}
const credentialManager = fs.readFileSync(path.join(root, 'src/core/security/credential-manager.ts'), 'utf8');
if (!credentialManager.includes('expectedIdentity') || !credentialManager.includes('Credential identity mismatch') || !credentialManager.includes('resolveCredentialEnvironment')) {
  issues.push('Central credential manager must enforce expected identity and environment during retrieval.');
}
if (credentialManager.includes('readLegacy(') || credentialManager.includes('LEGACY_PART_A_ACCOUNT')) {
  issues.push('Central credential manager must not automatically migrate unscoped legacy credentials.');
}
if (!credentialManager.includes('keytar.setPassword') || !credentialManager.includes('keytar.getPassword') || !credentialManager.includes('environment')) {
  issues.push('Central credential manager must save, retrieve and scope credentials by environment.');
}

const partB = fs.readFileSync(path.join(root, 'src/modules/prgi/registration/part-b/workflows/Registration_PartB.workflow.ts'), 'utf8');
if (!partB.includes('credentialVault.get(handoff.email, "invitedPublisher")')) {
  issues.push('Part-B does not retrieve credentials by the exact Part-A handoff email.');
}
if (!partB.includes('normalizedCredentialMobile !== handoff.mobile')) {
  issues.push('Part-B does not validate the stored publisher mobile against the Part-A handoff.');
}
if (!partB.includes('hasPublisherProfileCompleted(email)') || !partB.includes('markPublisherProfileCompleted(email)')) {
  issues.push('Part-B does not persist first-login invited-publisher profile completion.');
}
if (!partB.includes('await this.page.goto(OWNER_PROFILE_URL')) {
  issues.push('Part-B does not explicitly open the invited publisher owner profile after login.');
}
if (!partB.includes('publisher-profile-state')) {
  issues.push('Part-B publisher profile completion state is not connected.');
}
const partBProcess = fs.readFileSync(path.join(root, 'src/modules/prgi/registration/part-b/processes/Registration-PartB.process.ts'), 'utf8');
if (!partBProcess.includes('publisher-profile.process')) {
  issues.push('Part-B does not use the shared current Publisher Profile process.');
}
if (partBProcess.includes('publisher-profile/processes/profile-flow')) {
  issues.push('Part-B still imports the legacy Publisher Profile implementation.');
}
if (/applicantCredentials\.password|ownerCredentials\.password/.test(partB)) {
  issues.push('Part-B contains a possible applicant-password fallback.');
}

for (const legacyLogin of ['src/modules/prgi/registration/part-a/workflows/Title_verification_invitePublisher_full.workflow.ts', 'src/modules/prgi/registration/part-a/workflows/title_verification_full.workflow.ts']) {
  const source = fs.readFileSync(path.join(root, legacyLogin), 'utf8');
  if (!/credentialManager\.get\([^,]+, "ownerApplicant"\)/.test(source) || source.includes('TEST_DATA.auth.pass')) issues.push(`${legacyLogin} must retrieve its password from the central credential manager.`);
}
const partAWorkflow = fs.readFileSync(path.join(root, 'src/modules/prgi/registration/part-a/workflows/Registration_PartA.workflow.ts'), 'utf8');
if (!partAWorkflow.includes('requireOwnerProfileCompleted(applicantCredentials.email)')) {
  issues.push('Part-A does not enforce Owner/Applicant profile completion for the latest Signup identity.');
}
const profileWorkflow = fs.readFileSync(path.join(root, 'src/modules/prgi/publisher-profile/workflows/publisher_profile.workflow.ts'), 'utf8');
if (!profileWorkflow.includes('markOwnerProfileCompleted(owner.email)')) {
  issues.push('Publisher Profile does not record completion after the profile process succeeds.');
}
if (!profileWorkflow.includes('loginWithSavedCredential(page, registration)')) {
  issues.push('Publisher Profile must reuse the shared verified Signup authentication implementation.');
}
const workflowConfig = fs.readFileSync(path.join(root, 'src/config/workflows.ts'), 'utf8');
if (!workflowConfig.includes('dependsOn: ["publisher-profile"]')) {
  issues.push('Registration Part-A does not depend on Publisher Profile in the workflow graph.');
}

const handoff = fs.readFileSync(path.join(root, 'src/modules/prgi/registration/part-a/handoff.ts'), 'utf8');
if (!handoff.includes('writePartAHandoff') || !handoff.includes('validatePartAHandoff')) {
  issues.push('Part-A handoff writer or validator is missing.');
}


const profileFlow = fs.readFileSync(path.join(root, 'src/modules/prgi/publisher-profile/processes/publisher-profile-flow.ts'), 'utf8');
if (!profileFlow.includes('uploadAffidavitAndUpdateProfile')) issues.push('Publisher Profile second-login affidavit update is missing.');
if (!profileFlow.includes('ensureAadhaarAddressProof')) issues.push('Publisher Profile must ensure Aadhaar/address proof after eSign.');
if (!profileFlow.includes('addressProofAlreadyUploaded')) issues.push('Publisher Profile must skip Aadhaar upload when a document is already attached.');
if (!profileFlow.includes('closeDialogs(page, "after initial eSign completion")')) issues.push('Publisher Profile must close transient dialogs immediately after eSign.');
if (!profileFlow.includes('PUBLISHER_PROFILE_AADHAAR_FILE')) issues.push('Publisher Profile Aadhaar file path must be configurable by environment.');
if (!profileFlow.includes('findAffidavitAcknowledgement')) issues.push('Publisher Profile affidavit acknowledgement checkbox flow is missing.');
if (!profileFlow.includes('confirmButton?: Locator')) issues.push('eSign action detection outside a dialog is missing.');
if (!profileFlow.includes('Deferring affidavit upload to second-login profile update')) issues.push('Initial profile pass must defer affidavit upload until the second login.');
if (!profileFlow.includes('Second-login affidavit update confirmed by portal')) issues.push('Second-login affidavit update must be confirmed by the portal.');
if (!profileWorkflow.includes('ensureOwnerApplicantSession(page, true)')) issues.push('Owner profile second login callback is missing.');
if (!partB.includes('reauthenticatePublisherForProfileUpdate')) issues.push('Part-B invited publisher second login callback is missing.');
const scripts = packageJson.scripts || {};
for (const key of ['test:registration-a', 'test:registration-b']) {
  if (!scripts[key] || !(scripts[key].includes('--no-deps') || scripts[key].includes('--mode=independent'))) issues.push(`${key} must invoke independent workflow mode.`);
}

const modeRunner = path.join(root, 'Scripts/run-workflow-mode.cjs');
if (!fs.existsSync(modeRunner)) issues.push('Independent/dependent workflow mode runner is missing.');
else {
  const modeSource = fs.readFileSync(modeRunner, 'utf8');
  if (!modeSource.includes("'independent'") || !modeSource.includes("'dependent'")) issues.push('Workflow mode runner must support independent and dependent execution.');
  if (!modeSource.includes("runDependentPlan") || !modeSource.includes("registration-part-b") || !modeSource.includes("set-publisher-credentials.ts")) issues.push('Dependent workflow chains must pause for invited Publisher activation and securely enroll credentials before Part-B.'); 
  if (!modeSource.includes("loadWorkflowDependencies") || !modeSource.includes("resolvePlan")) issues.push('Workflow runner must resolve dependencies from the central workflow registry.');
  if (!modeSource.includes('acquireExecutionLock') || !modeSource.includes('releaseExecutionLock')) issues.push('Workflow runner must prevent overlapping executions with a process lock.');
  if (!modeSource.includes('hasValidOwnerApplicantCredentials')) issues.push('Dependent execution must reuse a valid Owner/Applicant credential instead of repeating Signup.');
}
for (const key of ['workflow:independent', 'workflow:dependent', 'registration:a:independent', 'registration:a:dependent', 'registration:b:independent', 'registration:b:dependent']) {
  if (!scripts[key]) issues.push(`Missing execution-mode package script '${key}'.`);
}
const workflowIds = [...workflowConfig.matchAll(/\bid:\s*"([^"]+)"/g)].map((match) => match[1]);
for (const workflowId of workflowIds) {
  for (const mode of ["independent", "dependent"]) {
    const key = `workflow:${workflowId}:${mode}`;
    if (!scripts[key]) issues.push(`Missing ${mode} execution command for workflow '${workflowId}'.`);
  }
}


if (packageJson.scripts?.['credentials:check'] !== 'tsx Scripts/check-account-credentials.ts') {
  issues.push('credentials:check package command is missing or incorrect.');
}
if (packageJson.scripts?.['credentials:check-owner'] !== 'tsx Scripts/check-owner-applicant-credentials.ts') {
  issues.push('credentials:check-owner package command is missing or incorrect.');
}
if (packageJson.scripts?.['credentials:remove'] !== 'tsx Scripts/remove-account-credentials.ts') {
  issues.push('credentials:remove package command is missing or incorrect.');
}
if (packageJson.scripts?.['credentials:signup-template'] !== 'tsx Scripts/set-signup-template.ts') {
  issues.push('credentials:signup-template package command is missing or incorrect.');
}
const signupData = fs.readFileSync(path.join(root, 'src/modules/prgi/signup/test-data.ts'), 'utf8');
const signupProcess = fs.readFileSync(path.join(root, 'src/modules/prgi/signup/processes/Prgi.webapplication.signup.process.ts'), 'utf8');
if (!signupProcess.includes('getLatestSuccessfulOwnerApplicantRegistration')) {
  issues.push('Signup must expose the latest environment-scoped Owner/Applicant registration for downstream login.');
}
if (/\bpassword\s*:/.test(signupData) || /"password"\s*:/.test(signupData)) issues.push('Signup test data must not contain a password field; retrieve the password template from the secure vault.');
if (!signupProcess.includes('getTemplate("ownerApplicant")')) issues.push('Signup must retrieve its initial password from the secure credential template.');
const legacySignupProcess = fs.readFileSync(path.join(root, 'src/modules/prgi/signup/processes/signup-registration-process.ts'), 'utf8');
if (!legacySignupProcess.includes('getTemplate("ownerApplicant")') || legacySignupProcess.includes('password: data.password')) issues.push('Legacy Signup process must use the secure password template and must not write plaintext passwords to artifacts.');
for (const sourcePath of [
  'src/modules/prgi/new-edition/processes/Prgi.webapplication.new.edition.process.ts',
  'src/modules/prgi/registration/revise/processes/Prgi.webapplication.revise.registration.process.ts',
  'src/modules/prgi/new-edition/owner-esign/processes/printer-approval-owner-esign.process.ts'
]) {
  const source = fs.readFileSync(path.join(root, sourcePath), 'utf8');
  if (!source.includes('credentialManager.get(')) issues.push(`${sourcePath} must retrieve Owner passwords from the central credential manager.`);
  if (/typeof credential\?\.password === "string"/.test(source)) issues.push(`${sourcePath} must not read passwords from Signup metadata.`);
}

const sourceFiles = [];
function collectSourceFiles(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory() && !['node_modules', '.git'].includes(entry.name)) collectSourceFiles(full);
    else if (entry.isFile() && /\\.(ts|js|cjs)$/.test(entry.name)) sourceFiles.push(full);
  }
}
collectSourceFiles(root);
for (const file of sourceFiles) {
  const relative = path.relative(root, file);
  if (relative === 'src/core/security/credential-manager.ts') continue;
  const lines = fs.readFileSync(file, 'utf8').split(/\\r?\\n/);
  for (const line of lines) {
    if (!line.includes('credentialManager.get(')) continue;
    const hasIdentity = [
      ', "ownerApplicant"',
      ', "invitedPublisher"',
      ', "printerKeeper"',
      ', "iprUser"',
      ', "admin"',
      ', resolveConfiguredCredentialIdentity(',
      ', identity,'
    ].some((token) => line.includes(token));
    if (!hasIdentity) issues.push(`${relative} contains a credential retrieval without an explicit identity.`);
  }
}
if (issues.length) {
  process.stderr.write(`[PRGI-CHAIN-VALIDATION] FAILED\n${issues.map((issue) => `- ${issue}`).join('\n')}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write(`[PRGI-CHAIN-VALIDATION] PASS (${requiredFiles.length} required files and credential/handoff invariants checked)\n`);
}
