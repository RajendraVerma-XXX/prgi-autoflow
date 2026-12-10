import type { AgentTask, AgentTaskContext, AgentTaskEvent, AgentRunOptions, AgentRunResult } from "./types";
import { attachStepEvidence } from "../libraries/artifacts";

export class PlaywrightAgentRunner {
  async run(
    tasks: readonly AgentTask[],
    context: AgentTaskContext,
    options: AgentRunOptions = {},
  ): Promise<AgentRunResult> {
    const events: AgentTaskEvent[] = [];
    const values = context.values;
    await options.callbacks?.onPlanStart?.(tasks.map((task) => task.id));

    for (const task of tasks) {
      const dependencyFailure = (task.dependsOn ?? []).find((id) =>
        events.some((event) => event.task.id === id && event.status !== "passed"),
      );
      if (dependencyFailure) {
        const event = this.event(task, "skipped", new Date(), `Dependency did not pass: ${dependencyFailure}`);
        events.push(event);
        await options.callbacks?.onTaskEvent?.(event);
        continue;
      }

      if (options.signal?.aborted || context.signal?.aborted) {
        const event = this.event(task, "skipped", new Date());
        events.push(event);
        await options.callbacks?.onTaskEvent?.(event);
        continue;
      }

      const start = new Date();
      if (task.enabled && !(await task.enabled(context))) {
        const event = this.event(task, "skipped", start);
        events.push(event);
        await options.callbacks?.onTaskEvent?.(event);
        continue;
      }

      await options.callbacks?.onTaskEvent?.(this.event(task, "started", start));
      try {
        const value = await task.run(context);
        values.set(task.id, value);
        const event = this.event(task, "passed", start);
        events.push(event);
        await options.callbacks?.onTaskEvent?.(event);
      } catch (cause) {
        const error = cause instanceof Error ? cause : new Error(String(cause));
        await attachStepEvidence(context.page, context.testInfo, `agent-${task.id}-failure`).catch(() => undefined);
        const event = this.event(task, "failed", start, error.message);
        events.push(event);
        await options.callbacks?.onTaskEvent?.(event);
        if (options.stopOnFailure !== false) break;
      }
    }

    const result: AgentRunResult = {
      events,
      values,
      passed: events.filter((event) => event.status === "passed").length,
      failed: events.filter((event) => event.status === "failed").length,
      skipped: events.filter((event) => event.status === "skipped").length,
    };
    await options.callbacks?.onPlanComplete?.(events);
    return result;
  }

  private event(task: AgentTask, status: AgentTaskEvent["status"], start: Date, error?: string): AgentTaskEvent {
    const finished = new Date();
    return {
      task,
      status,
      startedAt: start.toISOString(),
      finishedAt: finished.toISOString(),
      durationMs: finished.getTime() - start.getTime(),
      ...(error ? { error } : {}),
    };
  }
}
