import { test as base, expect } from "@playwright/test";
import { PlaywrightAgent, AgentTaskRegistry, browserHealthCheckTasks } from "../agent";
import type { AgentTaskEvent } from "../agent";

type AgentFixtures = {
  playwrightAgent: PlaywrightAgent;
  agentEvents: AgentTaskEvent[];
};

export const test = base.extend<AgentFixtures>({
  agentEvents: async ({}, use) => {
    const events: AgentTaskEvent[] = [];
    await use(events);
  },
  playwrightAgent: async ({ page, agentEvents }, use, testInfo) => {
    const registry = new AgentTaskRegistry();
    for (const task of browserHealthCheckTasks) registry.register(task);
    const agent = new PlaywrightAgent(page, testInfo, registry, {
      onTaskEvent: async (event) => {
        agentEvents.push(event);
        await testInfo.attach(`agent-${event.task.id}-${event.status}`, {
          body: JSON.stringify(event, null, 2),
          contentType: "application/json",
        });
      },
    });
    await use(agent);
  },
});

export { expect };
