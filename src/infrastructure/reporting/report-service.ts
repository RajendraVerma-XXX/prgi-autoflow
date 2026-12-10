import { ArtifactStore } from "../storage/artifact-store";
import { logger } from "../logging/logger";
import { createExecutionSummary, type ExecutionSummary } from "./execution-summary";

export class ReportService {
  private readonly artifacts: ArtifactStore;

  constructor(artifacts = new ArtifactStore()) {
    this.artifacts = artifacts;
  }

  recordWorkflow(workflow: string, startedAt: Date, exitCode: number, message?: string): ExecutionSummary {
    const error = exitCode === 0 ? undefined : new Error(message || `Workflow exited with code ${exitCode}`);
    const summary = createExecutionSummary(workflow, startedAt, error);
    this.artifacts.writeJson(`workflow-runs/${Date.now()}-${workflow}.json`, {
      ...summary,
      exitCode,
      environment: process.env.TEST_ENV || "UAT",
    });
    logger.info("Workflow execution recorded", { workflow, status: summary.status, exitCode });
    return summary;
  }
}
