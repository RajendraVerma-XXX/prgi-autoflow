import type { Locator, Page } from "@playwright/test";

export class PrgiNavigationComponent {
  constructor(readonly page: Page) {}

  async open(url: string): Promise<void> {
    if (!/^https?:\/\//i.test(url)) throw new Error(`Invalid navigation URL: ${url}`);
    await this.page.goto(url, { waitUntil: "domcontentloaded" });
  }

  waitForUrl(pattern: RegExp, timeout = 30_000): Promise<void> {
    return this.page.waitForURL(pattern, { timeout });
  }

  async click(locator: Locator): Promise<void> {
    await locator.waitFor({ state: "visible" });
    await locator.click();
  }

  async clickUniqueButton(name: string, timeout = 15_000): Promise<void> {
    const locator = this.page.getByRole("button", { name, exact: true });
    const count = await locator.count();
    if (count !== 1) throw new Error(`Expected one button named '${name}', found ${count}`);
    await locator.waitFor({ state: "visible", timeout });
    await locator.click({ timeout });
  }

  waitUntilReady(): Promise<void> {
    return this.page.locator("body").waitFor({ state: "visible" }).then(() => undefined);
  }
}
