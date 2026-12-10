import { randomUUID } from "node:crypto";

import { environment } from "./config/environment";

import { prgiModules, getPrgiModule } from "./modules/prgi/registry";
import { logger } from "./infrastructure/logging/logger";
import { getSuite, listSuites } from "./config/suites";


import {
  createExecutionPlan,
  executeExecutionPlanSync,
  type ExecutionPlan,
  type ExecutionKind,
} from "./application";
import {
  getWorkflow,
  getWorkflowGraph,
  listWorkflows,
  validateWorkflowRegistry,
} from "./workflows/registry";



type CliCommand =
  | "list"
  | "admin"
  | "graph"
  | "validate"
  | "run"
  | "restart"
  | "suite"
  | "module"
  | "plan"
  | "help";

interface CliOptions {
  command: string;
  args: string[];
  json: boolean;
  dryRun: boolean;
  noDeps: boolean;
  withDeps: boolean;
  headed: boolean;
  executionId: string;
}

interface CommandResult {
  success: boolean;
  command: string;
  executionId: string;
  message: string;
  exitCode: number;
  data?: unknown;
}

const VALUE_OPTIONS = new Set([
  "--workflow",
  "--suite",
  "--module",
  "--grep",
  "--workers",
  "--retries",
  "--timeout",
  "--project",
]);

const BOOLEAN_OPTIONS = new Set([
  "--json",
  "--dry-run",
  "--no-deps",
  "--with-deps",
  "--headless",
  "--headed",
]);

function parseArguments(rawArgs: string[]): CliOptions {
  const args = rawArgs[0]?.startsWith("--") ? ["run", ...rawArgs] : rawArgs;

  const command = args[0] || "list";
  const flags = new Set<string>();

  for (let index = 1; index < args.length; index += 1) {
    const argument = args[index];

    if (!argument?.startsWith("--")) continue;

    const separator = argument.indexOf("=");

    if (separator >= 0) {
      const key = argument.slice(0, separator);
      const value = argument.slice(separator + 1);

      if (BOOLEAN_OPTIONS.has(key)) {
        if (value !== "true" && value !== "false") {
          throw new Error(`Invalid boolean option: ${key}`);
        }

        if (value === "true") flags.add(key);
        continue;
      }

      if (VALUE_OPTIONS.has(key) && !value.trim()) {
        throw new Error(`Missing value for ${key}`);
      }

      continue;
    }

    if (BOOLEAN_OPTIONS.has(argument)) {
      flags.add(argument);
      continue;
    }

    if (VALUE_OPTIONS.has(argument)) {
      const value = args[index + 1];

      if (!value || value.startsWith("--")) {
        throw new Error(`Missing value for ${argument}`);
      }

      index += 1;
    }
  }

  if (flags.has("--headed") && flags.has("--headless")) {
    throw new Error("Cannot use --headed and --headless together.");
  }

  return {
    command,
    args,
    json: flags.has("--json"),
    dryRun: flags.has("--dry-run") || command === "plan",
    noDeps: flags.has("--no-deps"),
    withDeps: flags.has("--with-deps"),
    headed:
      flags.has("--headed") ||
      (!flags.has("--headless") && !environment.headless),
    executionId: randomUUID(),
  };
}

function option(args: string[], name: string): string | undefined {
  const prefix = `${name}=`;

  const inline = args.find((argument) => argument.startsWith(prefix));

  if (inline) {
    return inline.slice(prefix.length);
  }

  const index = args.indexOf(name);

  if (index >= 0) {
    const value = args[index + 1];

    if (value && !value.startsWith("--")) {
      return value;
    }
  }

  return undefined;
}

function forwardedOptions(args: string[]): string[] {
  const forwarded: string[] = [];

  const supported = new Set([
    "--grep",
    "--workers",
    "--retries",
    "--timeout",
    "--project",
  ]);

  for (let index = 1; index < args.length; index += 1) {
    const argument = args[index];

    if (!argument) continue;

    const separator = argument.indexOf("=");

    if (separator >= 0) {
      const key = argument.slice(0, separator);

      if (supported.has(key)) {
        forwarded.push(argument);
      }

      continue;
    }

    if (supported.has(argument)) {
      const value = args[index + 1];

      if (value && !value.startsWith("--")) {
        forwarded.push(argument, value);
        index += 1;
      }
    }
  }

  return forwarded;
}

function success(
  options: CliOptions,
  message: string,
  data?: unknown,
): CommandResult {
  return {
    success: true,
    command: options.command,
    executionId: options.executionId,
    message,
    exitCode: 0,
    data,
  };
}

function failure(
  options: CliOptions,
  message: string,
  exitCode = 1,
): CommandResult {
  return {
    success: false,
    command: options.command,
    executionId: options.executionId,
    message,
    exitCode,
  };
}

function printResult(result: CommandResult, json: boolean): void {
  if (json) {
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return;
  }

  process.stdout.write(`${result.message}\n`);
}


function printHelp(): void {
  process.stdout.write(`
Automation workflow engine started

ENVIRONMENT
  --env=mou                   Select MOU environment
  --env=uat                   Select UAT environment

COMMANDS
  list                        List workflows, modules and suites
  graph                       Display workflow dependency graph
  validate                    Validate workflow registry
  run                         Execute a workflow
  restart                     Restart a workflow
  suite                       Execute a suite
  module                      Execute a module
  plan                        Preview execution plan
  admin                       Start administration dashboard
  help                        Display CLI help

EXECUTION OPTIONS
  --workflow=<id>             Workflow identifier
  --suite=<id>                Suite identifier
  --module=<id>               Module identifier
  --with-deps                 Include dependencies
  --no-deps                   Run independently
  --dry-run                   Preview without execution
  --headed                    Visible browser
  --headless                  Headless browser
  --json                      Structured JSON output

PLAYWRIGHT OPTIONS
  --grep=<pattern>            Filter tests by title
  --workers=<number>          Number of workers
  --retries=<number>          Number of retries
  --timeout=<milliseconds>    Test timeout
  --project=<name>            Playwright project

EXAMPLES

  ENVIRONMENT SELECTION
  npx tsx src/index.ts --env=mou list
  npx tsx src/index.ts --env=uat list

  REGISTRY
  npx tsx src/index.ts validate
  npx tsx src/index.ts graph

  WORKFLOW EXECUTION
  npx tsx src/index.ts run --workflow=signup --no-deps --env=uat
  npx tsx src/index.ts run --workflow=signup --no-deps --env=mou

  npx tsx src/index.ts plan --workflow=registration-part-a
  npx tsx src/index.ts run --workflow=registration-part-a --no-deps

  SUITE EXECUTION
  npx tsx src/index.ts suite --suite=registration --with-deps

  MODULE EXECUTION
  npx tsx src/index.ts module --module=ceasing --no-deps

  ADMIN DASHBOARD
  npx tsx src/index.ts admin

ENVIRONMENT FILES
  .env.mou                     MOU configuration
  .env.uat                     UAT configuration


  npx tsx src/index.ts run --workflow=signup --workflow=registration-part-a --workflow=registration-part-b --env=uat

  Environment is selected using --env or TEST_ENV.
  Default environment: MOU

`);
}


function printWorkflows(options: CliOptions): CommandResult {
  const workflows = listWorkflows();
  const modules = prgiModules;
  const suites = listSuites();

  const data = {
    environment: environment.testEnv,
    workflows,
    modules: modules.map((module) => ({
      id: module.moduleId,
      title: module.title,
      workflows: module.workflows.map((workflow) => workflow.id),
    })),
    suites,
  };

  if (options.json) {
    return success(options, "Platform registry loaded.", data);
  }

  process.stdout.write(
    `PRGI AUTOMATION PLATFORM | ${environment.testEnv.toUpperCase()}\n`,
  );

  process.stdout.write(`Application version: ${environment.appVersion}\n\n`);

  process.stdout.write("WORKFLOWS\n");

  for (const workflow of workflows) {
    process.stdout.write(`${workflow.id.padEnd(43)} ${workflow.title}\n`);
  }

  process.stdout.write("\nMODULES\n");

  for (const module of modules) {
    process.stdout.write(`${module.moduleId.padEnd(30)} ${module.title}\n`);
  }

  process.stdout.write("\nSUITES\n");

  for (const suite of suites) {
    process.stdout.write(`${suite.id.padEnd(16)} ${suite.title}\n`);
  }

  return success(
    options,
    `Loaded ${workflows.length} workflows, ${modules.length} modules and ${suites.length} suites.`,
    data,
  );
}

function printGraph(options: CliOptions): CommandResult {
  const graph = getWorkflowGraph();

  if (!options.json) {
    process.stdout.write(
      `WORKFLOW DEPENDENCY GRAPH | ${environment.testEnv.toUpperCase()}\n\n`,
    );

    for (const item of graph) {
      const execution = item.executionDependencies.join(", ") || "none";

      const context = item.contextDependencies.join(", ") || "none";

      process.stdout.write(
        `${item.id}\n` +
          `  execute after: ${execution}\n` +
          `  share context from: ${context}\n` +
          `  context keys: ${item.contextKeys.join(", ") || "none"}\n\n`,
      );
    }
  }

  return success(options, "Workflow dependency graph loaded.", graph);
}

function validateRegistry(options: CliOptions): CommandResult {
  const errors = validateWorkflowRegistry();

  const data = {
    valid: errors.length === 0,
    workflowCount: listWorkflows().length,
    errors,
  };

  if (!options.json) {
    if (errors.length > 0) {
      process.stderr.write(
        `Workflow registry validation failed: ${errors.length} issue(s).\n`,
      );

      for (const error of errors) {
        process.stderr.write(`ERROR: ${error}\n`);
      }
    } else {
      process.stdout.write(
        `Workflow registry valid: ${data.workflowCount} workflows.\n`,
      );
    }
  }

  if (errors.length > 0) {
    return failure(
      options,
      `Registry validation failed: ${errors.length} issue(s).`,
    );
  }

  return success(
    options,
    `Registry validation passed: ${data.workflowCount} workflows.`,
    data,
  );
}

function buildExecutionPlan(options: CliOptions): ExecutionPlan {
  const workflowId = option(options.args, "--workflow");

  const suiteId = option(options.args, "--suite");

  const moduleId = option(options.args, "--module");

  let kind: ExecutionKind;
  let id: string;
  let withDependencies: boolean;

  switch (options.command as CliCommand) {
    case "run":
    case "restart":
    case "plan": {
      if (!workflowId) {
        throw new Error("Missing workflow. Use --workflow=<workflow-id>.");
      }

      const workflow = getWorkflow(workflowId);

      kind = "workflow";
      id = workflow.id;

      withDependencies =
        options.withDeps || (!options.noDeps && workflow.dependsOn.length > 0);

      break;
    }

    case "suite": {
      if (!suiteId) {
        throw new Error("Missing suite. Use --suite=signup|registration|full.");
      }

      const suite = getSuite(suiteId);

      kind = "suite";
      id = suite.id;

      const noDependencies =
        options.noDeps || (!options.withDeps && suite.defaultNoDeps);

      withDependencies = !noDependencies;

      break;
    }

    case "module": {
      if (!moduleId) {
        throw new Error("Missing module. Use --module=<module-id>.");
      }

      const module = getPrgiModule(moduleId);

      const selectedWorkflow = option(options.args, "--workflow");

      if (
        selectedWorkflow &&
        !module.workflows.some((workflow) => workflow.id === selectedWorkflow)
      ) {
        throw new Error(
          `Workflow '${selectedWorkflow}' is not part of module '${moduleId}'.`,
        );
      }

      kind = selectedWorkflow ? "workflow" : "module";

      id = selectedWorkflow || moduleId;

      withDependencies = options.withDeps && !options.noDeps;

      break;
    }

    default:
      throw new Error(`Unsupported execution command: ${options.command}`);
  }

  return createExecutionPlan({
    kind,
    id,
    withDependencies,
  });
}

function summarizePlan(plan: ExecutionPlan) {
  return {
    kind: plan.kind,
    id: plan.id,
    dependencyAware: plan.dependencyAware,
    deduplicated: plan.deduplicated,
    targetCount: plan.targets.length,
    executionCount: plan.ordered.length,

    targets: plan.targets.map((workflow) => workflow.id),

    executionOrder: plan.ordered.map((workflow, index) => ({
      sequence: index + 1,
      workflow: workflow.id,
      title: workflow.title,
      project: workflow.project ?? workflow.id,
      spec: workflow.spec,
    })),
  };
}

function executePlan(options: CliOptions): CommandResult {
  const plan = buildExecutionPlan(options);
  const summary = summarizePlan(plan);

  logger.info("Execution request accepted", {
    executionId: options.executionId,
    environment: environment.testEnv,
    command: options.command,
    target: plan.id,
    kind: plan.kind,
    workflowCount: plan.ordered.length,
    dependencyAware: plan.dependencyAware,
    headed: options.headed,
    dryRun: options.dryRun,
  });

  if (options.dryRun) {
    if (!options.json) {
      process.stdout.write("\nEXECUTION PLAN\n");

      for (const item of summary.executionOrder) {
        process.stdout.write(
          `${item.sequence}. ${item.workflow} | ${item.project} | ${item.spec}\n`,
        );
      }

      process.stdout.write("\nDry run completed. No browser was launched.\n");
    }

    return success(
      options,
      `Execution plan generated: ${summary.executionCount} workflow(s).`,
      summary,
    );
  }

  if (summary.executionCount === 0) {
    return failure(options, `No workflows found for target '${plan.id}'.`);
  }

  if (!options.json) {
    process.stdout.write(
      `Execution ID: ${options.executionId}\n` +
        `Environment: ${environment.testEnv.toUpperCase()}\n` +
        `Target: ${plan.id}\n` +
        `Workflows: ${plan.ordered.length}\n` +
        `Dependencies: ${plan.dependencyAware ? "enabled" : "disabled"}\n` +
        `Browser: ${options.headed ? "headed" : "headless"}\n\n`,
    );
  }

  const exitCode = executeExecutionPlanSync(plan, {
    headed: options.headed,
    extraArgs: forwardedOptions(options.args),
  });

  if (exitCode !== 0) {
    logger.error("Execution failed", {
      executionId: options.executionId,
      environment: environment.testEnv,
      target: plan.id,
      exitCode,
    });

    return failure(
      options,
      `Execution failed for '${plan.id}' with exit code ${exitCode}.`,
      exitCode,
    );
  }

  logger.info("Execution completed", {
    executionId: options.executionId,
    environment: environment.testEnv,
    target: plan.id,
    workflowCount: plan.ordered.length,
  });

  return success(options, `Execution completed successfully: ${plan.id}.`, {
    ...summary,
    exitCode,
  });
}

function dispatch(options: CliOptions): CommandResult {
  switch (options.command as CliCommand) {
    case "help":
      printHelp();
      return success(options, "Help displayed.");

    case "list":
      return printWorkflows(options);

    case "graph":
      return printGraph(options);

    case "validate":
      return validateRegistry(options);

    case "run":
    case "restart":
    case "suite":
    case "module":
    case "plan":
      return executePlan(options);

    case "admin":
      require("./admin/server");
      return success(
        options,
        "Administration dashboard initialization requested.",
      );

    default:
      throw new Error(
        `Unknown command '${options.command}'. Use help to see available commands.`,
      );
  }
}

function main(): number {
  const options = parseArguments(process.argv.slice(2));

  if (options.command === "--help" || options.command === "-h") {
    printHelp();
    return 0;
  }

  const result = dispatch(options);

  if (options.json || result.exitCode !== 0) {
    printResult(result, options.json);
  }

  return result.exitCode;
}

try {
  process.exitCode = main();
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);

  logger.error("CLI command failed", {
    error: message,
  });

  process.stderr.write(`ERROR: ${message}\n`);
  process.exitCode = 1;
}
