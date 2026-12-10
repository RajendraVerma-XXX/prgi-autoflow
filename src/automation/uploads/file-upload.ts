import fs from "node:fs";
import path from "node:path";
import type { Locator, Page } from "@playwright/test";

export class FileUploadAutomation {
  async upload(locator: Locator, filePath: string): Promise<void> {
    const absolutePath = path.resolve(filePath);
    if (!fs.existsSync(absolutePath) || !fs.statSync(absolutePath).isFile()) {
      throw new Error(`Upload file does not exist or is not a file: ${absolutePath}`);
    }
    if (locator.page().isClosed()) throw new Error("Cannot upload because the browser page is closed");
    await locator.setInputFiles(absolutePath);
  }

  async uploadAndVerify(locator: Locator, filePath: string, expectedName?: string): Promise<void> {
    await this.upload(locator, filePath);
    const files = await locator.evaluate((element) => {
      const input = element as HTMLInputElement;
      return Array.from(input.files ?? []).map((file) => file.name);
    });
    const name = expectedName ?? path.basename(filePath);
    if (!files.includes(name)) throw new Error(`Uploaded file was not selected: ${name}`);
  }

  async uploadWithChooser(page: Page, trigger: Locator, filePath: string): Promise<void> {
    const absolutePath = path.resolve(filePath);
    if (!fs.existsSync(absolutePath) || !fs.statSync(absolutePath).isFile()) {
      throw new Error(`Upload file does not exist or is not a file: ${absolutePath}`);
    }
    const chooserPromise = page.waitForEvent("filechooser");
    await trigger.click();
    const chooser = await chooserPromise;
    await chooser.setFiles(absolutePath);
  }
}
