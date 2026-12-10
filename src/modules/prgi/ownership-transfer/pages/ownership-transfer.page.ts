import { SELECTORS as ModuleSelectors } from "../selectors/index";
import type { OwnershipTransferModuleModel } from "../models/index";
import type { Page } from "@playwright/test";
import { PrgiPage } from "../../module-base";

export class OwnershipTransferPage extends PrgiPage<OwnershipTransferModuleModel> {
  constructor(page: Page) {
    super(page, "ownership-transfer");
  }

  async clickAddNew(timeout = 14_000): Promise<void> {
    const candidates = [
      this.page.getByRole("button", { name: /^Add New$/i }),
      this.page.getByRole("link", { name: /^Add New$/i }),
      this.page.locator(ModuleSelectors.S0001).filter({ hasText: /^\s*Add New\s*$/i }),
      this.page.locator(ModuleSelectors.S0002).filter({ hasText: /^\s*Add New\s*$/i }),
    ];

    let target: (typeof candidates)[number] | undefined;
    for (const candidate of candidates) {
      const count = await candidate.count().catch(() => 0);
      if (
        count === 1 &&
        await candidate.isVisible().catch(() => false) &&
        await candidate.isEnabled().catch(() => false)
      ) {
        target = candidate;
        break;
      }
    }

    if (!target) {
      const visibleControls = await this.page.locator(ModuleSelectors.S0003).evaluateAll((elements) =>
        elements.map((element) => {
          const node = element as HTMLElement;
          return {
            tag: node.tagName.toLowerCase(),
            text: (node.innerText || node.textContent || "").replace(/\s+/g, " ").trim().slice(0, 100),
            ariaLabel: node.getAttribute("aria-label"),
            title: node.getAttribute("title"),
            disabled: (node as HTMLButtonElement).disabled === true,
          };
        }).slice(0, 80),
      );
      throw new Error(`[OWNERSHIP TRANSFER] Add New control was not uniquely identified. URL=${this.page.url()}. Visible controls=${JSON.stringify(visibleControls)}`);
    }

    await target.scrollIntoViewIfNeeded();
    await target.click({ timeout });
    await this.page.locator(ModuleSelectors.S0004).waitFor({ state: "visible" });
  }
}
