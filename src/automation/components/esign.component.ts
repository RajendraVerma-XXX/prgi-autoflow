import type { Locator, Page } from "@playwright/test";
import { ESignAutomation } from "../esign/esign";

export class PrgiEsignComponent {
  private readonly automation: ESignAutomation;

  constructor(readonly page: Page) {
    this.automation = new ESignAutomation(page);
  }

  waitForCallback(pattern: RegExp, timeout?: number): Promise<void> {
    return this.automation.waitForCallback(pattern, timeout);
  }

  waitForSuccess(locator: Locator, timeout?: number): Promise<void> {
    return this.automation.waitForSuccessLocator(locator, timeout);
  }

  submitAndWait(action: () => Promise<void>, pattern: RegExp, timeout?: number): Promise<Page> {
    return this.automation.submitAndWaitForCompletion(action, pattern, timeout);
  }
}
