const fs = require('node:fs');
const path = require('node:path');
const readline = require('node:readline');
const { spawnSync } = require('node:child_process');

const root = process.cwd();
const args = process.argv.slice(2);
const readArg = (name, fallback) => {
  const inline = args.find((value) => value.startsWith(`--${name}=`));
  if (inline) return inline.slice(name.length + 3).trim();
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? String(args[index + 1] || fallback).trim() : fallback;
};

const workflow = readArg('workflow', '');
const mode = readArg('mode', 'independent').toLowerCase();
const environment = readArg('env', 'uat').toLowerCase();
const browserArgs = args.includes('--headless') ? ['--headless'] : ['--headed'];
const envPath = path.join(root, `.env.${environment}`);
const registryPath = path.join(root, 'src', 'config', 'workflows.ts');
const tsxCli = path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const lockDirectory = path.join(root, 'artifacts');
const lockPath = path.join(lockDirectory, 'workflow-runner.lock');
let lockOwned = false;

if (!['independent', 'dependent'].includes(mode)) throw new Error('Mode must be independent or dependent.');
if (!['uat', 'mou'].includes(environment)) throw new Error('Environment must be uat or mou.');
if (!fs.existsSync(envPath)) throw new Error(`Environment file is missing: ${envPath}`);
if (!fs.existsSync(registryPath)) throw new Error(`Workflow registry is missing: ${registryPath}`);
if (!fs.existsSync(tsxCli)) throw new Error('Local tsx runtime is missing. Run npm ci first.');


function isProcessRunning(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error && error.code === 'EPERM';
  }
}

function acquireExecutionLock() {
  fs.mkdirSync(lockDirectory, { recursive: true });
  const payload = { pid: process.pid, workflow, mode, environment, startedAt: new Date().toISOString() };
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
  try {
    existing = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  } catch {}

  if (existing && isProcessRunning(Number(existing.pid))) {
    throw new Error(`Another PRGI workflow is already running (PID ${existing.pid}, workflow ${existing.workflow || 'unknown'}, environment ${existing.environment || 'unknown'}). Wait for it to finish before starting another workflow.`);
  }

  try {
    fs.unlinkSync(lockPath);
  } catch {
    throw new Error(`A stale workflow lock could not be cleared: ${lockPath}. Verify no PRGI workflow is running, then remove this lock file manually.`);
  }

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

function hasValidOwnerApplicantCredentials() {
  const result = spawnSync(process.execPath, [tsxCli, 'Scripts/check-owner-applicant-credentials.ts', `--env=${environment}`], {
    cwd: root,
    env: { ...process.env, TEST_ENV: environment },
    encoding: 'utf8',
    windowsHide: true,
  });
  if (result.status === 0) {
    if (result.stdout) process.stdout.write(result.stdout);
    return true;
  }
  if (result.stderr) process.stdout.write(result.stderr);
  return false;
}

function readEnv(filePath) {
  const result = {};
  for (const raw of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const split = line.indexOf('=');
    if (split < 1) continue;
    const key = line.slice(0, split).trim();
    let value = line.slice(split + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    result[key] = value;
  }
  return result;
}

function loadWorkflowDependencies() {
  const source = fs.readFileSync(registryPath, 'utf8');
  const dependencies = new Map();
  const pattern = /\bid:\s*["']([^"']+)["'][^\n]*?\bdependsOn:\s*\[([^\]]*)\]/g;
  for (const match of source.matchAll(pattern)) {
    const id = match[1];
    const deps = [...match[2].matchAll(/["']([^"']+)["']/g)].map((item) => item[1]);
    dependencies.set(id, deps);
  }
  if (!dependencies.size) throw new Error('No workflow definitions could be read from src/config/workflows.ts.');
  return dependencies;
}

const dependencyMap = loadWorkflowDependencies();
if (!dependencyMap.has(workflow)) {
  throw new Error(`Unknown workflow: ${workflow || '(empty)'}. Registered workflows: ${[...dependencyMap.keys()].join(', ')}`);
}

function resolvePlan(target) {
  const ordered = [];
  const complete = new Set();
  const active = new Set();
  function visit(id) {
    if (complete.has(id)) return;
    if (active.has(id)) throw new Error(`Circular workflow dependency detected: ${[...active, id].join(' -> ')}`);
    if (!dependencyMap.has(id)) throw new Error(`Workflow '${id}' references missing dependency '${id}'.`);
    active.add(id);
    for (const dependency of dependencyMap.get(id)) visit(dependency);
    active.delete(id);
    complete.add(id);
    ordered.push(id);
  }
  visit(target);
  return ordered;
}

function runTsx(cliArgs, label) {
  process.stdout.write(`\n========== ${label} | ${environment.toUpperCase()} ==========\n`);
  const result = spawnSync(process.execPath, [tsxCli, ...cliArgs], {
    cwd: root,
    env: { ...process.env, TEST_ENV: environment },
    stdio: 'inherit',
    windowsHide: false,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`${label} failed with exit code ${result.status ?? 1}.`);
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

function validateHandoff() {
  const envValues = readEnv(envPath);
  const configured = envValues.PART_A_HANDOFF_PATH || `artifacts/${environment}/invite-publisher-user.json`;
  const handoffPath = path.isAbsolute(configured) ? configured : path.resolve(root, configured);
  if (!fs.existsSync(handoffPath)) throw new Error(`Part-A handoff is missing: ${handoffPath}`);
  const handoff = JSON.parse(fs.readFileSync(handoffPath, 'utf8'));
  if (!handoff.email || !handoff.mobile || String(handoff.environment).toLowerCase() !== environment || !handoff.runId) {
    throw new Error('Part-A handoff is incomplete or belongs to another environment.');
  }
  const createdAt = Date.parse(handoff.createdAt || '');
  const maxAgeHours = Number(envValues.PART_A_HANDOFF_MAX_AGE_HOURS || 72);
  if (!Number.isFinite(createdAt) || Date.now() - createdAt > maxAgeHours * 3600000 || createdAt > Date.now() + 60000) {
    throw new Error('Part-A handoff is invalid, from the future, or expired. Rerun Part-A before Part-B.');
  }
  return handoff;
}

async function runDependentPlan(plan) {
  const partBIndex = plan.indexOf('registration-part-b');
  const hasSignupDependency = plan[0] === 'signup';
  const hasExistingOwner = hasSignupDependency && workflow !== 'signup' && hasValidOwnerApplicantCredentials();

  if (partBIndex < 0) {
    if (hasExistingOwner) {
      process.stdout.write('Existing successful Owner/Applicant credentials verified. Signup will be reused; duplicate registration is skipped.\n');
      for (const item of plan.slice(1)) {
        runTsx(['src/index.ts', 'run', `--workflow=${item}`, '--no-deps', ...browserArgs, `--env=${environment}`], `DEPENDENT CHAIN STEP: ${item}`);
      }
      return;
    }
    runTsx(['src/index.ts', 'run', `--workflow=${workflow}`, '--with-deps', ...browserArgs, `--env=${environment}`], `DEPENDENT ${workflow}: ${plan.join(' -> ')}`);
    return;
  }

  const partAIndex = plan.indexOf('registration-part-a');
  if (partAIndex < 0 || partAIndex > partBIndex) throw new Error('Part-B dependency plan must include Registration Part-A before Part-B.');

  if (hasExistingOwner) {
    process.stdout.write('Existing successful Owner/Applicant credentials verified. Signup will not be repeated.\n');
    for (const item of plan.slice(1, partBIndex + 1)) {
      runTsx(['src/index.ts', 'run', `--workflow=${item}`, '--no-deps', ...browserArgs, `--env=${environment}`], `DEPENDENT CHAIN STEP: ${item}`);
    }
  } else {
    runTsx(['src/index.ts', 'run', '--workflow=registration-part-a', '--with-deps', ...browserArgs, `--env=${environment}`], 'DEPENDENCIES: SIGNUP -> OWNER PROFILE -> REGISTRATION PART-A');
  }

  const handoff = validateHandoff();
  process.stdout.write(`\nPart-A handoff verified for ${handoff.email}.\n`);
  process.stdout.write('Activate the invited Publisher account using the portal invitation before continuing.\n');
  await ask('Press ENTER after the invited Publisher account is activated (Ctrl+C to stop): ');
  runTsx(['Scripts/set-publisher-credentials.ts', `--env=${environment}`], 'SECURE PUBLISHER CREDENTIAL ENROLLMENT');

  for (const item of plan.slice(partBIndex)) {
    runTsx(['src/index.ts', 'run', `--workflow=${item}`, '--no-deps', ...browserArgs, `--env=${environment}`], `DEPENDENT CHAIN STEP: ${item}`);
  }
}

async function main() {
  acquireExecutionLock();
  try {
  const plan = resolvePlan(workflow);
  const displayedPlan = mode === 'independent' ? [workflow] : plan;
  process.stdout.write(`PRGI workflow runner\nWorkflow: ${workflow}\nMode: ${mode}\nEnvironment: ${environment.toUpperCase()}\nExecution plan: ${displayedPlan.join(' -> ')}${mode === 'independent' && plan.length > 1 ? `\nPrerequisites not executed: ${plan.slice(0, -1).join(' -> ')}` : ''}\n`);

  if (mode === 'independent') {
    runTsx(['src/index.ts', 'run', `--workflow=${workflow}`, '--no-deps', ...browserArgs, `--env=${environment}`], `INDEPENDENT ${workflow}`);
    return;
  }

  await runDependentPlan(plan);
  } finally {
    releaseExecutionLock();
  }
}

main().catch((error) => {
  process.stderr.write(`\n[PRGI-WORKFLOW-RUNNER] ${error instanceof Error ? error.message : String(error)}\n`);
  process.exitCode = 1;
});
