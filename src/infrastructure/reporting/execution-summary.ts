export interface ExecutionSummary {
  workflow: string;
  status: "passed" | "failed";
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  message?: string;
}

export function createExecutionSummary(workflow: string, startedAt: Date, error?: unknown): ExecutionSummary {
  const finishedAt = new Date();
  return {
    workflow,
    status: error ? "failed" : "passed",
    startedAt: startedAt.toISOString(),
    finishedAt: finishedAt.toISOString(),
    durationMs: finishedAt.getTime() - startedAt.getTime(),
    ...(error ? { message: error instanceof Error ? error.message : String(error) } : {}),
  };
}
