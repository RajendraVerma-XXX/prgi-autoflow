export interface Logger {
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, meta?: Record<string, unknown>): void;
  debug(message: string, meta?: Record<string, unknown>): void;
}

export interface WorkflowContext {
  workflowId: string;
  startedAt: Date;
  metadata?: Record<string, unknown>;
}

export interface WorkflowModule {
  readonly id: string;
  readonly title: string;
  readonly spec: string;
  readonly dependsOn: readonly string[];
  readonly standalone: boolean;
}
