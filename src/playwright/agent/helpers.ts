import { expect, type Locator, type Page, type TestInfo } from "@playwright/test";
import { attachStepEvidence } from "../libraries/artifacts";
import { waitForPageReady, waitForVisible } from "../libraries/waits";

export async function agentOpen(page: Page, url: string): Promise<void> {
  const target = new URL(url, page.url() || undefined);
  if (!["http:", "https:"].includes(target.protocol)) throw new Error(`Unsupported navigation protocol: ${target.protocol}`);
  await page.goto(target.toString(), { waitUntil: "domcontentloaded" });
  await waitForPageReady(page);
}

export async function agentClick(locator: Locator, label: string): Promise<void> {
  await waitForVisible(locator);
  await expect(locator, label).toBeEnabled();
  await locator.click();
}

export async function agentFill(locator: Locator, value: string, label: string): Promise<void> {
  await waitForVisible(locator);
  await expect(locator, label).toBeEnabled();
  await locator.fill(value);
}

export async function agentAssertVisible(locator: Locator, label: string): Promise<void> {
  await expect(locator, label).toBeVisible();
}

export async function agentCaptureEvidence(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  await attachStepEvidence(page, testInfo, name);
}
