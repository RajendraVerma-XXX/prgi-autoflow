import type { Locator, Page } from "@playwright/test";

export interface FillOptions {
  required?: boolean;
  verify?: boolean;
  trim?: boolean;
}

export class FormEngine {
  constructor(private readonly page: Page) {}

  async fill(locator: Locator, value: string, options: FillOptions = {}): Promise<void> {
    const normalized = options.trim === false ? value : value.trim();
    if (options.required && !normalized) throw new Error("A required form value is empty");
    await locator.waitFor({ state: "visible" });
    await locator.fill(normalized);
    if (options.verify !== false) {
      const actual = await locator.inputValue();
      if (actual !== normalized) {
        throw new Error(`Form field value mismatch. Expected '${normalized}', received '${actual}'`);
      }
    }
  }

  async fillByFormControl(
    name: string,
    value: string,
    options: FillOptions = {},
  ): Promise<void> {
    if (!name.trim()) throw new Error("formcontrolname is required");
    const safeName = name.replace(/["\\]/g, "\\$&");
    const field = this.page.locator(`[formcontrolname="${safeName}"]`).first();
    await this.fill(field, value, options);
  }

  async fillOptional(locator: Locator, value?: string): Promise<void> {
    if (value === undefined || value === null) return;
    if (await locator.count() === 0) return;
    if (await locator.isVisible().catch(() => false)) {
      await this.fill(locator, value, { verify: true });
    }
  }

  async clear(locator: Locator): Promise<void> {
    await locator.waitFor({ state: "visible" });
    await locator.clear();
    const actual = await locator.inputValue().catch(() => "");
    if (actual !== "") throw new Error("Form field could not be cleared");
  }

  async assertNoValidationErrors(): Promise<void> {
    const errors = this.page.locator(
      '[aria-invalid="true"], .mat-mdc-form-field-error, .mat-error, .invalid-feedback',
    );
    const visible = await errors.filter({ visible: true }).allTextContents();
    const messages = visible.map((item) => item.trim()).filter(Boolean);
    if (messages.length) throw new Error(`Form validation errors: ${messages.join(" | ")}`);
  }
}
