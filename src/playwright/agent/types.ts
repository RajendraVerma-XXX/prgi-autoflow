import type { Page, TestInfo } from "@playwright/test";

export type AgentTaskStatus = "started" | "passed" | "failed" | "skipped";

export interface AgentTaskContext {
  page: Page;
  testInfo: TestInfo;
  values: Map<string, unknown>;
  signal?: AbortSignal;
}

export interface AgentTask {
  id: string;
  title: string;
  description: string;
  tags?: readonly string[];
  dependsOn?: readonly string[];
  run: (context: AgentTaskContext) => Promise<unknown>;
  enabled?: (context: AgentTaskContext) => boolean | Promise<boolean>;
}

export interface AgentTaskEvent {
  task: AgentTask;
  status: AgentTaskStatus;
  startedAt: string;
  finishedAt?: string;
  durationMs?: number;
  error?: string;
}

export interface PlaywrightAgentCallbacks {
  onTaskEvent?: (event: AgentTaskEvent) => void | Promise<void>;
  onPlanStart?: (taskIds: readonly string[]) => void | Promise<void>;
  onPlanComplete?: (events: readonly AgentTaskEvent[]) => void | Promise<void>;
}

export interface AgentRunOptions {
  callbacks?: PlaywrightAgentCallbacks;
  stopOnFailure?: boolean;
  signal?: AbortSignal;
}

export interface AgentRunResult {
  events: AgentTaskEvent[];
  values: ReadonlyMap<string, unknown>;
  passed: number;
  failed: number;
  skipped: number;
}
