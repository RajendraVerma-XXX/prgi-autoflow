import type { Locator, Page } from "@playwright/test";
import { FormEngine, type FillOptions } from "../forms/form-engine";
import { UniversalFormEngine, type EngineOptions } from "../../playwright/UniversalFormEngine";

export class PrgiFormComponent {
  readonly standard: FormEngine;
  readonly universal: UniversalFormEngine;

  constructor(readonly page: Page, options: EngineOptions = {}) {
    this.standard = new FormEngine(page);
    this.universal = new UniversalFormEngine(options);
  }

  fill(locator: Locator, value: string, options: FillOptions = {}): Promise<void> {
    return this.standard.fill(locator, value, options);
  }

  fillByControl(name: string, value: string, options: FillOptions = {}): Promise<void> {
    return this.standard.fillByFormControl(name, value, options);
  }

  fillOptional(locator: Locator, value?: string): Promise<void> {
    return this.standard.fillOptional(locator, value);
  }

  clear(locator: Locator): Promise<void> {
    return this.standard.clear(locator);
  }

  assertNoValidationErrors(): Promise<void> {
    return this.standard.assertNoValidationErrors();
  }

  processDiscoveredForm(rootSelector?: string): Promise<void> {
    return this.universal.processForm(this.page, rootSelector);
  }
}
