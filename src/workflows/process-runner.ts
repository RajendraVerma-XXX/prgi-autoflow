import type { ProcessCallbacks, ProcessParameters, ProcessResult, ProcessStep } from "../core/types/process";

export async function runProcess<TInput = Record<string, unknown>, TOutput = unknown>(
  parameters: ProcessParameters<TInput>,
  steps: readonly ProcessStep<TInput>[],
  callbacks: ProcessCallbacks<TInput, TOutput> = {},
  outputFactory?: (parameters: ProcessParameters<TInput>, completedSteps: readonly string[]) => TOutput | Promise<TOutput>,
): Promise<ProcessResult<TOutput>> {
  const completedSteps: string[] = [];
  const executeAt = async (index: number): Promise<void> => {
    if (index >= steps.length) return;
    const step = steps[index];
    if (!step) return;
    await callbacks.onStepStart?.(step.id, index + 1, steps.length);
    await step.run(parameters);
    completedSteps.push(step.id);
    await callbacks.onStepComplete?.(step.id, index + 1, steps.length);
    await executeAt(index + 1);
  };

  try {
    await callbacks.onStart?.(parameters);
    await executeAt(0);
    const output = outputFactory ? await outputFactory(parameters, completedSteps) : undefined;
    await callbacks.onComplete?.(parameters, output as TOutput);
    return { workflowId: parameters.workflowId, success: true, output, completedSteps };
  } catch (cause) {
    const error = cause instanceof Error ? cause : new Error(String(cause));
    await callbacks.onError?.(error, parameters);
    return { workflowId: parameters.workflowId, success: false, error: error.message, completedSteps };
  }
}
