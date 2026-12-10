import type { ExecutionPlan, ExecutionRequest, ExecutionLifecycleCallbacks } from "../core/types/execution";
import { getWorkflow, resolveWorkflowDependencies } from "../workflows/registry";
import { getSuite } from "../config/suites";
import { getPrgiModule } from "../modules/prgi/registry";
import { runWorkflow } from "../workflows/runner";
import type { WorkflowRunOptions } from "../workflows/runner";

function selectTargets(request: ExecutionRequest) {
  if (request.kind === "workflow") return [getWorkflow(request.id)];
  if (request.kind === "suite") return getSuite(request.id).workflows.map(getWorkflow);
  const module = getPrgiModule(request.id);
  return [...module.workflows];
}

export function createExecutionPlan(request: ExecutionRequest): ExecutionPlan {
  const targets = selectTargets(request);
  const suiteNoDeps = request.kind === "suite" ? getSuite(request.id).defaultNoDeps : false;
  const dependencyAware = request.withDependencies ?? !suiteNoDeps;
  const ordered = new Map<string, (typeof targets)[number]>();

  for (const target of targets) {
    const resolved = dependencyAware ? resolveWorkflowDependencies(target.id) : [target];
    for (const workflow of resolved) {
      const key = `${workflow.project ?? workflow.id}::${workflow.spec}`;
      if (!ordered.has(key)) ordered.set(key, workflow);
    }
  }

  return Object.freeze({
    kind: request.kind,
    id: request.id,
    targets: Object.freeze(targets),
    ordered: Object.freeze([...ordered.values()]),
    dependencyAware,
    deduplicated: true,
  });
}

export async function executeExecutionPlan(
  plan: ExecutionPlan,
  options: WorkflowRunOptions = {},
  callbacks: ExecutionLifecycleCallbacks = {},
): Promise<number> {
  await callbacks.onPlan?.(plan);
  const total = plan.ordered.length;
  const executeAt = async (index: number): Promise<number> => {
    if (index >= total) return 0;
    const workflow = plan.ordered[index];
    if (!workflow) return executeAt(index + 1);
    await callbacks.onWorkflowStart?.(workflow, index + 1, total);
    try {
      const current = runWorkflow(workflow, { ...options, noDeps: true });
      await callbacks.onWorkflowComplete?.(workflow, index + 1, total, current);
      if (current !== 0) return current;
      return executeAt(index + 1);
    } catch (cause) {
      const error = cause instanceof Error ? cause : new Error(String(cause));
      await callbacks.onWorkflowError?.(workflow, error);
      throw error;
    }
  };
  return executeAt(0);
}

export function executeExecutionPlanSync(
  plan: ExecutionPlan,
  options: WorkflowRunOptions = {},
): number {
  const executeAt = (index: number): number => {
    if (index >= plan.ordered.length) return 0;
    const workflow = plan.ordered[index];
    if (!workflow) return executeAt(index + 1);
    const exitCode = runWorkflow(workflow, { ...options, noDeps: true });
    return exitCode === 0 ? executeAt(index + 1) : exitCode;
  };
  return executeAt(0);
}
