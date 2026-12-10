import type { Page, TestInfo } from "@playwright/test";

export async function attachStepEvidence(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  const screenshot = await page.screenshot({ fullPage: true }).catch(() => undefined);
  if (screenshot) await testInfo.attach(`${name}.png`, { body: screenshot, contentType: "image/png" });
  await testInfo.attach(`${name}.url.txt`, { body: page.url(), contentType: "text/plain" });
}
