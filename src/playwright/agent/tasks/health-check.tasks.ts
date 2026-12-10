import type { AgentTask } from "../types";
import { agentAssertVisible } from "../helpers";

export const browserHealthCheckTasks: readonly AgentTask[] = [
  {
    id: "browser.page-ready",
    title: "Browser page ready",
    description: "Confirms that the current browser page has a visible document body.",
    tags: ["browser", "smoke", "read-only"],
    run: async ({ page }) => {
      await agentAssertVisible(page.locator("body"), "Page body");
      return { url: page.url(), title: await page.title() };
    },
  },
  {
    id: "browser.no-page-errors",
    title: "Page error state",
    description: "Checks that the current page is not showing a generic application error.",
    tags: ["browser", "smoke", "read-only"],
    dependsOn: ["browser.page-ready"],
    run: async ({ page }) => {
      const errorText = page.getByText(/application error|something went wrong|internal server error/i);
      const count = await errorText.count();
      if (count > 0 && await errorText.first().isVisible().catch(() => false)) {
        throw new Error("An application error message is visible on the page");
      }
      return { url: page.url(), errorBannerVisible: false };
    },
  },
];
