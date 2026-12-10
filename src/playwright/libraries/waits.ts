import type { Locator, Page } from "@playwright/test";

export async function waitForPageReady(page: Page, timeout = 30_000): Promise<void> {
  await page.locator("body").waitFor({ state: "visible", timeout });
  await page.waitForLoadState("domcontentloaded", { timeout }).catch(() => undefined);
}

export async function waitForVisible(locator: Locator, timeout = 15_000): Promise<void> {
  await locator.waitFor({ state: "visible", timeout });
}

export async function waitForEnabled(locator: Locator, timeout = 15_000): Promise<void> {
  await locator.waitFor({ state: "visible", timeout });
  const started = Date.now();
  while (!(await locator.isEnabled())) {
    if (Date.now() - started >= timeout) throw new Error("Timed out waiting for locator to become enabled");
    await locator.page().waitForTimeout(100);
  }
}
