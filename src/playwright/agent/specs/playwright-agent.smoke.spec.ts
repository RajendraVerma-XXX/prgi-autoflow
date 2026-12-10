
import { test, expect } from "../../fixtures/playwright-agent.fixture";

test("Playwright agent runs registered browser health tasks", async ({
  page,
  playwrightAgent,
  agentEvents,
}) => {
  await page.setContent("<main><h1>Agent smoke test</h1></main>");

  const result = await playwrightAgent.execute([
    "browser.page-ready",
    "browser.no-page-errors",
  ]);

  expect(result.passed).toBe(2);
  expect(result.failed).toBe(0);
  expect(result.skipped).toBe(0);

  expect(agentEvents.map((event) => event.status)).toEqual([
    "started",
    "passed",
    "started",
    "passed",
  ]);
});
