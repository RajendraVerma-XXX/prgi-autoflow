import { test as base, expect } from "@playwright/test";
import type { Page } from "@playwright/test";
import { createPrgiPage, getPrgiModuleIdForProject } from "../../modules/prgi/page-factory";
import type { PrgiPage } from "../../modules/prgi/module-base";

type PrgiFixtures = {
  prgiPage: PrgiPage | undefined;
};

declare module "@playwright/test" {
  interface Page {
    prgi?: PrgiPage;
  }
}

export const test = base.extend<PrgiFixtures>({
  prgiPage: [
    async ({ page }, use, testInfo) => {
      const moduleId = getPrgiModuleIdForProject(testInfo.project.name);
      if (!moduleId) {
        await use(undefined);
        return;
      }
      const modulePage = createPrgiPage(moduleId, page);
      (page as Page).prgi = modulePage;
      await use(modulePage);
    },
    { auto: true },
  ],
});

export { expect };
export type {
  Browser,
  BrowserContext,
  Download,
  Frame,
  Locator,
  Page,
  Request,
  Response,
  TestInfo,
  WorkerInfo,
} from "@playwright/test";
