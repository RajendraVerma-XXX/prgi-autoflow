import { credentialManager } from "../../../../core/security/credential-manager";
import { expect } from "@playwright/test";
import { SELECTORS as ModuleSelectors } from "../selectors/index";
import { normalize } from "../../../../automation/components/prgi-primitives";
import type { Page, Locator, TestInfo } from "@playwright/test";


import fs from "node:fs";
import path from "node:path";
import { TEST_DATA } from "../../../../../test-data";
import { OwnershipTransferPage } from "../pages";
import { completeEsignFlow } from "../../../../automation/esign/prgi-esign-flow";

export const CONFIG = {
  baseUrl: (
    process.env.PRGI_URL ||
    process.env.BASE_URL ||
    "http://35.244.3.22/rni-uat"
  )
    .trim()
    .replace(/\/+$/, ""),
  username: (
    process.env.PRGI_USERNAME ||
    process.env.OWNER_LOGIN_ID ||
    ""
  ).trim(),
  password: "",
  captchaTimeoutMs:
    Number.isFinite(Number(process.env.PRGI_CAPTCHA_TIMEOUT_MS)) &&
    Number(process.env.PRGI_CAPTCHA_TIMEOUT_MS) > 0
      ? Number(process.env.PRGI_CAPTCHA_TIMEOUT_MS)
      : 120000,
  captchaMinLength:
    Number.isFinite(Number(process.env.PRGI_CAPTCHA_MIN_LENGTH)) &&
    Number(process.env.PRGI_CAPTCHA_MIN_LENGTH) > 0
      ? Number(process.env.PRGI_CAPTCHA_MIN_LENGTH)
      : 6,
};

export const BASE_URL = CONFIG.baseUrl.replace(/\/+$/, "");
export const LOGIN_URL = `${BASE_URL}/#/auth/login`;
export const TIMEOUT = 30000;

if (!/^https?:\/\//i.test(BASE_URL)) {
  throw new Error("PRGI_URL or BASE_URL must be a valid HTTP(S) base URL.");
}

if (!Number.isFinite(CONFIG.captchaTimeoutMs) || CONFIG.captchaTimeoutMs <= 0) {
  throw new Error("PRGI_CAPTCHA_TIMEOUT_MS must be a positive number.");
}
export const ARTIFACT_DIR = path.resolve(
  process.cwd(),
  "artifacts",
  "Ownership-transfer-requests",
);
export const RUN_ID = `${new Date().toISOString().replace(/[-:.TZ]/g, "")}-${process.pid}`;
export const AUDIT_FILE = path.join(
  ARTIFACT_DIR,
  `Ownership-transfer-requests-${RUN_ID}.jsonl`,
);

export const OWNERSHIP_FLOW = (process.env.OWNERSHIP_FLOW || "REQUEST")
  .trim()
  .toUpperCase();

if (!["REQUEST", "LEGAL_HEIR", "BOTH"].includes(OWNERSHIP_FLOW)) {
  throw new Error(
    `Invalid OWNERSHIP_FLOW="${OWNERSHIP_FLOW}". Use REQUEST, LEGAL_HEIR, or BOTH.`,
  );
}

export const DIALOG_SELECTOR = [
  ".p-dialog:visible",
  '[role="dialog"]:visible',
  ".mat-mdc-dialog-container:visible",
  ".mat-dialog-container:visible",
  ".cdk-overlay-pane:has(.mat-mdc-dialog-container):visible",
  ".cdk-overlay-pane:has(mat-dialog-container):visible",
  '.cdk-overlay-pane:has([role="dialog"]):visible',
  ".modal-dialog:visible",
  ".modal.show:visible",
  ".modal:visible",
  ".ui-dialog:visible",
  ".ant-modal:visible",
  ".swal2-popup:visible",
  ".swal2-container:visible .swal2-popup:visible",
].join(", ");

export function audit(event: Record<string, unknown>): void {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });

  const redact = (value: unknown, key = ""): unknown => {
    if (
      /password|captcha|otp|aadhaar|aadhar|pan|mobile|phone|email|token|secret|authorization/i.test(
        key,
      )
    ) {
      return "[REDACTED]";
    }

    if (typeof value === "string") {
      return value
        .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[EMAIL REDACTED]")
        .replace(/\b\d{12}\b/g, "[12-DIGIT ID REDACTED]")
        .replace(/\b[6-9]\d{9}\b/g, "[PHONE REDACTED]")
        .replace(/([?&#][^=&#\s]+)=([^&#\s]*)/g, "$1=[REDACTED]");
    }

    if (Array.isArray(value)) {
      return value.map((item) => redact(item));
    }

    if (value && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map(
          ([keyName, item]) => [keyName, redact(item, keyName)],
        ),
      );
    }

    return value;
  };

  fs.appendFileSync(
    AUDIT_FILE,
    `${JSON.stringify({
      ...(redact(event) as Record<string, unknown>),
      timestamp: new Date().toISOString(),
      runId: RUN_ID,
    })}\n`,
    "utf8",
  );
}

export async function step<T>(
  page: Page,
  name: string,
  action: () => Promise<T>,
): Promise<T> {
  const started = Date.now();

  audit({ step: name, status: "START", url: page.url() });
  console.log(`[ ownership transfer ] START ${name}`);

  try {
    const result = await action();

    audit({
      step: name,
      status: "PASS",
      durationMs: Date.now() - started,
      url: page.url(),
    });

    console.log(`[Ownership] PASS ${name} (${Date.now() - started}ms)`);
    return result;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);

    audit({
      step: name,
      status: "FAIL",
      durationMs: Date.now() - started,
      url: page.isClosed() ? "[CLOSED]" : page.url(),
      message,
    });

    throw error;
  }
}

export async function captureFailure(page: Page, info: TestInfo): Promise<void> {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });

  if (page.isClosed()) return;

  const screenshot = info.outputPath(`Ownership-${Date.now()}.png`);

  await page
    .screenshot({
      path: screenshot,
      fullPage: true,
    })
    .catch(() => undefined);

  if (fs.existsSync(screenshot)) {
    await info
      .attach("ownership-failure-screenshot", {
        path: screenshot,
        contentType: "image/png",
      })
      .catch(() => undefined);
  }

  const body = (
    await page
      .locator(ModuleSelectors.S0004)
      .innerText()
      .catch(() => "")
  )
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[EMAIL REDACTED]")
    .replace(/\b\d{12}\b/g, "[12-DIGIT ID REDACTED]")
    .replace(/\b[6-9]\d{9}\b/g, "[PHONE REDACTED]")
    .slice(0, 15000);

  const domEvidence = await page
    .locator(ModuleSelectors.S0004)
    .evaluate((bodyNode) => {
      const visible = (element: Element) => {
        const node = element as HTMLElement;
        const style = window.getComputedStyle(node);
        const rect = node.getBoundingClientRect();

        return (
          style.display !== "none" &&
          style.visibility !== "hidden" &&
          Number(style.opacity) !== 0 &&
          rect.width > 0 &&
          rect.height > 0
        );
      };

      const all = Array.from(
        bodyNode.querySelectorAll(
          "a,button,[role],[tabindex],[routerlink],[ng-reflect-router-link],mat-card,[class*='tile'],[class*='card'],[class*='menu'],[class*='nav']",
        ),
      );

      return all
        .filter(visible)
        .map((element) => {
          const node = element as HTMLElement;

          return {
            tag: node.tagName.toLowerCase(),
            text: (node.innerText || node.textContent || "")
              .replace(/\s+/g, " ")
              .trim()
              .slice(0, 180),
            role: node.getAttribute("role"),
            ariaLabel: node.getAttribute("aria-label"),
            title: node.getAttribute("title"),
            href: node.getAttribute("href"),
            routerLink:
              node.getAttribute("routerlink") ||
              node.getAttribute("ng-reflect-router-link"),
            tabIndex: node.getAttribute("tabindex"),
            className: String(node.className || "").slice(0, 160),
          };
        })
        .slice(0, 100);
    })
    .catch(() => []);

  const diagnostic = info.outputPath(`ownership-diagnostics-${Date.now()}.txt`);

  fs.writeFileSync(
    diagnostic,
    `URL: ${page.url()}\nTimestamp: ${new Date().toISOString()}\nVisible text:\n${body}\nVisible navigation/control census:\n${JSON.stringify(domEvidence, null, 2)}`,
    "utf8",
  );

  await info
    .attach("ownership-diagnostics", {
      path: diagnostic,
      contentType: "text/plain",
    })
    .catch(() => undefined);
}

export async function waitForUi(page: Page): Promise<void> {
  await expect(page.locator(ModuleSelectors.S0004)).toBeVisible({ timeout: TIMEOUT });

  const loaders = page.locator(
    ModuleSelectors.S0005,
  );

  try {
    await expect(loaders).toHaveCount(0, {
      timeout: 60000,
    });
  } catch (error) {
    const visibleText = normalize(
      await page.locator(ModuleSelectors.S0004).innerText().catch(() => ""),
    ).slice(0, 1800);
    const loaderEvidence = await loaders
      .evaluateAll((nodes) =>
        nodes.slice(0, 20).map((node) => ({
          tag: node.tagName.toLowerCase(),
          className: String((node as HTMLElement).className || "").slice(0, 160),
          ariaBusy: node.getAttribute("aria-busy"),
          text: (node.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 160),
        })),
      )
      .catch(() => []);

    throw new Error(
      `Application UI did not become idle within 60000ms. URL=${page.url()}. Visible loaders=${JSON.stringify(loaderEvidence)}. Page text=${visibleText}. Original error=${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

export async function closeRealDialogs(page: Page): Promise<void> {
  const safePattern =
    /^\s*(?:close|dismiss|ok|got it|understood|no thanks|not now|×|x)\s*$/i;

  for (let round = 0; round < 10; round++) {
    const dialogs = page.locator(DIALOG_SELECTOR);

    if ((await dialogs.count().catch(() => 0)) === 0) return;

    const dialog = dialogs.first();

    const candidates = dialog.locator(
      ModuleSelectors.S0006,
    );

    let clicked = false;

    for (let i = 0; i < (await candidates.count().catch(() => 0)); i++) {
      const button = candidates.nth(i);

      if (!(await button.isVisible().catch(() => false))) continue;
      if (!(await button.isEnabled().catch(() => false))) continue;

      const label = [
        await button.getAttribute("aria-label").catch(() => ""),
        await button.getAttribute("title").catch(() => ""),
        await button.innerText().catch(() => ""),
      ]
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();

      const closeAttribute = await button
        .evaluate(
          (node) =>
            node.hasAttribute("mat-dialog-close") ||
            node.hasAttribute("data-dismiss"),
        )
        .catch(() => false);

      const closeClass = await button
        .evaluate(
          (node) =>
            node.classList.contains("p-dialog-header-close") ||
            node.classList.contains("mat-mdc-dialog-close") ||
            node.classList.contains("close") ||
            node.classList.contains("btn-close"),
        )
        .catch(() => false);

      if (!safePattern.test(label) && !closeAttribute && !closeClass) continue;

      await button.click({ timeout: 5000 });
      await expect(dialog).toBeHidden({ timeout: 10000 });

      audit({
        step: "CLOSE_SAFE_DIALOG",
        status: "PASS",
        label,
        url: page.url(),
      });

      clicked = true;
      break;
    }

    if (!clicked) {
      const text = (await dialog.innerText().catch(() => ""))
        .replace(/\s+/g, " ")
        .slice(0, 500);

      throw new Error(
        `A dialog is visible but has no recognized safe close action. Dialog text: ${text}`,
      );
    }
  }

  if (
    await page
      .locator(DIALOG_SELECTOR)
      .count()
      .catch(() => 0)
  ) {
    throw new Error("Dialog handling exceeded the safety limit.");
  }
}

export async function installBrowserDialogHandler(page: Page): Promise<void> {
  page.on("dialog", async (dialog) => {
    const message = dialog
      .message()
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[EMAIL REDACTED]");

    audit({
      step: "BROWSER_DIALOG",
      type: dialog.type(),
      message,
      url: page.url(),
    });

    if (dialog.type() === "alert") {
      await dialog.accept().catch(() => undefined);
    } else {
      await dialog.dismiss().catch(() => undefined);
    }
  });
}

export async function login(page: Page): Promise<void> {
  if (!CONFIG.username.trim()) {
    throw new Error(
      "Set PRGI_USERNAME and enroll its password in Windows Credential Manager before running the test.",
    );
  }

  await installBrowserDialogHandler(page);

  await page.goto(LOGIN_URL, {
    waitUntil: "domcontentloaded",
    timeout: 60000,
  });

  await expect(page.locator(ModuleSelectors.S0004)).toBeVisible({ timeout: TIMEOUT });

  await page.waitForTimeout(700);
  await closeRealDialogs(page);

  await page.waitForTimeout(300);
  await closeRealDialogs(page);

  const username = page
    .locator(
      ModuleSelectors.S0007,
    )
    .first();

  const password = page
    .locator(
      ModuleSelectors.S0008,
    )
    .first();

  await expect(username).toBeVisible({ timeout: TIMEOUT });
  await expect(password).toBeVisible({ timeout: TIMEOUT });

  await expect(username).toBeEnabled({ timeout: TIMEOUT });
  await expect(password).toBeEnabled({ timeout: TIMEOUT });

  const storedCredentials = await credentialManager.get(CONFIG.username.trim(), "ownerApplicant");
  await username.fill(CONFIG.username.trim());
  await password.fill(storedCredentials.password);

  await expect(username).toHaveValue(CONFIG.username.trim());
  await expect(password).toHaveValue(storedCredentials.password);

  const captcha = page
    .locator(
      ModuleSelectors.S0009,
    )
    .first();

  if (await captcha.isVisible().catch(() => false)) {
    console.log("[SECURITY] Waiting for CAPTCHA input.");

    let previousValue = "";
    let stableSamples = 0;

    await expect
      .poll(
        async () => {
          if (!(await captcha.isVisible().catch(() => false))) {
            previousValue = "";
            stableSamples = 0;
            return "not-visible";
          }

          const value = (await captcha.inputValue().catch(() => "")).trim();

          if (value.length < CONFIG.captchaMinLength) {
            previousValue = value;
            stableSamples = 0;
            return `incomplete:${value.length}`;
          }

          if (value === previousValue) {
            stableSamples++;
          } else {
            previousValue = value;
            stableSamples = 1;
          }

          return stableSamples >= 3
            ? `stable:${value.length}`
            : `stabilizing:${value.length}`;
        },
        {
          timeout: CONFIG.captchaTimeoutMs,
          intervals: [300, 500],
          message: `CAPTCHA was not entered and stable within ${CONFIG.captchaTimeoutMs}ms. Check PRGI_CAPTCHA_MIN_LENGTH if the portal uses a different CAPTCHA length.`,
        },
      )
      .toMatch(/^stable:/);

    console.log(
      `[SECURITY] CAPTCHA value is stable (length=${previousValue.length}).`,
    );
  }

  console.log("[SECURITY] Waiting for the application loader to clear.");

  const appLoader = page
    .locator(ModuleSelectors.S0010)
    .first();

  await appLoader
    .waitFor({ state: "hidden", timeout: 60000 })
    .catch(async () => {
      const currentUrl = page.url();

      const currentBody = normalize(
        await page.locator(ModuleSelectors.S0004).innerText().catch(() => ""),
      ).slice(0, 1200);

      if (!/#\/auth\/dashboard(?:[/?]|$)/i.test(currentUrl)) {
        throw new Error(
          `Application loader remained visible for 60 seconds before login submission. URL=${currentUrl}. Visible text=${currentBody}`,
        );
      }
    });

  if (/#\/auth\/dashboard(?:[/?]|$)/i.test(page.url())) {
    const dashboardText = normalize(
      await page.locator(ModuleSelectors.S0004).innerText().catch(() => ""),
    );

    if (/dashboard/i.test(dashboardText)) {
      console.log(
        "[HELPDESK] Authenticated dashboard detected before a new login click; skipping duplicate submission.",
      );

      audit({
        step: "LOGIN_VERIFIED",
        status: "PASS",
        method: "dashboard-already-active",
        url: page.url(),
      });

      return;
    }
  }

  console.log("[SECURITY] Checking login button state.");

  const loginButtons = page
    .locator(
      ModuleSelectors.S0011,
    )
    .filter({
      hasText: /^\s*login\s*$/i,
    });

  let clicked = false;
  let buttonState = "no matching Login button";

  for (
    let i = 0;
    i < (await loginButtons.count().catch(() => 0));
    i++
  ) {
    const button = loginButtons.nth(i);

    if (!(await button.isVisible().catch(() => false))) {
      continue;
    }

    buttonState = `Login button ${i + 1}: waiting for enabled state`;

    try {
      await expect(button).toBeEnabled({ timeout: 20000 });

      buttonState = `Login button ${i + 1}: enabled`;

      console.log(`[SECURITY] ${buttonState}.`);

      await button.scrollIntoViewIfNeeded();

      await button.click({
        timeout: 15000,
      });

      clicked = true;
      break;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : String(error);

      throw new Error(
        `Login button could not be clicked. ${buttonState}. URL=${page.url()}. Check for an overlay or blocking dialog. ${message.slice(0, 1200)}`,
      );
    }
  }

  if (!clicked) {
    const submits = page.locator(
      ModuleSelectors.S0012,
    );

    const enabled: Locator[] = [];

    for (
      let i = 0;
      i < (await submits.count().catch(() => 0));
      i++
    ) {
      const item = submits.nth(i);

      if (
        (await item.isVisible().catch(() => false)) &&
        (await item.isEnabled().catch(() => false))
      ) {
        enabled.push(item);
      }
    }

    if (enabled.length !== 1) {
      const visibleText = normalize(
        await page.locator(ModuleSelectors.S0004).innerText().catch(() => ""),
      ).slice(0, 2000);

      throw new Error(
        `Could not identify one enabled login submit button. Found ${enabled.length}. Visible text=${visibleText}`,
      );
    }

    console.log("[SECURITY] Using the unique enabled submit button fallback.");

    try {
      await enabled[0].scrollIntoViewIfNeeded();

      await enabled[0].click({
        timeout: 15000,
      });

      clicked = true;
    } catch (error) {
      const message =
        error instanceof Error ? error.message : String(error);

      throw new Error(
        `Login submit button could not be clicked within 15 seconds. URL=${page.url()}. Check for an overlay or blocking dialog. ${message.slice(0, 1200)}`,
      );
    }
  }

  if (!clicked) {
    throw new Error("Login submission was not triggered.");
  }

  console.log(
    "[HELPDESK] Login submit clicked; waiting for authenticated dashboard.",
  );

  await expect
    .poll(
      async () => {
        if (/#\/auth\/login/i.test(page.url())) {
          return false;
        }

        const body = await page
          .locator(ModuleSelectors.S0004)
          .innerText()
          .catch(() => "");

        const dashboardRoute =
          /#\/auth\/dashboard(?:[/?]|$)/i.test(page.url());

        return dashboardRoute && /dashboard/i.test(body);
      },
      {
        timeout: 60000,
        intervals: [500, 1000],
        message: "Login did not reach the authenticated dashboard.",
      },
    )
    .toBe(true)
    .catch(async (error) => {
      const body = normalize(
        await page.locator(ModuleSelectors.S0004).innerText().catch(() => ""),
      ).slice(0, 5000);

      const screenshot = path.join(
        ARTIFACT_DIR,
        `login-failure-${Date.now()}.png`,
      );

      fs.mkdirSync(ARTIFACT_DIR, { recursive: true });

      await page
        .screenshot({
          path: screenshot,
          fullPage: true,
        })
        .catch(() => undefined);

      throw new Error(
        `Login did not reach a verifiable authenticated dashboard. URL=${page.url()}. Visible text=${body}. Original error=${error instanceof Error ? error.message : String(error)}`,
      );
    });

  await waitForUi(page);
  await closeRealDialogs(page);

  audit({
    step: "LOGIN_VERIFIED",
    status: "PASS",
    url: page.url(),
  });

  console.log("[HELPDESK] Login verified successfully.");
}


export async function clickUnique(locator: Locator, label: string): Promise<void> {
  const matches: Locator[] = [];

  for (let i = 0; i < (await locator.count().catch(() => 0)); i++) {
    const item = locator.nth(i);

    if (
      (await item.isVisible().catch(() => false)) &&
      (await item.isEnabled().catch(() => false))
    ) {
      matches.push(item);
    }
  }

  if (matches.length !== 1) {
    throw new Error(
      `${label}: expected exactly one visible enabled match, found ${matches.length}.`,
    );
  }

  await matches[0].scrollIntoViewIfNeeded();
  await matches[0].click({ timeout: 10000 });
}

export async function clickText(
  page: Page,
  text: string,
  exact = true,
): Promise<void> {
  const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = exact
    ? new RegExp(`^\\s*${escaped}\\s*$`, "i")
    : new RegExp(escaped, "i");

  const actionable = page.locator(
    ModuleSelectors.S0003,
  );
  const matches: Locator[] = [];

  for (let i = 0; i < (await actionable.count().catch(() => 0)); i++) {
    const item = actionable.nth(i);

    if (
      !(await item.isVisible().catch(() => false)) ||
      !(await item.isEnabled().catch(() => false))
    ) {
      continue;
    }

    const actual = normalize(await item.innerText().catch(() => ""));
    const accessible = normalize(
      [
        await item.getAttribute("aria-label").catch(() => ""),
        await item.getAttribute("title").catch(() => ""),
      ]
        .filter(Boolean)
        .join(" "),
    );

    const textMatches = exact
      ? actual === normalize(text) || accessible === normalize(text)
      : pattern.test(actual) || pattern.test(accessible);

    if (textMatches) matches.push(item);
  } 

  if (matches.length === 1) {
    await clickUnique(matches[0], text);
    return;
  }

  if (matches.length > 1) {
    const outermost: Locator[] = [];

    for (const candidate of matches) {
      const hasMatchingActionableAncestor = await candidate
        .evaluate((element, requestedText) => {
          let parent = element.parentElement;

          while (parent) {
            if (parent.matches("button, a, [role='button'], [role='link']")) {
              const parentText = normalizeText(
                (parent as HTMLElement).innerText ||
                  parent.getAttribute("aria-label") ||
                  parent.getAttribute("title") ||
                  "",
              );

              if (parentText === requestedText) return true;
            }

            parent = parent.parentElement;
          }

          return false;

          function normalizeText(value: string): string {
            return value.replace(/\s+/g, " ").trim().toLowerCase();
          }
        }, normalize(text))
        .catch(() => false);

      if (!hasMatchingActionableAncestor) outermost.push(candidate);
    }

    if (outermost.length === 1) {
      await clickUnique(outermost[0], text);
      return;
    }

    throw new Error(
      `${text}: multiple visible actionable controls matched the requested text.`,
    );
  }

  const textLocator = page.getByText(pattern);
  const textMatches: Locator[] = [];

  for (let i = 0; i < (await textLocator.count().catch(() => 0)); i++) {
    const item = textLocator.nth(i);
    if (
      (await item.isVisible().catch(() => false)) &&
      normalize(await item.innerText().catch(() => "")) === normalize(text)
    ) {
      textMatches.push(item);
    }
  }

  if (textMatches.length !== 1) {
    throw new Error(
      `${text}: expected one visible text target, found ${textMatches.length}.`,
    );
  }

  const textTarget = textMatches[0];
  const clickableAncestor = textTarget.locator(
    ModuleSelectors.S0013,
  );

  if (
    (await clickableAncestor.count().catch(() => 0)) === 1 &&
    (await clickableAncestor.isVisible().catch(() => false)) &&
    (await clickableAncestor.isEnabled().catch(() => false))
  ) {
    await clickableAncestor.click({ timeout: 10000 });
    return;
  }

  await clickUnique(textTarget, text);
}

export async function openDashboard(page: Page): Promise<void> {
  await waitForUi(page);
  await closeRealDialogs(page);

  if (/#\/auth\/login/i.test(page.url())) {
    throw new Error(
      `Cannot open Dashboard while the login route is active. URL=${page.url()}`,
    );
  }

  const body = normalize(
    await page
      .locator(ModuleSelectors.S0004)
      .innerText()
      .catch(() => ""),
  );
  if (
    /#\/auth\/dashboard(?:[/?]|$)/i.test(page.url()) &&
    /dashboard/i.test(body)
  ) {
    audit({
      step: "DASHBOARD_READY",
      status: "PASS",
      method: "authenticated-dashboard-route",
      url: page.url(),
    });
    return;
  }

  await clickText(page, "Dashboard", true);
  await waitForUi(page);
  await closeRealDialogs(page);

  await expect
    .poll(
      async () => {
        const currentBody = normalize(
          await page
            .locator(ModuleSelectors.S0004)
            .innerText()
            .catch(() => ""),
        );
        return (
          /#\/auth\/dashboard(?:[/?]|$)/i.test(page.url()) ||
          /dashboard/i.test(currentBody)
        );
      },
      { timeout: TIMEOUT, intervals: [250, 500] },
    )
    .toBe(true);

  audit({
    step: "DASHBOARD_READY",
    status: "PASS",
    method: "dashboard-navigation-click",
    url: page.url(),
  });
}



export async function selectPrimeNgDate(
  page: Page,
  field: Locator,
  parsed: Date,
  description: string,
): Promise<boolean> {
  const calendarType = await field
    .evaluate((node) => {
      const element = node as HTMLInputElement;

      if (
        element.closest(
          "p-calendar, p-datepicker, .p-calendar, .p-datepicker",
        ) ||
        element.getAttribute("data-pc-name") === "datepicker"
      ) {
        return "primeng";
      }

      if (
        element.hasAttribute("data-mat-calendar") ||
        element.classList.contains("mat-datepicker-input") ||
        element.classList.contains("mat-mdc-datepicker-input") ||
        element
          .closest("mat-form-field, .mat-mdc-form-field")
          ?.querySelector("mat-datepicker-toggle")
      ) {
        return "material";
      }

      return "unknown";
    })
    .catch(() => "unknown");

  if (calendarType === "unknown") return false;

  const monthNames = [
    "January",
    "February",
    "March",
    "April",
    "May",
    "June",
    "July",
    "August",
    "September",
    "October",
    "November",
    "December",
  ];

  const targetMonth = parsed.getMonth();
  const targetYear = parsed.getFullYear();
  const targetDay = parsed.getDate();
  const targetLabel = `${monthNames[targetMonth]} ${targetYear}`;

  let calendar: Locator;

  if (calendarType === "primeng") {
    const toggle = field
      .locator(
        ModuleSelectors.S0015,
      )
      .locator(ModuleSelectors.S0014)
      .first();

    if (await toggle.isVisible().catch(() => false)) {
      await toggle.click({ timeout: 10000 });
    } else {
      await field.click({ timeout: 10000, force: true });
    }

    calendar = page
      .locator(ModuleSelectors.S0016)
      .last();

    await expect(calendar).toBeVisible({ timeout: 5000 });

    let reached = false;

    for (let attempt = 0; attempt < 36; attempt++) {
      const headerText = (
        await calendar
          .locator(ModuleSelectors.S0017)
          .innerText()
          .catch(() => "")
      )
        .replace(/\s+/g, " ")
        .trim();

      const monthText = await calendar
        .locator(ModuleSelectors.S0018)
        .innerText()
        .catch(() => "");
      const yearText = await calendar
        .locator(ModuleSelectors.S0019)
        .innerText()
        .catch(() => "");
      const combined = `${monthText} ${yearText}`.trim() || headerText;
      const match = combined.match(/([A-Za-z]+)\s+(\d{4})/);

      if (!match) {
        if (normalize(combined).includes(normalize(targetLabel))) {
          reached = true;
          break;
        }

        throw new Error(
          `${description}: could not read PrimeNG calendar header. Header='${combined}'.`,
        );
      }

      const currentMonth = monthNames.findIndex((name) =>
        name.toLowerCase().startsWith(match[1].toLowerCase()),
      );
      const currentYear = Number(match[2]);

      if (currentMonth < 0) {
        throw new Error(
          `${description}: unrecognized PrimeNG calendar month '${combined}'.`,
        );
      }

      if (currentMonth === targetMonth && currentYear === targetYear) {
        reached = true;
        break;
      }

      const delta =
        targetYear * 12 + targetMonth - (currentYear * 12 + currentMonth);
      const navigation = calendar
        .locator(
          delta < 0
            ? "button.p-datepicker-prev, .p-datepicker-prev"
            : "button.p-datepicker-next, .p-datepicker-next",
        )
        .first();

      if (
        !(await navigation.isVisible().catch(() => false)) ||
        !(await navigation.isEnabled().catch(() => false))
      ) {
        throw new Error(
          `${description}: PrimeNG calendar cannot navigate from '${combined}' to '${targetLabel}'.`,
        );
      }

      await navigation.click();
      await page.waitForTimeout(100);
    }

    if (!reached) {
      throw new Error(
        `${description}: PrimeNG calendar did not reach ${targetLabel}.`,
      );
    }

    const dayCells = calendar.locator(
      ModuleSelectors.S0020,
    );

    const matches: Locator[] = [];

    for (let i = 0; i < (await dayCells.count().catch(() => 0)); i++) {
      const cell = dayCells.nth(i);

      if ((await cell.innerText().catch(() => "")).trim() !== String(targetDay))
        continue;
      if (!(await cell.isVisible().catch(() => false))) continue;
      if (!(await cell.isEnabled().catch(() => true))) continue;

      matches.push(cell);
    }

    if (matches.length !== 1) {
      throw new Error(
        `${description}: expected one selectable PrimeNG date for ${targetLabel} ${targetDay}, found ${matches.length}.`,
      );
    }

    await matches[0].click({ timeout: 10000 });
  } else {
    const calendarId = await field.getAttribute("data-mat-calendar");

    let toggle: Locator;

    if (calendarId) {
      toggle = page
        .locator(
          `mat-datepicker-toggle[for="${calendarId}"] button, mat-datepicker-toggle[for="${calendarId}"] .mat-datepicker-toggle`,
        )
        .first();
    } else {
      toggle = field
        .locator(ModuleSelectors.S0022)
        .locator(ModuleSelectors.S0021)
        .first();
    }

    if (await toggle.isVisible().catch(() => false)) {
      await toggle.click({ timeout: 10000 });
    } else {
      const fallbackToggle = field
        .locator(ModuleSelectors.S0022)
        .locator(ModuleSelectors.S0023)
        .first();

      if (!(await fallbackToggle.isVisible().catch(() => false))) {
        throw new Error(
          `${description}: Angular Material date-picker toggle was not found.`,
        );
      }

      await fallbackToggle.click({ timeout: 10000 });
    }

    calendar = page
      .locator(
        ModuleSelectors.S0024,
      )
      .last();

    await expect(calendar).toBeVisible({ timeout: 5000 });

    let reached = false;

    for (let attempt = 0; attempt < 36; attempt++) {
      const header = calendar.locator(ModuleSelectors.S0025).first();
      const headerText = (await header.innerText().catch(() => ""))
        .replace(/\s+/g, " ")
        .trim();

      const match = headerText.match(/([A-Za-z]+)\s+(\d{4})/);

      if (!match) {
        throw new Error(
          `${description}: could not read Angular Material calendar header. Header='${headerText}'.`,
        );
      }

      const currentMonth = monthNames.findIndex((name) =>
        name.toLowerCase().startsWith(match[1].toLowerCase()),
      );
      const currentYear = Number(match[2]);

      if (currentMonth < 0) {
        throw new Error(
          `${description}: unrecognized Angular Material calendar month '${headerText}'.`,
        );
      }

      if (currentMonth === targetMonth && currentYear === targetYear) {
        reached = true;
        break;
      }

      const delta =
        targetYear * 12 + targetMonth - (currentYear * 12 + currentMonth);
      const navigation = calendar
        .locator(
          delta < 0
            ? "button[aria-label*='previous month' i]"
            : "button[aria-label*='next month' i]",
        )
        .first();

      if (
        !(await navigation.isVisible().catch(() => false)) ||
        !(await navigation.isEnabled().catch(() => false))
      ) {
        throw new Error(
          `${description}: Angular Material calendar cannot navigate from '${headerText}' to '${targetLabel}'. The date may be outside the allowed range.`,
        );
      }

      await navigation.click();
      await page.waitForTimeout(100);
    }

    if (!reached) {
      throw new Error(
        `${description}: Angular Material calendar did not reach ${targetLabel}.`,
      );
    }

    const dayButtons = calendar.locator(ModuleSelectors.S0026);
    const targetDate = new Date(targetYear, targetMonth, targetDay);
    let exactDate: Locator | null = null;
    let exactDateDisabled = false;

    for (let i = 0; i < (await dayButtons.count().catch(() => 0)); i++) {
      const candidate = dayButtons.nth(i);
      const ariaLabel = (
        (await candidate.getAttribute("aria-label").catch(() => "")) || ""
      )
        .replace(/\s+/g, " ")
        .trim();
      const dateMatch = ariaLabel.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
      const alternateMatch = ariaLabel.match(
        /^([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?[,]?\s+(\d{4})$/i,
      );
      const day = dateMatch
        ? Number(dateMatch[1])
        : alternateMatch
          ? Number(alternateMatch[2])
          : NaN;
      const monthName = dateMatch
        ? dateMatch[2]
        : alternateMatch
          ? alternateMatch[1]
          : "";
      const year = dateMatch
        ? Number(dateMatch[3])
        : alternateMatch
          ? Number(alternateMatch[3])
          : NaN;
      const month = monthNames.findIndex(
        (name) => name.toLowerCase() === monthName.toLowerCase(),
      );

      if (month < 0 || !Number.isFinite(day) || !Number.isFinite(year))
        continue;

      const candidateDate = new Date(year, month, day);
      if (
        candidateDate.getMonth() !== month ||
        candidateDate.getFullYear() !== year
      )
        continue;

      const isEnabled =
        (await candidate.isVisible().catch(() => false)) &&
        (await candidate.isEnabled().catch(() => false)) &&
        (await candidate.getAttribute("aria-disabled").catch(() => "false")) !==
          "true";

      if (candidateDate.getTime() === targetDate.getTime()) {
        if (isEnabled) exactDate = candidate;
        else exactDateDisabled = true;
      }

    }

    const selectedDay: Locator | null = exactDate;

    if (!selectedDay) {
      const evidence = await dayButtons.evaluateAll((nodes) =>
        nodes
          .map((node) => ({
            text: (node.textContent || "").trim(),
            ariaLabel: node.getAttribute("aria-label"),
            disabled: (node as HTMLButtonElement).disabled,
            ariaDisabled: node.getAttribute("aria-disabled"),
          }))
          .slice(0, 42),
      );

      throw new Error(
        `${description}: the exact requested date ${targetLabel} ${targetDay} is ${exactDateDisabled ? "disabled" : "not available"} in the calendar. No alternate date was selected. Calendar evidence=${JSON.stringify(evidence)}`,
      );
    }

    await selectedDay.click({ timeout: 10000 });
  }

  const requestedDisplayDate = `${String(parsed.getDate()).padStart(2, "0")}/${String(parsed.getMonth() + 1).padStart(2, "0")}/${parsed.getFullYear()}`;

  await expect
    .poll(
      async () => {
        const selectedValue = (await field.inputValue().catch(() => "")).trim();
        return selectedValue.length > 0 && selectedValue !== "Invalid Date";
      },
      {
        timeout: 5000,
        message: `${description}: calendar closed without populating the date field.`,
      },
    )
    .toBe(true);

  const selectedValue = (await field.inputValue().catch(() => "")).trim();
  const displayDateMatch = selectedValue.match(
    /^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/,
  );

  if (displayDateMatch) {
    const normalizedDisplayDate = `${displayDateMatch[1].padStart(2, "0")}/${displayDateMatch[2].padStart(2, "0")}/${displayDateMatch[3]}`;
    console.log(`[HELPDESK] ${description} selected: ${normalizedDisplayDate}`);
  } else {
    console.log(
      `[HELPDESK] ${description} selected; portal input value: ${selectedValue}`,
    );
  }

  audit({
    step: "APPOINTMENT_DATE_SELECTED",
    status: "PASS",
    requestedDate: requestedDisplayDate,
    displayedDate: selectedValue,
  });

  return true;
}

export async function fillLabeledField(
  page: Page,
  labelPattern: RegExp,
  value: string,
  description: string,
): Promise<void> {
  const candidates = page.locator(
    ModuleSelectors.S0027,
  );
  const matches: Locator[] = [];

  for (let i = 0; i < (await candidates.count().catch(() => 0)); i++) {
    const field = candidates.nth(i);
    const evidence = await field
      .evaluate((node) => {
        const element = node as HTMLInputElement;
        const associated = element.id
          ? Array.from(
              document.querySelectorAll(
                `label[for="${CSS.escape(element.id)}"]`,
              ),
            )
              .map((item) => item.textContent || "")
              .join(" ")
          : "";
        const materialField = element.closest(
          "mat-form-field, .mat-mdc-form-field, .form-group, .form-field, .field, .form-item, .p-field, .p-float-label, .p-inputwrapper, .p-datepicker, .p-calendar",
        );
        const localText =
          materialField?.textContent ||
          element.parentElement?.textContent ||
          "";
        return [
          element.getAttribute("placeholder"),
          element.getAttribute("aria-label"),
          element.getAttribute("name"),
          element.getAttribute("formcontrolname"),
          element.id,
          element.getAttribute("matlabel"),
          associated,
          localText,
        ].join(" ");
      })
      .catch(() => "");
    labelPattern.lastIndex = 0;
    if (labelPattern.test(evidence)) matches.push(field);
  }

  if (matches.length !== 1) {
    const evidence = await candidates.evaluateAll((nodes) =>
      nodes.map((node) => {
        const element = node as HTMLInputElement;
        const parent =
          element.closest(
            "mat-form-field, .mat-mdc-form-field, .form-group, .form-field, .p-field, .p-float-label, .p-inputwrapper, .p-datepicker, .p-calendar",
          ) || element.parentElement;
        return {
          tag: element.tagName.toLowerCase(),
          type: element.type,
          name: element.name,
          formControlName: element.getAttribute("formcontrolname"),
          placeholder: element.placeholder,
          value: element.value,
          parentText: (parent?.textContent || "")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 140),
        };
      }),
    );
    throw new Error(
      `${description}: expected one matching visible input, found ${matches.length}. Fields=${JSON.stringify(evidence)}`,
    );
  }

  const field = matches[0];
  const type = (
    (await field.getAttribute("type").catch(() => "")) || ""
  ).toLowerCase();
  const normalizedValue = value.trim();
  const readonly = await field.getAttribute("readonly").catch(() => null);
  if (readonly !== null) {
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(normalizedValue)
      ? new Date(`${normalizedValue}T12:00:00`)
      : /^\d{2}\/\d{2}\/\d{4}$/.test(normalizedValue)
        ? new Date(
            `${normalizedValue.split("/")[2]}-${normalizedValue.split("/")[1]}-${normalizedValue.split("/")[0]}T12:00:00`,
          )
        : new Date(normalizedValue);
    if (Number.isNaN(parsed.getTime()))
      throw new Error(`${description}: invalid date value '${value}'.`);
    if (await selectPrimeNgDate(page, field, parsed, description)) {
      const selectedValue = (await field.inputValue().catch(() => "")).trim();
      if (!selectedValue)
        throw new Error(
          `${description}: PrimeNG calendar selection did not populate the date field.`,
        );
      return;
    }
    await field.click();
    const calendar = page
      .locator(
        ModuleSelectors.S0024,
      )
      .last();
    await expect(calendar).toBeVisible({ timeout: 5000 });
    const targetMonth = parsed.getMonth();
    const targetYear = parsed.getFullYear();
    const monthNames = [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ];
    const monthYear = `${monthNames[targetMonth]} ${targetYear}`;
    const header = calendar.locator(ModuleSelectors.S0025).first();
    let reachedMonth = false;
    for (let i = 0; i < 24; i++) {
      const headerText = (await header.innerText().catch(() => ""))
        .replace(/\s+/g, " ")
        .trim();
      const match = headerText.match(/([A-Za-z]+)\s+(\d{4})/);
      if (match) {
        const currentMonth = monthNames.findIndex((name) =>
          name.toLowerCase().startsWith(match[1].toLowerCase()),
        );
        const currentYear = Number(match[2]);
        if (currentMonth === targetMonth && currentYear === targetYear) {
          reachedMonth = true;
          break;
        }
        const direction =
          targetYear * 12 + targetMonth - (currentYear * 12 + currentMonth);
        const selector =
          direction < 0
            ? "button[aria-label*='previous month' i]"
            : "button[aria-label*='next month' i]";
        const navigation = calendar.locator(selector).first();
        if (
          !(await navigation.isVisible().catch(() => false)) ||
          !(await navigation.isEnabled().catch(() => false))
        ) {
          throw new Error(
            `${description}: calendar cannot navigate from '${headerText}' to '${monthYear}'. The requested date may be outside the allowed range.`,
          );
        }
        await navigation.click();
        await page.waitForTimeout(100);
      } else {
        const currentLabel = await calendar
          .locator(ModuleSelectors.S0028)
          .first()
          .innerText()
          .catch(() => "");
        if (normalize(currentLabel).includes(normalize(monthYear))) {
          reachedMonth = true;
          break;
        }
        throw new Error(
          `${description}: could not read the calendar month header. Header='${headerText}', live='${currentLabel}'.`,
        );
      }
    }
    if (!reachedMonth)
      throw new Error(`${description}: calendar did not reach ${monthYear}.`);
    const escapeRegex = (text: string) =>
      text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const monthPattern = escapeRegex(monthNames[targetMonth]);
    const dayPattern = String(parsed.getDate());
    const yearPattern = String(targetYear);
    const dayButtons = calendar.locator(
      ModuleSelectors.S0029,
    );
    let dayButton: Locator | null = null;
    let matchingDisabledDate = false;
    for (let i = 0; i < (await dayButtons.count()); i++) {
      const candidate = dayButtons.nth(i);
      const aria = (
        (await candidate.getAttribute("aria-label").catch(() => "")) || ""
      )
        .replace(/\s+/g, " ")
        .trim();
      const text = (await candidate.innerText().catch(() => "")).trim();
      const exactAccessibleDate = new RegExp(
        `(?:^|\\b)${monthPattern}\\s+${dayPattern}(?:st|nd|rd|th)?(?:,?\\s+)${yearPattern}(?:\\b|$)`,
        "i",
      );
      const weekdayFirstDate = new RegExp(
        `(?:^|\\b)${monthPattern}\\s+${dayPattern}(?:st|nd|rd|th)?,?\\s+${yearPattern}(?:\\b|$)`,
        "i",
      );
      const matchesDate =
        exactAccessibleDate.test(aria) || weekdayFirstDate.test(aria);
      if (!matchesDate && text !== dayPattern) continue;
      if (
        matchesDate ||
        (text === dayPattern &&
          (await candidate.getAttribute("aria-label").catch(() => "")))
      ) {
        if (
          !(await candidate.isEnabled().catch(() => false)) ||
          (await candidate
            .getAttribute("aria-disabled")
            .catch(() => "false")) === "true"
        ) {
          matchingDisabledDate = true;
          continue;
        }
        if (matchesDate) {
          dayButton = candidate;
          break;
        }
        const cellText = await candidate
          .evaluate((node) => {
            const cell = node as HTMLElement;
            return `${cell.getAttribute("class") || ""} ${cell.getAttribute("aria-label") || ""}`;
          })
          .catch(() => "");
        if (!/outside|disabled/i.test(cellText)) {
          const sameDayCells = dayButtons.filter({
            hasText: new RegExp(`^\\s*${dayPattern}\\s*$`),
          });
          if ((await sameDayCells.count().catch(() => 0)) === 1)
            dayButton = candidate;
        }
      }
    }
    if (!dayButton) {
      const calendarState = await dayButtons.evaluateAll((nodes) =>
        nodes
          .map((node) => ({
            text: (node.textContent || "").trim(),
            aria: node.getAttribute("aria-label"),
            disabled: (node as HTMLButtonElement).disabled,
            ariaDisabled: node.getAttribute("aria-disabled"),
            className: node.getAttribute("class"),
          }))
          .filter(
            (item) =>
              item.text === String(parsed.getDate()) ||
              (item.aria || "")
                .toLowerCase()
                .includes(monthNames[targetMonth].toLowerCase()),
          )
          .slice(0, 12),
      );
      throw new Error(
        `${description}: could not select ${monthYear} ${parsed.getDate()}. ${matchingDisabledDate ? "The matching date is disabled by the portal." : "Calendar date labels differ from the expected format."} Calendar evidence=${JSON.stringify(calendarState)}`,
      );
    }
    await dayButton.click();
    await expect
      .poll(
        async () => {
          const entered = (await field.inputValue().catch(() => "")).trim();
          return entered.length > 0 && entered !== "Invalid Date";
        },
        { timeout: 5000 },
      )
      .toBe(true);
  } else {
    const fillValue =
      type === "date" && /^\d{2}\/\d{2}\/\d{4}$/.test(value)
        ? value.split("/").reverse().join("-")
        : value;
    await field.fill(fillValue);
    await field.dispatchEvent("change").catch(() => undefined);
  }
  const current = await field.inputValue().catch(() => "");
  if (!current.trim())
    throw new Error(`${description}: field remained empty after filling.`);
}

export async function findVisibleAction(
  page: Page,
  pattern: RegExp,
  label: string,
): Promise<Locator> {
  const controls = page.locator(
    ModuleSelectors.S0030,
  );

  const matches: Locator[] = [];

  for (let i = 0; i < (await controls.count().catch(() => 0)); i++) {
    const item = controls.nth(i);

    const text = [
      await item.innerText().catch(() => ""),
      await item.getAttribute("aria-label").catch(() => ""),
      await item.getAttribute("title").catch(() => ""),
      await item.getAttribute("value").catch(() => ""),
    ]
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();

    pattern.lastIndex = 0;

    if (pattern.test(text) && (await item.isEnabled().catch(() => false))) {
      matches.push(item);
    }
  }

  if (matches.length !== 1) {
    throw new Error(
      `${label}: expected exactly one visible enabled control, found ${matches.length}.`,
    );
  }

  return matches[0];
}

export async function validateRequiredFields(page: Page): Promise<void> {
  const required = page.locator(
    ModuleSelectors.S0031,
  );

  const missing: string[] = [];

  for (let i = 0; i < (await required.count().catch(() => 0)); i++) {
    const field = required.nth(i);

    const tag = await field
      .evaluate((node) => node.tagName.toLowerCase())
      .catch(() => "");

    const label =
      [
        await field.getAttribute("aria-label").catch(() => ""),
        await field.getAttribute("placeholder").catch(() => ""),
        await field.getAttribute("formcontrolname").catch(() => ""),
        await field.getAttribute("name").catch(() => ""),
        await field.getAttribute("id").catch(() => ""),
      ]
        .filter(Boolean)
        .join("/") || `${tag}#${i + 1}`;

    let value = "";

    if (
      tag === "mat-select" ||
      (await field.getAttribute("role").catch(() => "")) === "combobox"
    ) {
      value = (await field.innerText().catch(() => "")).trim();

      if (/^(select|choose|--|please select)/i.test(value)) {
        value = "";
      }
    } else {
      value = await field.inputValue().catch(() => "");
    }

    if (!value.trim()) {
      missing.push(label);
    }
  }

  if (missing.length) {
    throw new Error(
      `Required fields are empty. Complete them manually or add an exact field mapping before submission: ${missing.join(", ")}`,
    );
  }
}

export async function clickVisibleButton(
  page: Page,
  pattern: RegExp,
  description: string,
): Promise<void> {
  const controls = page.locator(
    ModuleSelectors.S0032,
  );
  const matches: Locator[] = [];
  for (let i = 0; i < (await controls.count()); i++) {
    const item = controls.nth(i);
    if (!(await item.isEnabled().catch(() => false))) continue;
    const label = [
      await item.innerText().catch(() => ""),
      await item.getAttribute("aria-label").catch(() => ""),
      await item.getAttribute("title").catch(() => ""),
      await item.getAttribute("value").catch(() => ""),
    ]
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    pattern.lastIndex = 0;
    if (pattern.test(label)) matches.push(item);
  }
  if (matches.length !== 1)
    throw new Error(
      `${description}: expected one visible enabled button, found ${matches.length}.`,
    );
  await matches[0].scrollIntoViewIfNeeded();
  await matches[0].click({ timeout: 15000 });
}

export async function expandOwnershipTransferAccordions(page: Page): Promise<void> {
  const sections = [
    "Title Details",
    "Existing Owner Details",
    "New Owner Details",
  ];

  for (const sectionName of sections) {
    const headers = page.locator(ModuleSelectors.S0033);
    const matches: Locator[] = [];

    for (let i = 0; i < (await headers.count()); i++) {
      const header = headers.nth(i);
      const text = (await header.innerText().catch(() => ""))
        .replace(/\s+/g, " ")
        .trim();

      if (
        text.toLowerCase() === sectionName.toLowerCase() &&
        (await header.isVisible().catch(() => false))
      ) {
        matches.push(header);
      }
    }

    if (matches.length !== 1) {
      throw new Error(
        `${sectionName}: expected one visible Angular expansion header, found ${matches.length}.`,
      );
    }

    const header = matches[0];
    const panel = header.locator(ModuleSelectors.S0034);

    if ((await panel.count()) !== 1) {
      throw new Error(`${sectionName}: parent mat-expansion-panel not found.`);
    }

    const getExpandedState = async (): Promise<boolean> => {
      const ariaExpanded = await header.getAttribute("aria-expanded");

      if (ariaExpanded === "true") return true;
      if (ariaExpanded === "false") return false;

      return await panel.evaluate((element) =>
        element.classList.contains("mat-expanded"),
      );
    };

    const alreadyExpanded = await getExpandedState();

    if (!alreadyExpanded) {
      console.log(`[OWNERSHIP TRANSFER] Expanding ${sectionName}`);

      await header.scrollIntoViewIfNeeded();
      await header.click({ timeout: 15000 });

      await expect
        .poll(getExpandedState, {
          message: `${sectionName} should expand`,
          timeout: 15000,
          intervals: [200, 400, 700],
        })
        .toBe(true);

      console.log(`[OWNERSHIP TRANSFER] Successfully expanded ${sectionName}`);
    } else {
      console.log(`[OWNERSHIP TRANSFER] Already expanded: ${sectionName}`);
    }

    const content = panel.locator(ModuleSelectors.S0035);

    await expect(content).toBeVisible({ timeout: 10000 });
  }

  await waitForUi(page);

  console.log("[OWNERSHIP TRANSFER] All three sections expanded and verified.");

  audit({
    step: "OWNERSHIP_TRANSFER_ALL_SECTIONS_EXPANDED",
    status: "PASS",
    url: page.url(),
  });
}

export async function fillOwnershipTransferFields(page: Page): Promise<void> {
  const testData = TEST_DATA as unknown as Record<string, any>;
  const data = testData.ownershipTransfer ?? testData.ownerTransfer ?? {};
  const newOwner = data.newOwner ?? data.newOwnerDetails ?? {};

  const fieldMappings: Array<{
    label: RegExp;
    value: string;
    description: string;
  }> = [
    {
      label: /owner'?s name|new owner name/i,
      value: String(newOwner.name ?? process.env.OT_NEW_OWNER_NAME ?? ""),
      description: "New Owner Name",
    },
    {
      label: /owner'?s address|new owner address/i,
      value: String(newOwner.address ?? process.env.OT_NEW_OWNER_ADDRESS ?? ""),
      description: "New Owner Address",
    },
    {
      label: /^email id$|email address/i,
      value: String(newOwner.email ?? process.env.OT_NEW_OWNER_EMAIL ?? ""),
      description: "New Owner Email",
    },
    {
      label: /^mobile no\.?$|mobile number/i,
      value: String(
        newOwner.mobile ??
          newOwner.mobileNo ??
          process.env.OT_NEW_OWNER_MOBILE ??
          "",
      ),
      description: "New Owner Mobile",
    },
    {
      label: /^city$/i,
      value: String(newOwner.city ?? process.env.OT_NEW_OWNER_CITY ?? ""),
      description: "New Owner City",
    },
    {
      label: /^pincode$|pin code/i,
      value: String(
        newOwner.pincode ??
          newOwner.pinCode ??
          process.env.OT_NEW_OWNER_PINCODE ??
          "",
      ),
      description: "New Owner Pincode",
    },
    {
      label: /^pan no\.?$/i,
      value: String(
        newOwner.pan ?? newOwner.panNo ?? process.env.OT_NEW_OWNER_PAN ?? "",
      ),
      description: "New Owner PAN",
    },
  ];

  for (const field of fieldMappings) {
    if (!field.value.trim()) continue;

    const candidates = page.locator(
      ModuleSelectors.S0036,
    );
    const matches: Locator[] = [];

    for (let i = 0; i < (await candidates.count()); i++) {
      const candidate = candidates.nth(i);

      const evidence = await candidate
        .evaluate((node) => {
          const el = node as HTMLInputElement;
          const parent =
            el.closest(
              "label, .form-group, .form-field, .field, mat-form-field, .mat-mdc-form-field, .p-field, .p-float-label",
            ) || el.parentElement;
          const labels = el.id
            ? Array.from(
                document.querySelectorAll(`label[for="${CSS.escape(el.id)}"]`),
              )
                .map((x) => x.textContent || "")
                .join(" ")
            : "";

          return [
            el.getAttribute("placeholder"),
            el.getAttribute("aria-label"),
            el.getAttribute("name"),
            el.getAttribute("formcontrolname"),
            labels,
            parent?.textContent || "",
          ]
            .join(" ")
            .replace(/\s+/g, " ")
            .trim();
        })
        .catch(() => "");

      field.label.lastIndex = 0;

      if (
        field.label.test(evidence) &&
        (await candidate.isEnabled().catch(() => false))
      ) {
        matches.push(candidate);
      }
    }

    if (matches.length === 1) {
      await matches[0].fill(field.value);
      await expect(matches[0]).toHaveValue(field.value, {
        timeout: 10000,
      });
    } else if (matches.length > 1) {
      const emptyMatches: Locator[] = [];

      for (const match of matches) {
        if (!(await match.inputValue().catch(() => "")).trim()) {
          emptyMatches.push(match);
        }
      }

      if (emptyMatches.length === 1) {
        await emptyMatches[0].fill(field.value);
        await expect(emptyMatches[0]).toHaveValue(field.value, {
          timeout: 10000,
        });
      } else {
        throw new Error(
          `${field.description}: unable to identify one exact input. Matches=${matches.length}, empty=${emptyMatches.length}.`,
        );
      }
    } else {
      throw new Error(
        `${field.description}: configured value was provided, but no matching visible input was found.`,
      );
    }
  }

  const titleValue = String(
    newOwner.titleName ??
      newOwner.title ??
      data.titleName ??
      data.title ??
      process.env.OT_NEW_OWNER_TITLE ??
      "",
  ).trim();

  if (titleValue) {
    const titleSelect = page
      .locator(
        ModuleSelectors.S0037,
      )
      .first();

    if ((await titleSelect.count()) === 0) {
      throw new Error(
        `New Owner Title: configured value "${titleValue}", but the title dropdown was not found.`,
      );
    }

    const currentValue = (await titleSelect.innerText().catch(() => "")).trim();

    if (!currentValue || /select|choose|--/i.test(currentValue)) {
      await titleSelect.scrollIntoViewIfNeeded();
      await titleSelect.click();

      const option = page.getByRole("option", {
        name: titleValue,
        exact: true,
      });

      await option.waitFor({ state: "visible", timeout: 10000 });
      await option.click();

      await page.waitForFunction(
        () => {
          const el = document.querySelector(
            'mat-select[formcontrolname="titleName"], mat-select[name="titleName"], mat-select#mat-select-1',
          );
          return (
            !!el &&
            !!el.textContent?.trim() &&
            !/select|choose|--/i.test(el.textContent.trim())
          );
        },
        { timeout: 10000 },
      );
    }
  } else {
    const titleSelect = page
      .locator(
        ModuleSelectors.S0038,
      )
      .first();

    if ((await titleSelect.count()) > 0) {
      const currentValue = (
        await titleSelect.innerText().catch(() => "")
      ).trim();

      if (!currentValue || /select|choose|--/i.test(currentValue)) {
        throw new Error(
          "Required field titleName/mat-select-1 is empty. Add ownershipTransfer.newOwner.titleName to TEST_DATA using an exact option from the UAT dropdown.",
        );
      }
    }
  }

  const ownershipCategory = String(
    newOwner.category ?? process.env.OT_NEW_OWNER_CATEGORY ?? "",
  ).trim();

  if (ownershipCategory) {
    const category = page.getByText(
      new RegExp(
        `^${ownershipCategory.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
        "i",
      ),
    );

    const categoryCount = await category.count().catch(() => 0);

    if (
      categoryCount !== 1 ||
      !(await category.isVisible().catch(() => false))
    ) {
      throw new Error(
        `New Owner Category: configured value "${ownershipCategory}" did not match exactly one visible option. Found ${categoryCount}.`,
      );
    }

    await category.click();
  }

  const uploadMappings = [
    {
      env: "OT_TRANSFER_AFFIDAVIT_PATH",
      pattern: /transfer documents|upload transfer document|affidavit/i,
    },
    { env: "OT_SUPPORTING_DOCUMENT_PATH", pattern: /supporting document/i },
    { env: "OT_PAN_COPY_PATH", pattern: /pan copy/i },
  ];

  for (const mapping of uploadMappings) {
    const filePath = process.env[mapping.env]?.trim();

    if (!filePath) continue;

    if (!fs.existsSync(filePath)) {
      throw new Error(
        `${mapping.env} points to a file that does not exist: ${filePath}`,
      );
    }

    const fileInputs = page.locator(ModuleSelectors.S0039);
    const matches: Locator[] = [];

    for (let i = 0; i < (await fileInputs.count()); i++) {
      const input = fileInputs.nth(i);

      const evidence = await input
        .evaluate((node) => {
          const el = node as HTMLInputElement;
          const parent =
            el.closest(
              "tr, .form-group, .form-field, .field, .p-field, .upload-row",
            ) || el.parentElement;

          return `${el.getAttribute("name") || ""} ${el.getAttribute("aria-label") || ""} ${parent?.textContent || ""}`
            .replace(/\s+/g, " ")
            .trim();
        })
        .catch(() => "");

      mapping.pattern.lastIndex = 0;

      if (mapping.pattern.test(evidence)) {
        matches.push(input);
      }
    }

    if (matches.length !== 1) {
      throw new Error(
        `${mapping.env}: expected one matching file input, found ${matches.length}.`,
      );
    }

    await matches[0].setInputFiles(filePath);
  }

  await validateRequiredFields(page);
}

export async function selectOwnershipTransferTitleDetails(page: Page): Promise<void> {
  const header = page.locator(ModuleSelectors.S0033).filter({
    hasText: /^Title Details$/,
  });

  await expect(header).toHaveCount(1);

  const panel = header.locator(ModuleSelectors.S0034);
  await expect(panel.locator(ModuleSelectors.S0035)).toBeVisible();

  const dropdowns = panel.locator(
    ModuleSelectors.S0040,
  );

  const dropdownCount = await dropdowns.count();

  if (dropdownCount === 0) {
    throw new Error(
      "Title Details: no visible publication dropdown was found inside the expanded panel.",
    );
  }

  let selectedTitle = "";

  for (let i = 0; i < dropdownCount; i++) {
    const dropdown = dropdowns.nth(i);
    const currentValue = (
      await dropdown.innerText().catch(async () => {
        return await dropdown.inputValue().catch(() => "");
      })
    )
      .replace(/\s+/g, " ")
      .trim();

    if (
      currentValue &&
      !/^(select|choose|--|select title|select publication)$/i.test(
        currentValue,
      )
    ) {
      selectedTitle = currentValue;
      break;
    }

    await dropdown.scrollIntoViewIfNeeded();

    const tagName = await dropdown.evaluate((element) =>
      element.tagName.toLowerCase(),
    );

    if (tagName === "select") {
      const nativeOptions = await dropdown
        .locator(ModuleSelectors.S0041)
        .evaluateAll((items) =>
          items.map((item, index) => ({
            index,
            label: (item.textContent || "").replace(/\s+/g, " ").trim(),
            value: (item as HTMLOptionElement).value,
            disabled: (item as HTMLOptionElement).disabled,
          })),
        );

      const firstAvailable = nativeOptions.find(
        (option) =>
          option.label &&
          option.value &&
          !option.disabled &&
          !/^(select|choose|--|select title|select publication)$/i.test(
            option.label,
          ),
      );

      if (!firstAvailable) {
        throw new Error(
          "Title Details: native publication dropdown has no enabled option.",
        );
      }

      await dropdown.selectOption(firstAvailable.value);
      selectedTitle = firstAvailable.label;
      break;
    }

    await dropdown.click();

    const visibleOptions = page.locator(
      ModuleSelectors.S0042,
    );

    await expect
      .poll(async () => visibleOptions.count(), {
        message: "Publication dropdown options should become visible",
        timeout: 10000,
      })
      .toBeGreaterThan(0);

    const optionCount = await visibleOptions.count();
    const availableOptions: Array<{ locator: Locator; label: string }> = [];

    for (let optionIndex = 0; optionIndex < optionCount; optionIndex++) {
      const option = visibleOptions.nth(optionIndex);
      const label = (await option.innerText().catch(() => ""))
        .replace(/\s+/g, " ")
        .trim();

      const disabled =
        (await option.getAttribute("aria-disabled").catch(() => null)) ===
          "true" ||
        (await option.getAttribute("disabled").catch(() => null)) !== null;

      if (
        label &&
        !/^(select|choose|--|select title|select publication)$/i.test(label) &&
        !disabled
      ) {
        availableOptions.push({ locator: option, label });
      }
    }

    if (availableOptions.length === 0) {
      throw new Error(
        "Title Details: dropdown opened, but no enabled publication option was available.",
      );
    }

    console.log(
      `[OWNERSHIP TRANSFER] Publication options found: ${availableOptions.map((item) => item.label).join(" | ")}`,
    );

    await availableOptions[0].locator.click();

    await expect
      .poll(
        async () =>
          (await dropdown.innerText().catch(() => ""))
            .replace(/\s+/g, " ")
            .trim(),
        {
          message: "Publication dropdown should show the selected option",
          timeout: 10000,
        },
      )
      .not.toMatch(/^(select|choose|--|select title|select publication)$/i);

    selectedTitle = (await dropdown.innerText().catch(() => ""))
      .replace(/\s+/g, " ")
      .trim();

    if (selectedTitle) break;
  }

  if (!selectedTitle) {
    throw new Error(
      "Title Details: publication dropdown did not expose a selected value after selection.",
    );
  }

  const rows = panel.locator(ModuleSelectors.S0043);
  const rowMatches: Locator[] = [];

  for (let i = 0; i < (await rows.count()); i++) {
    const row = rows.nth(i);
    const rowText = (await row.innerText().catch(() => ""))
      .replace(/\s+/g, " ")
      .trim();

    if (
      rowText.toLowerCase().includes(selectedTitle.toLowerCase()) ||
      selectedTitle.toLowerCase().includes(rowText.toLowerCase())
    ) {
      if ((await row.getByRole("checkbox").count()) > 0) {
        rowMatches.push(row);
      }
    }
  }

  let targetRow: Locator;

  if (rowMatches.length === 1) {
    targetRow = rowMatches[0];
  } else {
    const rowsWithCheckbox: Locator[] = [];

    for (let i = 0; i < (await rows.count()); i++) {
      const row = rows.nth(i);
      if ((await row.getByRole("checkbox").count()) === 1) {
        rowsWithCheckbox.push(row);
      }
    }

    if (rowsWithCheckbox.length === 1) {
      targetRow = rowsWithCheckbox[0];
    } else if (rowsWithCheckbox.length > 1) {
      const checkedRows: Locator[] = [];

      for (const row of rowsWithCheckbox) {
        if (
          await row
            .getByRole("checkbox")
            .isChecked()
            .catch(() => false)
        ) {
          checkedRows.push(row);
        }
      }

      targetRow =
        checkedRows.length === 1 ? checkedRows[0] : rowsWithCheckbox[0];
    } else {
      throw new Error(
        `Title Details: selected publication "${selectedTitle}", but no publication row with a checkbox was found.`,
      );
    }
  }

  const checkbox = targetRow.getByRole("checkbox");
  await expect(checkbox).toHaveCount(1);

  if (!(await checkbox.isChecked())) {
    await checkbox.check({ force: true });
  }

  await expect(checkbox).toBeChecked();

  const selectedRowText = (await targetRow.innerText().catch(() => ""))
    .replace(/\s+/g, " ")
    .trim();

  console.log(
    `[OWNERSHIP TRANSFER] Publication dropdown value selected: ${selectedTitle}`,
  );
  console.log(
    `[OWNERSHIP TRANSFER] Publication row checked: ${selectedRowText}`,
  );

  audit({
    step: "OWNERSHIP_TRANSFER_TITLE_SELECTED",
    status: "PASS",
    title: selectedTitle,
    selectedRow: selectedRowText,
  });
}

export async function selectExistingOwnerCategory(page: Page): Promise<void> {
  const category = String(
    TEST_DATA.ownershipTransfer.existingOwner.category,
  ).trim();

  if (!category) {
    throw new Error("Existing owner category is missing from TEST_DATA.");
  }

  const header = page.locator(ModuleSelectors.S0033).filter({
    hasText: /^Existing Owner Details$/,
  });

  await expect(header).toHaveCount(1);

  const panel = header.locator(ModuleSelectors.S0034);
  await expect(panel.locator(ModuleSelectors.S0035)).toBeVisible();

  const radio = panel.getByRole("radio", {
    name: new RegExp(`^${category}$`, "i"),
  });

  await expect(radio).toHaveCount(1);

  if (!(await radio.isChecked())) {
    await radio.click();
  }

  await expect(radio).toBeChecked();

  console.log(
    `[OWNERSHIP TRANSFER] Existing owner category selected: ${category}`,
  );

  audit({
    step: "OWNERSHIP_TRANSFER_EXISTING_OWNER_CATEGORY",
    status: "PASS",
  });
}

export async function uploadExistingOwnerDocuments(page: Page): Promise<void> {
  const data = TEST_DATA.ownershipTransfer.existingOwner;

  const uploads = [
    {
      name: "Transfer Documents",
      file: data.transferDocument,
    },
    {
      name: "Supporting Document",
      file: data.supportingDocument,
    },
  ];

  const header = page.locator(ModuleSelectors.S0033).filter({
    hasText: /^Existing Owner Details$/,
  });

  await expect(header).toHaveCount(1);

  const panel = header.locator(ModuleSelectors.S0034);

  await expect(panel.locator(ModuleSelectors.S0035)).toBeVisible();

  const fileInputs = panel.locator(ModuleSelectors.S0039);

  await expect(fileInputs).toHaveCount(uploads.length);

  for (let i = 0; i < uploads.length; i++) {
    const upload = uploads[i];
    const filePath = path.resolve(upload.file);

    if (!fs.existsSync(filePath)) {
      throw new Error(
        `${upload.name}: TEST_DATA file does not exist: ${filePath}`,
      );
    }

    const input = fileInputs.nth(i);

    await input.setInputFiles(filePath);

    await expect
      .poll(
        async () =>
          input.evaluate((element) => {
            const fileInput = element as HTMLInputElement;
            return fileInput.files?.[0]?.name ?? "";
          }),
        { timeout: 10000 },
      )
      .toBe(path.basename(filePath));

    audit({
      step: `EXISTING_OWNER_${upload.name.toUpperCase().replace(/\s+/g, "_")}`,
      status: "PASS",
      fileName: path.basename(filePath),
    });

    console.log(`[OWNERSHIP TRANSFER] Existing Owner uploaded: ${upload.name}`);
  }
}

export async function uploadNewOwnerDocuments(page: Page): Promise<void> {
  const data = TEST_DATA.ownershipTransfer.newOwner;

  const uploads = [
    {
      name: "Transfer Documents",
      file: data.transferDocument,
    },
    {
      name: "Supporting Document",
      file: data.supportingDocument,
    },
    {
      name: "PAN Copy",
      file: data.panCopy,
    },
  ];

  await waitForUi(page);

  const allFileInputs = page.locator(ModuleSelectors.S0039);
  const totalFileInputs = await allFileInputs.count();

  if (totalFileInputs < 3) {
    throw new Error(
      `Expected at least 3 New Owner file inputs, found ${totalFileInputs}.`,
    );
  }

  const startIndex = totalFileInputs - 3;

  console.log(
    `[OWNERSHIP TRANSFER] Total file inputs=${totalFileInputs}; New Owner indexes=${startIndex}, ${startIndex + 1}, ${startIndex + 2}.`,
  );

  const isPanAlreadyUploaded = async (): Promise<boolean> => {
    const panLabel = page.getByText(/^PAN Copy$/i);

    for (let i = 0; i < (await panLabel.count()); i++) {
      const label = panLabel.nth(i);

      if (!(await label.isVisible().catch(() => false))) continue;

      const existingValue = await label.evaluate((element) => {
        let current: HTMLElement | null = element.parentElement;

        for (let depth = 0; current && depth < 6; depth++) {
          const text = (current.innerText || current.textContent || "")
            .replace(/\s+/g, " ")
            .trim();

          if (/pan\s*copy/i.test(text)) {
            const value = text
              .replace(/pan\s*copy/gi, "")
              .replace(/only\s+jpg.*$/i, "")
              .replace(/upload/gi, "")
              .trim();

            if (value.length > 2) return value;
          }

          current = current.parentElement;
        }

        return "";
      });

      if (existingValue) {
        console.log(
          `[OWNERSHIP TRANSFER] PAN Copy already exists: ${existingValue}. Skipping upload.`,
        );
        return true;
      }
    }

    return false;
  };

  for (let i = 0; i < uploads.length; i++) {
    const upload = uploads[i];
    const input = allFileInputs.nth(startIndex + i);

    if (upload.name === "PAN Copy" && (await isPanAlreadyUploaded())) {
      audit({
        step: "NEW_OWNER_PAN_COPY_SKIPPED",
        status: "PASS",
        reason: "Existing PAN document detected.",
      });
      continue;
    }

    if (!upload.file) {
      throw new Error(
        `${upload.name}: file path missing in TEST_DATA.ownershipTransfer.newOwner.`,
      );
    }

    const filePath = path.resolve(upload.file);

    if (!fs.existsSync(filePath)) {
      throw new Error(`${upload.name}: file not found: ${filePath}`);
    }

    await input.setInputFiles(filePath);

    await expect
      .poll(
        async () =>
          input.evaluate((element) => {
            const fileInput = element as HTMLInputElement;
            return fileInput.files?.[0]?.name ?? "";
          }),
        { timeout: 15000 },
      )
      .toBe(path.basename(filePath));

    console.log(
      `[OWNERSHIP TRANSFER] New Owner uploaded: ${upload.name} - ${path.basename(filePath)}`,
    );

    audit({
      step: `NEW_OWNER_${upload.name.toUpperCase().replace(/\s+/g, "_")}_UPLOADED`,
      status: "PASS",
      fileName: path.basename(filePath),
    });
  }

  audit({
    step: "Owner douuments uploaded",
    status: "PASS",
  });
}

export async function selectNewOwnerFromSearch(page: Page): Promise<void> {
  await step(page, "Ownership Transfer - New Owner Search", async () => {
    const ownershipData = (TEST_DATA as unknown as Record<string, any>)
      .ownershipTransfer ?? (TEST_DATA as unknown as Record<string, any>).ownerTransfer;
    const data = ownershipData?.newOwner ?? ownershipData?.newOwnerDetails;

    if (!data || typeof data !== "object") {
      throw new Error(
        "Ownership Transfer test data is missing newOwner/newOwnerDetails configuration.",
      );
    }

    const ownerName = String(data.name || "").trim();

    if (ownerName.length < 3) {
      throw new Error(" New Owners 3 characters inputs are requireds .");
    }

    const searchPrefix = ownerName.substring(0, 3);

    const headers = page.locator(ModuleSelectors.S0033);
    let ownerHeader: Locator | null = null;

    for (let i = 0; i < (await headers.count()); i++) {
      const candidate = headers.nth(i);
      const label = normalize(
        await candidate.innerText().catch(() => ""),
      );

      if (
        label.includes("new owner details") &&
        (await candidate.isVisible().catch(() => false))
      ) {
        ownerHeader = candidate;
        break;
      }
    }

    if (!ownerHeader) {
      throw new Error("New Owner Details expansion header not found.");
    }

    const panel = ownerHeader.locator(
      ModuleSelectors.S0034,
    );

    const isExpanded = async (): Promise<boolean> => {
      const aria = await ownerHeader!.getAttribute("aria-expanded");

      if (aria === "true") return true;
      if (aria === "false") return false;

      return panel.evaluate((element) =>
        element.classList.contains("mat-expanded"),
      );
    };

    if (!(await isExpanded())) {
      await ownerHeader.scrollIntoViewIfNeeded();

      await ownerHeader.click({
        timeout: 15000,
      });

      await expect
        .poll(isExpanded, {
          timeout: 20000,
          intervals: [300, 500, 1000],
          message: "New Owner Details panel did not expand.",
        })
        .toBe(true);
    }

    await expect(
      panel.locator(ModuleSelectors.S0035),
    ).toBeVisible({
      timeout: 15000,
    });

    await waitForUi(page);

    const searchIcon = panel.locator(
      ModuleSelectors.S0044,
    );

    await expect(searchIcon).toHaveCount(1, {
      timeout: 15000,
    });

    await searchIcon.scrollIntoViewIfNeeded();

    const popup = page
      .locator(DIALOG_SELECTOR)
      .filter({
        hasText: /add\s+owner\s+details/i,
      })
      .last();

    const popupOpened = async (): Promise<boolean> => {
      return popup.isVisible().catch(() => false);
    };

    console.log(
      "[OWNERSHIP TRANSFER] Found New Owner Search icon.",
    );

    const clickableParent = searchIcon.locator(
      ModuleSelectors.S0045,
    );

    if (
      (await clickableParent.count().catch(() => 0)) > 0 &&
      (await clickableParent.isVisible().catch(() => false))
    ) {
      console.log(
        "[OWNERSHIP TRANSFER] Clicking clickable parent of Search icon.",
      );

      await clickableParent.click({
        timeout: 15000,
      });
    } else {
      console.log(
        "[OWNERSHIP TRANSFER] Clicking Search icon directly.",
      );

      await searchIcon.click({
        timeout: 15000,
      });
    }

    await waitForUi(page);

    if (!(await popupOpened())) {
      console.log(
        "[OWNERSHIP TRANSFER] Popup not opened on first click. Retrying icon click.",
      );

      await expect(searchIcon).toBeVisible({
        timeout: 10000,
      });

      await searchIcon.click({
        timeout: 10000,
        force: true,
      });
    }

    await expect(popup).toBeVisible({
      timeout: 20000,
    });

    console.log(
      "[OWNERSHIP TRANSFER] Add Owner Details popup opened.",
    );

    const ownerNameInput = popup.locator(
      ModuleSelectors.S0046,
    ).first();

    await expect(ownerNameInput).toBeVisible({
      timeout: 15000,
    });

    await expect(ownerNameInput).toBeEnabled({
      timeout: 10000,
    });

    await ownerNameInput.fill(searchPrefix);

    await expect(ownerNameInput).toHaveValue(searchPrefix, {
      timeout: 10000,
    });

    console.log(
      `[OWNERSHIP TRANSFER] Searching owner with prefix: ${searchPrefix}`,
    );

    const searchButton = popup.getByRole("button", {
      name: /^search$/i,
    });

    await expect(searchButton).toBeVisible({
      timeout: 15000,
    });

    await expect(searchButton).toBeEnabled({
      timeout: 15000,
    });

    await searchButton.scrollIntoViewIfNeeded();

    await searchButton.click({
      timeout: 15000,
    });

    const configuredResultNumber = Number(
      process.env.OT_NEW_OWNER_RESULT_INDEX || "3",
    );

    if (
      !Number.isInteger(configuredResultNumber) ||
      configuredResultNumber < 1
    ) {
      throw new Error(
        `OT_NEW_OWNER_RESULT_INDEX must be a positive integer. Received: ${process.env.OT_NEW_OWNER_RESULT_INDEX}`,
      );
    }

    const selectedRecordIndex = configuredResultNumber - 1;
    const selectedRow = popup.locator(ModuleSelectors.S0047).nth(selectedRecordIndex);
    const selectedRowNumber = configuredResultNumber;

    await expect
      .poll(
        async () => {
          if (!(await popupOpened())) return false;

          const rows = popup.locator(ModuleSelectors.S0047);
          const count = await rows.count().catch(() => 0);

          if (count < selectedRowNumber) return false;

          const rowText = normalize(
            await rows.nth(selectedRecordIndex).innerText().catch(() => ""),
          );

          return (
            rowText.length > 0 &&
            !/no records found|no data available|no matching records/i.test(
              rowText,
            )
          );
        },
        {
          timeout: 30000,
          intervals: [500, 1000],
          message: `New Owner search did not return result number ${selectedRowNumber}.`,
        },
      )
      .toBe(true);

    await expect(selectedRow).toBeVisible({
      timeout: 15000,
    });

    const selectedCheckbox = selectedRow
      .locator(
        ModuleSelectors.S0048,
      )
      .first();

    await expect(selectedCheckbox).toBeVisible({
      timeout: 15000,
    });

    const checkboxType = await selectedCheckbox.getAttribute("type");

    if (
      checkboxType === "checkbox" ||
      checkboxType === "radio"
    ) {
      if (!(await selectedCheckbox.isChecked())) {
        await selectedCheckbox.check({
          force: true,
          timeout: 10000,
        });
      }

      await expect(selectedCheckbox).toBeChecked({
        timeout: 10000,
      });
    } else {
      const ariaChecked = await selectedCheckbox.getAttribute(
        "aria-checked",
      );

      if (ariaChecked !== "true") {
        await selectedCheckbox.click({
          force: true,
          timeout: 10000,
        });
      }

      await expect(selectedCheckbox).toHaveAttribute(
        "aria-checked",
        "true",
        {
          timeout: 10000,
        },
      );
    }

    console.log(
      `[OWNERSHIP TRANSFER] Owner search result ${selectedRowNumber} checkbox selected.`,
    );

    const submitButton = popup.getByRole("button", {
      name: /^submit$/i,
    });

    await expect(submitButton).toBeVisible({
      timeout: 15000,
    });

    await expect(submitButton).toBeEnabled({
      timeout: 15000,
    });

    await submitButton.scrollIntoViewIfNeeded();

    await submitButton.click({
      timeout: 15000,
    });

    await expect(popup).toBeHidden({
      timeout: 20000,
    });

    await waitForUi(page);

    console.log(
      "[OWNERSHIP TRANSFER] Owner selected and popup submitted successfully.",
    );

    audit({
      step: "NEW_OWNER_SEARCH_COMPLETED",
      status: "PASS",
      searchPrefix,
      selectedRecordIndex,
      selectedRecordNumber: selectedRowNumber,
      url: page.url(),
    });
  });
}

export async function submitOwnershipTransferWithEsign(page: Page): Promise<void> {
  const esignSubmitButton = page.getByRole("button", {
    name: /^\s*E-Sign\s*&\s*Submit\s*$/i,
  });

  await expect(esignSubmitButton).toHaveCount(1, {
    timeout: 15000,
  });

  await expect(esignSubmitButton).toBeVisible();
  await expect(esignSubmitButton).toBeEnabled();

  await esignSubmitButton.scrollIntoViewIfNeeded();

  console.log("[OWNERSHIP TRANSFER] Clicking E-Sign & Submit.");

  await esignSubmitButton.click({
    timeout: 20000,
  });

  console.log("[OWNERSHIP TRANSFER] Starting CDAC e-Sign flow.");

  await completeEsignFlow(page);

  console.log("[OWNERSHIP TRANSFER] e-Sign flow completed.");
}

export async function processOwnershipTransferDetails(page: Page): Promise<void> {
  await step(page, "Ownership Transfer - Select Title", async () => {
    await selectOwnershipTransferTitleDetails(page);
  });

  await step(page, "Ownership Transfer - Existing Owner Category", async () => {
    await selectExistingOwnerCategory(page);
  });

  await step(
    page,
    "Ownership Transfer - Existing Owner Documents",
    async () => {
      await uploadExistingOwnerDocuments(page);
      await waitForUi(page);
    },
  );

  audit({
    step: "OWNERSHIP_TRANSFER_EXISTING_OWNER_STAGE_COMPLETED",
    status: "PASS",
    stoppedBefore: "New Owner Details",
    url: page.url(),
  });
}

export type LegalHeirUpload = {
  key: string;
  label: string;
  aliases: RegExp[];
  maxSize: number;
  extensions: string[];
  environmentVariable: string;
};

export type LegalHeirResolvedUpload = LegalHeirUpload & {
  filePath: string;
  fileName: string;
  fileSize: number;
};

export function legalHeirNormalize(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

export function legalHeirExtractPath(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim();

  if (value && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    for (const key of ["path", "filePath", "file", "document", "value"]) {
      const candidate = record[key];
      if (typeof candidate === "string" && candidate.trim()) {
        return candidate.trim();
      }
    }
  }

  return undefined;
}

export function legalHeirFindDataPath(
  source: unknown,
  aliases: RegExp[],
): string | undefined {
  const matches: string[] = [];

  const visit = (value: unknown): void => {
    if (!value || typeof value !== "object") return;

    if (Array.isArray(value)) {
      for (const item of value) visit(item);
      return;
    }

    for (const [key, item] of Object.entries(
      value as Record<string, unknown>,
    )) {
      const matchesKey = aliases.some((pattern) => {
        pattern.lastIndex = 0;
        return pattern.test(key);
      });

      if (matchesKey) {
        const candidate = legalHeirExtractPath(item);
        if (candidate) matches.push(candidate);
      }

      if (item && typeof item === "object") visit(item);
    }
  };

  visit(source);

  const unique = [...new Set(matches)];
  if (unique.length > 1) {
    throw new Error(
      `Legal Heir testdata is ambiguous. Multiple values match: ${aliases
        .map((pattern) => pattern.source)
        .join(
          ", ",
        )}. Put the intended file under TEST_DATA.ownershipTransfer.legalHeir or set its environment variable.`,
    );
  }

  return unique[0];
}

export function resolveLegalHeirUploads(): LegalHeirResolvedUpload[] {
  const root = TEST_DATA as unknown as Record<string, unknown>;

  const ownershipData =
    (root.ownershipTransfer as Record<string, unknown> | undefined) ??
    (root.ownerTransfer as Record<string, unknown> | undefined);

  if (!ownershipData) {
    throw new Error(
      "TEST_DATA.ownershipTransfer is missing. Legal Heir documents must be configured in the existing ownershipTransfer testdata.",
    );
  }

  const legalHeirData =
    (ownershipData.legalHeir as Record<string, unknown> | undefined) ??
    (ownershipData.legalHeirDocuments as Record<string, unknown> | undefined) ??
    (ownershipData.documents as Record<string, unknown> | undefined);

  const uploads: LegalHeirUpload[] = [
    {
      key: "legalHeirCertificate",
      label: "Legal Heir Certificate",
      aliases: [
        /^legalHeirCertificate$/i,
        /^legalHeirCert(ificate)?Document$/i,
        /^legalHeirDocument$/i,
        /^heirCertificate$/i,
      ],
      maxSize: 5 * 1024 * 1024,
      extensions: [".jpg", ".jpeg", ".pdf", ".png"],
      environmentVariable: "OT_LEGAL_HEIR_CERTIFICATE",
    },
    {
      key: "deathCertificate",
      label: "Death Certificate",
      aliases: [/^deathCertificate$/i, /^deathCert(ificate)?Document$/i],
      maxSize: 2 * 1024 * 1024,
      extensions: [".jpg", ".jpeg", ".pdf", ".png"],
      environmentVariable: "OT_DEATH_CERTIFICATE",
    },
    {
      key: "stakeholderNoc",
      label: "NOC by all stakeholders",
      aliases: [
        /^stakeholderNoc$/i,
        /^nocByAllStakeholders$/i,
        /^familyNoc$/i,
        /^noObjectionCertificate$/i,
        /^nocDocument$/i,
      ],
      maxSize: 5 * 1024 * 1024,
      extensions: [".jpg", ".jpeg", ".pdf", ".png"],
      environmentVariable: "OT_LEGAL_HEIR_NOC",
    },
    {
      key: "registrationCertificateOrLossAffidavit",
      label: "Upload OCR / Loss Affidavit",
      aliases: [
        /^registrationCertificateOrLossAffidavit$/i,
        /^originalCertificateOfRegistration$/i,
        /^registrationCertificate$/i,
        /^ocrDocument$/i,
        /^lossAffidavit$/i,
        /^registrationOrLossAffidavit$/i,
      ],
      maxSize: 2 * 1024 * 1024,
      extensions: [".pdf", ".jpg"],
      environmentVariable: "OT_LEGAL_HEIR_OCR_OR_LOSS_AFFIDAVIT",
    },
    {
      key: "otherRelevantDocument",
      label: "Any Other Supporting Document",
      aliases: [
        /^otherRelevantDocument$/i,
        /^otherRelevantDocuments$/i,
        /^otherDocuments$/i,
        /^aadharCard$/i,
        /^aadhaarCard$/i,
      ],
      maxSize: 2 * 1024 * 1024,
      extensions: [".jpg", ".jpeg", ".pdf", ".png"],
      environmentVariable: "OT_LEGAL_HEIR_OTHER_DOCUMENT",
    },
  ];

  const resolved = uploads.map((upload) => {
    const fromEnvironment = process.env[upload.environmentVariable]?.trim();

    const directValue = legalHeirData?.[upload.key];
    const fromLegalHeirData =
      typeof directValue === "string" && directValue.trim()
        ? directValue.trim()
        : legalHeirData
          ? legalHeirFindDataPath(legalHeirData, upload.aliases)
          : undefined;

    const fromOwnershipData =
      fromLegalHeirData ?? legalHeirFindDataPath(ownershipData, upload.aliases);

    const configuredPath = fromEnvironment || fromOwnershipData;

    if (!configuredPath) {
      if (upload.key === "registrationCertificateOrLossAffidavit") {
        return null;
      }

      throw new Error(
        `${upload.label}: no file path found. Add a matching property under TEST_DATA.ownershipTransfer.legalHeir or set ${upload.environmentVariable}.`,
      );
    }

    const filePath = path.resolve(process.cwd(), configuredPath);

    if (!fs.existsSync(filePath)) {
      throw new Error(
        `${upload.label}: configured file does not exist: ${filePath}`,
      );
    }

    const stats = fs.statSync(filePath);
    const extension = path.extname(filePath).toLowerCase();

    if (!stats.isFile() || stats.size <= 0) {
      throw new Error(
        `${upload.label}: configured path is not a non-empty file: ${filePath}`,
      );
    }

    if (!upload.extensions.includes(extension)) {
      throw new Error(
        `${upload.label}: unsupported file extension "${extension}". Allowed: ${upload.extensions.join(", ")}`,
      );
    }

    if (stats.size > upload.maxSize) {
      throw new Error(
        `${upload.label}: file size ${(stats.size / 1024 / 1024).toFixed(2)} MB exceeds the ${upload.maxSize / 1024 / 1024} MB limit.`,
      );
    }

    return {
      ...upload,
      filePath,
      fileName: path.basename(filePath),
      fileSize: stats.size,
    };
  });

  return resolved.filter(
    (upload): upload is LegalHeirResolvedUpload => upload !== null,
  );
}

export async function legalHeirDialog(
  page: Page,
  heading: RegExp,
  description: string,
): Promise<Locator> {
  const dialogs = page.locator(DIALOG_SELECTOR).filter({ hasText: heading });
  await expect
    .poll(async () => dialogs.count(), {
      timeout: TIMEOUT,
      intervals: [250, 500, 1000],
      message: `${description} should appear`,
    })
    .toBeGreaterThan(0);

  const visible: Locator[] = [];
  for (let index = 0; index < (await dialogs.count()); index++) {
    const dialog = dialogs.nth(index);
    if (await dialog.isVisible().catch(() => false)) visible.push(dialog);
  }

  if (visible.length !== 1) {
    throw new Error(
      `${description}: expected exactly one visible matching dialog, found ${visible.length}.`,
    );
  }

  return visible[0];
}

export async function selectLegalHeirChecklist(page: Page): Promise<void> {
  const popup = await legalHeirDialog(
    page,
    /checklist for ownership transfer/i,
    "Ownership Transfer checklist",
  );

  const checkboxes = popup.getByRole("checkbox");
  await expect(checkboxes).toHaveCount(4, { timeout: TIMEOUT });

  for (let index = 0; index < 4; index++) {
    const checkbox = checkboxes.nth(index);
    await expect(checkbox).toBeVisible({ timeout: TIMEOUT });

    if (!(await checkbox.isChecked())) {
      await checkbox.check({ timeout: 10000 });
    }

    await expect(checkbox).toBeChecked({ timeout: 10000 });
  }

  const readButton = popup.getByRole("button", {
    name: /i have read the instructions and checklist/i,
  });

  await expect(readButton).toBeVisible({ timeout: TIMEOUT });
  await expect(readButton).toBeEnabled({ timeout: TIMEOUT });
  await readButton.click({ timeout: 15000 });

  await expect(popup).toBeHidden({ timeout: 20000 });
  await waitForUi(page);

  audit({
    step: "OWNER TRANSFER_LEGAL_HEIR_COMPLETED",
    status: "PASS",
    checkboxCount: 4,
    url: page.url(),
  });
}

export async function acknowledgeLegalHeirDocuments(page: Page): Promise<void> {
  const popup = await legalHeirDialog(
    page,
    /ownership transfer to legal heir/i,
    "Legal Heir document information",
  );

  const requiredDocumentLabels = [
    /legal heir certificate/i,
    /death certificate/i,
    /noc by all stakeholders/i,
    /original certificate of registration/i,
    /any other relevant documents/i,
  ];

  for (const label of requiredDocumentLabels) {
    await expect(popup.getByText(label).first()).toBeVisible({
      timeout: TIMEOUT,
    });
  }

  const acknowledge = popup.getByRole("button", {
    name: /^acknowledge$/i,
  });

  await expect(acknowledge).toBeVisible({ timeout: TIMEOUT });
  await expect(acknowledge).toBeEnabled({ timeout: TIMEOUT });
  await acknowledge.click({ timeout: 15000 });

  await expect(popup).toBeHidden({ timeout: 20000 });
  await waitForUi(page);

  await expect(
    page
      .getByText(
        /does the deceased owner have a profile on the press sewa portal/i,
      )
      .first(),
  ).toBeVisible({ timeout: TIMEOUT });

  audit({
    step: "LEGAL_HEIR_DOCUMENT_INFORMATION_ACKNOWLEDGED",
    status: "PASS",
    url: page.url(),
  });
}

export async function selectDeceasedOwnerProfileYes(page: Page): Promise<void> {
  const question = page
    .getByText(
      /does the deceased owner have a profile on the press sewa portal/i,
    )
    .first();

  await expect(question).toBeVisible({ timeout: TIMEOUT });

  const questionContainer = question.locator(
    ModuleSelectors.S0049,
  );

  let radioScope = questionContainer;
  if ((await questionContainer.count().catch(() => 0)) !== 1) {
    throw new Error(
      "Could not uniquely identify the deceased-owner profile question container containing its radio buttons.",
    );
  }

  const radios = radioScope.getByRole("radio");
  const radioCount = await radios.count();

  if (radioCount !== 2) {
    throw new Error(
      `Deceased-owner profile question: expected exactly Yes and No radio buttons, found ${radioCount}.`,
    );
  }

  const yesCandidates = radioScope.getByRole("radio", { name: /^yes$/i });
  await expect(yesCandidates).toHaveCount(1);

  const yesRadio = yesCandidates.first();
  await expect(yesRadio).toBeVisible({ timeout: TIMEOUT });

  if (!(await yesRadio.isChecked())) {
    await yesRadio.check({ timeout: 10000 });
  }

  await expect(yesRadio).toBeChecked({ timeout: 10000 });
  await waitForUi(page);

  audit({
    step: "LEGAL_HEIR_DECEASED_OWNER_PROFILE",
    status: "PASS",
    selected: "YES",
    url: page.url(),
  });
}

export async function locateLegalHeirUploadInput(
  page: Page,
  documentLabel: string,
): Promise<Locator> {
  const allInputs = page.locator(ModuleSelectors.S0039);
  const matches: Locator[] = [];

  for (let index = 0; index < (await allInputs.count()); index++) {
    const input = allInputs.nth(index);

    const belongsToDocument = await input
      .evaluate((element, requestedLabel) => {
        const normalizeText = (value: string) =>
          value.replace(/\s+/g, " ").trim().toLowerCase();

        const expected = normalizeText(requestedLabel);
        let current = element.parentElement;

        for (let depth = 0; current && depth < 10; depth++) {
          const text = normalizeText(
            (current as HTMLElement).innerText || current.textContent || "",
          );
          const fileInputCount =
            current.querySelectorAll('input[type="file"]').length;

          if (fileInputCount === 1 && text.includes(expected)) {
            return true;
          }

          current = current.parentElement;
        }

        return false;
      }, documentLabel)
      .catch(() => false);

    if (belongsToDocument) matches.push(input);
  }

  if (matches.length !== 1) {
    const diagnostic = await page
      .locator(ModuleSelectors.S0004)
      .innerText()
      .catch(() => "");
    throw new Error(
      `${documentLabel}: expected exactly one file input in its own document row/container, found ${matches.length}. Visible form text: ${diagnostic.replace(/\s+/g, " ").slice(0, 1800)}`,
    );
  }

  return matches[0];
}

export async function uploadLegalHeirDocuments(page: Page): Promise<void> {
  await expect(
    page.getByText(/document to be uploaded by legal heir/i).first(),
  ).toBeVisible({ timeout: TIMEOUT });

  const allUploads = resolveLegalHeirUploads();

  const titleDetailsText = legalHeirNormalize(
    await page
      .locator(ModuleSelectors.S0004)
      .innerText()
      .catch(() => ""),
  );

  const hasMappedTitle = !/title details[\s\S]*?no record found/i.test(
    titleDetailsText,
  );

  const uploads = allUploads.filter(
    (upload) =>
      upload.key !== "registrationCertificateOrLossAffidavit" || hasMappedTitle,
  );

  if (!hasMappedTitle) {
    console.log(
      "[LEGAL HEIR] OCR / Loss Affidavit upload skipped because Title Details has no mapped title record and the upload control is unavailable.",
    );

    audit({
      step: "LEGAL_HEIR_OCR_UPLOAD",
      status: "SKIPPED",
      reason: "No mapped title record in Title Details.",
    });
  }
  const uploaded: Array<{ label: string; fileName: string; size: number }> = [];

  for (const upload of uploads) {
    const input = await locateLegalHeirUploadInput(page, upload.label);

    await input.setInputFiles(upload.filePath, { timeout: 15000 });

    await expect
      .poll(
        async () =>
          input.evaluate((element) => {
            const fileInput = element as HTMLInputElement;
            return fileInput.files?.[0]?.name ?? "";
          }),
        {
          timeout: 15000,
          intervals: [250, 500],
          message: `${upload.label}: browser did not retain the selected file.`,
        },
      )
      .toBe(upload.fileName);

    await waitForUi(page);

    const selectedFile = await input.evaluate((element) => {
      const fileInput = element as HTMLInputElement;
      const file = fileInput.files?.[0];
      return file
        ? { name: file.name, size: file.size, type: file.type }
        : null;
    });

    if (
      !selectedFile ||
      selectedFile.name !== upload.fileName ||
      selectedFile.size !== upload.fileSize
    ) {
      throw new Error(
        `${upload.label}: selected-file verification failed. Expected ${upload.fileName} (${upload.fileSize} bytes), received ${JSON.stringify(selectedFile)}.`,
      );
    }

    uploaded.push({
      label: upload.label,
      fileName: upload.fileName,
      size: upload.fileSize,
    });

    audit({
      step: `LEGAL_HEIR_UPLOAD_${upload.key.toUpperCase()}`,
      status: "PASS",
      fileName: upload.fileName,
      fileSize: upload.fileSize,
      verification: "file input retains expected file name and size",
    });

    console.log(
      `[LEGAL HEIR] Selected and verified ${upload.label}: ${upload.fileName}`,
    );
  }

  if (uploaded.length !== uploads.length) {
    throw new Error(
      `Legal Heir upload verification incomplete: ${uploaded.length}/${uploads.length} documents selected.`,
    );
  }

  audit({
    step: "LEGAL_HEIR_ALL_DOCUMENTS_SELECTED",
    status: "PASS",
    total: uploaded.length,
    documents: uploaded,
    note: "Browser file-input selection verified; server-side upload completion depends on the portal's upload response/UI.",
  });

  await waitForUi(page);
}

export async function verifyLegalHeirPaymentStage(page: Page): Promise<void> {
  await expect
    .poll(
      async () => {
        const body = legalHeirNormalize(
          await page
            .locator(ModuleSelectors.S0004)
            .innerText()
            .catch(() => ""),
        );
        const url = page.url();

        const paymentMarker =
          /\b(payment|payment fee|fee details|payment gateway|transaction|order summary|pay now)\b/i.test(
            body,
          );
        const paymentRoute = /payment|fee|transaction|checkout/i.test(url);

        return paymentMarker || paymentRoute;
      },
      {
        timeout: 45000,
        intervals: [500, 1000, 1500],
        message:
          "After clicking Proceed for the Payment Fee, the payment stage/route was not detected.",
      },
    )
    .toBe(true);
}

export async function uploadLegalHeirOcrLossAffidavit(page: Page): Promise<void> {
  const uploads = resolveLegalHeirUploads();

  const ocrUpload = uploads.find(
    (upload) => upload.key === "registrationCertificateOrLossAffidavit",
  );

  if (!ocrUpload) {
    throw new Error(
      "Legal Heir OCR / Loss Affidavit: file path is not configured. Add registrationCertificateOrLossAffidavit under TEST_DATA.ownershipTransfer.legalHeir or set OT_LEGAL_HEIR_OCR_OR_LOSS_AFFIDAVIT.",
    );
  }

  const titleDetailsHeading = page.getByText(ModuleSelectors.S0050, {
    exact: true,
  });

  await expect(titleDetailsHeading).toBeVisible({
    timeout: 20000,
  });

  await expect(page.getByText(/Upload OCR\s*\/\s*Loss Affidavit/i)).toBeVisible(
    {
      timeout: 15000,
    },
  );

  const allFileInputs = page.locator(ModuleSelectors.S0039);

  await expect
    .poll(async () => await allFileInputs.count(), {
      timeout: 15000,
      intervals: [300, 600, 1000],
      message:
        "Legal Heir OCR / Loss Affidavit file input was not rendered after title mapping.",
    })
    .toBeGreaterThanOrEqual(5);

  const inputCount = await allFileInputs.count();
  const fileInput = allFileInputs.nth(inputCount - 1);

  const inputDetails = await fileInput.evaluate((element) => {
    const input = element as HTMLInputElement;

    return {
      type: input.type,
      accept: input.accept,
      multiple: input.multiple,
      disabled: input.disabled,
      parentText:
        (input.parentElement?.parentElement as HTMLElement | null)?.innerText ??
        "",
    };
  });

  if (inputDetails.disabled) {
    throw new Error(
      "Legal Heir OCR / Loss Affidavit upload input is disabled.",
    );
  }

  console.log(
    `[LEGAL HEIR] OCR upload input located. Total file inputs: ${inputCount}`,
  );

  console.log(
    `[LEGAL HEIR] OCR upload input details: ${JSON.stringify(inputDetails)}`,
  );

  await fileInput.setInputFiles(ocrUpload.filePath, {
    timeout: 20000,
  });

  await expect
    .poll(
      async () =>
        fileInput.evaluate((element) => {
          const input = element as HTMLInputElement;
          return input.files?.[0]?.name ?? "";
        }),
      {
        timeout: 15000,
        intervals: [300, 600, 1000],
        message: "Legal Heir OCR / Loss Affidavit file was not selected.",
      },
    )
    .toBe(ocrUpload.fileName);

  const selectedFile = await fileInput.evaluate((element) => {
    const file = (element as HTMLInputElement).files?.[0];

    return file
      ? {
          name: file.name,
          size: file.size,
          type: file.type,
        }
      : null;
  });

  if (
    !selectedFile ||
    selectedFile.name !== ocrUpload.fileName ||
    selectedFile.size !== ocrUpload.fileSize
  ) {
    throw new Error(
      `Legal Heir OCR / Loss Affidavit verification failed. Expected ${ocrUpload.fileName} (${ocrUpload.fileSize} bytes), received ${JSON.stringify(selectedFile)}.`,
    );
  }

  await waitForUi(page);

  audit({
    step: "LEGAL_HEIR_OCR_OR_LOSS_AFFIDAVIT_UPLOAD",
    status: "PASS",
    fileName: ocrUpload.fileName,
    fileSize: ocrUpload.fileSize,
    totalFileInputs: inputCount,
    verification: "OCR / Loss Affidavit file selected and verified.",
  });

  console.log(
    `[LEGAL HEIR] OCR / Loss Affidavit selected successfully: ${ocrUpload.fileName}`,
  );
}

export async function uploadLegalHeirOcrLossAffidavitAfterTitleSearch(
  page: Page,
): Promise<void> {
  const uploads = resolveLegalHeirUploads();

  const ocrUpload = uploads.find(
    (upload) => upload.key === "registrationCertificateOrLossAffidavit",
  );

  if (!ocrUpload) {
    throw new Error(
      "OCR / Loss Affidavit: upload configuration was not found.",
    );
  }

  const fileName = ocrUpload.filePath.split(/[\\/]/).pop() ?? "";

  if (!/\.(jpg|jpeg|png|pdf)$/i.test(fileName)) {
    throw new Error(`OCR / Loss Affidavit: unsupported file type: ${fileName}`);
  }

  const fs = await import("fs/promises");
  const fileStats = await fs.stat(ocrUpload.filePath);

  if (fileStats.size > 2 * 1024 * 1024) {
    throw new Error(
      `OCR / Loss Affidavit: file exceeds the 2 MB limit: ${fileName}`,
    );
  }

  console.log(`[LEGAL HEIR] Starting OCR / Loss Affidavit upload: ${fileName}`);

  const titleDetailsHeading = page.getByText(ModuleSelectors.S0050, {
    exact: true,
  });

  await expect(titleDetailsHeading).toBeVisible({ timeout: 15000 });

  const certificateNameInput = page.locator(
    ModuleSelectors.S0051,
  );

  await expect
    .poll(async () => certificateNameInput.count(), {
      timeout: 15000,
      intervals: [300, 600, 1000],
      message: "OCR / Loss Affidavit: certificateName field was not rendered.",
    })
    .toBe(1);

  const titleRow = certificateNameInput.locator(ModuleSelectors.S0052);

  if (
    (await titleRow.count()) !== 1 ||
    !(await titleRow.isVisible().catch(() => false))
  ) {
    throw new Error(
      "OCR / Loss Affidavit: certificateName field is not associated with a visible title row.",
    );
  }

  const fileInput = certificateNameInput
    .locator(ModuleSelectors.S0054)
    .locator(ModuleSelectors.S0053);

  const fileInputCount = await fileInput.count();

  if (fileInputCount !== 1) {
    throw new Error(
      `OCR / Loss Affidavit: expected one file input beside certificateName, found ${fileInputCount}.`,
    );
  }

  await fileInput.setInputFiles(ocrUpload.filePath);

  await expect
    .poll(
      async () =>
        fileInput.evaluate((element: HTMLInputElement) => {
          const file = element.files?.[0];

          return file
            ? {
                name: file.name,
                size: file.size,
              }
            : null;
        }),
      {
        timeout: 15000,
        intervals: [300, 600, 1000],
        message: "OCR / Loss Affidavit file was not selected.",
      },
    )
    .toEqual({
      name: fileName,
      size: fileStats.size,
    });

  await expect(certificateNameInput).toHaveValue(fileName, {
    timeout: 15000,
  });

  const selectedFile = await fileInput.evaluate((element: HTMLInputElement) => {
    const file = element.files?.[0];

    return file
      ? {
          name: file.name,
          size: file.size,
          type: file.type,
        }
      : null;
  });

  if (
    !selectedFile ||
    selectedFile.name !== fileName ||
    selectedFile.size !== fileStats.size
  ) {
    throw new Error(
      `OCR / Loss Affidavit: selected file verification failed. Details: ${JSON.stringify(selectedFile)}`,
    );
  }

  await waitForUi(page);

  audit({
    step: "LEGAL_HEIR_OCR_OR_LOSS_AFFIDAVIT_AFTER_TITLE_SEARCH",
    status: "PASS",
    fileName,
    fileSize: fileStats.size,
    verification:
      "Visible title row, associated certificate field, and selected file verified.",
  });

  console.log(
    `[LEGAL HEIR] OCR / Loss Affidavit selected successfully: ${fileName}`,
  );
}

export async function completeOwnershipTransferLegalHeirFlow(
  page: Page,
  testInfo: TestInfo,
): Promise<void> {
  testInfo.setTimeout(600000);

  await step(page, "Legal Heir - Login", async () => {
    
    await login(page);
    await closeRealDialogs(page);
    await waitForUi(page);
  });

  await step(page, "Legal Heir - Open Dashboard", async () => {
    await openDashboard(page);
    await waitForUi(page);
  });

  await step(page, "Legal Heir - Open Registration", async () => {
    const ownershipTile = page.getByText(/^Ownership Transfer Legal Heir$/i);

    const tileAlreadyVisible = await ownershipTile
      .first()
      .isVisible()
      .catch(() => false);

    if (tileAlreadyVisible) {
      return;
    }

    await clickText(page, "Registration", true);
    await waitForUi(page);

    await expect
      .poll(
        async () => {
          const tileVisible = await ownershipTile
            .first()
            .isVisible()
            .catch(() => false);

          const bodyText = await page
            .locator(ModuleSelectors.S0004)
            .innerText()
            .catch(() => "");

          return tileVisible || /ownership transfer legal heir/i.test(bodyText);
        },
        {
          timeout: 20000,
          intervals: [300, 600, 1000],
          message:
            "Registration navigation did not expose the Ownership Transfer Legal Heir module.",
        },
      )
      .toBe(true);
  });

  await step(
    page,
    "Legal Heir - Open Ownership Transfer Legal Heir",
    async () => {
      const applyButton = page.getByRole("button", {
        name: /apply\s+for\s+ownership\s+transfer/i,
      });

      if (await applyButton.isVisible().catch(() => false)) {
        return;
      }

      const tileHeading = page.getByText(/^Ownership Transfer Legal Heir$/i);

      const tileMatches: Locator[] = [];

      for (let i = 0; i < (await tileHeading.count().catch(() => 0)); i++) {
        const heading = tileHeading.nth(i);

        if (!(await heading.isVisible().catch(() => false))) {
          continue;
        }

        const card = heading.locator(
          ModuleSelectors.S0055,
        );

        if (
          (await card.count().catch(() => 0)) === 1 &&
          (await card.isVisible().catch(() => false))
        ) {
          tileMatches.push(card);
        }
      }

      if (tileMatches.length !== 1) {
        throw new Error(
          `Ownership Transfer Legal Heir: expected one visible dashboard tile, found ${tileMatches.length}.`,
        );
      }

      const tile = tileMatches[0];

      await tile.scrollIntoViewIfNeeded();

      const clickableAncestor = tile.locator(
        ModuleSelectors.S0056,
      );

      if (
        (await clickableAncestor.count().catch(() => 0)) === 1 &&
        (await clickableAncestor.isVisible().catch(() => false))
      ) {
        await clickableAncestor.click({ timeout: 15000 });
      } else {
        await tile.click({ timeout: 15000 });
      }

      await waitForUi(page);

      await expect(applyButton).toBeVisible({
        timeout: 30000,
      });
    },
  );

  await step(page, "Legal Heir - Apply for Ownership Transfer", async () => {
    await clickVisibleButton(
      page,
      /apply\s+for\s+ownership\s+transfer/i,
      "Apply for Ownership Transfer",
    );

    await legalHeirDialog(
      page,
      /checklist for ownership transfer/i,
      "Ownership Transfer checklist",
    );
  });

  await step(page, "Legal Heir - Complete Checklist", async () => {
    await selectLegalHeirChecklist(page);
    await waitForUi(page);
  });

  await step(
    page,
    "Legal Heir - Acknowledge Document Information",
    async () => {
      await acknowledgeLegalHeirDocuments(page);
      await waitForUi(page);
    },
  );

  await step(
    page,
    "Legal Heir - Select Deceased Owner Profile Yes",
    async () => {
      await selectDeceasedOwnerProfileYes(page);
      await waitForUi(page);
    },
  );

  await step(page, "Legal Heir - Upload Mandatory Documents", async () => {
    await uploadLegalHeirDocuments(page);
    await waitForUi(page);
  });

  await step(page, "Legal Heir - Map Title Details", async () => {
    const titleDetailsHeading = page.getByText(ModuleSelectors.S0050, {
      exact: true,
    });

    await expect(titleDetailsHeading).toBeVisible({
      timeout: 20000,
    });

    const searchIcon = page.locator(ModuleSelectors.S0057);

    await expect(searchIcon).toHaveCount(1, {
      timeout: 15000,
    });

    await expect(searchIcon).toBeVisible({
      timeout: 15000,
    });

    await searchIcon.scrollIntoViewIfNeeded();

    await searchIcon.click({
      timeout: 15000,
    });

    const searchHeading = page.getByText(ModuleSelectors.S0058, {
      exact: true,
    });

    await expect(searchHeading).toBeVisible({
      timeout: 20000,
    });

    const searchDialog = searchHeading.locator(
      ModuleSelectors.S0059,
    );

    await expect(searchDialog).toBeVisible({
      timeout: 15000,
    });

    const titleInput = searchDialog.locator(ModuleSelectors.S0060).first();

    await expect(titleInput).toBeVisible({
      timeout: 15000,
    });

    await titleInput.fill("tit");

    await expect(titleInput).toHaveValue("tit");

    const searchButton = searchDialog.getByRole("button", {
      name: /^Search$/i,
    });

    await expect(searchButton).toBeVisible({
      timeout: 15000,
    });

    await expect(searchButton).toBeEnabled();

    await searchButton.click({
      timeout: 15000,
    });

    const resultTable = searchDialog.locator(ModuleSelectors.S0061).first();

    await expect(resultTable).toBeVisible({
      timeout: 20000,
    });

    const resultRows = resultTable.locator(ModuleSelectors.S0047);

    await expect
      .poll(
        async () => {
          const rowCount = await resultRows.count();
          const tableText = await resultTable.innerText().catch(() => "");

          return (
            rowCount > 0 && !/no record found|no records found/i.test(tableText)
          );
        },
        {
          timeout: 20000,
          intervals: [300, 600, 1000],
          message: "No title records were returned for search prefix tit.",
        },
      )
      .toBe(true);

    let selectedRowIndex = -1;
    let selectedControlType = "";

    const rowCount = await resultRows.count();

    for (let rowIndex = 0; rowIndex < rowCount; rowIndex++) {
      const row = resultRows.nth(rowIndex);

      if (!(await row.isVisible().catch(() => false))) {
        continue;
      }

      const nativeInputs = row.locator(
        ModuleSelectors.S0062,
      );

      const nativeCount = await nativeInputs.count();

      for (let controlIndex = 0; controlIndex < nativeCount; controlIndex++) {
        const control = nativeInputs.nth(controlIndex);

        if (!(await control.isEnabled().catch(() => false))) {
          continue;
        }

        const alreadyChecked = await control.isChecked().catch(() => false);

        if (!alreadyChecked) {
          await control
            .check({ force: true, timeout: 5000 })
            .catch(() => undefined);
        }

        if (await control.isChecked().catch(() => false)) {
          selectedRowIndex = rowIndex;
          selectedControlType = "native radio/checkbox";
          break;
        }
      }

      if (selectedRowIndex !== -1) {
        break;
      }

      const materialControls = row.locator(
        ModuleSelectors.S0063,
      );

      const materialCount = await materialControls.count();

      for (let controlIndex = 0; controlIndex < materialCount; controlIndex++) {
        const control = materialControls.nth(controlIndex);

        if (
          !(await control.isVisible().catch(() => false)) ||
          !(await control.isEnabled().catch(() => false))
        ) {
          continue;
        }

        const nestedInput = control.locator(
          ModuleSelectors.S0062,
        );

        if ((await nestedInput.count()) > 0) {
          const nested = nestedInput.first();

          if (!(await nested.isChecked().catch(() => false))) {
            await nested
              .check({ force: true, timeout: 5000 })
              .catch(() => undefined);
          }

          if (await nested.isChecked().catch(() => false)) {
            selectedRowIndex = rowIndex;
            selectedControlType = "Angular Material nested input";
            break;
          }
        }

        const alreadySelected = await control
          .evaluate((element) => {
            return (
              element.getAttribute("aria-checked") === "true" ||
              element.classList.contains("mat-mdc-radio-checked") ||
              element.classList.contains("mat-mdc-checkbox-checked") ||
              element.classList.contains("mat-radio-checked") ||
              element.classList.contains("mat-checkbox-checked")
            );
          })
          .catch(() => false);

        if (!alreadySelected) {
          await control.click({ timeout: 5000 }).catch(() => undefined);
        }

        const isSelected = await control
          .evaluate((element) => {
            return (
              element.getAttribute("aria-checked") === "true" ||
              element.classList.contains("mat-mdc-radio-checked") ||
              element.classList.contains("mat-mdc-checkbox-checked") ||
              element.classList.contains("mat-radio-checked") ||
              element.classList.contains("mat-checkbox-checked") ||
              element.querySelector(
                'input[type="radio"]:checked, input[type="checkbox"]:checked',
              ) !== null
            );
          })
          .catch(() => false);

        if (isSelected) {
          selectedRowIndex = rowIndex;
          selectedControlType = "Angular Material selection";
          break;
        }
      }

      if (selectedRowIndex !== -1) {
        break;
      }

      const labels = row.locator(ModuleSelectors.S0064);

      for (
        let labelIndex = 0;
        labelIndex < (await labels.count());
        labelIndex++
      ) {
        const label = labels.nth(labelIndex);

        if (!(await label.isVisible().catch(() => false))) {
          continue;
        }

        const associatedInput = label.locator(
          ModuleSelectors.S0062,
        );

        if ((await associatedInput.count()) !== 1) {
          continue;
        }

        const associated = associatedInput.first();

        if (!(await associated.isEnabled().catch(() => false))) {
          continue;
        }

        if (!(await associated.isChecked().catch(() => false))) {
          await label.click({ timeout: 5000 }).catch(() => undefined);
        }

        if (await associated.isChecked().catch(() => false)) {
          selectedRowIndex = rowIndex;
          selectedControlType = "associated label";
          break;
        }
      }

      if (selectedRowIndex !== -1) {
        break;
      }
    }

    if (selectedRowIndex === -1) {
      const rowDetails: Array<{
        index: number;
        text: string;
        html: string;
      }> = [];

      for (let index = 0; index < rowCount; index++) {
        const row = resultRows.nth(index);

        rowDetails.push({
          index,
          text: (await row.innerText().catch(() => ""))
            .replace(/\s+/g, " ")
            .trim(),
          html: (await row.innerHTML().catch(() => "")).slice(0, 2000),
        });
      }

      throw new Error(
        `Title search: no selectable option was found in any result row. Rows=${JSON.stringify(rowDetails)}`,
      );
    }

    console.log(
      `[LEGAL HEIR] Title search selected result row ${selectedRowIndex + 1} using ${selectedControlType}.`,
    );

    const titleConfirmButton = searchDialog.getByRole("button", {
      name: /^Confirm$/i,
    });

    await expect(titleConfirmButton).toBeVisible({
      timeout: 15000,
    });

    await expect(titleConfirmButton).toBeEnabled();

    await titleConfirmButton.click({
      timeout: 15000,
    });

    await expect(searchHeading).toBeHidden({
      timeout: 15000,
    });

    await waitForUi(page);
  });

  await step(page, "Legal Heir - Upload OCR / Loss Affidavit", async () => {
    await uploadLegalHeirOcrLossAffidavit(page);
    await waitForUi(page);
  });

  await step(
    page,
    "Legal Heir - Final OCR / Loss Affidavit Upload",
    async () => {
      await uploadLegalHeirOcrLossAffidavitAfterTitleSearch(page);
      await waitForUi(page);
    },
  );

  await step(page, "Legal Heir - Proceed for Payment Fee", async () => {
    const paymentButton = page.getByRole("button", {
      name: /^Proceed for Payment of Application Fee$/i,
    });

    await expect(paymentButton).toBeVisible({
      timeout: 20000,
    });

    await expect(paymentButton).toBeEnabled({
      timeout: 20000,
    });

    await paymentButton.scrollIntoViewIfNeeded();

    await paymentButton.click({
      timeout: 20000,
    });

    const confirmButton = page.getByRole("button", {
      name: "Confirm",
      exact: true,
    });

    await expect(confirmButton).toBeVisible({
      timeout: 20000,
    });

    await expect(confirmButton).toBeEnabled({
      timeout: 20000,
    });

    await confirmButton.scrollIntoViewIfNeeded();

    await confirmButton.click({
      timeout: 20000,
    });

    await waitForUi(page);

    await verifyLegalHeirPaymentStage(page);
  });

  const finalPageText = await page
    .locator(ModuleSelectors.S0004)
    .innerText()
    .catch(() => "");

  const screenshotPath = testInfo.outputPath(
    "ownership-transfer-legal-heir-payment-stage.png",
  );

  await page.screenshot({
    path: screenshotPath,
    fullPage: true,
    animations: "disabled",
  });

  await testInfo.attach("ownership-transfer-legal-heir-payment-stage", {
    path: screenshotPath,
    contentType: "image/png",
  });

  audit({
    step: "LEGAL_HEIR_PAYMENT_STAGE_REACHED",
    status: "PASS",
    url: page.url(),
    finalPageText: finalPageText.slice(0, 3000),
    screenshot: screenshotPath,
  });

  console.log(
    "[LEGAL HEIR] Successfully reached and verified the payment stage.",
  );
}

export async function completeOwnershipTransferForm(page: Page): Promise<void> {
  await step(page, "Ownership Transfer - Accept Checklist", async () => {
    await clickVisibleButton(page, /^accept$/i, "Checklist Accept");
    await waitForUi(page);
  });

  await step(page, "Ownership Transfer - Acknowledge Documents", async () => {
    await clickVisibleButton(page, /^acknowledge$/i, "Documents Acknowledge");
    await waitForUi(page);
  });

  await step(page, "Ownership Transfer - Expand Owner Sections", async () => {
    await expandOwnershipTransferAccordions(page);
  });

  await processOwnershipTransferDetails(page);

  await selectNewOwnerFromSearch(page);

  await step(
    page,
    "Ownership Transfer - Upload New Owner Documents",
    async () => {
      await uploadNewOwnerDocuments(page);
      await waitForUi(page);
    },
  );

  await step(page, "Ownership Transfer - Fill New Owner Details", async () => {
    await fillOwnershipTransferFields(page);
    await waitForUi(page);
  });

  await validateRequiredFields(page);

  await submitOwnershipTransferWithEsign(page);

  audit({
    step: "OWNERSHIP_TRANSFER_ESIGN_COMPLETED",
    status: "PASS",
    url: page.url(),
  });
  audit({
    step: "OWNERSHIP_TRANSFER_FORM_COMPLETED",
    status: "PASS",
    url: page.url(),
  });
}

export async function ownershipTransferWorkflow(
  page: Page,
  testInfo: TestInfo,
): Promise<void> {
  testInfo.setTimeout(600000);

  await step(page, "Ownership Transfer - Login", async () => {
    await login(page);
    await closeRealDialogs(page);
  });

  await step(page, "Ownership Transfer - Open Dashboard", async () => {
    await page.goto(`${BASE_URL}/#/auth/dashboard`, {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });

    await waitForUi(page);
    await expect(page).toHaveURL(/#\/auth\/dashboard/);
  });

  await step(page, "Ownership Transfer - Registration", async () => {
    await waitForUi(page);

    await expect
      .poll(
        async () => {
          const registration = page.getByText(/^Registration$/i);
          for (let i = 0; i < (await registration.count()); i++) {
            if (
              await registration
                .nth(i)
                .isVisible()
                .catch(() => false)
            ) {
              return true;
            }
          }
          return false;
        },
        { timeout: 15000, intervals: [500, 1000] },
      )
      .toBe(true);

    await clickText(page, "Registration");
    await waitForUi(page);
  });

  await step(page, "Ownership Transfer - Open Module", async () => {
    await clickText(page, "Ownership Transfer");
    await waitForUi(page);
  });

  await step(page, "Ownership Transfer - Add New", async () => {
    await waitForUi(page);

    const ownershipPage = page.prgi instanceof OwnershipTransferPage ? page.prgi : new OwnershipTransferPage(page);
    await ownershipPage.clickAddNew();
    await waitForUi(page);

    const screenshotPath = testInfo.outputPath(
      "ownership-transfer-add-new.png",
    );
    await page.screenshot({
      path: screenshotPath,
      fullPage: true,
    });

    audit({
      step: "OWNERSHIP_TRANSFER_ADD_NEW_CLICKED",
      status: "PASS",
      url: page.url(),
    });

    console.log("[OWNERSHIP TRANSFER] Add New clicked successfully.");
  });

  await completeOwnershipTransferForm(page);
}




export { fs, path, TEST_DATA, OwnershipTransferPage, completeEsignFlow, normalize, Page, Locator, TestInfo };
