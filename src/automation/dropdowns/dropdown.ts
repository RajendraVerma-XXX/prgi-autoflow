import type { Locator, Page } from "@playwright/test";

export class DropdownAutomation {
  constructor(private readonly page: Page) {}

  async selectNative(locator: Locator, value: string): Promise<void> {
    if (!value.trim()) throw new Error("Dropdown value is required");
    await locator.waitFor({ state: "visible" });
    const current = await locator.inputValue().catch(() => "");
    if (current === value) return;
    await locator.selectOption({ label: value }).catch(async () => {
      await locator.selectOption(value);
    });
    const selected = await locator.inputValue();
    const selectedLabel = await locator.locator("option:checked").textContent().catch(() => "");
    if (selected !== value && selectedLabel?.trim() !== value) {
      throw new Error(`Native dropdown did not select '${value}'`);
    }
  }

  async selectOption(trigger: Locator, optionName: string, timeout = 10_000): Promise<void> {
    if (!optionName.trim()) throw new Error("Dropdown option is required");
    await trigger.waitFor({ state: "visible" });
    const current = await trigger.textContent().catch(() => "");
    if (current?.trim().toLowerCase() === optionName.trim().toLowerCase()) return;
    await trigger.click();
    const option = this.page.getByRole("option", { name: optionName, exact: true }).first();
    await option.waitFor({ state: "visible", timeout });
    await option.click();
    const selected = (await trigger.textContent())?.trim() ?? "";
    if (!selected.toLowerCase().includes(optionName.trim().toLowerCase())) {
      throw new Error(`Dropdown did not show selected option '${optionName}'`);
    }
  }

  async selectAngularMaterial(trigger: Locator, optionName: string, timeout = 10_000): Promise<void> {
    await trigger.waitFor({ state: "visible" });
    const current = await trigger.textContent().catch(() => "");
    if (current?.trim().toLowerCase() === optionName.trim().toLowerCase()) return;
    await trigger.click();
    const option = this.page.locator("mat-option, .mat-mdc-option")
      .filter({ hasText: new RegExp(`^\\s*${escapeRegExp(optionName)}\\s*$`, "i") })
      .first();
    await option.waitFor({ state: "visible", timeout });
    await option.click();
    const selected = (await trigger.textContent())?.trim() ?? "";
    if (!selected.toLowerCase().includes(optionName.trim().toLowerCase())) {
      throw new Error(`Angular Material dropdown did not show selected option '${optionName}'`);
    }
  }
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
