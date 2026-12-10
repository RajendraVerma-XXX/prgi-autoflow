import fs from "node:fs";
import path from "node:path";
import { workflows } from "../config/workflows";
import type { WorkflowId, WorkflowDefinition } from "../core/types/workflow";
export interface DependencyResolutionCallbacks {
  onEnter?: (workflow: WorkflowDefinition, depth: number) => void;
  onResolved?: (workflow: WorkflowDefinition, ordered: readonly WorkflowDefinition[]) => void;
}

export function listWorkflows(): WorkflowDefinition[] {
  return Object.values(workflows);
}

export function getWorkflow(id: string): WorkflowDefinition {
  if (!Object.prototype.hasOwnProperty.call(workflows, id)) {
    throw new Error(`Unknown workflow '${id}'. Available: ${Object.keys(workflows).join(", ")}`);
  }
  return workflows[id as WorkflowId];
}

export function resolveWorkflowDependencies(
  id: WorkflowId,
  callbacks: DependencyResolutionCallbacks = {},
): WorkflowDefinition[] {
  const ordered: WorkflowDefinition[] = [];
  const complete = new Set<WorkflowId>();
  const active = new Set<WorkflowId>();

  const visit = (workflowId: WorkflowId, depth = 0): void => {
    if (active.has(workflowId)) throw new Error(`Circular workflow dependency detected at '${workflowId}'`);
    if (complete.has(workflowId)) return;
    const workflow = getWorkflow(workflowId);
    active.add(workflowId);
    callbacks.onEnter?.(workflow, depth);
    for (const dependency of workflow.dependsOn) visit(dependency, depth + 1);
    active.delete(workflowId);
    complete.add(workflowId);
    ordered.push(workflow);
    callbacks.onResolved?.(workflow, ordered);
  };

  visit(id);
  return ordered;
}

export function getWorkflowContextDependencies(id: WorkflowId): WorkflowDefinition[] {
  const workflow = getWorkflow(id);
  return (workflow.contextFrom ?? []).map((dependency) => getWorkflow(dependency));
}

export function getWorkflowGraph(): Array<{
  id: WorkflowId;
  title: string;
  executionDependencies: WorkflowId[];
  contextDependencies: WorkflowId[];
  contextKeys: string[];
}> {
  return listWorkflows().map((workflow) => ({
    id: workflow.id,
    title: workflow.title,
    executionDependencies: [...workflow.dependsOn],
    contextDependencies: [...(workflow.contextFrom ?? [])],
    contextKeys: [...(workflow.contextKeys ?? [])],
  }));
}

export function validateWorkflowRegistry(root = process.cwd()): string[] {
  const errors: string[] = [];
  const configPath = path.join(root, "src/playwright/config/projects.ts");
  const configText = fs.existsSync(configPath) ? fs.readFileSync(configPath, "utf8") : "";
  const projectNames = new Set(
    [...configText.matchAll(/name:\s*["']([^"']+)["']/g)].map((match) => match[1]),
  );

  for (const workflow of listWorkflows()) {
    const specPath = path.resolve(root, workflow.spec);
    if (!fs.existsSync(specPath)) errors.push(`${workflow.id}: spec does not exist: test/${workflow.spec}`);
    const executionProject = workflow.project ?? workflow.id;
    if (!projectNames.has(executionProject)) errors.push(`${workflow.id}: missing Playwright project '${executionProject}'`);
    for (const dependency of [...workflow.dependsOn, ...(workflow.contextFrom ?? [])]) {
      if (!Object.prototype.hasOwnProperty.call(workflows, dependency)) {
        errors.push(`${workflow.id}: unknown workflow relationship '${dependency}'`);
      }
      if (dependency === workflow.id) errors.push(`${workflow.id}: cannot depend on itself`);
    }
  }

  for (const workflow of listWorkflows()) {
    try {
      resolveWorkflowDependencies(workflow.id);
    } catch (error) {
      errors.push(error instanceof Error ? error.message : String(error));
    }
  }

  return [...new Set(errors)];
}
