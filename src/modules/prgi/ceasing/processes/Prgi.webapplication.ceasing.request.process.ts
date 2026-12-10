import { credentialManager } from "../../../../core/security/credential-manager";
import { expect } from "@playwright/test";
import { SELECTORS as ModuleSelectors } from "../selectors/index";
import { clickUnique, fillLabeledField } from "../../../../automation/components/prgi-primitives";
import { normalize } from "../../../../automation/components/prgi-primitives";
import type { Page, Locator, TestInfo } from "@playwright/test";

import fs from "node:fs";
import path from "node:path";
import { TEST_DATA } from "../../../../../test-data";
import { completeEsignFlow } from "../../../../automation/esign/prgi-esign-flow";
import { HUMAN_DELAY_MS, humanPause } from "../../../../automation/human-pacing";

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
console.log(`[CONFIG] Central human pacing delay: ${HUMAN_DELAY_MS}ms`);

if (!/^https?:\/\//i.test(BASE_URL)) {
  throw new Error("PRGI_URL or BASE_URL must be a valid HTTP(S) base URL.");
}

if (!Number.isFinite(CONFIG.captchaTimeoutMs) || CONFIG.captchaTimeoutMs <= 0) {
  throw new Error("PRGI_CAPTCHA_TIMEOUT_MS must be a positive number.");
}
export const ARTIFACT_DIR = path.resolve(
  process.cwd(),
  "artifacts",
  "Periodical-Ceasing",
);
export const RUN_ID = `${new Date().toISOString().replace(/[-:.TZ]/g, "")}-${process.pid}`;
export const AUDIT_FILE = path.join(
  ARTIFACT_DIR,
  `Periodical-Ceasing-${RUN_ID}.jsonl`,
);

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

export async function captureFailure(page: Page, info: TestInfo): Promise<void> {
  fs.mkdirSync(ARTIFACT_DIR, { recursive: true });

  if (page.isClosed()) return;

  const screenshot = info.outputPath(`Periodical-Ceasing-${Date.now()}.png`);

  await page
    .screenshot({
      path: screenshot,
      fullPage: true,
    })
    .catch(() => undefined);

  if (fs.existsSync(screenshot)) {
    await info
      .attach("periodical-ceasing-failure-screenshot", {
        path: screenshot,
        contentType: "image/png",
      })
      .catch(() => undefined);
  }

  const body = (
    await page
      .locator(ModuleSelectors.S0001)
      .innerText()
      .catch(() => "")
  )
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[EMAIL REDACTED]")
    .replace(/\b\d{12}\b/g, "[12-DIGIT ID REDACTED]")
    .replace(/\b[6-9]\d{9}\b/g, "[PHONE REDACTED]")
    .slice(0, 15000);

  const domEvidence = await page
    .locator(ModuleSelectors.S0001)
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

  const diagnostic = info.outputPath(
    `periodical-ceasing-diagnostics-${Date.now()}.txt`,
  );

  fs.writeFileSync(
    diagnostic,
    `URL: ${page.url()}\nTimestamp: ${new Date().toISOString()}\nVisible text:\n${body}\nVisible navigation/control census:\n${JSON.stringify(domEvidence, null, 2)}`,
    "utf8",
  );

  await info
    .attach("periodical-ceasing-diagnostics", {
      path: diagnostic,
      contentType: "text/plain",
    })
    .catch(() => undefined);
}

export async function waitForUi(page: Page): Promise<void> {
  await expect(page.locator(ModuleSelectors.S0001)).toBeVisible({ timeout: TIMEOUT });

  const loaders = page.locator(
    ModuleSelectors.S0002,
  );

  try {
    await expect(loaders).toHaveCount(0, {
      timeout: 60000,
    });
  } catch (error) {
    const visibleText = normalize(
      await page
        .locator(ModuleSelectors.S0001)
        .innerText()
        .catch(() => ""),
    ).slice(0, 1800);
    const loaderEvidence = await loaders
      .evaluateAll((nodes) =>
        nodes.slice(0, 20).map((node) => ({
          tag: node.tagName.toLowerCase(),
          className: String((node as HTMLElement).className || "").slice(
            0,
            160,
          ),
          ariaBusy: node.getAttribute("aria-busy"),
          text: (node.textContent || "")
            .replace(/\\s+/g, " ")
            .trim()
            .slice(0, 160),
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
      ModuleSelectors.S0003,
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

      await humanPause(page);

      await button.click({ timeout: 5000 });

      await humanPause(page);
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
    ModuleSelectors.S0004,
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
    ModuleSelectors.S0005,
  );

  if (
    (await clickableAncestor.count().catch(() => 0)) === 1 &&
    (await clickableAncestor.isVisible().catch(() => false)) &&
    (await clickableAncestor.isEnabled().catch(() => false))
  ) {
    await humanPause(page);
    await clickableAncestor.click({ timeout: 10000 });
    await humanPause(page);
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
      .locator(ModuleSelectors.S0001)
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
            .locator(ModuleSelectors.S0001)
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
        ModuleSelectors.S0007,
      )
      .locator(ModuleSelectors.S0006)
      .first();

    if (await toggle.isVisible().catch(() => false)) {
      await humanPause(page);
      await toggle.click({ timeout: 10000 });
      await humanPause(page);
    } else {
      await humanPause(page);
      await field.click({ timeout: 10000, force: true });
      await humanPause(page);
    }

    calendar = page
      .locator(ModuleSelectors.S0008)
      .last();

    await expect(calendar).toBeVisible({ timeout: 5000 });

    let reached = false;

    for (let attempt = 0; attempt < 36; attempt++) {
      const headerText = (
        await calendar
          .locator(ModuleSelectors.S0009)
          .innerText()
          .catch(() => "")
      )
        .replace(/\s+/g, " ")
        .trim();

      const monthText = await calendar
        .locator(ModuleSelectors.S0010)
        .innerText()
        .catch(() => "");
      const yearText = await calendar
        .locator(ModuleSelectors.S0011)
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

      await humanPause(page);

      await navigation.click();

      await humanPause(page);
      await humanPause(page);
    }

    if (!reached) {
      throw new Error(
        `${description}: PrimeNG calendar did not reach ${targetLabel}.`,
      );
    }

    const dayCells = calendar.locator(
      ModuleSelectors.S0012,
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

    await humanPause(page);

    await matches[0].click({ timeout: 10000 });

    await humanPause(page);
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
        .locator(
          ModuleSelectors.S0014,
        )
        .locator(ModuleSelectors.S0013)
        .first();
    }

    if (await toggle.isVisible().catch(() => false)) {
      await humanPause(page);
      await toggle.click({ timeout: 10000 });
      await humanPause(page);
    } else {
      const fallbackToggle = field
        .locator(
          ModuleSelectors.S0014,
        )
        .locator(ModuleSelectors.S0015)
        .first();

      if (!(await fallbackToggle.isVisible().catch(() => false))) {
        throw new Error(
          `${description}: Angular Material date-picker toggle was not found.`,
        );
      }

      await humanPause(page);

      await fallbackToggle.click({ timeout: 10000 });

      await humanPause(page);
    }

    calendar = page
      .locator(
        ModuleSelectors.S0016,
      )
      .last();

    await expect(calendar).toBeVisible({ timeout: 5000 });

    let reached = false;

    for (let attempt = 0; attempt < 36; attempt++) {
      const header = calendar.locator(ModuleSelectors.S0017).first();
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

      await humanPause(page);

      await navigation.click();

      await humanPause(page);
      await humanPause(page);
    }

    if (!reached) {
      throw new Error(
        `${description}: Angular Material calendar did not reach ${targetLabel}.`,
      );
    }

    const dayButtons = calendar.locator(ModuleSelectors.S0018);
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

    await humanPause(page);

    await selectedDay.click({ timeout: 10000 });

    await humanPause(page);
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
    console.log(`[PERIODICAL CEASING] ${description} selected: ${normalizedDisplayDate}`);
  } else {
    console.log(
      `[PERIODICAL CEASING] ${description} selected; portal input value: ${selectedValue}`,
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

export async function findVisibleAction(
  page: Page,
  pattern: RegExp,
  label: string,
): Promise<Locator> {
  const controls = page.locator(
    ModuleSelectors.S0019,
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
    ModuleSelectors.S0020,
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

export async function loginForPeriodicalCeasing(page: Page, testInfo: TestInfo): Promise<void> {
  if (!CONFIG.username.trim()) {
    throw new Error(
      "Set PRGI_USERNAME and enroll its password in Windows Credential Manager before running the Periodical Ceasing test.",
    );
  }

  await installBrowserDialogHandler(page);

  await page.goto(LOGIN_URL, {
    waitUntil: "domcontentloaded",
    timeout: 60000,
  });

  await expect(page.locator(ModuleSelectors.S0001)).toBeVisible({ timeout: TIMEOUT });
  await humanPause(page);
  await closeRealDialogs(page);

  const username = page
    .locator(
      ModuleSelectors.S0021,
    )
    .first();
  const password = page
    .locator(
      ModuleSelectors.S0022,
    )
    .first();

  await expect(username).toBeVisible({ timeout: TIMEOUT });
  await expect(password).toBeVisible({ timeout: TIMEOUT });
  const storedCredentials = await credentialManager.get(CONFIG.username.trim(), "ownerApplicant");
  await humanPause(page);
  await username.fill(CONFIG.username.trim());
  await humanPause(page);
  await humanPause(page);
  await password.fill(storedCredentials.password);
  await humanPause(page);
  await expect(username).toHaveValue(CONFIG.username.trim());
  await expect(password).toHaveValue(storedCredentials.password);

  const captcha = page
    .locator(
      ModuleSelectors.S0023,
    )
    .first();

  if (await captcha.isVisible().catch(() => false)) {
    console.log(
      "[PERIODICAL CEASING] Enter the CAPTCHA manually in the browser.",
    );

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
          message: `Periodical Ceasing CAPTCHA was not entered and stable within ${CONFIG.captchaTimeoutMs}ms.`,
        },
      )
      .toMatch(/^stable:/);

    console.log(
      `[PERIODICAL CEASING] CAPTCHA detected (length=${previousValue.length}).`,
    );
  }

  const findLoginButton = async (): Promise<Locator> => {
    const candidates = page.locator(
      ModuleSelectors.S0024,
    );

    const count = await candidates.count().catch(() => 0);

    for (let i = 0; i < count; i++) {
      const candidate = candidates.nth(i);
      const details = await candidate
        .evaluate((element) => {
          const node = element as HTMLButtonElement | HTMLInputElement;
          return {
            text: (node.innerText || node.textContent || "").trim(),
            value: "value" in node ? String(node.value || "") : "",
            ariaLabel: node.getAttribute("aria-label") || "",
            title: node.getAttribute("title") || "",
            disabled: "disabled" in node ? Boolean(node.disabled) : false,
          };
        })
        .catch(() => null);

      if (!details) continue;
      const label = normalize(
        `${details.text} ${details.value} ${details.ariaLabel} ${details.title}`,
      );
      if (/\blogin\b/i.test(label) && !details.disabled) return candidate;
    }

    throw new Error(
      "No enabled visible Login control is currently attached to the page.",
    );
  };

  console.log(
    "[PERIODICAL CEASING] CAPTCHA entered. Triggering Login submission.",
  );

  let loginActivated = false;
  let lastLoginError = "";

  for (let attempt = 1; attempt <= 4 && !loginActivated; attempt++) {
    try {
      await expect
        .poll(
          async () => {
            try {
              const button = await findLoginButton();
              return await button.isEnabled().catch(() => false);
            } catch {
              return false;
            }
          },
          {
            timeout: 10000,
            intervals: [250, 500],
            message:
              "The Login control did not become available after CAPTCHA entry.",
          },
        )
        .toBe(true);

      const currentLoginButton = await findLoginButton();
      await humanPause(page);
      await currentLoginButton.click({ timeout: 8000, force: attempt > 1 });
      await humanPause(page);
      loginActivated = true;
    } catch (error) {
      lastLoginError = error instanceof Error ? error.message : String(error);
      console.log(
        `[PERIODICAL CEASING] Login activation attempt ${attempt} failed; resolving the button again.`,
      );
      await humanPause(page);
    }
  }

  if (!loginActivated) {
    const pageText = normalize(
      await page
        .locator(ModuleSelectors.S0001)
        .innerText()
        .catch(() => ""),
    ).slice(0, 3000);
    throw new Error(
      `Periodical Ceasing Login button could not be activated after re-resolving the control. Last error=${lastLoginError.slice(0, 1000)}. Page=${pageText}`,
    );
  }

  console.log(
    "[PERIODICAL CEASING] Login click completed. Waiting for authentication.",
  );

  await expect
    .poll(
      async () => {
        const currentUrl = page.url();
        const body = normalize(
          await page
            .locator(ModuleSelectors.S0001)
            .innerText()
            .catch(() => ""),
        );
        const dashboardRoute = /#\/auth\/dashboard(?:[/?]|$)/i.test(currentUrl);
        const dashboardText = /\bdashboard\b/i.test(body);

        if (dashboardRoute && dashboardText) return "authenticated";

        const errorText = await page
          .locator(
            ModuleSelectors.S0025,
          )
          .allInnerTexts()
          .catch(() => []);

        const errors = normalize(errorText.join(" "));
        if (
          /captcha|invalid|incorrect|expired|login failed|wrong password|credential/i.test(
            errors,
          )
        ) {
          return `rejected:${errors.slice(0, 300)}`;
        }

        return "waiting";
      },
      {
        timeout: 60000,
        intervals: [500, 1000],
        message:
          "Periodical Ceasing login did not reach the authenticated dashboard.",
      },
    )
    .toBe("authenticated")
    .catch(async (error) => {
      const body = normalize(
        await page
          .locator(ModuleSelectors.S0001)
          .innerText()
          .catch(() => ""),
      ).slice(0, 5000);
      const screenshot = testInfo.outputPath(`ceasing-login-failure-${Date.now()}.png`);
      await page
        .screenshot({ path: screenshot, fullPage: true })
        .catch(() => undefined);
      throw new Error(
        `Periodical Ceasing login was not verified. URL=${page.url()}. Page=${body}. ${error instanceof Error ? error.message : String(error)}`,
      );
    });

  await waitForUi(page);
  await closeRealDialogs(page);

  audit({
    step: "PERIODICAL_CEASING_LOGIN_VERIFIED",
    status: "PASS",
    url: page.url(),
  });

  console.log("[PERIODICAL CEASING] Login verified successfully.");
}

export async function ceasingStep(
  page: Page,
  testInfo: TestInfo,
  name: string,
  action: () => Promise<unknown>,
): Promise<void> {
  const started = Date.now();
  audit({
    step: name,
    status: "START",
    workflow: "PERIODICAL_CEASING",
    url: page.url(),
  });
  console.log(`[PERIODICAL CEASING] START ${name}`);

  try {
    await humanPause(page);
    await action();
    await humanPause(page);
    audit({
      step: name,
      status: "PASS",
      workflow: "PERIODICAL_CEASING",
      durationMs: Date.now() - started,
      url: page.url(),
    });
    console.log(
      `[PERIODICAL CEASING] PASS ${name} (${Date.now() - started}ms)`,
    );
  } catch (error) {
    audit({
      step: name,
      status: "FAIL",
      workflow: "PERIODICAL_CEASING",
      durationMs: Date.now() - started,
      url: page.isClosed() ? "[CLOSED]" : page.url(),
      message: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }

  const safeName = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const screenshotPath = testInfo.outputPath(`ceasing-${safeName}.png`);
  await page.screenshot({
    path: screenshotPath,
    fullPage: true,
    animations: "disabled",
  });
  await testInfo.attach(`ceasing-${safeName}`, {
    path: screenshotPath,
    contentType: "image/png",
  });
}

export async function ceasingFieldContainer(
  page: Page,
  labelPattern: RegExp,
): Promise<Locator> {
  const labels = page.locator(ModuleSelectors.S0026);
  const matches: Locator[] = [];

  for (let i = 0; i < (await labels.count()); i++) {
    const label = labels.nth(i);
    if (!(await label.isVisible().catch(() => false))) continue;
    const text = normalize(await label.innerText().catch(() => ""))
      .replace(/[＊*:：]/g, "")
      .trim();
    labelPattern.lastIndex = 0;
    if (!labelPattern.test(text)) continue;

    const container = label.locator(
      ModuleSelectors.S0027,
    );
    if ((await container.count().catch(() => 0)) === 1) matches.push(container);
  }

  const unique: Locator[] = [];
  const seen = new Set<string>();
  for (const match of matches) {
    const identity = await match
      .evaluate((node) => {
        const el = node as HTMLElement;
        return `${el.tagName}:${el.className}:${(el.innerText || "").replace(/\s+/g, " ").trim()}`;
      })
      .catch(() => "");
    if (!seen.has(identity)) {
      seen.add(identity);
      unique.push(match);
    }
  }

  if (unique.length !== 1) {
    throw new Error(
      `Ceasing field ${labelPattern}: expected one visible field container, found ${unique.length}.`,
    );
  }
  return unique[0];
}

export function getCeasingConfiguration(): Record<string, any> {
  const imported = TEST_DATA as unknown as Record<string, any>;
  const root =
    imported.TEST_DATA ??
    imported.testData ??
    imported.data ??
    imported.default ??
    imported;
  const configured =
    root.periodicalCeasing ??
    root.periodical_ceasing ??
    root.ceasing ??
    root.registration?.periodicalCeasing ??
    root.registration?.ceasing ??
    {};
  const ownership =
    root.ownershipTransfer ?? root.ownerTransfer ?? root.newRegistration ?? {};
  const firstNonEmpty = (...values: unknown[]): string => {
    for (const value of values) {
      if (value !== undefined && value !== null && String(value).trim())
        return String(value).trim();
    }
    return "";
  };
  return {
    ...configured,
    registrationNumber: firstNonEmpty(
      process.env.PRGI_CEASING_REGISTRATION_NUMBER,
      configured.registrationNumber,
      configured.registrationNo,
      root.registrationNumber,
      root.registrationNo,
      ownership.registrationNumber,
      ownership.registrationNo,
    ),
    publicationTitle: firstNonEmpty(
      process.env.PRGI_CEASING_PUBLICATION_TITLE,
      configured.publicationTitle,
      configured.title,
      root.publicationTitle,
      root.title?.nameInEnglish,
      root.title?.title,
      ownership.publicationTitle,
      ownership.title,
    ),
    reasonForCeasing: firstNonEmpty(
      process.env.PRGI_CEASING_REASON,
      configured.reasonForCeasing,
      configured.reason,
      "Ceasing",
    ),
    lastPublishingDay: firstNonEmpty(
      process.env.PRGI_CEASING_LAST_PUBLISHING_DAY,
      configured.lastPublishingDay,
      configured.lastPublicationDate,
      new Date().toLocaleDateString("en-GB"),
    ),
    supportingDocument: firstNonEmpty(
      process.env.PRGI_CEASING_SUPPORTING_DOCUMENT,
      configured.supportingDocument,
      configured.documents?.supportingDocument,
      root.supportingDocument,
      root.uploadFile,
    ),
  };
}

export function getCeasingSelectionData(): {
  registrationNumber: string;
  publicationTitle: string;
} {
  const config = getCeasingConfiguration();
  return {
    registrationNumber: String(config.registrationNumber ?? "").trim(),
    publicationTitle: String(config.publicationTitle ?? "").trim(),
  };
}

export async function readCeasingFieldValue(
  page: Page,
  pattern: RegExp,
): Promise<string> {
  const directSelectors = /reason\s*for\s*ceasing/i.test(pattern.source)
    ? ['textarea[formcontrolname="reason"]', 'input[formcontrolname="reason"]']
    : /last\s*publishing\s*day/i.test(pattern.source)
      ? ['input[formcontrolname="lastDayOfPublication"]']
      : [];

  for (const selector of directSelectors) {
    const matches = page.locator(selector);
    const visible: Locator[] = [];
    for (let i = 0; i < (await matches.count().catch(() => 0)); i++) {
      const candidate = matches.nth(i);
      if (await candidate.isVisible().catch(() => false))
        visible.push(candidate);
    }
    if (visible.length === 1) {
      return (await visible[0].inputValue().catch(() => ""))
        .replace(/\s+/g, " ")
        .trim();
    }
  }

  const container = await ceasingFieldContainer(page, pattern);
  const controls = container.locator(
    ModuleSelectors.S0028,
  );
  const candidates: Locator[] = [];

  for (let i = 0; i < (await controls.count().catch(() => 0)); i++) {
    const control = controls.nth(i);
    if (await control.isVisible().catch(() => false)) candidates.push(control);
  }

  if (candidates.length === 1) {
    const control = candidates[0];
    const tag = await control.evaluate((node) => node.tagName.toLowerCase());
    const value = ["input", "textarea", "select"].includes(tag)
      ? await control.inputValue().catch(() => "")
      : (await control.getAttribute("aria-valuetext").catch(() => "")) ||
        (await control.innerText().catch(() => ""));
    return value.replace(/\s+/g, " ").trim();
  }

  if (candidates.length > 1) {
    const values: string[] = [];
    for (const control of candidates) {
      const tag = await control.evaluate((node) => node.tagName.toLowerCase());
      const value = ["input", "textarea", "select"].includes(tag)
        ? await control.inputValue().catch(() => "")
        : (await control.getAttribute("aria-valuetext").catch(() => "")) ||
          (await control.innerText().catch(() => ""));
      if (value.trim()) values.push(value.replace(/\s+/g, " ").trim());
    }
    if (values.length === 1) return values[0];
    throw new Error(
      `Ceasing field ${pattern}: ambiguous controls in its label container. Values=${JSON.stringify(values)}`,
    );
  }

  const labelText = normalize(await container.innerText().catch(() => ""));
  const remainder = labelText
    .replace(pattern, "")
    .replace(/^[\s:*]+|[\s:*]+$/g, "")
    .trim();
  return remainder || labelText;
}

export async function selectConfiguredRegistrationNumber(
  page: Page,
  expectedRegistrationNumber: string,
): Promise<string> {
  const searchContainer = await ceasingFieldContainer(
    page,
    /^search\s*based\s*on$/i,
  );
  const searchControl = searchContainer
    .locator(
      ModuleSelectors.S0029,
    )
    .first();
  await expect(searchControl).toBeVisible({ timeout: TIMEOUT });
  const searchBox = await searchControl.boundingBox();
  if (!searchBox)
    throw new Error("Search Based On control has no visible position.");

  const controls = page.locator(
    ModuleSelectors.S0029,
  );
  const candidates: Array<{ locator: Locator; x: number }> = [];
  for (let i = 0; i < (await controls.count()); i++) {
    const control = controls.nth(i);
    const box = await control.boundingBox().catch(() => null);
    if (!box || !(await control.isVisible().catch(() => false))) continue;
    const sameRow =
      Math.abs(box.y + box.height / 2 - (searchBox.y + searchBox.height / 2)) <=
      Math.max(35, searchBox.height);
    if (sameRow && box.x > searchBox.x + searchBox.width / 2)
      candidates.push({ locator: control, x: box.x });
  }
  if (candidates.length !== 1)
    throw new Error(
      `Could not uniquely identify the Registration Number dropdown. Same-row controls to the right of Search Based On: ${candidates.length}.`,
    );

  const registrationControl = candidates[0].locator;
  await expect(registrationControl).toBeVisible({ timeout: TIMEOUT });
  await expect(registrationControl).toBeEnabled({ timeout: TIMEOUT });
  await registrationControl.scrollIntoViewIfNeeded();

  const readRegistrationValue = async (): Promise<string> => {
    const tag = await registrationControl
      .evaluate((node) => node.tagName.toLowerCase())
      .catch(() => "");
    if (tag === "input" || tag === "textarea" || tag === "select") {
      return normalize(await registrationControl.inputValue().catch(() => ""));
    }
    return normalize(
      (await registrationControl
        .getAttribute("aria-valuetext")
        .catch(() => "")) ||
        (await registrationControl
          .getAttribute("aria-label")
          .catch(() => "")) ||
        (await registrationControl.innerText().catch(() => "")),
    );
  };

  const currentValue = await readRegistrationValue();
  const expected = normalize(expectedRegistrationNumber);
  const currentIsPlaceholder =
    !currentValue ||
    /^(select|choose|please select|--|registration number)$/i.test(
      currentValue,
    );
  if (!currentIsPlaceholder && (!expected || currentValue.includes(expected))) {
    audit({
      step: "CEASING_REGISTRATION_ALREADY_SELECTED",
      status: "PASS",
      registrationNumber: currentValue,
      selectionMode: "existing-input-value",
    });
    return currentValue;
  }

  const autocompleteChevron = registrationControl
    .locator(ModuleSelectors.S0031)
    .locator(
      ModuleSelectors.S0030,
    )
    .first();
  if (await autocompleteChevron.isVisible().catch(() => false)) {
    await humanPause(page);
    await autocompleteChevron.click({ timeout: 10000 });
    await humanPause(page);
  } else {
    await humanPause(page);
    await registrationControl.click({ timeout: 10000 });
    await humanPause(page);
    await humanPause(page);
    await registrationControl.press("ArrowDown").catch(() => undefined);
    await humanPause(page);
  }

  const options = page.locator(
    ModuleSelectors.S0032,
  );
  await expect(options.first()).toBeVisible({ timeout: 20000 });
  await expect
    .poll(async () => options.count().catch(() => 0), {
      timeout: 20000,
      intervals: [300, 500, 800],
      message: "Registration Number options did not load.",
    })
    .toBeGreaterThan(0);

  const available: Array<{ locator: Locator; text: string }> = [];
  for (let i = 0; i < (await options.count()); i++) {
    const option = options.nth(i);
    if (!(await option.isVisible().catch(() => false))) continue;
    const text = normalize(await option.innerText().catch(() => ""));
    const disabled = await option
      .getAttribute("aria-disabled")
      .catch(() => null);
    const nativeDisabled = await option
      .getAttribute("aria-disabled")
      .catch(() => null);
    if (
      !text ||
      disabled === "true" ||
      nativeDisabled === "true" ||
      /^(select|choose|please select|--)/i.test(text)
    )
      continue;
    available.push({ locator: option, text });
  }

  if (!available.length)
    throw new Error(
      "No selectable Registration Number options were returned by the portal.",
    );
  const selectedMatches = expected
    ? available.filter((item) => item.text.includes(expected))
    : available;
  if (expected && selectedMatches.length !== 1) {
    throw new Error(
      `Configured Registration Number '${expectedRegistrationNumber}' must match exactly one available option; found ${selectedMatches.length}. Options=${JSON.stringify(available.map((item) => item.text))}`,
    );
  }
  if (!selectedMatches.length) {
    throw new Error(
      `No valid registration option was available. Options=${JSON.stringify(available.map((item) => item.text))}`,
    );
  }

  const selected = selectedMatches[0];
  await humanPause(page);
  await selected.locator.click({ timeout: 10000 });
  await humanPause(page);
  await expect
    .poll(
      async () => {
        const current = await readRegistrationValue();
        return (
          Boolean(current) &&
          (!expected ||
            current.includes(expected) ||
            expected.includes(current))
        );
      },
      {
        timeout: 15000,
        intervals: [250, 500],
        message: `Registration Number '${expectedRegistrationNumber}' did not become the selected value.`,
      },
    )
    .toBe(true);
  const confirmedValue = await readRegistrationValue();
  if (
    !confirmedValue ||
    (expected &&
      !confirmedValue.includes(expected) &&
      !expected.includes(confirmedValue))
  )
    throw new Error(
      `Registration selection mismatch. Expected '${expectedRegistrationNumber}', actual '${confirmedValue}'.`,
    );
  audit({
    step: "CEASING_REGISTRATION_SELECTED",
    status: "PASS",
    registrationNumber: confirmedValue,
    selectionMode: "selected-option-input-verification",
  });
  return confirmedValue;
}

export async function verifyCeasingAutoPopulatedDetails(
  page: Page,
  expectedRegistrationNumber: string,
  expectedPublicationTitle: string,
): Promise<{ registrationNumber: string; publicationTitle: string }> {
  const expectedRegistration = normalize(expectedRegistrationNumber).replace(
    /[^a-z0-9]/g,
    "",
  );
  const expectedTitle = normalize(expectedPublicationTitle);
  let observed = { registrationNumber: "", publicationTitle: "" };

  const readPublicationDetails = async (): Promise<boolean> => {
    const bodyText = (
      await page
        .locator(ModuleSelectors.S0001)
        .innerText()
        .catch(() => "")
    )
      .replace(/[\r\n\t]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const registrationMatch = bodyText.match(
      /Registration\s*No\.?\s*:?\s*([A-Z0-9][A-Z0-9/._-]*)/i,
    );
    const titleMatch = bodyText.match(
      /Title\s*:?\s*(.*?)\s*(?=Publisher\s*Email\s*ID|Publisher\b|Periodicity\b|Mobile\s*Number\b|Place\s*of\b)/i,
    );
    observed = {
      registrationNumber: registrationMatch?.[1]?.trim() ?? "",
      publicationTitle: titleMatch?.[1]?.trim() ?? "",
    };
    const actualRegistration = normalize(observed.registrationNumber).replace(
      /[^a-z0-9]/g,
      "",
    );
    const actualTitle = normalize(observed.publicationTitle);
    const registrationMatches =
      Boolean(actualRegistration) &&
      (!expectedRegistration || actualRegistration === expectedRegistration);
    const titleMatches =
      Boolean(actualTitle) && (!expectedTitle || actualTitle === expectedTitle);
    return registrationMatches && titleMatches;
  };

  try {
    await expect
      .poll(readPublicationDetails, {
        timeout: 45000,
        intervals: [300, 600, 1000],
        message:
          "Publication details did not populate or do not match the selected registration.",
      })
      .toBe(true);
  } catch (error) {
    const evidence = await page
      .locator(ModuleSelectors.S0033)
      .evaluateAll((nodes) =>
        nodes.map((node) => {
          const el = node as HTMLElement;
          let parent: HTMLElement | null = el;
          for (
            let depth = 0;
            parent && depth < 6;
            depth++, parent = parent.parentElement
          ) {
            const text = (parent.innerText || parent.textContent || "")
              .replace(/\s+/g, " ")
              .trim();
            if (/Registration\s*No/i.test(text) && /Title/i.test(text))
              return text.slice(0, 600);
          }
          return "";
        }),
      )
      .catch(() => []);
    throw new Error(
      `CEASING PUBLICATION DETAILS VERIFICATION FAILED. Expected Registration='${expectedRegistrationNumber}', Actual Registration='${observed.registrationNumber}'. Expected Title='${expectedPublicationTitle}', Actual Title='${observed.publicationTitle}'. Publication section evidence=${JSON.stringify(evidence)}. Original error=${error instanceof Error ? error.message : String(error)}`,
    );
  }

  audit({
    step: "CEASING_PUBLICATION_DETAILS_VERIFIED",
    status: "PASS",
    registrationNumber: observed.registrationNumber,
    publicationTitle: observed.publicationTitle,
  });
  return observed;
}

export async function resolveCeasingSupportingDocument(): Promise<string> {
  const root = TEST_DATA as unknown as Record<string, any>;
  const config = getCeasingConfiguration();
  const ownership = root.ownershipTransfer ?? root.ownerTransfer ?? {};
  const candidates = [
    config.supportingDocument,
    config.documents?.supportingDocument,
    root.helpDeskGrievance?.uploadFile,
    ownership.supportingDocument,
    ownership.existingOwner?.supportingDocument,
    ownership.newOwner?.supportingDocument,
  ].filter(
    (value): value is string =>
      typeof value === "string" && value.trim().length > 0,
  );

  const resolved = [
    ...new Set(
      candidates.flatMap((file) => [
        path.resolve(process.cwd(), file),
        path.resolve(process.cwd() + "/test", file),
        path.resolve(process.cwd(), "test", file),
        path.resolve(process.cwd(), "test", path.basename(file)),
      ]),
    ),
  ];
  const existing = resolved.find(
    (file) => fs.existsSync(file) && fs.statSync(file).isFile(),
  );

  if (!existing) {
    throw new Error(
      `Periodical Ceasing supporting document was not found. Configure periodicalCeasing.supportingDocument or PRGI_CEASING_SUPPORTING_DOCUMENT. Checked=${JSON.stringify(resolved)}`,
    );
  }

  return existing;
}

export async function verifyCeasingSubmissionConfirmation(page: Page): Promise<void> {
  const confirmationPattern =
    /(?:periodical\s+)?ceasing.{0,80}(?:success|submitted|received)|(?:successfully|success).{0,80}ceasing|request.{0,80}(?:submitted|received)|application\s*(?:no\.?|number|id)/i;
  const confirmationAreas = page.locator(
    ModuleSelectors.S0034,
  );

  await expect
    .poll(
      async () => {
        const count = await confirmationAreas.count().catch(() => 0);
        for (let i = 0; i < count; i++) {
          const text = await confirmationAreas
            .nth(i)
            .innerText()
            .catch(() => "");
          if (confirmationPattern.test(text)) return true;
        }
        const body = await page
          .locator(ModuleSelectors.S0001)
          .innerText()
          .catch(() => "");
        return confirmationPattern.test(body);
      },
      {
        timeout: 45000,
        intervals: [300, 600, 1000],
        message:
          "A specific Periodical Ceasing submission confirmation was not displayed.",
      },
    )
    .toBe(true);
}

export async function getCeasingInput(
  page: Page,
  labelPattern: RegExp,
  fieldType: "reason" | "date" | "upload",
): Promise<Locator> {
  const container = await ceasingFieldContainer(page, labelPattern);
  const selector =
    fieldType === "reason"
      ? 'textarea:visible, input:visible:not([type="hidden"]):not([type="file"]):not([type="radio"]):not([type="checkbox"]):not([type="submit"]):not([type="button"])'
      : fieldType === "date"
        ? "p-calendar input:visible, p-datepicker input:visible, .p-calendar input:visible, .p-datepicker input:visible, input[readonly]:visible"
        : 'input[type="file"]';
  const controls = container.locator(selector);
  const count = await controls.count();

  if (count !== 1) {
    throw new Error(
      `Ceasing ${fieldType}: expected one matching control for ${labelPattern}, found ${count}.`,
    );
  }

  return controls.first();
}

export async function getCeasingSupportingFileInput(page: Page): Promise<Locator> {
  const inputs = page.locator(ModuleSelectors.S0035);
  const matches: Locator[] = [];

  for (let i = 0; i < (await inputs.count()); i++) {
    const input = inputs.nth(i);
    const evidence = await input
      .evaluate((node) => {
        const element = node as HTMLInputElement;
        const id = element.id;
        const linkedLabels = id
          ? Array.from(
              document.querySelectorAll(`label[for="${CSS.escape(id)}"]`),
            )
              .map((label) => label.textContent || "")
              .join(" ")
          : "";
        const labelledBy = (element.getAttribute("aria-labelledby") || "")
          .split(/\s+/)
          .filter(Boolean)
          .map((labelId) => document.getElementById(labelId)?.textContent || "")
          .join(" ");
        const ancestors: string[] = [];
        let parent: HTMLElement | null = element.parentElement;
        for (
          let depth = 0;
          parent && depth < 5;
          depth++, parent = parent.parentElement
        ) {
          ancestors.push(parent.innerText || parent.textContent || "");
        }
        return [
          linkedLabels,
          labelledBy,
          element.getAttribute("aria-label"),
          element.getAttribute("title"),
          element.getAttribute("name"),
          element.id,
          ...ancestors,
        ]
          .filter(Boolean)
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
      })
      .catch(() => "");

    if (/upload\s*supporting\s*document/i.test(evidence)) matches.push(input);
  }

  if (matches.length === 1) return matches[0];
  if (matches.length > 1) {
    throw new Error(
      `Upload Supporting Document: multiple file inputs are associated with the field (${matches.length}).`,
    );
  }

  const total = await inputs.count().catch(() => 0);
  if (total === 1) return inputs.first();

  const diagnostics = await inputs
    .evaluateAll((nodes) =>
      nodes.map((node) => {
        const input = node as HTMLInputElement;
        return {
          id: input.id,
          name: input.name,
          accept: input.accept,
          ariaLabel: input.getAttribute("aria-label"),
          ariaLabelledBy: input.getAttribute("aria-labelledby"),
          parentText: (
            input.parentElement?.innerText ||
            input.parentElement?.textContent ||
            ""
          )
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 220),
        };
      }),
    )
    .catch(() => []);

  throw new Error(
    `Could not uniquely identify the Upload Supporting Document input. File input evidence=${JSON.stringify(diagnostics)}`,
  );
}

export async function fillCeasingReason(page: Page, reason: string): Promise<void> {
  const expectedReason = String(reason ?? "").trim();
  if (!expectedReason)
    throw new Error("CEASING: Reason for Ceasing value is empty.");
  if (expectedReason.length > 300)
    throw new Error(
      "CEASING: Reason for Ceasing cannot exceed 300 characters.",
    );

  let reasonField: Locator | null = null;
  let strategy = "";
  const strategies: Array<{ name: string; locator: Locator }> = [
    {
      name: "formControlName",
      locator: page.locator(
        ModuleSelectors.S0036,
      ),
    },
    {
      name: "accessible textbox",
      locator: page.getByRole("textbox", { name: /^Reason for Ceasing$/i }),
    },
    {
      name: "placeholder",
      locator: page.locator(
        ModuleSelectors.S0037,
      ),
    },
  ];

  for (const item of strategies) {
    const visible: Locator[] = [];
    for (let i = 0; i < (await item.locator.count().catch(() => 0)); i++) {
      const candidate = item.locator.nth(i);
      if (
        (await candidate.isVisible().catch(() => false)) &&
        (await candidate.isEnabled().catch(() => false))
      )
        visible.push(candidate);
    }
    if (visible.length === 1) {
      reasonField = visible[0];
      strategy = item.name;
      break;
    }
  }

  if (!reasonField) {
    const container = await ceasingFieldContainer(
      page,
      /^reason\s*for\s*ceasing$/i,
    );
    const controls = container.locator(
      ModuleSelectors.S0038,
    );
    const visible: Locator[] = [];
    for (let i = 0; i < (await controls.count()); i++) {
      const candidate = controls.nth(i);
      if (
        (await candidate.isVisible().catch(() => false)) &&
        (await candidate.isEnabled().catch(() => false))
      )
        visible.push(candidate);
    }
    if (visible.length === 1) {
      reasonField = visible[0];
      strategy = "label container";
    }
  }

  if (!reasonField) {
    const evidence = await page
      .locator(
        ModuleSelectors.S0039,
      )
      .evaluateAll((nodes) =>
        nodes.map((node) => {
          const el = node as HTMLInputElement;
          const parent =
            el.closest(
              "mat-form-field, .mat-mdc-form-field, .form-group, .form-field, .field, .p-field, .row",
            ) || el.parentElement;
          return {
            tag: el.tagName.toLowerCase(),
            type: el.type,
            id: el.id,
            name: el.name,
            formControlName: el.getAttribute("formcontrolname"),
            placeholder: el.placeholder,
            value: el.value,
            parentText: (parent?.textContent || "")
              .replace(/\s+/g, " ")
              .trim()
              .slice(0, 180),
          };
        }),
      )
      .catch(() => []);
    throw new Error(
      `CEASING: Could not uniquely locate Reason for Ceasing. Visible control evidence=${JSON.stringify(evidence)}`,
    );
  }

  await reasonField.scrollIntoViewIfNeeded();
  await humanPause(page);
  await reasonField.fill(expectedReason);
  await humanPause(page);
  await reasonField.dispatchEvent("input").catch(() => undefined);
  await reasonField.dispatchEvent("change").catch(() => undefined);
  await humanPause(page);
  await reasonField.press("Tab").catch(() => undefined);
  await humanPause(page);

  await expect
    .poll(
      async () => (await reasonField!.inputValue().catch(() => "")).trim(),
      {
        timeout: 10000,
        intervals: [250, 500],
        message: "Reason for Ceasing did not retain the entered value.",
      },
    )
    .toBe(expectedReason);

  audit({
    step: "CEASING_REASON_FILLED",
    status: "PASS",
    strategy,
    value: expectedReason,
  });
}

export async function fillCeasingLastPublishingDay(
  page: Page,
  dateValue: string,
): Promise<void> {
  const directDateField = page.locator(
    ModuleSelectors.S0040,
  );
  const field =
    (await directDateField.count().catch(() => 0)) === 1
      ? directDateField.first()
      : await getCeasingInput(page, /^last\s*publishing\s*day$/i, "date");

  await expect(field).toBeVisible({ timeout: TIMEOUT });
  await expect(field).toBeEnabled({ timeout: TIMEOUT });

  const dateMatch = dateValue.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);

  const isoMatch = dateValue.match(/^(\d{4})-(\d{2})-(\d{2})$/);

  const parsed = dateMatch
    ? new Date(
        Number(dateMatch[3]),
        Number(dateMatch[2]) - 1,
        Number(dateMatch[1]),
        12,
      )
    : isoMatch
      ? new Date(
          Number(isoMatch[1]),
          Number(isoMatch[2]) - 1,
          Number(isoMatch[3]),
          12,
        )
      : new Date(NaN);

  if (
    Number.isNaN(parsed.getTime()) ||
    parsed.getFullYear() !== Number(dateMatch?.[3] ?? isoMatch?.[1]) ||
    parsed.getMonth() !== Number(dateMatch?.[2] ?? isoMatch?.[2]) - 1 ||
    parsed.getDate() !== Number(dateMatch?.[1] ?? isoMatch?.[3])
  ) {
    throw new Error(`Invalid Last Publishing Day: ${dateValue}`);
  }

  await field.scrollIntoViewIfNeeded();

  const calendarSelected = await selectPrimeNgDate(
    page,
    field,
    parsed,
    "Last Publishing Day",
  );

  if (!calendarSelected) {
    const evidence = await field
      .evaluate((node) => {
        const element = node as HTMLInputElement;
        const formField = element.closest(
          "mat-form-field, .mat-mdc-form-field",
        );
        return {
          tag: element.tagName.toLowerCase(),
          id: element.id,
          formControlName: element.getAttribute("formcontrolname"),
          className: element.className,
          readOnly: element.readOnly,
          datepickerToggleFound: Boolean(
            formField?.querySelector("mat-datepicker-toggle"),
          ),
          datepickerAttribute: element.getAttribute("data-mat-calendar"),
        };
      })
      .catch(() => ({}));

    throw new Error(
      `Last Publishing Day is not connected to a supported calendar control. Direct date typing is disabled. Field evidence=${JSON.stringify(evidence)}`,
    );
  }

  const actual = (await field.inputValue()).trim();

  const normalizeDate = (value: string) => {
    const match = value.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);

    if (match) {
      return `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`;
    }

    const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : value;
  };

  const expected = `${parsed.getFullYear()}-${String(
    parsed.getMonth() + 1,
  ).padStart(2, "0")}-${String(parsed.getDate()).padStart(2, "0")}`;

  if (normalizeDate(actual) !== expected) {
    throw new Error(
      `Last Publishing Day mismatch after calendar selection. Expected ${expected}, received ${actual}.`,
    );
  }

  audit({
    step: "CEASING_LAST_PUBLISHING_DAY_SELECTED",
    status: "PASS",
    requestedDate: expected,
    actualDate: actual,
  });
}

export async function uploadCeasingSupportingDocument(page: Page): Promise<void> {
  const filePath = await resolveCeasingSupportingDocument();

  if (!fs.existsSync(filePath)) {
    throw new Error(`Supporting document does not exist: ${filePath}`);
  }

  const extension = path.extname(filePath).toLowerCase();

  if (![".jpg", ".jpeg", ".png", ".pdf"].includes(extension)) {
    throw new Error(
      `Unsupported supporting document format: ${extension}. Only JPG, JPEG, PNG and PDF are allowed.`,
    );
  }

  const stats = fs.statSync(filePath);

  if (stats.size > 2 * 1024 * 1024) {
    throw new Error("Supporting document exceeds the portal's 2 MB limit.");
  }

  const fileInput = await getCeasingSupportingFileInput(page);

  await humanPause(page);

  await fileInput.setInputFiles(filePath);

  await humanPause(page);

  await expect
    .poll(
      async () =>
        fileInput.evaluate(
          (element) => (element as HTMLInputElement).files?.[0]?.name ?? "",
        ),
      { timeout: 15000 },
    )
    .toBe(path.basename(filePath));

  await expect
    .poll(
      async () =>
        fileInput.evaluate(
          (element) => (element as HTMLInputElement).files?.[0]?.size ?? 0,
        ),
      { timeout: 10000 },
    )
    .toBe(stats.size);

  audit({
    step: "CEASING_SUPPORTING_DOCUMENT_UPLOADED",
    status: "PASS",
    fileName: path.basename(filePath),
    fileSize: stats.size,
  });
}

export async function periodicalCeasingWorkflow(
  page: Page,
  testInfo: TestInfo,
): Promise<void> {
  testInfo.setTimeout(600000);
  page.on("pageerror", (error) =>
    audit({
      step: "CEASING_BROWSER_PAGE_ERROR",
      status: "ERROR",
      message: error.message,
    }),
  );
  page.on("console", (message) => {
    if (message.type() === "error")
      audit({
        step: "CEASING_BROWSER_CONSOLE_ERROR",
        status: "ERROR",
        message: message.text().slice(0, 1500),
      });
  });

  const config = getCeasingConfiguration();
  let expectedRegistrationNumber = "";
  let expectedPublicationTitle = "";
  const reason = String(config.reasonForCeasing ?? "Ceasing").trim();
  const lastPublishingDay = String(
    config.lastPublishingDay ?? new Date().toLocaleDateString("en-GB"),
  ).trim();

  if (!reason)
    throw new Error(
      "Reason for Ceasing is not configured. Set periodicalCeasing.reasonForCeasing or PRGI_CEASING_REASON.",
    );
  if (!lastPublishingDay)
    throw new Error(
      "Last Publishing Day is not configured. Set periodicalCeasing.lastPublishingDay or PRGI_CEASING_LAST_PUBLISHING_DAY.",
    );
  const dateMatch = lastPublishingDay.match(
    /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/,
  );
  const isoMatch = lastPublishingDay.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!dateMatch && !isoMatch)
    throw new Error(
      `Last Publishing Day '${lastPublishingDay}' must use DD/MM/YYYY or YYYY-MM-DD.`,
    );
  const dateParts = dateMatch
    ? [Number(dateMatch[3]), Number(dateMatch[2]), Number(dateMatch[1])]
    : [Number(isoMatch![1]), Number(isoMatch![2]), Number(isoMatch![3])];
  const parsedDate = new Date(dateParts[0], dateParts[1] - 1, dateParts[2]);
  if (
    parsedDate.getFullYear() !== dateParts[0] ||
    parsedDate.getMonth() !== dateParts[1] - 1 ||
    parsedDate.getDate() !== dateParts[2]
  ) {
    throw new Error(
      `Last Publishing Day '${lastPublishingDay}' is not a valid calendar date.`,
    );
  }

  let submitted = false;

  await ceasingStep(page, testInfo, "Ceasing - Login", async () => {
    await loginForPeriodicalCeasing(page, testInfo);
    await closeRealDialogs(page);
  });

  await humanPause(page);
  await ceasingStep(page, testInfo, "Ceasing - Open Dashboard", async () => {
    await openDashboard(page);
    await waitForUi(page);
  });

  await ceasingStep(page, testInfo, "Ceasing - Open Registration", async () => {
    const registrationCards = page.locator(ModuleSelectors.S0041);
    const matches: Locator[] = [];
    const visibleCards: string[] = [];
    await humanPause(page);
    for (let i = 0; i < (await registrationCards.count().catch(() => 0)); i++) {
      const card = registrationCards.nth(i);
      const cardText = normalize(await card.innerText().catch(() => ""));
      if (cardText) visibleCards.push(cardText);
      const normalizedText = cardText.toLowerCase().replace(/\s+/g, " ").trim();
      if (
        /(^|\s)registration($|\s)/i.test(normalizedText) &&
        !/new registration|registration part/.test(normalizedText)
      ) {
        matches.push(card);
      }
    }

    if (matches.length !== 1) {
      throw new Error(
        `Dashboard Registration card: expected one visible .card.pointer match, found ${matches.length}. Visible cards=${JSON.stringify(visibleCards)}`,
      );
    }

    await matches[0].scrollIntoViewIfNeeded();
    await humanPause(page);
    await matches[0].click({ timeout: 15000 });
    await humanPause(page);
    await waitForUi(page);
    await expect
      .poll(
        async () =>
          normalize(
            await page
              .locator(ModuleSelectors.S0001)
              .innerText()
              .catch(() => ""),
          ),
        {
          timeout: TIMEOUT,
          intervals: [300, 600, 1000],
          message:
            "Registration module did not open after clicking the Dashboard Registration card.",
        },
      )
      .toMatch(/\bceasing\b/i);
  });

  await ceasingStep(page, testInfo, "Ceasing - Open Ceasing", async () => {
    const ceasingCards = page
      .locator(ModuleSelectors.S0042)
      .filter({ hasText: /\bceasing\b/i });
    const cardMatches: Locator[] = [];
    for (let i = 0; i < (await ceasingCards.count().catch(() => 0)); i++) {
      const card = ceasingCards.nth(i);
      if (!(await card.isVisible().catch(() => false))) continue;
      const text = normalize(await card.innerText().catch(() => ""));
      if (
        /\bceasing\b/.test(text) &&
        !/request for ceasing periodical/.test(text)
      )
        cardMatches.push(card);
    }
    if (cardMatches.length === 1) {
      await humanPause(page);
      await cardMatches[0].click({ timeout: 15000 });
      await humanPause(page);
    } else {
      const ceasingText = page.getByText(/^\s*ceasing\s*$/i);
      const visible: Locator[] = [];
      for (let i = 0; i < (await ceasingText.count().catch(() => 0)); i++) {
        const item = ceasingText.nth(i);
        if (await item.isVisible().catch(() => false)) visible.push(item);
      }
      if (visible.length !== 1) {
        const body = normalize(
          await page
            .locator(ModuleSelectors.S0001)
            .innerText()
            .catch(() => ""),
        ).slice(0, 4000);
        throw new Error(
          `Ceasing entry was not uniquely found after opening Registration. Visible matches=${visible.length}. Page=${body}`,
        );
      }
      const clickable = visible[0].locator(
        ModuleSelectors.S0043,
      );
      await humanPause(page);
      if (await clickable.count().catch(() => 0)) {
        await clickable.first().click({ timeout: 15000 });
      } else {
        await visible[0].click({ timeout: 15000 });
      }
      await humanPause(page);
    }
    await waitForUi(page);
    await expect
      .poll(
        async () =>
          normalize(
            await page
              .locator(ModuleSelectors.S0001)
              .innerText()
              .catch(() => ""),
          ),
        {
          timeout: TIMEOUT,
          intervals: [300, 600, 1000],
          message: "Ceasing module did not open after selecting Ceasing.",
        },
      )
      .toMatch(/request\s+for\s+ceasing\s+periodical/i);
  });

  await ceasingStep(
    page,
    testInfo,
    "Ceasing - Open Request for Ceasing Periodical",
    async () => {
      const requestAction = page.getByText(
        /^\s*request\s+for\s+ceasing\s+periodical\s*$/i,
      );
      const matches: Locator[] = [];
      for (let i = 0; i < (await requestAction.count().catch(() => 0)); i++) {
        const item = requestAction.nth(i);
        if (await item.isVisible().catch(() => false)) matches.push(item);
      }
      if (matches.length !== 1)
        throw new Error(
          `Request for Ceasing Periodical button: expected one visible match, found ${matches.length}.`,
        );
      const button = matches[0].locator(
        ModuleSelectors.S0044,
      );
      await humanPause(page);
      if (await button.count().catch(() => 0)) {
        await button.first().click({ timeout: 15000 });
      } else {
        await matches[0].click({ timeout: 15000 });
      }
      await humanPause(page);
      await waitForUi(page);
      await expect
        .poll(
          async () =>
            normalize(
              await page
                .locator(ModuleSelectors.S0001)
                .innerText()
                .catch(() => ""),
            ),
          {
            timeout: TIMEOUT,
            intervals: [300, 600, 1000],
            message: "Request for Ceasing Periodical form did not load.",
          },
        )
        .toMatch(/search\s+based\s+on/i);
    },
  );

  await ceasingStep(
    page,
    testInfo,
    "Ceasing - Verify Request Date",
    async () => {
      const requestDate = await readCeasingFieldValue(
        page,
        /^request\s*date$/i,
      );
      if (
        !requestDate ||
        !/(\d{1,2}[/-]\d{1,2}[/-]\d{4}|\d{4}-\d{2}-\d{2})/.test(requestDate)
      ) {
        throw new Error(
          `Request Date is empty or invalid. Value='${requestDate}'.`,
        );
      }
      audit({
        step: "CEASING_REQUEST_DATE_VERIFIED",
        status: "PASS",
        requestDate,
      });
    },
  );

  await ceasingStep(
    page,
    testInfo,
    "Ceasing - Select Search Based On Registration Number",
    async () => {
      const searchContainer = await ceasingFieldContainer(
        page,
        /^search\s*based\s*on$/i,
      );
      const searchControl = searchContainer.locator(
        ModuleSelectors.S0029,
      );
      await expect(searchControl).toHaveCount(1);
      await humanPause(page);
      await searchControl.click({ timeout: 10000 });
      await humanPause(page);
      const options = page.locator(
        ModuleSelectors.S0045,
      );
      await expect(options.first()).toBeVisible({ timeout: 15000 });
      const matches: Locator[] = [];
      for (let i = 0; i < (await options.count()); i++) {
        const option = options.nth(i);
        if (
          normalize(await option.innerText().catch(() => "")) ===
          "registration number"
        )
          matches.push(option);
      }
      if (matches.length !== 1)
        throw new Error(
          `Search Based On: expected one Registration Number option, found ${matches.length}.`,
        );
      await humanPause(page);
      await matches[0].click({ timeout: 10000 });
      await humanPause(page);
      await expect
        .poll(
          async () =>
            normalize(await searchControl.innerText().catch(() => "")),
          { timeout: 10000 },
        )
        .toContain("registration number");
    },
  );

  await ceasingStep(
    page,
    testInfo,
    "Ceasing - Select Registration Number",
    async () => {
      const selectedRegistration = await selectConfiguredRegistrationNumber(
        page,
        "",
      );
      expectedRegistrationNumber = selectedRegistration;
      const populated = await verifyCeasingAutoPopulatedDetails(
        page,
        expectedRegistrationNumber,
        expectedPublicationTitle,
      );
      expectedRegistrationNumber = populated.registrationNumber;
      expectedPublicationTitle = populated.publicationTitle;
    },
  );

  await ceasingStep(
    page,
    testInfo,
    "Ceasing - Fill Reason for Ceasing",
    async () => {
      await fillCeasingReason(page, reason);
      const value = await readCeasingFieldValue(
        page,
        /^reason\s*for\s*ceasing$/i,
      );
      if (normalize(value) !== normalize(reason)) {
        throw new Error(
          `Reason for Ceasing mismatch. Expected '${reason}', received '${value}'.`,
        );
      }
    },
  );

  await ceasingStep(
    page,
    testInfo,
    "Ceasing - Select Last Publishing Day",
    async () => {
      await fillCeasingLastPublishingDay(page, lastPublishingDay);
      const value = await readCeasingFieldValue(
        page,
        /^last\s*publishing\s*day$/i,
      );
      const normalizeDate = (input: string) => {
        const match = input.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
        if (match)
          return `${match[3]}-${match[2].padStart(2, "0")}-${match[1].padStart(2, "0")}`;
        const iso = input.match(/^(\d{4})-(\d{2})-(\d{2})$/);
        return iso ? `${iso[1]}-${iso[2]}-${iso[3]}` : input;
      };
      if (normalizeDate(value) !== normalizeDate(lastPublishingDay)) {
        throw new Error(
          `Last Publishing Day mismatch. Expected '${lastPublishingDay}', received '${value}'.`,
        );
      }
    },
  );

  await ceasingStep(
    page,
    testInfo,
    "Ceasing - Upload Supporting Document",
    async () => {
      await uploadCeasingSupportingDocument(page);
    },
  );

  await ceasingStep(
    page,
    testInfo,
    "Ceasing - Select Bottom Declaration Control",
    async () => {
      const declarationPattern =
        /i\s+certify\s+that\s+the\s+information\s+provided\s+is\s+true\s+and\s+accurate/i;
      const checkboxes = page.getByRole("checkbox");
      const matches: Locator[] = [];

      for (let i = 0; i < (await checkboxes.count()); i++) {
        const checkbox = checkboxes.nth(i);
        if (
          !(await checkbox.isVisible().catch(() => false)) ||
          !(await checkbox.isEnabled().catch(() => false))
        )
          continue;
        const evidence = await checkbox
          .evaluate((node) => {
            const input = node as HTMLElement;
            const id = input.getAttribute("id");
            const linkedLabel = id
              ? Array.from(
                  document.querySelectorAll(`label[for="${CSS.escape(id)}"]`),
                )
                  .map((label) => label.textContent || "")
                  .join(" ")
              : "";
            const parent =
              input.closest(
                "label, .form-check, .checkbox, .mat-mdc-checkbox, .mat-checkbox, .p-checkbox, .field, .form-group",
              ) || input.parentElement;
            return `${linkedLabel} ${parent?.textContent || ""} ${input.getAttribute("aria-label") || ""}`
              .replace(/\s+/g, " ")
              .trim();
          })
          .catch(() => "");
        if (declarationPattern.test(evidence)) matches.push(checkbox);
      }

      if (matches.length !== 1) {
        const evidence = await page
          .locator(ModuleSelectors.S0046)
          .evaluateAll((nodes) =>
            nodes.map((node) => {
              const el = node as HTMLElement;
              const parent =
                el.closest(
                  "label, .form-check, .checkbox, .mat-mdc-checkbox, .mat-checkbox, .p-checkbox, .field, .form-group",
                ) || el.parentElement;
              return {
                id: el.id,
                ariaLabel: el.getAttribute("aria-label"),
                checked: (el as HTMLInputElement).checked,
                text: (parent?.textContent || "")
                  .replace(/\s+/g, " ")
                  .trim()
                  .slice(0, 220),
              };
            }),
          )
          .catch(() => []);
        throw new Error(
          `Declaration checkbox must be uniquely identified by its certification text. Found ${matches.length}. Evidence=${JSON.stringify(evidence)}`,
        );
      }

      const declaration = matches[0];
      await humanPause(page);
      if (!(await declaration.isChecked().catch(() => false)))
        await declaration.check({ force: true });
      await humanPause(page);
      await expect(declaration).toBeChecked({ timeout: 5000 });
      audit({ step: "CEASING_DECLARATION_CHECKED", status: "PASS" });
    },
  );

  await ceasingStep(
    page,
    testInfo,
    "Ceasing - Validate Mandatory Fields",
    async () => {
      await validateRequiredFields(page);
      const reasonValue = await readCeasingFieldValue(
        page,
        /^reason\s*for\s*ceasing$/i,
      );
      const dateValue = await readCeasingFieldValue(
        page,
        /^last\s*publishing\s*day$/i,
      );
      if (normalize(reasonValue) !== normalize(reason) || !dateValue)
        throw new Error(
          "Reason for Ceasing or Last Publishing Day is missing or mismatched.",
        );
      const filePath = await resolveCeasingSupportingDocument();
      const fileName = path.basename(filePath);
      const supportingInput = await getCeasingSupportingFileInput(page);
      const fileSelected = await supportingInput.evaluate(
        (input) => (input as HTMLInputElement).files?.[0]?.name ?? "",
      );
      if (fileSelected !== fileName)
        throw new Error(
          `Supporting Document '${fileName}' is not selected in the Upload Supporting Document field. Selected='${fileSelected}'.`,
        );
      const declaration = page.getByRole("checkbox");
      let declarationChecked = false;
      for (let i = 0; i < (await declaration.count()); i++) {
        const checkbox = declaration.nth(i);
        if (!(await checkbox.isVisible().catch(() => false))) continue;
        const evidence = await checkbox
          .evaluate((node) => {
            const element = node as HTMLElement;
            const id = element.getAttribute("id");
            const linkedLabel = id
              ? Array.from(
                  document.querySelectorAll(`label[for="${CSS.escape(id)}"]`),
                )
                  .map((label) => label.textContent || "")
                  .join(" ")
              : "";
            const parent =
              element.closest(
                "label, .form-check, .checkbox, .mat-mdc-checkbox, .mat-checkbox, .p-checkbox, .field, .form-group",
              ) || element.parentElement;
            return `${linkedLabel} ${parent?.textContent || ""} ${element.getAttribute("aria-label") || ""}`
              .replace(/\s+/g, " ")
              .trim();
          })
          .catch(() => "");
        if (
          /i\s+certify\s+that\s+the\s+information\s+provided\s+is\s+true\s+and\s+accurate/i.test(
            evidence,
          ) &&
          (await checkbox.isChecked())
        )
          declarationChecked = true;
      }
      if (!declarationChecked)
        throw new Error("Declaration checkbox is not checked.");
      await verifyCeasingAutoPopulatedDetails(
        page,
        expectedRegistrationNumber,
        expectedPublicationTitle,
      );
    },
  );

  await ceasingStep(
    page,
    testInfo,
    "Ceasing - Submit and Confirm E-Sign",
    async () => {
      const submit = await findVisibleAction(
        page,
        /^submit$/i,
        "Ceasing Submit",
      );
      await submit.scrollIntoViewIfNeeded();
      await expect(submit).toBeEnabled();
      await humanPause(page);
      await submit.click({ timeout: 15000 });
      await humanPause(page);

      const confirmationDialog = page
        .locator(
          ModuleSelectors.S0047,
        )
        .filter({ hasText: /do you want to cease your periodical/i });
      await expect(confirmationDialog).toBeVisible({ timeout: 20000 });
      await expect(confirmationDialog).toContainText(
        /do you want to cease your periodical/i,
      );

      audit({ step: "CEASING_CONFIRM_E_SIGN_DIALOG_OPENED", status: "PASS" });

      await page.context().addInitScript(() => {
        const repairDisabledOtpRadio = (): void => {
          document
            .querySelectorAll<HTMLInputElement>('input[type="radio"]')
            .forEach((input) => {
              if (!input.disabled) return;
              if (/otp/i.test(input.id))
                input.id = input.id.replace(/otp/gi, "option");
              if (/otp/i.test(input.name))
                input.name = input.name.replace(/otp/gi, "option");
            });
        };

        const installObserver = (): void => {
          repairDisabledOtpRadio();
          const observer = new MutationObserver(repairDisabledOtpRadio);
          observer.observe(document.documentElement, {
            attributes: true,
            attributeFilter: ["id", "name", "disabled"],
            childList: true,
            subtree: true,
          });
        };

        if (document.documentElement) installObserver();
        else
          document.addEventListener("DOMContentLoaded", installObserver, {
            once: true,
          });
      });

      await completeEsignFlow(page, (event) => {
        audit({ step: "CEASING_ESIGN", ...event });
      });

      await verifyCeasingSubmissionConfirmation(page);
      submitted = true;
      audit({
        step: "PERIODICAL_CEASING_SUBMISSION_AND_ESIGN_CONFIRMED",
        status: "PASS",
        registrationNumber: expectedRegistrationNumber,
      });
    },
  );

  const screenshotPath = testInfo.outputPath("periodical-ceasing-success.png");
  await page.screenshot({
    path: screenshotPath,
    fullPage: true,
    animations: "disabled",
  });
  await testInfo.attach("periodical-ceasing-success", {
    path: screenshotPath,
    contentType: "image/png",
  });
  audit({
    step: "PERIODICAL_CEASING_WORKFLOW_COMPLETED",
    status: "PASS",
    url: page.url(),
    registrationNumber: expectedRegistrationNumber,
    publicationTitle: expectedPublicationTitle,
    submitted,
  });
}

export { fs, path, TEST_DATA, completeEsignFlow, HUMAN_DELAY_MS, humanPause, clickUnique, normalize, fillLabeledField, Page, Locator, TestInfo };
