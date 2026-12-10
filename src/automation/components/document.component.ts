import type { Locator, Page } from "@playwright/test";
import { FileUploadAutomation } from "../uploads/file-upload";

export class PrgiDocumentComponent {
  private readonly automation = new FileUploadAutomation();

  constructor(readonly page: Page) {}

  upload(locator: Locator, filePath: string): Promise<void> {
    return this.automation.uploadAndVerify(locator, filePath);
  }

  uploadWithChooser(trigger: Locator, filePath: string): Promise<void> {
    return this.automation.uploadWithChooser(this.page, trigger, filePath);
  }
}
