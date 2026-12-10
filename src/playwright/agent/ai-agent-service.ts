import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

export type AIAgentRole = "planner" | "healer";

export interface AIAgentInput {
  url?: string;
  objective?: string;
  specPath?: string;
  failurePath?: string;
  testPath?: string;
  project?: string;
  screenshotPath?: string;
  module?: string;
  headed?: boolean;
  waitForLogin?: boolean;
  applyRepair?: boolean;
}

export interface AIAgentResult {
  role: AIAgentRole;
  status: "completed";
  outputFiles: string[];
  summary: string;
  browserActions?: number;
}

const OUTPUT_ROOT = path.resolve(process.cwd(), "artifacts", "ai-agents");
const ALLOWED_MODULES = new Set(["registration/part-a", "registration/part-b"]);
const DEFAULT_TIMEOUT_MS = 30 * 60 * 1000;

function resolveModule(module?: string): string {
  const selected = (module || "registration/part-a")
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "");

  if (!ALLOWED_MODULES.has(selected)) {
    throw new Error(
      "Agents are restricted to registration/part-a and registration/part-b."
    );
  }

  return selected;
}

function safeSlug(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 70) || "agent-output"
  );
}

function ensureOutputDirectory(role: AIAgentRole): string {
  const directory = path.join(OUTPUT_ROOT, role);
  fs.mkdirSync(directory, { recursive: true });
  return directory;
}

function writeOutput(
  directory: string,
  filename: string,
  content: string
): string {
  const target = path.resolve(directory, filename);

  if (!target.startsWith(`${directory}${path.sep}`)) {
    throw new Error("Invalid agent output path.");
  }

  fs.writeFileSync(target, content, "utf8");
  return path.relative(process.cwd(), target);
}

function validateProjectPath(
  filePath: string,
  allowedRoots: string[]
): string {
  const resolved = path.resolve(process.cwd(), filePath);

  const allowed = allowedRoots.some((root) => {
    const absoluteRoot = path.resolve(process.cwd(), root);

    return (
      resolved === absoluteRoot ||
      resolved.startsWith(`${absoluteRoot}${path.sep}`)
    );
  });

  if (
    !allowed ||
    /(^|[\\/])\.env($|[.\\/])|node_modules/i.test(resolved)
  ) {
    throw new Error(
      `Agent input must be inside an approved folder: ${filePath}`
    );
  }

  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    throw new Error(`Agent input file not found: ${filePath}`);
  }

  return path.relative(process.cwd(), resolved);
}

function runCodex(
  prompt: string,
  sandbox: "read-only" | "workspace-write"
): Promise<string> {
  return new Promise((resolve, reject) => {
    const executable =
      process.platform === "win32" ? "codex.cmd" : "codex";

    const args = [
      "exec",
      "--cd",
      process.cwd(),
      "--sandbox",
      sandbox,
      "--skip-git-repo-check",
      "-"
    ];

    const child = spawn(executable, args, {
      cwd: process.cwd(),
      shell: process.platform === "win32",
      windowsHide: true,
      env: process.env,
      stdio: ["pipe", "pipe", "pipe"]
    });

    let stdout = "";
    let stderr = "";
    let settled = false;

    const finish = (error?: Error): void => {
      if (settled) return;

      settled = true;
      clearTimeout(timer);

      if (error) {
        reject(error);
      } else {
        resolve(
          stdout.trim() ||
            stderr.trim() ||
            "Codex completed without a final text response."
        );
      }
    };

    const timer = setTimeout(() => {
      child.kill();
      finish(new Error("Codex agent timed out after 30 minutes."));
    }, DEFAULT_TIMEOUT_MS);

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");

    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });

    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });

    child.on("error", (error) => {
      finish(
        new Error(
          `Unable to start Codex CLI. Install Codex and sign in with 'codex login'. Details: ${error.message}`
        )
      );
    });

    child.on("close", (code) => {
      if (code === 0) {
        finish();
      } else {
        finish(
          new Error(
            `Codex exited with code ${code ?? "unknown"}.\n${
              stderr.trim() || stdout.trim()
            }`
          )
        );
      }
    });

    child.stdin.on("error", () => undefined);
    child.stdin.end(prompt);
  });
}

function plannerPrompt(
  input: AIAgentInput,
  module: string,
  planPath: string
): string {
  const part = module.endsWith("part-a") ? "Part A" : "Part B";

  const target = input.url
    ? `Target URL: ${input.url}`
    : "Use the configured PRGI UAT URL from the project environment/configuration.";

  return [
    "You are the PRGI Registration Planner. Use the authenticated Codex session and the project's configured Playwright MCP/test-agent browser tools when available.",
    "Explore the real application UI in READ-ONLY mode. Do not submit, save, approve, delete, upload, pay, invite, or eSign. Do not create or modify application records.",
    `Scope: PRGI Registration ${part} (${module}).`,
    target,
    `Objective: ${
      input.objective ||
      `Explore Registration ${part} and document its end-to-end UI flow.`
    }`,
    `Browser mode requested: ${
      input.headed === false ? "headless" : "headed"
    }. Manual login requested: ${Boolean(
      input.waitForLogin
    )}. If login cannot be completed through the configured browser tool, stop and clearly state what user action is required; do not fabricate observations.`,
    "First inspect the repository architecture, existing POMs, selectors, processes, workflows, specs, shared session handling, and Part-A/Part-B handoff dependencies. Then inspect the actual application UI using the available browser tool. Clearly separate source-code facts, browser-observed facts, and assumptions.",
    "Create a detailed Markdown test plan covering objective, scope, preconditions, authentication/session requirements, navigation, every observed field and control, dropdown options, mandatory/optional behavior, validations, positive/negative/boundary scenarios, expected results, test data, evidence, dependencies, risks, and unresolved questions.",
    "For Part B, explicitly trace and document the real Part-A handoff prerequisite and shared data/session dependencies. Do not treat Part B as an independent flow.",
    "Do not generate Playwright test code. Do not change existing source files. Write the plan to the exact path below and include a concise summary in your final response.",
    `Output file: ${planPath}`
  ].join("\n\n");
}

function healerPrompt(
  input: AIAgentInput,
  module: string,
  testPath: string,
  failurePath?: string,
  screenshotPath?: string
): string {
  const repairRule = input.applyRepair
    ? "REPAIR MODE IS ENABLED. You may make the smallest necessary source-code repair, limited to the selected Registration module and directly required shared code. Preserve POM boundaries, selectors, workflow ordering, Part-A/Part-B handoff, shared session/test data, reporting, and existing behavior. Do not perform broad refactors. After each repair, run the selected test and relevant regression checks."
    : "DIAGNOSIS-ONLY MODE. Do not modify source files. You may run tests and inspect traces, screenshots, logs, and source. Return a proposed minimal unified diff as text, but do not apply it.";

  return [
    "You are the PRGI Registration Healer. Use Codex reasoning and the project's Playwright Test tooling; do not call any external model API.",
    `Scope: ${module}. Existing test to execute: ${testPath}.`,
    failurePath
      ? `Failure log/evidence: ${failurePath}.`
      : "Collect the current failure output directly from the test run.",
    screenshotPath
      ? `Screenshot evidence: ${screenshotPath}.`
      : "Inspect available screenshots and Playwright traces for the selected test.",
    "Run the existing test first using the project's configured package scripts/Playwright configuration. Inspect the exact failing step, trace, screenshot, console errors, failed requests, locator state, and related POM/process/workflow code. Do not guess selectors or business rules.",
    repairRule,
    "Never bypass CAPTCHA, OTP, authentication, SSL/security warnings, or application safeguards. Do not hardcode credentials, OTPs, tokens, or personal data. Do not submit real records or trigger approval/payment/eSign actions unless the existing test explicitly does so in its authorized UAT flow.",
    "Preserve all existing module dependencies. For Part B, verify the Part-A handoff and shared session/data assumptions before changing code. Do not remove dependencies merely to make an isolated test pass.",
    "At the end, report root cause, evidence inspected, files changed (if any), exact test commands, pass/fail results, regression scope, and remaining risks."
  ].join("\n\n");
}

async function runPlanner(
  input: AIAgentInput
): Promise<AIAgentResult> {
  const module = resolveModule(input.module);
  const directory = ensureOutputDirectory("planner");

  const planName = `${safeSlug(module)}-${new Date()
    .toISOString()
    .replace(/[:.]/g, "-")}-plan.md`;

  const absolutePlanPath = path.join(directory, planName);
  const relativePlanPath = path.relative(process.cwd(), absolutePlanPath);

  const summary = await runCodex(
    plannerPrompt(input, module, relativePlanPath),
    "workspace-write"
  );

  const outputFiles = fs.existsSync(absolutePlanPath)
    ? [relativePlanPath]
    : [];

  const summaryPath = writeOutput(
    directory,
    `${path.basename(planName, ".md")}-run-summary.md`,
    summary
  );

  outputFiles.push(summaryPath);

  if (outputFiles.length === 1) {
    throw new Error(
      `Codex did not create the requested plan. Response: ${summary}`
    );
  }

  return {
    role: "planner",
    status: "completed",
    outputFiles,
    summary
  };
}

async function runHealer(
  input: AIAgentInput
): Promise<AIAgentResult> {
  const module = resolveModule(input.module);

  if (!input.testPath) {
    throw new Error(
      "Healer requires --test <existing-registration-spec.ts>."
    );
  }

  const testPath = validateProjectPath(input.testPath, [
    "src",
    "tests",
    "specs"
  ]);

  const failurePath = input.failurePath
    ? validateProjectPath(input.failurePath, [
        "artifacts",
        "playwright-report",
        "test-results"
      ])
    : undefined;

  const screenshotPath = input.screenshotPath
    ? validateProjectPath(input.screenshotPath, [
        "artifacts",
        "playwright-report",
        "test-results"
      ])
    : undefined;

  const directory = ensureOutputDirectory("healer");

  const reportName = `${safeSlug(module)}-${new Date()
    .toISOString()
    .replace(/[:.]/g, "-")}-healing-report.md`;

  const absoluteReportPath = path.join(directory, reportName);
  const relativeReportPath = path.relative(
    process.cwd(),
    absoluteReportPath
  );

  const summary = await runCodex(
    healerPrompt(
      input,
      module,
      testPath,
      failurePath,
      screenshotPath
    ) +
      `\n\nWrite the complete diagnosis/repair report to: ${relativeReportPath}`,
    "workspace-write"
  );

  const report = fs.existsSync(absoluteReportPath)
    ? [relativeReportPath]
    : [];

  report.push(
    writeOutput(
      directory,
      `${path.basename(reportName, ".md")}-run-summary.md`,
      summary
    )
  );

  return {
    role: "healer",
    status: "completed",
    outputFiles: report,
    summary
  };
}

export async function executeAIAgent(
  role: AIAgentRole,
  input: AIAgentInput
): Promise<AIAgentResult> {
  if (role === "planner") {
    return runPlanner(input);
  }

  if (role === "healer") {
    return runHealer(input);
  }

  throw new Error(`Unsupported agent role: ${String(role)}`);
}