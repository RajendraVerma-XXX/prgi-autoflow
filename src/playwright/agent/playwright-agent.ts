import type { Page, TestInfo } from "@playwright/test";
import { AgentTaskRegistry } from "./task-registry";
import { PlaywrightAgentRunner } from "./agent-runner";
import type { AgentRunOptions, AgentRunResult, AgentTaskContext, PlaywrightAgentCallbacks } from "./types";

export class PlaywrightAgent {
  private readonly runner = new PlaywrightAgentRunner();
  readonly registry: AgentTaskRegistry;

  constructor(readonly page: Page, readonly testInfo: TestInfo, registry = new AgentTaskRegistry(), private readonly defaultCallbacks: PlaywrightAgentCallbacks = {}) {
    this.registry = registry;
  }

  async execute(taskIds: readonly string[], options: AgentRunOptions = {}): Promise<AgentRunResult> {
    const tasks = this.registry.resolve(taskIds);
    const context: AgentTaskContext = {
      page: this.page,
      testInfo: this.testInfo,
      values: new Map<string, unknown>(),
      signal: options.signal,
    };
    const result = await this.runner.run(tasks, context, {
      ...options,
      callbacks: { ...this.defaultCallbacks, ...options.callbacks },
    });
    if (result.failed > 0) {
      const failure = result.events.find((event) => event.status === "failed");
      throw new Error(`Playwright agent failed at '${failure?.task.id}': ${failure?.error}`);
    }
    return result;
  }
}
