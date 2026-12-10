import type { Locator } from "@playwright/test";

export class CheckboxAutomation {
  async set(locator: Locator, checked: boolean): Promise<void> {
    await locator.waitFor({ state: "visible" });
    if (await locator.isChecked() !== checked) await locator.setChecked(checked);
    if (await locator.isChecked() !== checked) {
      throw new Error(`Checkbox state did not become ${checked ? "checked" : "unchecked"}`);
    }
  }

  async setRadio(locator: Locator): Promise<void> {
    await locator.waitFor({ state: "visible" });
    if (!(await locator.isChecked())) await locator.check();
    if (!(await locator.isChecked())) throw new Error("Radio option was not selected");
  }

  async selectRadioByValue(group: Locator, value: string): Promise<void> {
    if (!value.trim()) throw new Error("Radio value is required");
    const option = group.locator(`input[type="radio"][value="${value.replace(/["\\]/g, "\\$&")}"]`).first();
    await option.waitFor({ state: "attached" });
    await option.check();
    if (!(await option.isChecked())) throw new Error(`Radio value '${value}' was not selected`);
  }
}
