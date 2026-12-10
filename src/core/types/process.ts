import type { Page } from "@playwright/test";
import type { WorkflowId } from "./workflow";
import type { PrgiWorkflowContext } from "../../workflows/context-store";

export interface ProcessParameters<TInput = Record<string, unknown>> {
  workflowId: WorkflowId;
  page: Page;
  input: Readonly<TInput>;
  context: Readonly<PrgiWorkflowContext>;
  runId?: string;
}

export interface ProcessStep<TInput = Record<string, unknown>> {
  id: string;
  run: (parameters: ProcessParameters<TInput>) => Promise<void>;
}

export interface ProcessCallbacks<TInput = Record<string, unknown>, TOutput = unknown> {
  onStart?: (parameters: ProcessParameters<TInput>) => void | Promise<void>;
  onStepStart?: (stepId: string, index: number, total: number) => void | Promise<void>;
  onStepComplete?: (stepId: string, index: number, total: number) => void | Promise<void>;
  onComplete?: (parameters: ProcessParameters<TInput>, output: TOutput) => void | Promise<void>;
  onError?: (error: Error, parameters: ProcessParameters<TInput>) => void | Promise<void>;
}

export interface ProcessResult<TOutput = unknown> {
  workflowId: WorkflowId;
  success: boolean;
  output?: TOutput;
  error?: string;
  completedSteps: string[];
}
