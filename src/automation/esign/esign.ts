import type { Locator, Page } from "@playwright/test";

export class ESignAutomation {
  constructor(private readonly page: Page) {}

  async waitForCallback(urlPattern: RegExp, timeout = 120_000): Promise<void> {
    await this.page.waitForURL(urlPattern, { timeout });
  }

  async waitForSuccess(selector: string, timeout = 60_000): Promise<void> {
    await this.page.locator(selector).waitFor({ state: "visible", timeout });
  }

  async waitForSuccessLocator(locator: Locator, timeout = 60_000): Promise<void> {
    await locator.waitFor({ state: "visible", timeout });
  }

  async waitForPopupSuccess(
    action: () => Promise<void>,
    successUrl: RegExp,
    timeout = 120_000,
  ): Promise<Page> {
    const popupPromise = this.page.waitForEvent("popup", { timeout });
    await action();
    const popup = await popupPromise;
    await popup.waitForURL(successUrl, { timeout });
    return popup;
  }

  async submitAndWaitForCompletion(
    action: () => Promise<void>,
    successUrl: RegExp,
    timeout = 120_000,
  ): Promise<Page> {
    const popupPromise = this.page
      .waitForEvent("popup", { timeout })
      .then(async (popup) => {
        await popup.waitForURL(successUrl, { timeout });
        return popup;
      })
      .catch(() => null);

    const initialUrl = this.page.url();
    const samePagePromise = this.page
      .waitForURL(
        (url) => url.toString() !== initialUrl && successUrl.test(url.toString()),
        { timeout },
      )
      .then(() => this.page)
      .catch(() => null);

    await action();
    const completedPage = await Promise.race([popupPromise, samePagePromise]);
    if (completedPage) return completedPage;

    throw new Error(
      `eSign completion was not confirmed on the callback page or the current page within ${timeout}ms`,
    );
  }
}
