import type { Locator, Page } from "@playwright/test";

export async function requireUnique(locator: Locator, description: string): Promise<Locator> {
  const count = await locator.count();
  if (count !== 1) throw new Error(`${description}: expected exactly one match, found ${count}`);
  return locator;
}

export async function clickUnique(locator: Locator, description: string, timeout = 15_000): Promise<void> {
  await requireUnique(locator, description);
  await locator.waitFor({ state: "visible", timeout });
  await locator.click({ timeout });
}

export async function fillUnique(locator: Locator, value: string, description: string, timeout = 15_000): Promise<void> {
  await requireUnique(locator, description);
  await locator.waitFor({ state: "visible", timeout });
  await locator.fill(value, { timeout });
}

export function byFormControl(page: Page, controlName: string): Locator {
  const escaped = controlName.replace(/["\\]/g, "\\$&");
  return page.locator(`[formcontrolname="${escaped}"]`);
}
