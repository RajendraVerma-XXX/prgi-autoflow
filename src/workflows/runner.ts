import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import type { WorkflowDefinition } from "../core/types/workflow";
import { logger } from "../infrastructure/logging/logger";
import { ReportService } from "../infrastructure/reporting/report-service";
import { resolveWorkflowDependencies } from "./registry";
import { validatePartAHandoff } from "./registration-handoff";
import { getModuleIdForWorkflow } from "../config/workflow-module-map";

export interface WorkflowRunCallbacks {
  onPlanResolved?: (targets: readonly WorkflowDefinition[], plan: readonly WorkflowDefinition[]) => void;
  onWorkflowStart?: (workflow: WorkflowDefinition, index: number, total: number) => void;
  onWorkflowComplete?: (workflow: WorkflowDefinition, exitCode: number, index: number, total: number) => void;
  onWorkflowError?: (workflow: WorkflowDefinition, error: Error, index: number, total: number) => void;
  onSequenceComplete?: (exitCode: number, completed: readonly WorkflowDefinition[]) => void;
}

export interface WorkflowRunOptions {
  headed?: boolean;
  noDeps?: boolean;
  extraArgs?: string[];
  callbacks?: WorkflowRunCallbacks;
}

const reports = new ReportService();

function runSingleWorkflow(workflow: WorkflowDefinition, options: WorkflowRunOptions): number {
  const specPath = workflow.spec.replace(/\\/g, "/");
  const playwrightCli = path.resolve(process.cwd(), "node_modules", "playwright", "cli.js");
  if (!fs.existsSync(playwrightCli)) {
    throw new Error(`Playwright CLI is missing at ${playwrightCli}. Run npm ci before starting workflows.`);
  }
  const args = [
    playwrightCli,
    "test",
    specPath,
    "--project",
    workflow.project ?? workflow.id,
    "--no-deps",
    ...(options.headed ? ["--headed"] : []),
    ...(options.extraArgs ?? []),
  ];
  logger.info("Starting Playwright workflow", { workflow: workflow.id, spec: specPath, headed: Boolean(options.headed) });
  const startedAt = new Date();
  const result = spawnSync(process.execPath, args, {
    stdio: "inherit",
    cwd: process.cwd(),
    env: {
      ...process.env,
      ...(getModuleIdForWorkflow(workflow.id)
        ? { PRGI_MODULE_ID: getModuleIdForWorkflow(workflow.id) }
        : {}),
      ...(workflow.id === "publisher-profile"
        ? { RUN_PROFILE_STANDALONE: "true" }
        : {}),
    },
    shell: false,
    windowsHide: true,
  });

  if (result.error) {
    reports.recordWorkflow(workflow.id, startedAt, 1, result.error.message);
    throw result.error;
  }

  const exitCode = result.status ?? 1;
  reports.recordWorkflow(
    workflow.id,
    startedAt,
    exitCode,
    result.signal ? `Process terminated by ${result.signal}` : undefined,
  );
  return exitCode;
}

function validatePartBInput(): boolean {
  const result = validatePartAHandoff();
  if (!result.present || !result.valid) {
    logger.error("Part-B precondition failed", {
      message: `${result.message}: ${result.filePath}`,
      expectedPath: result.filePath,
    });
    return false;
  }
  logger.info("Part-A publisher handoff validated", {
    publisherEmailPresent: Boolean(result.handoff?.email),
    publisherMobilePresent: Boolean(result.handoff?.mobile),
    filePath: result.filePath,
  });
  return true;
}

export function runWorkflowSequence(
  workflows: readonly WorkflowDefinition[],
  options: WorkflowRunOptions = {},
): number {
  const seen = new Set<string>();
  const seenExecutions = new Set<string>();
  const chain: WorkflowDefinition[] = [];

  for (const workflow of workflows) {
    const resolved = options.noDeps ? [workflow] : resolveWorkflowDependencies(workflow.id);
    for (const item of resolved) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      const executionKey = `${item.project ?? item.id}::${item.spec.replace(/\\/g, "/")}`;
      if (seenExecutions.has(executionKey)) continue;
      seenExecutions.add(executionKey);
      chain.push(item);
    }
  }

  logger.info("Resolved workflow execution plan", {
    targets: workflows.map((item) => item.id),
    executionOrder: chain.map((item) => item.id),
    dependencyMode: options.noDeps ? "standalone" : "dependency-aware",
  });

  options.callbacks?.onPlanResolved?.(workflows, chain);
  const completed: WorkflowDefinition[] = [];

  const executeAt = (index: number): number => {
    if (index >= chain.length) {
      options.callbacks?.onSequenceComplete?.(0, completed);
      return 0;
    }

    const item = chain[index];
    if (!item) return executeAt(index + 1);

    options.callbacks?.onWorkflowStart?.(item, index + 1, chain.length);

    if (item.id === "registration-part-b" && !validatePartBInput()) {
      options.callbacks?.onWorkflowComplete?.(item, 1, index + 1, chain.length);
      options.callbacks?.onSequenceComplete?.(1, completed);
      return 1;
    }

    try {
      const exitCode = runSingleWorkflow(item, options);
      options.callbacks?.onWorkflowComplete?.(item, exitCode, index + 1, chain.length);
      if (exitCode !== 0) {
        logger.error("Workflow chain stopped after failure", { failedWorkflow: item.id, exitCode });
        options.callbacks?.onSequenceComplete?.(exitCode, completed);
        return exitCode;
      }
      completed.push(item);
      return executeAt(index + 1);
    } catch (cause) {
      const error = cause instanceof Error ? cause : new Error(String(cause));
      options.callbacks?.onWorkflowError?.(item, error, index + 1, chain.length);
      options.callbacks?.onSequenceComplete?.(1, completed);
      throw error;
    }
  };

  return executeAt(0);
}

export function runWorkflow(workflow: WorkflowDefinition, options: WorkflowRunOptions = {}): number {
  return runWorkflowSequence([workflow], options);
}
