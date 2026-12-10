import fs from "node:fs";
import path from "node:path";

import type {
  Page as PlaywrightPage,
  TestInfo as PlaywrightTestInfo,
} from "@playwright/test";

import { SELECTORS as ModuleSelectors } from "../selectors/index";
import { logger } from "../../../../../infrastructure/logging/logger";

import {
  completePublisherProfile,
  LOGIN_URL,
  REGISTRATION_LIST_URL,
  OWNER_PROFILE_URL,
  PUBLISHER_LOGIN_ID,
  CREDENTIALS,
  setPublisherCredentials,
  isOwnerProfileUrl,
  isLoginUrl,
  waitForPostLoginRouting,
  closeRealDialogs,
  fillScannedForm,
} from "../processes/Registration-PartB.process";
import { credentialVault, type PublisherCredentials } from "../../../../../core/security/credential-vault";
import { validatePartAHandoff } from "../../part-a/handoff";
import { hasPublisherProfileCompleted, markPublisherProfileCompleted } from "../../../../../workflows/publisher-profile-state";

const CONFIG = Object.freeze({
  navigationTimeout: 60_000,
  elementTimeout: 15_000,
  authenticationTimeout: 30_000,
  captchaTimeout: 180_000,
  dialogTimeout: 7_000,
  submissionTimeout: 20_000,
  screenshotDirectory: "artifacts/registration-part-b",
  maximumRegistrationItems: 100,
});

const SELECTORS = Object.freeze({
  username: [
    'input[formcontrolname="username"]',
    'input[formcontrolname="email"]',
    'input[type="email"]',
  ].join(","),

  password: [
    'input[formcontrolname="password"]',
    'input[name="password"]',
    'input[type="password"]',
  ].join(","),

  loginButton: [
    'button[type="submit"]',
    'button:has-text("Login")',
    'button:has-text("Sign In")',
  ].join(","),

  captcha: [
    'input[formcontrolname="captcha"]',
    'input[placeholder*="Captcha" i]',
    "#mat-input-2",
  ].join(","),

  register: [
    'mat-icon[ptooltip="Register"]',
    'mat-icon:has-text("edit_note")',
  ].join(","),
});

const SUBMISSION_SUCCESS_PATTERN =
  /submitted successfully|registration submitted|application submitted|successfully submitted|submission successful|registration number|acknowledgement number/i;

const SUBMISSION_FAILURE_PATTERN =
  /submission failed|unable to submit|error while submitting|failed to save|server error|something went wrong/i;

type WorkflowFixtures = {
  page: PlaywrightPage;
  [key: string]: unknown;
};

type WorkflowContext = {
  page: PlaywrightPage;
  testInfo?: PlaywrightTestInfo;
};

class RegistrationPartBWorkflow {
  private readonly page: PlaywrightPage;
  private readonly testInfo?: PlaywrightTestInfo;

  private currentStep = "initialization";
  private processedRegistration = false;
  private publisherIdentity: { email: string; mobile: string } | null = null;

  constructor(context: WorkflowContext) {
    this.page = context.page;
    this.testInfo = context.testInfo;
  }

  async execute(): Promise<void> {
    const startedAt = Date.now();
    this.page.on("dialog", async (dialog) => {
      logger.warn("Publisher portal browser dialog detected", { type: dialog.type(), message: dialog.message().slice(0, 160) });
      await dialog.accept().catch(() => dialog.dismiss().catch(() => undefined));
    });

    try {
      logger.info("Registration Part B workflow started");

      await this.validateDependencies();

      await this.authenticatePublisher();

      await this.completeOwnerProfileIfRequired();

      await this.openRegistrationList();

      await this.openRegistrationForm();

      await this.populateRegistrationForm();

      await this.submitRegistration();

      logger.info("Registration Part B workflow completed", {
        durationMs: Date.now() - startedAt,
        registrationProcessed: this.processedRegistration,
      });
    } catch (error) {
      await this.handleWorkflowFailure(error);

      throw this.createWorkflowError(error);
    }
  }

  private async validateDependencies(): Promise<void> {
    this.currentStep = "dependency-validation";

    if (this.page.isClosed()) {
      throw new Error("Browser page is already closed.");
    }

    if (!LOGIN_URL || !REGISTRATION_LIST_URL) {
      throw new Error("Login URL or registration list URL is missing.");
    }

    const handoffResult = validatePartAHandoff();

    if (!handoffResult.valid || !handoffResult.handoff) {
      throw new Error(`Part-B requires a valid Part-A publisher handoff: ${handoffResult.message}`);
    }

    const handoff = handoffResult.handoff;
    this.publisherIdentity = { email: handoff.email, mobile: handoff.mobile };

    let publisher: PublisherCredentials;
    try {
      publisher = await credentialVault.get(handoff.email, "invitedPublisher");
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(
        `Part-A successfully records the invited publisher identity (${handoff.email}), but it does not create or store that publisher's password. Part-B cannot log in until the invited publisher account has been activated and its actual password has been saved in Windows Credential Manager for this exact email. Vault lookup: ${reason}`,
        { cause: error },
      );
    }

    if (publisher.email.trim().toLowerCase() !== handoff.email || !publisher.password?.trim()) {
      throw new Error("Publisher credentials do not match the exact Part-A invited publisher identity. Save the actual invited publisher account credentials; do not reuse the applicant password.");
    }

    const credentialMobile = publisher.mobile.replace(/\D/g, "");
    const normalizedCredentialMobile = credentialMobile.length === 12 && credentialMobile.startsWith("91")
      ? credentialMobile.slice(2)
      : credentialMobile;

    if (!normalizedCredentialMobile || normalizedCredentialMobile !== handoff.mobile) {
      throw new Error("Publisher credential mobile is missing or does not match the Part-A handoff. Re-save the activated publisher credentials using npm run publisher:credentials.");
    }

    setPublisherCredentials(handoff.email, publisher.password);

    if (!CREDENTIALS.username?.trim() || !CREDENTIALS.password?.trim()) {
      throw new Error("Publisher login credentials failed validation.");
    }

    if (!PUBLISHER_LOGIN_ID?.trim()) {
      throw new Error("Publisher login ID is empty.");
    }

    logger.info("Invited publisher credentials validated", {
      emailValidated: true,
      mobileValidated: true,
      passwordAvailable: true
    });
  }

  private async authenticatePublisher(): Promise<void> {
    this.currentStep = "publisher-authentication";

    logger.info("Publisher authentication started");

    await this.page.goto(LOGIN_URL, {
      waitUntil: "domcontentloaded",
      timeout: CONFIG.navigationTimeout,
    });

    await this.page
      .waitForLoadState("load", {
        timeout: 15000,
      })
      .catch(() => undefined);

    await closeRealDialogs(this.page, "before publisher login");

    const usernameSelectors = [
      'input[formcontrolname="username"]',
      'input[formcontrolname="email"]',
      'input[formcontrolname="userName"]',
      'input[formcontrolname="userId"]',
      'input[name="username"]',
      'input[name="email"]',
      'input[autocomplete="username"]',
      'input[type="email"]',
    ];

    const passwordSelectors = [
      'input[formcontrolname="password"]',
      'input[name="password"]',
      'input[autocomplete="current-password"]',
      'input[type="password"]',
    ];

    const submitSelectors = [
      'button[type="submit"]',
      'input[type="submit"]',
      'button:has-text("Login")',
      'button:has-text("Log In")',
      'button:has-text("Sign In")',
    ];

    let usernameField = this.page.locator("input").first();
    let passwordField = this.page.locator("input[type='password']").first();
    let submitButton = this.page.locator("button[type='submit']").first();

    let usernameFound = false;
    let passwordFound = false;
    let submitFound = false;

    const deadline = Date.now() + CONFIG.elementTimeout;

    while (Date.now() < deadline) {
      for (const selector of usernameSelectors) {
        const candidate = this.page.locator(selector).first();

        if (await candidate.isVisible().catch(() => false)) {
          usernameField = candidate;
          usernameFound = true;
          break;
        }
      }

      if (!usernameFound) {
        const candidates = await this.page
          .locator("input")
          .evaluateAll((inputs) =>
            inputs.map((element, index) => {
              const input = element as HTMLInputElement;
              const style = window.getComputedStyle(input);
              const rect = input.getBoundingClientRect();

              return {
                index,
                type: input.type.toLowerCase(),
                name: input.name.toLowerCase(),
                id: input.id.toLowerCase(),
                placeholder: input.placeholder.toLowerCase(),
                formControlName: (
                  input.getAttribute("formcontrolname") || ""
                ).toLowerCase(),
                visible:
                  style.display !== "none" &&
                  style.visibility !== "hidden" &&
                  rect.width > 0 &&
                  rect.height > 0,
              };
            }),
          );

        const candidate = candidates.find(
          (input) =>
            input.visible &&
            ![
              "password",
              "hidden",
              "checkbox",
              "radio",
              "submit",
              "button",
            ].includes(input.type) &&
            !/captcha|otp|verification|search/.test(
              `${input.name} ${input.id} ${input.placeholder} ${input.formControlName}`,
            ),
        );

        if (candidate) {
          usernameField = this.page.locator("input").nth(candidate.index);
          usernameFound = true;
        }
      }

      for (const selector of passwordSelectors) {
        const candidate = this.page.locator(selector).first();

        if (await candidate.isVisible().catch(() => false)) {
          passwordField = candidate;
          passwordFound = true;
          break;
        }
      }

      for (const selector of submitSelectors) {
        const candidate = this.page.locator(selector).first();

        if (await candidate.isVisible().catch(() => false)) {
          submitButton = candidate;
          submitFound = true;
          break;
        }
      }

      if (usernameFound && passwordFound && submitFound) {
        break;
      }

      await this.page.waitForTimeout(500);
    }

    if (!usernameFound || !passwordFound || !submitFound) {
      const diagnostics = await this.page
        .locator("input")
        .evaluateAll((inputs) =>
          inputs.map((input) => {
            const element = input as HTMLInputElement;
            const style = window.getComputedStyle(element);
            const rect = element.getBoundingClientRect();

            return {
              type: element.type,
              name: element.name,
              id: element.id,
              placeholder: element.placeholder,
              formControlName: element.getAttribute("formcontrolname"),
              visible:
                style.display !== "none" &&
                style.visibility !== "hidden" &&
                rect.width > 0 &&
                rect.height > 0,
            };
          }),
        )
        .catch(() => []);

      logger.error("Publisher login form initialization failed", {
        url: this.page.url(),
        usernameFound,
        passwordFound,
        submitFound,
        inputCount: diagnostics.length,
      });

      if (this.testInfo) {
        await this.testInfo
          .attach("part-b-login-diagnostics.json", {
            body: JSON.stringify(
              {
                url: this.page.url(),
                title: await this.page.title().catch(() => ""),
                bodyText: await this.page
                  .locator("body")
                  .innerText()
                  .catch(() => ""),
                inputs: diagnostics,
              },
              null,
              2,
            ),
            contentType: "application/json",
          })
          .catch(() => undefined);

        const screenshot = await this.page
          .screenshot({
            fullPage: true,
          })
          .catch(() => null);

        if (screenshot) {
          await this.testInfo
            .attach("part-b-login-failure.png", {
              body: screenshot,
              contentType: "image/png",
            })
            .catch(() => undefined);
        }
      }

      throw new Error(
        `Publisher login form initialization failed. Username: ${usernameFound}, Password: ${passwordFound}, Submit: ${submitFound}. URL: ${this.page.url()}`,
      );
    }

    await usernameField.fill(CREDENTIALS.username, {
      timeout: CONFIG.elementTimeout,
    });

    await passwordField.fill(CREDENTIALS.password, {
      timeout: CONFIG.elementTimeout,
    });

    await this.handleCaptchaCheckpoint();

    if (!(await submitButton.isEnabled().catch(() => false))) {
      throw new Error("Publisher login button is disabled.");
    }

    await this.clickSafely(submitButton, "publisher login");

    const postLoginUrl = await waitForPostLoginRouting(
      this.page,
      CONFIG.authenticationTimeout,
    );

    if (isLoginUrl(postLoginUrl)) {
      throw new Error(
        "Publisher authentication failed. Application remained on the login page.",
      );
    }

    logger.info("Publisher authentication completed");
  }

  private async handleCaptchaCheckpoint(): Promise<void> {
    this.currentStep = "captcha-verification";

    const captchaInput = this.page.locator(SELECTORS.captcha).first();

    if ((await captchaInput.count()) === 0) {
      return;
    }

    if (!(await captchaInput.isVisible().catch(() => false))) {
      return;
    }

    logger.warn(
      "Manual CAPTCHA verification required. Waiting for user input.",
    );

    await this.page
      .waitForFunction(
        (selector) => {
          const element = document.querySelector(selector);

          if (!element) {
            return true;
          }

          const input = element as HTMLInputElement;

          return input.value.trim().length > 0;
        },
        SELECTORS.captcha,
        {
          timeout: CONFIG.captchaTimeout,
          polling: 500,
        },
      )
      .catch(() => {
        throw new Error(
          "CAPTCHA verification timed out. Complete the CAPTCHA in the browser before continuing.",
        );
      });

    logger.info("CAPTCHA input detected");
  }

  private async completeOwnerProfileIfRequired(): Promise<void> {
    this.currentStep = "publisher-profile";

    if (!this.publisherIdentity) {
      throw new Error("Invited publisher identity is unavailable for profile validation.");
    }

    const email = this.publisherIdentity.email;

    if (hasPublisherProfileCompleted(email)) {
      logger.info("Invited publisher profile already completed for this account", {
        publisherEmail: email,
      });
      return;
    }

    logger.info("First-login publisher profile completion started", {
      publisherEmail: email,
    });

    await this.page.goto(OWNER_PROFILE_URL, {
      waitUntil: "domcontentloaded",
      timeout: CONFIG.navigationTimeout,
    });

    await this.page.waitForLoadState("load", {
      timeout: 15000,
    }).catch(() => undefined);
    await closeRealDialogs(this.page, "publisher owner profile");

    if (isLoginUrl(this.page.url())) {
      throw new Error("Publisher session expired before owner profile could be opened.");
    }

    if (!isOwnerProfileUrl(this.page.url())) {
      throw new Error(`Publisher owner profile page did not open. Current URL: ${this.page.url()}`);
    }

    await completePublisherProfile(this.page, async () => this.reauthenticatePublisherForProfileUpdate());
    await this.page.waitForLoadState("domcontentloaded", {
      timeout: CONFIG.navigationTimeout,
    }).catch(() => undefined);

    if (isLoginUrl(this.page.url())) {
      throw new Error("Publisher session expired during owner profile completion.");
    }

    markPublisherProfileCompleted(email);
    logger.info("Invited publisher profile completion recorded", {
      publisherEmail: email,
    });
  }

  private async reauthenticatePublisherForProfileUpdate(): Promise<void> {
    logger.info("Publisher second login started for affidavit profile update");
    await this.page.goto(LOGIN_URL, { waitUntil: "domcontentloaded", timeout: CONFIG.navigationTimeout }).catch(() => undefined);
    await closeRealDialogs(this.page, "publisher second login");
    const username = this.page.locator(SELECTORS.username).first();
    const password = this.page.locator(SELECTORS.password).first();
    const loginVisible = await username.isVisible().catch(() => false) && await password.isVisible().catch(() => false);
    if (loginVisible) {
      await username.fill(CREDENTIALS.username, { timeout: CONFIG.elementTimeout });
      await password.fill(CREDENTIALS.password, { timeout: CONFIG.elementTimeout });
      await this.handleCaptchaCheckpoint();
      const submit = this.page.locator(SELECTORS.loginButton).first();
      await submit.waitFor({ state: "visible", timeout: CONFIG.elementTimeout });
      await submit.click({ timeout: CONFIG.elementTimeout });
      await waitForPostLoginRouting(this.page, CONFIG.authenticationTimeout);
    }
    if (isLoginUrl(this.page.url())) {
      throw new Error(`Publisher second login did not complete. Current URL: ${this.page.url()}`);
    }
    await this.page.goto(OWNER_PROFILE_URL, { waitUntil: "domcontentloaded", timeout: CONFIG.navigationTimeout });
    await closeRealDialogs(this.page, "publisher profile after second login");
    if (!isOwnerProfileUrl(this.page.url())) {
      throw new Error(`Publisher Profile did not open after second login. Current URL: ${this.page.url()}`);
    }
    logger.info("Publisher second login completed");
  }

  private async openRegistrationList(): Promise<void> {
    this.currentStep = "registration-list";

    await this.page.goto(REGISTRATION_LIST_URL, {
      waitUntil: "domcontentloaded",
      timeout: CONFIG.navigationTimeout,
    });

    await closeRealDialogs(this.page, "registration list");

    if (isLoginUrl(this.page.url())) {
      throw new Error(
        `Publisher session was lost while opening the registration list. Publisher ID: ${PUBLISHER_LOGIN_ID}`,
      );
    }

    const registerButtons = this.page.locator(SELECTORS.register);

    await registerButtons.first().waitFor({
      state: "visible",
      timeout: CONFIG.elementTimeout,
    });

    const count = await registerButtons.count();

    if (count === 0) {
      throw new Error(
        `No registration entries were found. Current URL: ${this.page.url()}`,
      );
    }

    logger.info("Registration list loaded", {
      registrationButtonCount: count,
    });
  }

  private async openRegistrationForm(): Promise<void> {
    this.currentStep = "registration-form-opening";

    const registerButtons = this.page.locator(SELECTORS.register);

    const initialCount = await registerButtons.count();

    const processingLimit = Math.min(
      initialCount,
      CONFIG.maximumRegistrationItems,
    );

    let opened = false;

    for (let index = 0; index < processingLimit; index++) {
      const button = this.page.locator(SELECTORS.register).nth(index);

      if (!(await button.isVisible().catch(() => false))) {
        continue;
      }

      if (!(await button.isEnabled().catch(() => false))) {
        continue;
      }

      await button.scrollIntoViewIfNeeded();

      await this.clickSafely(button, `registration entry ${index + 1}`);

      await this.page
        .waitForLoadState("domcontentloaded")
        .catch(() => undefined);

      opened = true;
      break;
    }

    if (!opened) {
      throw new Error(
        "Unable to open a registration entry from the registration list.",
      );
    }

    logger.info("Registration form opened");
  }

  private async populateRegistrationForm(): Promise<void> {
    this.currentStep = "registration-form-population";

    if (!this.publisherIdentity) {
      throw new Error("Part-A publisher identity was not initialized before Part-B form population.");
    }

    await fillScannedForm(this.page, this.publisherIdentity);

    if (this.page.isClosed()) {
      throw new Error(
        "Browser page closed during registration form population.",
      );
    }

    this.processedRegistration = true;

    logger.info("Registration form population completed");
  }

  private async submitRegistration(): Promise<void> {
    this.currentStep = "registration-submission";

    logger.info("Registration submission started");

    await closeRealDialogs(this.page, "before registration submission");

    const initialSubmitButton = this.page
      .locator(ModuleSelectors.S0013)
      .filter({
        has: this.page.locator(ModuleSelectors.S0014, {
          hasText: /^Submit$/i,
        }),
      })
      .last();

    const fallbackSubmitButton = this.page
      .locator(ModuleSelectors.S0015)
      .last();

    let submitButton = initialSubmitButton;

    if (!(await submitButton.isVisible().catch(() => false))) {
      submitButton = fallbackSubmitButton;
    }

    if (!(await submitButton.isVisible().catch(() => false))) {
      throw new Error(
        "Registration Submit button was not found after form population.",
      );
    }

    await this.clickSafely(submitButton, "registration submit");

    const confirmSubmitButton = this.page
      .locator(ModuleSelectors.S0016)
      .filter({
        has: this.page.locator(ModuleSelectors.S0014, {
          hasText: /Confirm and Submit/i,
        }),
      })
      .last();

    const confirmationVisible = await confirmSubmitButton
      .waitFor({
        state: "visible",
        timeout: CONFIG.dialogTimeout,
      })
      .then(() => true)
      .catch(() => false);

    if (confirmationVisible) {
      await this.clickSafely(confirmSubmitButton, "registration confirmation");

      logger.info("Registration confirmation action completed");
    } else {
      logger.warn(
        "Confirmation dialog was not displayed after initial submission",
      );
    }

    await this.verifySubmissionOutcome();
  }

  private async verifySubmissionOutcome(): Promise<void> {
    this.currentStep = "submission-verification";

    const outcome = await this.page
      .waitForFunction(
        ({ successPattern, failurePattern }) => {
          const text = document.body?.innerText ?? "";

          if (new RegExp(failurePattern, "i").test(text)) {
            return "failure";
          }

          if (new RegExp(successPattern, "i").test(text)) {
            return "success";
          }

          return false;
        },
        {
          successPattern: SUBMISSION_SUCCESS_PATTERN.source,
          failurePattern: SUBMISSION_FAILURE_PATTERN.source,
        },
        {
          timeout: CONFIG.submissionTimeout,
          polling: 500,
        },
      )
      .then((handle) => handle.jsonValue() as Promise<string | false>)
      .catch(() => false);

    if (outcome === "failure") {
      throw new Error(
        "Application displayed a registration submission failure message.",
      );
    }

    if (outcome !== "success") {
      throw new Error(
        "Registration submission could not be verified. No recognized success confirmation was detected.",
      );
    }

    logger.info("Registration submission successfully verified");
  }

  private async clickSafely(
    locator: ReturnType<PlaywrightPage["locator"]>,
    actionName: string,
  ): Promise<void> {
    await locator.waitFor({
      state: "visible",
      timeout: CONFIG.elementTimeout,
    });

    if (!(await locator.isEnabled())) {
      throw new Error(`${actionName} control is disabled.`);
    }

    await locator.scrollIntoViewIfNeeded();

    try {
      await locator.click({
        timeout: CONFIG.elementTimeout,
      });
    } catch (clickError) {
      const visible = await locator.isVisible().catch(() => false);

      if (!visible) {
        throw clickError;
      }

      logger.warn("Standard click failed; attempting DOM click", {
        action: actionName,
      });

      await locator.evaluate((element) => {
        (element as HTMLElement).click();
      });
    }
  }

  private async handleWorkflowFailure(error: unknown): Promise<void> {
    const errorName = error instanceof Error ? error.name : "UnknownError";

    logger.error("Registration Part B workflow failed", {
      step: this.currentStep,
      errorName,
      currentUrl: this.page.isClosed() ? "Page closed" : this.page.url(),
    });

    await this.captureFailureDiagnostics(error);
  }

  private async captureFailureDiagnostics(error: unknown): Promise<void> {
    if (this.page.isClosed()) {
      return;
    }

    const message = error instanceof Error ? error.message : String(error);

    const screenshot = await this.page
      .screenshot({ fullPage: true })
      .catch(() => null);

    if (this.testInfo) {
      if (screenshot) {
        await this.testInfo
          .attach("registration-part-b-failure", {
            body: screenshot,
            contentType: "image/png",
          })
          .catch(() => undefined);
      }

      await this.testInfo
        .attach("registration-part-b-error", {
          body: Buffer.from(
            [
              `Step: ${this.currentStep}`,
              `URL: ${this.page.url()}`,
              `Error: ${message}`,
            ].join("\n"),
          ),
          contentType: "text/plain",
        })
        .catch(() => undefined);

      return;
    }

    if (!screenshot) {
      return;
    }

    try {
      const directory = path.resolve(CONFIG.screenshotDirectory);

      fs.mkdirSync(directory, { recursive: true });

      const filePath = path.join(directory, `part-b-${Date.now()}-failure.png`);

      fs.writeFileSync(filePath, screenshot);
    } catch {
      logger.warn("Unable to save Registration Part B failure screenshot");
    }
  }

  private createWorkflowError(error: unknown): Error {
    const reason = error instanceof Error ? error.message : String(error);

    return new Error(
      `[REGISTRATION PART-B] Failed during '${this.currentStep}': ${reason}`,
      { cause: error },
    );
  }
}

export async function run_Registration_PartB_1(
  fixtures: WorkflowFixtures,
  testInfo?: PlaywrightTestInfo,
): Promise<void> {
  const workflow = new RegistrationPartBWorkflow({
    page: fixtures.page,
    testInfo,
  });

  await workflow.execute();
}
