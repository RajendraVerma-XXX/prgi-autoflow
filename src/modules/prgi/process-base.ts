import type { Page } from "@playwright/test";
import type { ProcessCallbacks, ProcessParameters, ProcessResult, ProcessStep } from "../../core/types/process";
import type { WorkflowId } from "../../core/types/workflow";
import { workflowContext } from "../../workflows/context-store";
import { runProcess } from "../../workflows/process-runner";

export abstract class PrgiProcess<TInput = Record<string, unknown>, TOutput = unknown> {
  protected constructor(readonly workflowId: WorkflowId) {}

  protected abstract steps(parameters: ProcessParameters<TInput>): readonly ProcessStep<TInput>[];

  async execute(
    page: Page,
    input: TInput,
    callbacks: ProcessCallbacks<TInput, TOutput> = {},
    runId?: string,
  ): Promise<ProcessResult<TOutput>> {
    const parameters: ProcessParameters<TInput> = {
      workflowId: this.workflowId,
      page,
      input,
      context: workflowContext.read(),
      runId,
    };
    return runProcess(parameters, this.steps(parameters), callbacks);
  }
}
