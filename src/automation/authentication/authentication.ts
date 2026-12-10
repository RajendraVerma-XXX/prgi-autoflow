import type { BrowserContext, Locator, Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

export class Authentication {
  constructor(private readonly page: Page) {}

  async fillCredentials(
    username: Locator,
    password: Locator,
    usernameValue: string,
    passwordValue: string,
  ): Promise<void> {
    if (!usernameValue.trim() || !passwordValue.trim()) {
      throw new Error("Username and password are required");
    }
    await username.waitFor({ state: "visible" });
    await password.waitFor({ state: "visible" });
    await username.fill(usernameValue);
    await password.fill(passwordValue);
  }

  async submit(button: Locator): Promise<void> {
    await button.waitFor({ state: "visible" });
    await button.click();
  }

  async login(
    username: Locator,
    password: Locator,
    submitButton: Locator,
    usernameValue: string,
    passwordValue: string,
    authenticatedUrl: RegExp,
    timeout = 60_000,
  ): Promise<void> {
    await this.fillCredentials(username, password, usernameValue, passwordValue);
    await this.submit(submitButton);
    await this.waitForAuthenticated(authenticatedUrl, timeout);
  }

  async waitForAuthenticated(urlPattern: RegExp, timeout = 60_000): Promise<void> {
    await this.page.waitForURL(urlPattern, { timeout });
  }

  async assertAuthenticated(authenticatedLocator: Locator): Promise<void> {
    await authenticatedLocator.waitFor({ state: "visible" });
  }

  async restoreStorageState(
    browserContext: BrowserContext,
    storageStatePath: string,
  ): Promise<void> {
    const absolutePath = path.resolve(storageStatePath);
    if (!fs.existsSync(absolutePath)) {
      throw new Error(`Authentication storage state does not exist: ${absolutePath}`);
    }
    const state = JSON.parse(fs.readFileSync(absolutePath, "utf8")) as {
      cookies?: Parameters<BrowserContext["addCookies"]>[0];
      origins?: Array<{
        origin: string;
        localStorage?: Array<{ name: string; value: string }>;
      }>;
    };
    if (!Array.isArray(state.cookies) || !Array.isArray(state.origins)) {
      throw new Error(`Invalid Playwright storage state file: ${absolutePath}`);
    }
    await browserContext.addCookies(state.cookies);
    await browserContext.addInitScript((origins) => {
      const originState = origins.find((item) => item.origin === window.location.origin);
      if (!originState) return;
      for (const entry of originState.localStorage ?? []) {
        window.localStorage.setItem(entry.name, entry.value);
      }
    }, state.origins);
  }
}
