import { SELECTORS as ModuleSelectors } from "../selectors/index";
import { Page, Locator } from "@playwright/test";

export class ProfileAutomationEngine {
  constructor(private page: Page) {}

  async scanFields() {
    const fields = await this.page
      .locator(ModuleSelectors.S0001)
      .evaluateAll((elements: any[]) =>
        elements.map((el: any) => ({
          control: el.getAttribute("formcontrolname"),
          tag: el.tagName,
          type: el.type || "",
          value: el.value || "",
          disabled: el.disabled || false,
          readonly: el.readOnly || false,
        }))
      );
    console.log(`[ENGINE] scan -> ${fields.length} field(s)`);
    return fields;
  }

  private analyzeField(field: any) {
    if (field.disabled || field.readonly) return "SKIP";
    if (field.tag === "MAT-SELECT") return "DROPDOWN";
    if (
      field.type === "checkbox" ||
      field.type === "radio" ||
      field.tag === "MAT-CHECKBOX"
    )
      return "CHECKBOX";
    if (field.tag === "INPUT" || field.tag === "TEXTAREA") return "TEXT";
    return "UNKNOWN";
  }

  async processFields(
    fields: any[],
    textData: Record<string, any>,
    dropdownData: Record<string, RegExp>
  ) {
    for (const field of fields) {
      const action = this.analyzeField(field);
      switch (action) {
        case "TEXT":
          if (textData[field.control] !== undefined) {
            await this.fillText(field.control, String(textData[field.control]));
          }
          break;
        case "DROPDOWN":
          if (dropdownData[field.control]) {
            await this.selectDropdown(field.control, dropdownData[field.control]);
          }
          break;
        case "CHECKBOX":
          await this.selectCheckbox(field.control);
          break;
      }
    }
  }

  private async fillText(control: string, value: string): Promise<boolean> {
    const field = this.page.locator(`[formcontrolname="${control}"]`).first();
    if ((await field.count()) === 0) return false;

    const current = (await field.inputValue().catch(() => "")).trim();
    if (current === value || current.length > 0) {
      console.log(`SKIP ${control}`);
      return true;
    }

    await field.scrollIntoViewIfNeeded().catch(() => {});
    try {
      await field.fill(value);
    } catch {
      await field.evaluate((el: HTMLInputElement, val: string) => {
        const setter = Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value"
        )?.set;
        if (setter) setter.call(el, val);
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        el.dispatchEvent(new Event("blur", { bubbles: true }));
      }, value);
    }
    await field.blur().catch(() => {});

    if (control === "pincode") {
      await this.page.waitForTimeout(400);
    }

    console.log(`FILLED ${control}`);
    return true;
  }

  private async readSelectValue(control: string): Promise<string> {
    const field = this.page.locator(`[formcontrolname="${control}"]`).first();
    if ((await field.count()) === 0) return "";
    const text = await field
      .locator(
        ModuleSelectors.S0002
      )
      .first()
      .textContent()
      .catch(() => "");
    return (text || "").trim();
  }

  private async closeOpenOverlays(): Promise<void> {
    await this.page.keyboard.press("Escape").catch(() => {});
    await this.page.waitForTimeout(80);
  }

  private async selectDropdown(
    control: string,
    pattern: RegExp
  ): Promise<boolean> {
    const dropdown = this.page
      .locator(`[formcontrolname="${control}"]`)
      .first();
    if ((await dropdown.count()) === 0) return false;

    const current = await this.readSelectValue(control);
    if (
      current &&
      !/^select$/i.test(current) &&
      !/^--/.test(current) &&
      !/^\*+\s*select/i.test(current) &&
      pattern.test(current)
    ) {
      console.log(`SKIP ${control}`);
      return true;
    }

    await dropdown.scrollIntoViewIfNeeded().catch(() => {});
    await this.closeOpenOverlays();

    let panel: Locator | null = null;
    for (let attempt = 1; attempt <= 2; attempt++) {
      await dropdown.click({ force: true });
      panel = this.page
        .locator(
          ModuleSelectors.S0003
        )
        .last();
      const ok = await panel
        .waitFor({ state: "visible", timeout: 2500 })
        .then(() => true)
        .catch(() => false);
      if (ok) break;
      await this.closeOpenOverlays();
    }

    if (!panel) {
      throw new Error(`[DROPDOWN] Could not open panel for ${control}`);
    }

    let options = panel.locator(ModuleSelectors.S0004);
    if ((await options.count().catch(() => 0)) === 0) {
      options = this.page.locator(
        ModuleSelectors.S0005
      );
    }

    const option = options.filter({ hasText: pattern }).first();
    if ((await option.count().catch(() => 0)) === 0) {
      const count = await options.count().catch(() => 0);
      const available: string[] = [];
      for (let i = 0; i < Math.min(count, 40); i++) {
        const t = (await options.nth(i).innerText().catch(() => "")).trim();
        if (t) available.push(t);
      }
      await this.closeOpenOverlays();
      throw new Error(
        `[DROPDOWN] Option not found for "${control}".\nRequested: ${pattern}\nAvailable: ${available.join(" | ") || "(none)"}`
      );
    }

    await option.click({ force: true });
    await this.page
      .locator(ModuleSelectors.S0003)
      .last()
      .waitFor({ state: "hidden", timeout: 2000 })
      .catch(() => {});

    if (control === "stateId" || control === "districtId") {
      await this.page.waitForTimeout(350);
    } else {
      await this.page.waitForTimeout(80);
    }

    console.log(`SELECTED ${control}`);
    return true;
  }

  private async selectCheckbox(control?: string): Promise<void> {
    if (control) {
      const byControl = this.page
        .locator(
          `[formcontrolname="${control}"], mat-checkbox[formcontrolname="${control}"]`
        )
        .first();
      if ((await byControl.count()) > 0) {
        await this.ensureChecked(byControl, control);
        return;
      }
    }
  }

  private async ensureChecked(target: Locator, label: string): Promise<void> {
    const input = target.locator(ModuleSelectors.S0006).first();
    let checked = false;

    if ((await input.count()) > 0) {
      checked = await input.isChecked().catch(() => false);
    }
    if (!checked) {
      const cls = (await target.getAttribute("class").catch(() => "")) || "";
      checked =
        /mdc-checkbox--selected|mat-mdc-checkbox-checked|mat-checkbox-checked|checked/i.test(
          cls
        );
    }
    if (checked) return;

    await target.scrollIntoViewIfNeeded().catch(() => {});
    await target.click({ force: true }).catch(() => {});
    if ((await input.count()) > 0) {
      await input.check({ force: true }).catch(async () => {
        await input.click({ force: true });
      });
    }
    console.log(`CHECKED ${label}`);
  }
}