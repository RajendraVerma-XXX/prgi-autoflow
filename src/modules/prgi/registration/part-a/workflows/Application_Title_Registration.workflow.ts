import { credentialManager } from "../../../../../core/security/credential-manager";

import path from "node:path";
import fs from "node:fs";

import type {
  Page as PlaywrightPage,
  TestInfo as PlaywrightTestInfo,
} from "@playwright/test";

import { SELECTORS as ModuleSelectors } from "../selectors/index";

import {
  LOGIN_URL,
  REGISTRATION_LIST_URL,
  CREDENTIALS,
  fillScannedForm,
} from "../processes/Application-Title-Registration.process";

const CONFIG = Object.freeze({
  navigationTimeout: 30_000,
  elementTimeout: 15_000,
  authenticationTimeout: 30_000,
  captchaTimeout: 180_000,
  formTimeout: 20_000,
  maximumRegistrationForms: 100,
  screenshotDirectory: "artifacts/diagnostics",
});

type WorkflowFixtures = {
  page: PlaywrightPage;
};

type WorkflowContext = {
  page: PlaywrightPage;
  testInfo?: PlaywrightTestInfo;
};

class ApplicationTitleRegistrationWorkflow {
  private readonly page: PlaywrightPage;
  private readonly testInfo?: PlaywrightTestInfo;

  constructor(context: WorkflowContext) {
    this.page = context.page;
    this.testInfo = context.testInfo;
  }

  async execute(): Promise<void> {
    try {
      await this.initialize();

      await this.authenticate();

      await this.openRegistrationList();

      await this.processRegistrationForms();
    } catch (error) {
      await this.captureFailureDiagnostics(error);

      throw this.createWorkflowError(error);
    }
  }

  private async initialize(): Promise<void> {
    if (this.page.isClosed()) {
      throw new Error("Browser page is already closed.");
    }

    if (!LOGIN_URL || !REGISTRATION_LIST_URL) {
      throw new Error("Login or registration list URL is not configured.");
    }

    if (!CREDENTIALS.username) {
      throw new Error("Login identity is missing. Enroll the account in Windows Credential Manager.");
    }

    await this.page.goto(LOGIN_URL, {
      waitUntil: "domcontentloaded",
      timeout: CONFIG.navigationTimeout,
    });
  }

  private async authenticate(): Promise<void> {
    const usernameField = this.page
      .locator(ModuleSelectors.S0014)
      .first();

    const passwordField = this.page
      .locator(ModuleSelectors.S0015)
      .first();

    const submitButton = this.page
      .locator(ModuleSelectors.S0016)
      .first();

    const loginVisible = await usernameField
      .isVisible()
      .catch(() => false);

    if (!loginVisible) {
      return;
    }

    await usernameField.waitFor({
      state: "visible",
      timeout: CONFIG.elementTimeout,
    });

    const account = await credentialManager.get(CREDENTIALS.username, "ownerApplicant");
    await usernameField.fill(account.email);

    await passwordField.waitFor({
      state: "visible",
      timeout: CONFIG.elementTimeout,
    });

    await passwordField.fill(account.password);

    await this.handleCaptchaCheckpoint();

    await submitButton.waitFor({
      state: "visible",
      timeout: CONFIG.elementTimeout,
    });

    if (!(await submitButton.isEnabled())) {
      throw new Error("Login submit button is disabled.");
    }

    const authResponse = this.page
      .waitForResponse(
        response => {
          const request = response.request();

          return (
            /auth|login|token/i.test(response.url()) &&
            request.method() === "POST"
          );
        },
        { timeout: CONFIG.authenticationTimeout },
      )
      .catch(() => null);

    await submitButton.click();

    const response = await authResponse;

    if (response && response.status() >= 400) {
      throw new Error(
        `Authentication request failed with HTTP ${response.status()}.`,
      );
    }

    await this.waitForAuthentication();
  }

  private async handleCaptchaCheckpoint(): Promise<void> {
    const captchaInput = this.page
      .locator(ModuleSelectors.S0017)
      .first();

    const captchaExists = await captchaInput.count();

    if (captchaExists === 0) {
      return;
    }

    const visible = await captchaInput
      .isVisible()
      .catch(() => false);

    if (!visible) {
      return;
    }

    await captchaInput.waitFor({
      state: "visible",
      timeout: CONFIG.elementTimeout,
    });

    await this.page.waitForFunction(
      selector => {
        const element = document.querySelector(selector);

        if (!element) {
          return true;
        }

        const input = element as HTMLInputElement;

        return input.value.trim().length > 0;
      },
      ModuleSelectors.S0017,
      {
        timeout: CONFIG.captchaTimeout,
        polling: 500,
      },
    ).catch(() => {
      throw new Error(
        "Manual CAPTCHA checkpoint timed out. Complete the CAPTCHA in the browser before the workflow continues.",
      );
    });
  }

  private async waitForAuthentication(): Promise<void> {
    const usernameField = this.page
      .locator(ModuleSelectors.S0014)
      .first();

    const startedAt = Date.now();

    while (Date.now() - startedAt < CONFIG.authenticationTimeout) {
      const loginStillVisible = await usernameField
        .isVisible()
        .catch(() => false);

      const currentUrl = this.page.url();

      const loginRoute = /login|auth\/login/i.test(currentUrl);

      if (!loginStillVisible && !loginRoute) {
        return;
      }

      await this.page.waitForTimeout(300);
    }

    throw new Error(
      "Authentication could not be confirmed. Check credentials, CAPTCHA, and server response.",
    );
  }

  private async openRegistrationList(): Promise<void> {
    await this.page.goto(REGISTRATION_LIST_URL, {
      waitUntil: "domcontentloaded",
      timeout: CONFIG.navigationTimeout,
    });

    await this.page.waitForLoadState("domcontentloaded");

    const usernameField = this.page
      .locator(ModuleSelectors.S0014)
      .first();

    if (
      await usernameField.isVisible().catch(() => false) ||
      /login|auth\/login/i.test(this.page.url())
    ) {
      throw new Error(
        "Authentication wall detected while opening the registration list. Login is required.",
      );
    }

    await this.page
      .locator(ModuleSelectors.S0018)
      .first()
      .waitFor({
        state: "visible",
        timeout: CONFIG.elementTimeout,
      });
  }

  private async processRegistrationForms(): Promise<void> {
    const registerButtons = this.page.locator(ModuleSelectors.S0018);

    const initialCount = await registerButtons.count();

    if (initialCount === 0) {
      throw new Error(
        "No Application Title Registration entries are available.",
      );
    }

    const processingCount = Math.min(
      initialCount,
      CONFIG.maximumRegistrationForms,
    );

    let processedCount = 0;

    for (let index = 0; index < processingCount; index++) {
      const currentButton = this.page
        .locator(ModuleSelectors.S0018)
        .nth(index);

      const exists = await currentButton.count();

      if (exists === 0) {
        break;
      }

      const visible = await currentButton
        .isVisible()
        .catch(() => false);

      if (!visible) {
        continue;
      }

      if (!(await currentButton.isEnabled())) {
        continue;
      }

      await currentButton.scrollIntoViewIfNeeded();

      await currentButton.click({
        timeout: CONFIG.elementTimeout,
      });

      await this.waitForRegistrationForm();

      await fillScannedForm(this.page);

      processedCount++;

      if (this.page.isClosed()) {
        throw new Error(
          "Browser page closed while processing registration forms.",
        );
      }
    }

    if (processedCount === 0) {
      throw new Error(
        "No registration forms could be processed. Check the Register selector and application state.",
      );
    }
  }

  private async waitForRegistrationForm(): Promise<void> {
    await this.page.waitForLoadState("domcontentloaded").catch(() => null);

    await this.page.waitForFunction(
      () => {
        const visibleElements = Array.from(
          document.querySelectorAll(
            "input, textarea, select, mat-select, button",
          ),
        );

        return visibleElements.some(element => {
          const rect = element.getBoundingClientRect();
          const style = window.getComputedStyle(element);

          return (
            rect.width > 0 &&
            rect.height > 0 &&
            style.display !== "none" &&
            style.visibility !== "hidden"
          );
        });
      },
      undefined,
      {
        timeout: CONFIG.formTimeout,
        polling: 300,
      },
    );
  }

  private async captureFailureDiagnostics(
    error: unknown,
  ): Promise<void> {
    if (this.page.isClosed()) {
      return;
    }

    const message =
      error instanceof Error ? error.message : String(error);

    const screenshot = await this.page
      .screenshot({ fullPage: true })
      .catch(() => null);

    if (!screenshot) {
      return;
    }

    if (this.testInfo) {
      await this.testInfo
        .attach("application-title-registration-failure", {
          body: screenshot,
          contentType: "image/png",
        })
        .catch(() => undefined);

      await this.testInfo
        .attach("application-title-registration-error", {
          body: Buffer.from(message),
          contentType: "text/plain",
        })
        .catch(() => undefined);

      return;
    }

    const directory = path.resolve(CONFIG.screenshotDirectory);

    try {
      fs.mkdirSync(directory, { recursive: true });

      const filePath = path.join(
        directory,
        `title-registration-${Date.now()}-failure.png`,
      );

      fs.writeFileSync(filePath, screenshot);
    } catch {
      return;
    }
  }

  private createWorkflowError(error: unknown): Error {
    const reason =
      error instanceof Error ? error.message : String(error);

    return new Error(
      `[APPLICATION TITLE REGISTRATION] Workflow failed: ${reason}`,
      { cause: error },
    );
  }
}

export async function run_Application_Title_Registration_1(
  fixtures: WorkflowFixtures & Record<string, unknown>,
  testInfo?: PlaywrightTestInfo,
): Promise<void> {
  const workflow = new ApplicationTitleRegistrationWorkflow({
    page: fixtures.page,
    testInfo,
  });

  await workflow.execute();
}
