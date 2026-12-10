import type {
  Browser,
  BrowserContext,
  BrowserContextOptions,
  BrowserType,
  LaunchOptions,
  Page,
} from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

export class BrowserSession {
  private closed = false;

  constructor(
    readonly browser: Browser,
    readonly context: BrowserContext,
    readonly page: Page,
  ) {}

  static async launch(
    browserType: BrowserType,
    launchOptions: LaunchOptions = {},
    contextOptions: BrowserContextOptions = {},
  ): Promise<BrowserSession> {
    const browser = await browserType.launch(launchOptions);
    try {
      const context = await browser.newContext(contextOptions);
      const page = await context.newPage();
      return new BrowserSession(browser, context, page);
    } catch (error) {
      await browser.close().catch(() => undefined);
      throw error;
    }
  }

  async navigate(url: string, timeout = 60_000): Promise<void> {
    if (this.closed) throw new Error("Browser session is already closed");
    if (!/^https?:\/\//i.test(url)) throw new Error(`Invalid navigation URL: ${url}`);
    await this.page.goto(url, { waitUntil: "domcontentloaded", timeout });
  }

  async newPage(): Promise<Page> {
    if (this.closed) throw new Error("Browser session is already closed");
    return this.context.newPage();
  }

  async saveStorageState(filePath: string): Promise<string> {
    if (this.closed) throw new Error("Browser session is already closed");
    const target = path.resolve(filePath);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    await this.context.storageState({ path: target });
    return target;
  }

  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    await this.context.close().catch(() => undefined);
    await this.browser.close().catch(() => undefined);
  }
}
