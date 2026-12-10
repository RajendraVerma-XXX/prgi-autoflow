const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { spawnSync } = require('node:child_process');

const root = process.cwd();
const args = process.argv.slice(2);
const inlineEnv = args.find((value) => value.startsWith('--env='));
const envIndex = args.indexOf('--env');
const selectedEnvironment = (inlineEnv ? inlineEnv.slice(6) : envIndex >= 0 ? args[envIndex + 1] : 'uat').toLowerCase();

if (!['uat', 'mou'].includes(selectedEnvironment)) {
  process.stderr.write('Use --env=uat or --env=mou.\n');
  process.exit(2);
}

const envPath = path.join(root, `.env.${selectedEnvironment}`);
if (!fs.existsSync(envPath)) {
  process.stderr.write(`Environment file is missing: ${envPath}\n`);
  process.exit(2);
}

function readEnvFile(filePath) {
  const values = {};
  for (const rawLine of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const separator = line.indexOf('=');
    if (separator < 1) continue;
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    values[key] = value;
  }
  return values;
}

const envValues = readEnvFile(envPath);
const testMode = /^(1|true|yes)$/i.test(envValues.PRGI_TEST_MODE || 'false');
const tsxCli = path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const lockDirectory = path.join(root, 'artifacts');
const lockPath = path.join(lockDirectory, 'workflow-runner.lock');
let lockOwned = false;

function acquireExecutionLock() {
  fs.mkdirSync(lockDirectory, { recursive: true });
  const payload = { pid: process.pid, workflow: 'registration-chain', mode: 'dependent', environment: selectedEnvironment, startedAt: new Date().toISOString() };
  try {
    const descriptor = fs.openSync(lockPath, 'wx');
    fs.writeFileSync(descriptor, JSON.stringify(payload, null, 2));
    fs.closeSync(descriptor);
    lockOwned = true;
    return;
  } catch (error) {
    if (!error || error.code !== 'EEXIST') throw error;
  }
  let existing = null;
  try { existing = JSON.parse(fs.readFileSync(lockPath, 'utf8')); } catch {}
  let running = false;
  if (existing && Number.isInteger(Number(existing.pid)) && Number(existing.pid) > 0) {
    try { process.kill(Number(existing.pid), 0); running = true; }
    catch (error) { running = Boolean(error && error.code === 'EPERM'); }
  }
  if (running) throw new Error(`Another PRGI workflow is already running (PID ${existing.pid}, workflow ${existing.workflow || 'unknown'}, environment ${existing.environment || 'unknown'}). Wait for it to finish before starting the registration chain.`);
  try { fs.unlinkSync(lockPath); }
  catch { throw new Error(`A stale workflow lock could not be cleared: ${lockPath}. Verify no PRGI workflow is running, then remove this lock file manually.`); }
  const descriptor = fs.openSync(lockPath, 'wx');
  fs.writeFileSync(descriptor, JSON.stringify(payload, null, 2));
  fs.closeSync(descriptor);
  lockOwned = true;
}

function releaseExecutionLock() {
  if (!lockOwned) return;
  try {
    const current = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
    if (Number(current.pid) === process.pid) fs.unlinkSync(lockPath);
  } catch {}
  lockOwned = false;
}

function resolveFile(key, allowedExtensions) {
  const value = envValues[key];
  if (!value) throw new Error(`${key} is not configured in ${path.basename(envPath)}.`);
  const resolved = path.isAbsolute(value) ? value : path.resolve(root, value);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) throw new Error(`${key} file does not exist: ${resolved}`);
  const bytes = fs.readFileSync(resolved);
  if (bytes.length < 1024) throw new Error(`${key} file is too small (< 1 KB): ${resolved}`);
  const extension = path.extname(resolved).toLowerCase();
  if (!allowedExtensions.includes(extension)) throw new Error(`${key} must use one of ${allowedExtensions.join(', ')}; received ${extension}: ${resolved}`);
  if (extension === '.pdf' && (bytes.subarray(0, 5).toString('ascii') !== '%PDF-' || !bytes.includes(Buffer.from('%%EOF')))) throw new Error(`${key} is not a valid PDF: ${resolved}`);
  if (extension === '.png' && !bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) throw new Error(`${key} is not a valid PNG: ${resolved}`);
  if ((extension === '.jpg' || extension === '.jpeg') && !(bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)) throw new Error(`${key} is not a valid JPEG: ${resolved}`);
  const isWatermarkedFixture = bytes.toString('latin1').includes('TEST ONLY') || /test-only|sample-/i.test(path.basename(resolved));
  if (testMode && !isWatermarkedFixture) throw new Error(`${key} is marked test mode but the file is not visibly identified as a test fixture: ${resolved}`);
  if (!testMode && isWatermarkedFixture) throw new Error(`${key} points to a synthetic test fixture while PRGI_TEST_MODE is disabled: ${resolved}`);
  return { path: resolved, size: bytes.length };
}

function ask(question) {
  return new Promise((resolve) => {
    const terminal = readline.createInterface({ input: process.stdin, output: process.stdout });
    terminal.question(question, (answer) => {
      terminal.close();
      resolve(answer.trim());
    });
  });
}

function runTsx(tsxArgs, label) {
  process.stdout.write(`\n========== ${label} ==========\n`);
  const result = spawnSync(process.execPath, [tsxCli, ...tsxArgs], {
    cwd: root,
    env: { ...process.env, TEST_ENV: selectedEnvironment },
    stdio: 'inherit',
    windowsHide: false,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${label} failed with exit code ${result.status ?? 1}. The chain has stopped; later workflows were not run.`);
}

async function main() {
  acquireExecutionLock();
  try {
  if (!fs.existsSync(tsxCli)) throw new Error('Local tsx runtime is missing. Run npm ci before starting the chain.');
  if (!envValues.BASE_URL) throw new Error(`BASE_URL is missing in ${path.basename(envPath)}.`);

  for (const validator of ['Scripts/validate-prgi-project.cjs', 'Scripts/validate-prgi-registration-chain.cjs']) {
    const validation = spawnSync(process.execPath, [path.join(root, validator)], { cwd: root, stdio: 'inherit' });
    if (validation.error) throw validation.error;
    if (validation.status !== 0) throw new Error(`Project preflight failed: ${validator}`);
  }

  const assets = [
    ['PUBLISHER_PROFILE_UPLOAD_FILE', ['.pdf', '.png', '.jpg', '.jpeg']],
    ['PUBLISHER_PROFILE_IMAGE_FILE', ['.png', '.jpg', '.jpeg']],
    ['PART_A_ID_PROOF_FILE', ['.pdf']],
    ['PART_A_ADDRESS_PROOF_FILE', ['.pdf']],
    ['PART_A_APPLICANT_IMAGE_FILE', ['.png']],
    ['PART_A_AFFIDAVIT_FILE', ['.pdf']],
    ['PART_B_AFFIDAVIT_FILE', ['.pdf']],
  ].map(([key, extension]) => [key, resolveFile(key, extension)]);

  process.stdout.write(`\nPRGI Registration Chain | ${selectedEnvironment.toUpperCase()}\n`);
  process.stdout.write(`Portal: ${envValues.BASE_URL}\n`);
  process.stdout.write('Execution order: Signup -> Owner Profile -> Registration Part-A -> Publisher activation/credentials -> Publisher Profile (first login if needed) -> Registration Part-B\n');
  process.stdout.write('OTP, CAPTCHA and eSign may require manual interaction in the headed browser.\n');
  process.stdout.write('Validated upload assets:\n');
  for (const [key, file] of assets) process.stdout.write(`  ${key}: ${path.relative(root, file.path)} (${file.size} bytes)\n`);

  if (testMode) {
    process.stdout.write('\nWARNING: PRGI_TEST_MODE=true. The supplied documents are watermarked synthetic fixtures, not genuine legal/identity documents. Use only on UAT/MOU for automation testing. Do not use this mode for an actual application submission.\n');
    const confirmation = await ask('Type TEST to confirm that this is a test-only run: ');
    if (confirmation !== 'TEST') throw new Error('Test run was not confirmed. No workflows were started.');
  } else {
    process.stdout.write('\nPRGI_TEST_MODE is disabled. Ensure all configured documents are genuine and authorized for the selected application.\n');
    const confirmation = await ask('Type REAL to confirm the configured documents are genuine and this is an intended portal submission: ');
    if (confirmation !== 'REAL') throw new Error('Submission run was not confirmed. No workflows were started.');
  }

  runTsx([
    'src/index.ts', 'run', '--workflow=registration-part-a', '--with-deps', '--headed', `--env=${selectedEnvironment}`,
  ], 'SIGNUP -> OWNER PROFILE -> REGISTRATION PART-A');

  const handoffPathValue = envValues.PART_A_HANDOFF_PATH || `artifacts/${selectedEnvironment}/invite-publisher-user.json`;
  const handoffPath = path.isAbsolute(handoffPathValue) ? handoffPathValue : path.resolve(root, handoffPathValue);
  if (!fs.existsSync(handoffPath)) throw new Error(`Part-A completed but its publisher handoff file is missing: ${handoffPath}`);
  const handoff = JSON.parse(fs.readFileSync(handoffPath, 'utf8'));
  if (!handoff.email || !handoff.mobile) throw new Error('Part-A handoff does not contain the invited publisher email and mobile.');

  process.stdout.write(`\nPart-A handoff verified for invited publisher: ${handoff.email}\n`);
  process.stdout.write('Activate this invited publisher account through the portal invitation before continuing.\n');
  const activated = await ask('When the invited publisher account is activated, press ENTER to continue (Ctrl+C to stop): ');
  if (activated) process.stdout.write('Continuing to secure credential enrollment.\n');

  runTsx(['Scripts/set-publisher-credentials.ts', `--env=${selectedEnvironment}`], 'SECURE INVITED PUBLISHER CREDENTIAL ENROLLMENT');
  runTsx([
    'src/index.ts', 'run', '--workflow=registration-part-b', '--no-deps', '--headed', `--env=${selectedEnvironment}`,
  ], 'INVITED PUBLISHER PROFILE -> REGISTRATION PART-B');

  process.stdout.write('\nPRGI registration chain completed. Verify the portal status, acknowledgement/reference number, and saved profile records before treating the application as submitted.\n');
  } finally {
    releaseExecutionLock();
  }
}

main().catch((error) => {
  process.stderr.write(`\n[PRGI-REGISTRATION-CHAIN] ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
