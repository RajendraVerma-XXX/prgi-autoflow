import type { Locator, Page } from "@playwright/test";
import { DropdownAutomation } from "../dropdowns/dropdown";

export class PrgiDropdownComponent {
  private readonly automation: DropdownAutomation;

  constructor(readonly page: Page) {
    this.automation = new DropdownAutomation(page);
  }

  select(locator: Locator, value: string): Promise<void> {
    return this.automation.selectOption(locator, value);
  }

  selectAngular(locator: Locator, value: string): Promise<void> {
    return this.automation.selectAngularMaterial(locator, value);
  }

  selectNative(locator: Locator, value: string): Promise<void> {
    return this.automation.selectNative(locator, value);
  }
}
