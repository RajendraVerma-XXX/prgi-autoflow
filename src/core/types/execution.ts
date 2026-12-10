import type { WorkflowDefinition, WorkflowId } from "./workflow";

export type ExecutionKind = "workflow" | "suite" | "module";

export interface ExecutionRequest {
  kind: ExecutionKind;
  id: string;
  withDependencies?: boolean;
}

export interface ExecutionPlan {
  kind: ExecutionKind;
  id: string;
  targets: readonly WorkflowDefinition[];
  ordered: readonly WorkflowDefinition[];
  dependencyAware: boolean;
  deduplicated: boolean;
}

export interface ExecutionLifecycleCallbacks {
  onPlan?: (plan: ExecutionPlan) => void | Promise<void>;
  onWorkflowStart?: (workflow: WorkflowDefinition, index: number, total: number) => void | Promise<void>;
  onWorkflowComplete?: (workflow: WorkflowDefinition, index: number, total: number, exitCode: number) => void | Promise<void>;
  onWorkflowError?: (workflow: WorkflowDefinition, error: Error) => void | Promise<void>;
}

export interface ExecutionSelection {
  workflowIds: readonly WorkflowId[];
  dependencyAware: boolean;
}
