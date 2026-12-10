import type { Page, Frame, Locator, BrowserContext, Dialog } from "@playwright/test";
import { expect } from "@playwright/test";
import { SELECTORS as ModuleSelectors } from "../../selectors/index";
import * as fs from "fs";
import path from "path";
import { TEST_DATA } from "../../../../../../test-data";
import { credentialManager } from "../../../../../core/security/credential-manager";

export const BASE_URL = process.env.BASE_URL || "http://35.244.3.22/rni-uat";
export const LOGIN_URL = `${BASE_URL}/#/auth/login`;
export const REGISTRATION_LIST_URL = `${BASE_URL}/#/auth/publisher/registration/registration-list`;
export const CREDENTIALS_FILE =
  process.env.CREDENTIALS_FILE?.trim() ||
  process.env.SIGNUP_CREDENTIALS_FILE?.trim() ||
  path.resolve(
    process.env.AUTOMATION_DIR?.trim() || process.cwd(),
    process.env.AUTOMATION_DIR?.trim() ? "signup-credentials.json" : path.join("artifacts", "signup-credentials.json")
  );
export const OWNER_EMAIL = process.env.OWNER_LOGIN_ID?.trim() || "";
export const OWNER_PASSWORD = "";

export const REGISTRATION_SEARCH = OWNER_EMAIL;
export const AADHAAR_NUMBER = TEST_DATA.esign.aadhaar;
export const TIMEOUT = 30000;
export const CDAC_URL = /esignservice\.cdac\.in/i;
export const VIEW_SELECTOR = 'i.pi-eye[ptooltip="View Registration"], [ptooltip="View Registration"].pi-eye';

export type OwnerCredential = {
  email: string;
  password: string;
  createdAt?: string;
  timestamp?: string;
};

export async function waitUntil(
  condition: () => Promise<boolean>,
  timeout: number,
  description: string
): Promise<void> {
  const deadline = Date.now() + timeout;
  let lastError = "";

  while (Date.now() < deadline) {
    try {
      if (await condition()) return;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await new Promise(resolve => setTimeout(resolve, 300));
  }

  throw new Error(`[TIMEOUT] ${description}${lastError ? ` | ${lastError}` : ""}`);
}

export async function getOwnerCredentials(): Promise<OwnerCredential> {
  let entries: Array<{ email?: string; createdAt?: string; timestamp?: string; environment?: string; role?: string }> = [];
  if (fs.existsSync(CREDENTIALS_FILE)) {
    const raw: unknown = JSON.parse(fs.readFileSync(CREDENTIALS_FILE, "utf8"));
    entries = Array.isArray(raw) ? raw : raw && typeof raw === "object" && Array.isArray((raw as { credentials?: unknown }).credentials)
      ? (raw as { credentials: typeof entries }).credentials : raw && typeof raw === "object" ? [raw as typeof entries[number]] : [];
  }
  const env = (process.env.TEST_ENV || process.env.NODE_ENV || "development").trim().toLowerCase();
  const candidates = entries.filter(item => typeof item.email === "string" && item.email.trim() &&
    (!item.environment || item.environment.trim().toLowerCase() === env) &&
    (!item.role || /owner\s*\/\s*applicant|owner of newspapers and periodicals/i.test(item.role)));
  candidates.sort((a, b) => new Date(b.createdAt || b.timestamp || 0).getTime() - new Date(a.createdAt || a.timestamp || 0).getTime());
  const email = OWNER_EMAIL || candidates[0]?.email?.trim() || "";
  if (!email) throw new Error(`[AUTH] No Owner/Applicant email found for ${env}. Set OWNER_LOGIN_ID or complete Signup first.`);
  const stored = await credentialManager.get(email, "ownerApplicant");
  if (stored.identity && stored.identity !== "ownerApplicant" && stored.identity !== "legacy") {
    throw new Error(`[AUTH] Credential identity mismatch for ${email}. Expected ownerApplicant.`);
  }
  return { email: stored.email, password: stored.password, createdAt: candidates.find(item => item.email?.trim().toLowerCase() === email.toLowerCase())?.createdAt, timestamp: candidates.find(item => item.email?.trim().toLowerCase() === email.toLowerCase())?.timestamp };
}

export async function installDialogHandler(page: Page): Promise<void> {
  page.on("dialog", async (dialog: Dialog) => {
    console.log(`[BROWSER DIALOG] ${dialog.type()}: ${dialog.message()}`);
    await dialog.accept().catch(() => { });
  });
}

export async function clickVerified(locator: Locator, description: string, timeout = TIMEOUT): Promise<void> {
  await expect(locator).toBeVisible({ timeout });
  await expect(locator).toBeEnabled({ timeout });
  await locator.scrollIntoViewIfNeeded();

  try {
    await locator.click({ timeout });
  } catch (error) {
    console.log(`[CLICK] Normal click failed for ${description}: ${error instanceof Error ? error.message : String(error)}`);
    await locator.click({ timeout: 5000, force: true });
  }

  console.log(`[CLICKED] ${description}`);
}

export async function visibleCount(locator: Locator): Promise<number> {
  const count = await locator.count().catch(() => 0);
  let visible = 0;

  for (let i = 0; i < count; i++) {
    if (await locator.nth(i).isVisible().catch(() => false)) visible++;
  }

  return visible;
}

export async function findVisibleLocator(root: Page | Frame, selectors: string[]): Promise<Locator | undefined> {
  for (const selector of selectors) {
    const group = root.locator(selector);
    const count = await group.count().catch(() => 0);

    for (let i = 0; i < count; i++) {
      const candidate = group.nth(i);
      if (await candidate.isVisible().catch(() => false)) return candidate;
    }
  }

  return undefined;
}

export async function findActionTarget(
  root: Page | Frame,
  pattern: RegExp,
  selectors: string[] = []
): Promise<Locator | undefined> {
  for (const selector of selectors) {
    const candidate = await findVisibleLocator(root, [selector]);

    if (
      candidate &&
      await candidate.isEnabled().catch(() => false)
    ) {
      return candidate;
    }
  }

  const buttons = root.getByRole("button", { name: pattern });
  const buttonCount = await buttons.count().catch(() => 0);

  for (let i = buttonCount - 1; i >= 0; i--) {
    const candidate = buttons.nth(i);

    if (
      await candidate.isVisible().catch(() => false) &&
      await candidate.isEnabled().catch(() => false)
    ) {
      return candidate;
    }
  }

  const text = root.getByText(pattern).last();

  if (await text.isVisible().catch(() => false)) {
    const parent = text.locator(ModuleSelectors.S0001);

    if (
      await parent.count().catch(() => 0) > 0 &&
      await parent.isVisible().catch(() => false) &&
      await parent.isEnabled().catch(() => false)
    ) {
      return parent;
    }

    if (await text.isEnabled().catch(() => false)) return text;
  }

  return undefined;
}

export async function findActionAcrossPages(
  context: BrowserContext,
  pattern: RegExp,
  selectors: string[] = []
): Promise<{ page: Page; frame: Frame; target: Locator } | undefined> {
  for (const currentPage of context.pages().filter(item => !item.isClosed())) {
    for (const frame of currentPage.frames()) {
      const target = await findActionTarget(frame, pattern, selectors);
      if (target) return { page: currentPage, frame, target };
    }
  }

  return undefined;
}

export async function clickSendAnyway(
  context: BrowserContext,
  timeout = 90000
): Promise<boolean> {
  const deadline = Date.now() + timeout;

  const selectors = [
    'button:has-text("Send anyway")',
    'input[type="button"][value*="Send anyway" i]',
    'input[type="submit"][value*="Send anyway" i]',
    'a:has-text("Send anyway")',
    '[role="button"]:has-text("Send anyway")',
    "#proceed-button",
    'button[id*="proceed" i]'
  ];

  while (Date.now() < deadline) {
    for (const page of context.pages().filter(item => !item.isClosed())) {
      for (const frame of page.frames()) {
        const body = (
          await frame.locator(ModuleSelectors.S0002).innerText().catch(() => "")
        ).replace(/\s+/g, " ");

        if (
          /signed successfully|e-sign successful|successfully signed|request processed|submission successful|successfully submitted/i.test(body)
        ) {
          console.log(`[ESIGN] Signing result detected on ${page.url()}`);
          return false;
        }

        for (const selector of selectors) {
          const group = frame.locator(selector);
          const count = await group.count().catch(() => 0);

          for (let i = count - 1; i >= 0; i--) {
            const candidate = group.nth(i);

            if (
              !(await candidate.isVisible().catch(() => false)) ||
              !(await candidate.isEnabled().catch(() => false))
            ) {
              continue;
            }

            const text = await candidate.innerText().catch(() => "");
            const value = await candidate.getAttribute("value").catch(() => "");
            const ariaLabel = await candidate.getAttribute("aria-label").catch(() => "");
            const title = await candidate.getAttribute("title").catch(() => "");

            const label = [text, value, ariaLabel, title]
              .filter(Boolean)
              .join(" ")
              .replace(/\s+/g, " ")
              .trim();

            const exactLabelMatch = /^Send\s+anyway$/i.test(label);
            const proceedButtonMatch =
              (selector === "#proceed-button" ||
                selector === 'button[id*="proceed" i]') &&
              /Send\s+anyway/i.test(body);

            if (!exactLabelMatch && !proceedButtonMatch) {
              continue;
            }

            await page.bringToFront().catch(() => { });
            await clickVerified(candidate, "CDAC Send anyway", 15000);

            console.log(
              `[ESIGN] Send anyway clicked. Page=${page.url()} Frame=${frame.url()}`
            );

            await page.waitForTimeout(500).catch(() => { });
            return true;
          }
        }
      }
    }

    await new Promise(resolve => setTimeout(resolve, 300));
  }

  const diagnostics = context.pages()
    .filter(item => !item.isClosed())
    .map(item => {
      const frames = item.frames().map(frame => frame.url()).join(", ");
      return `${item.url()} | Frames=${frames}`;
    })
    .join(" || ");

  console.log(`[ESIGN] Send anyway was not found within ${timeout}ms. ${diagnostics}`);
  return false;
}

export async function closeInitialDialogs(page: Page): Promise<void> {
  const dialogs = page.locator([
    '[role="dialog"]:visible',
    '[aria-modal="true"]:visible',
    ".mat-dialog-container:visible",
    ".mat-mdc-dialog-container:visible",
    ".p-dialog:visible",
    ".modal.show:visible",
    ".swal2-popup:visible"
  ].join(", "));

  const closeSelectors = [
    'button[aria-label*="close" i]',
    'button[title*="close" i]',
    ".p-dialog-header-close",
    ".mat-mdc-dialog-close",
    'button:has-text("Got it")',
    'button:has-text("Close")',
    'button:has-text("OK")',
    'button:has-text("Understood")',
    'button:has-text("×")'
  ];

  for (let attempt = 0; attempt < 6; attempt++) {
    const count = await dialogs.count().catch(() => 0);
    if (count === 0) return;

    let closed = false;

    for (let i = count - 1; i >= 0; i--) {
      const dialog = dialogs.nth(i);
      if (!(await dialog.isVisible().catch(() => false))) continue;

      const dialogText = (await dialog.innerText().catch(() => "")).replace(/\s+/g, " ");
      console.log(`[DIALOG] ${dialogText.slice(0, 250)}`);

      if (/aadhaar|otp|send anyway|e-sign|esign/i.test(dialogText)) continue;

      for (const selector of closeSelectors) {
        const button = dialog.locator(selector).last();

        if (
          await button.isVisible().catch(() => false) &&
          await button.isEnabled().catch(() => false)
        ) {
          try {
            await button.click({ timeout: 2000 });
            closed = true;
            break;
          } catch { }
        }
      }

      if (closed) break;
    }

    if (!closed) return;
    await page.waitForTimeout(300);
  }
}

export async function loginOwner(page: Page): Promise<void> {
  const credentials = await getOwnerCredentials();

  await page.goto(LOGIN_URL, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => { });
  await closeInitialDialogs(page);

  const username = page.locator([
    'input[formcontrolname="username"]',
    'input[formcontrolname="email"]',
    'input[type="email"]',
    'input[name="username"]'
  ].join(", ")).first();

  const password = page.locator([
    'input[formcontrolname="password"]',
    'input[type="password"]',
    'input[name="password"]'
  ].join(", ")).first();

  await expect(username).toBeVisible({ timeout: TIMEOUT });
  await expect(password).toBeVisible({ timeout: TIMEOUT });
  await username.fill(credentials.email);
  await password.fill(credentials.password);

  const captcha = page.locator([
    'input[formcontrolname="captcha"]',
    'input[placeholder*="captcha" i]',
    'input[name*="captcha" i]',
    'input[id*="captcha" i]'
  ].join(", ")).first();

  if (await captcha.isVisible().catch(() => false)) {
    console.log("[AUTH] Enter CAPTCHA manually in the browser.");

    await waitUntil(
      async () => (await captcha.inputValue().catch(() => "")).trim().length > 0,
      120000,
      "Manual CAPTCHA entry"
    );
  }

  const loginButton = page.locator(
    ModuleSelectors.S0003
  ).last();

  await clickVerified(loginButton, "Owner Login");

  await waitUntil(async () => {
    if (/\/auth\/login/i.test(page.url())) return false;

    const body = (await page.locator(ModuleSelectors.S0002).innerText().catch(() => "")).replace(/\s+/g, " ");

    return /dashboard|application status|registration list|auth\/publisher/i.test(
      `${page.url()} ${body}`
    );
  }, 60000, "Owner dashboard");

  await closeInitialDialogs(page);
  console.log(`[AUTH] Owner dashboard ready: ${page.url()}`);
}

export async function isRegistrationListOpen(page: Page): Promise<boolean> {
  if (await visibleCount(page.locator(VIEW_SELECTOR)) > 0) return true;

  const body = (await page.locator(ModuleSelectors.S0002).innerText().catch(() => "")).replace(/\s+/g, " ");

  return /registration list page/i.test(body) && /registration|publisher/i.test(body);
}

export async function openPartBDashboard(page: Page): Promise<void> {
  await closeInitialDialogs(page);

  if (await isRegistrationListOpen(page)) {
    console.log(`[PART-B] Registration list already open: ${page.url()}`);
    return;
  }

  const menuPatterns = [
    /New Registration\s*PART\s*[–-]?\s*B/i,
    /To be filled by Publisher/i
  ];

  for (const pattern of menuPatterns) {
    const labels = page.getByText(pattern);
    const count = await labels.count().catch(() => 0);

    for (let i = 0; i < count; i++) {
      const label = labels.nth(i);

      if (!(await label.isVisible().catch(() => false))) continue;

      const parent = label.locator(
        ModuleSelectors.S0004
      );

      const target = await parent.count().catch(() => 0) > 0 &&
        await parent.isVisible().catch(() => false) ? parent : label;

      try {
        await clickVerified(target, "Part-B dashboard menu", 10000);
        await waitUntil(
          () => isRegistrationListOpen(page),
          12000,
          "Part-B registration list"
        );

        console.log(`[PART-B] Registration list opened: ${page.url()}`);
        return;
      } catch (error) {
        console.log(
          `[PART-B] Menu attempt failed: ${error instanceof Error ? error.message : String(error)}`
        );
      }
    }
  }

  const numberedIcon = page.locator(ModuleSelectors.S0005)
    .filter({ hasText: /^\s*format_list_numbered\s*$/ })
    .first();

  if (await numberedIcon.isVisible().catch(() => false)) {
    const parent = numberedIcon.locator(
      ModuleSelectors.S0004
    );

    const target = await parent.count().catch(() => 0) > 0 &&
      await parent.isVisible().catch(() => false) ? parent : numberedIcon;

    try {
      await clickVerified(target, "Part-B numbered-list menu", 10000);
      await waitUntil(
        () => isRegistrationListOpen(page),
        12000,
        "Part-B list after icon click"
      );
      return;
    } catch { }
  }

  console.log(`[PART-B] Trying registration-list route: ${REGISTRATION_LIST_URL}`);

  await page.goto(REGISTRATION_LIST_URL, {
    waitUntil: "domcontentloaded",
    timeout: 60000
  });

  await page.waitForLoadState("networkidle", { timeout: 10000 }).catch(() => { });

  try {
    await waitUntil(
      () => isRegistrationListOpen(page),
      20000,
      "Part-B list after route navigation"
    );
  } catch (error) {
    const body = (await page.locator(ModuleSelectors.S0002).innerText().catch(() => "")).replace(/\s+/g, " ");

    throw new Error(
      `[PART-B] Registration list not found. URL=${page.url()} | Body=${body.slice(0, 1000)} | ${error instanceof Error ? error.message : String(error)}`
    );
  }

  console.log(`[PART-B] Registration list opened: ${page.url()}`);
}
export async function openFirstRegistration(page: Page): Promise<void> {
    await closeInitialDialogs(page);

    await waitUntil(
        async () => await visibleCount(page.locator(VIEW_SELECTOR)) > 0,
        TIMEOUT,
        "View Registration control"
    );

    const view = await findVisibleLocator(page, [VIEW_SELECTOR]);

    if (!view) {
        throw new Error("[PART-B] No visible View Registration control was found.");
    }

    const row = view.locator(ModuleSelectors.S0006);

    if (await row.count().catch(() => 0) > 0) {
        console.log(
            `[PART-B] Registration row: ${(await row.innerText().catch(() => "")).replace(/\s+/g, " ").trim()}`
        );
    }

    const beforeUrl = page.url();

    await clickVerified(view, "First View Registration");

    await waitUntil(async () => {
        const body = (await page.locator(ModuleSelectors.S0002).innerText().catch(() => "")).replace(/\s+/g, " ");

        return page.url() !== beforeUrl ||
            /registration details|E-Sign\s*&\s*Submit|e-sign/i.test(body);
    }, TIMEOUT, "Registration details");

    console.log(`[PART-B] Registration opened: ${page.url()}`);
}

export async function findEsignPage(context: BrowserContext, ownerPage: Page): Promise<Page> {
  await waitUntil(async () => context.pages().some(
    candidate => !candidate.isClosed() && CDAC_URL.test(candidate.url())
  ) || (
      !ownerPage.isClosed() && CDAC_URL.test(ownerPage.url())
    ), 120000, "CDAC E-Sign page");

  const cdac = context.pages().find(
    candidate => !candidate.isClosed() && CDAC_URL.test(candidate.url())
  );

  const target = cdac || (
    CDAC_URL.test(ownerPage.url()) ? ownerPage : undefined
  );

  if (!target) {
    throw new Error(`[ESIGN] CDAC page not found. Owner URL=${ownerPage.url()}`);
  }

  await target.bringToFront().catch(() => { });
  await installDialogHandler(target);

  return target;
}

export async function readBodyAcrossFrames(page: Page): Promise<string> {
  const parts: string[] = [];

  for (const frame of page.frames()) {
    const body = await frame.locator(ModuleSelectors.S0002).innerText().catch(() => "");

    if (body.trim()) {
      parts.push(body.replace(/\s+/g, " "));
    }
  }

  return parts.join(" | ");
}

export async function runCdacEsign(context: BrowserContext, ownerPage: Page): Promise<void> {
  const cdacPage = await findEsignPage(context, ownerPage);

  await cdacPage.bringToFront().catch(() => { });
  await cdacPage.waitForLoadState("domcontentloaded").catch(() => { });

  const aadhaarSelectors = [
    "#VidId",
    'input[id*="vid" i]',
    'input[formcontrolname*="aadhaar" i]',
    'input[name*="aadhaar" i]',
    'input[placeholder*="Aadhaar" i]',
    'input[placeholder*="UID" i]',
    'input[id*="aadhaar" i]',
    'input[maxlength="12"]'
  ];

  let aadhaar: Locator | undefined;
  let aadhaarFrame: Frame | undefined;

  await waitUntil(async () => {
    for (const frame of cdacPage.frames()) {
      const candidate = await findVisibleLocator(frame, aadhaarSelectors);

      if (candidate) {
        aadhaar = candidate;
        aadhaarFrame = frame;
        return true;
      }
    }

    return false;
  }, 60000, "CDAC Aadhaar input");

  if (!aadhaar || !aadhaarFrame) {
    throw new Error(
      `[ESIGN] Aadhaar input not found. URL=${cdacPage.url()} | Body=${(await readBodyAcrossFrames(cdacPage)).slice(0, 1000)}`
    );
  }

  if (AADHAAR_NUMBER) {
    if (!/^\d{12}$/.test(AADHAAR_NUMBER)) {
      throw new Error("[ESIGN] AADHAAR_NUMBER must contain exactly 12 digits.");
    }

    await aadhaar.fill(AADHAAR_NUMBER);
    console.log("[ESIGN] Aadhaar entered from environment variable.");
  } else {
    console.log("[ESIGN] Enter the 12-digit Aadhaar number manually in the CDAC window.");
  }

  await waitUntil(async () => {
    const value = (await aadhaar!.inputValue().catch(() => "")).replace(/\D/g, "");
    return value.length === 12;
  }, 180000, "12-digit Aadhaar entry");

  const getOtpSelectors = [
    "#getOtpId",
    'input[id*="getotp" i]',
    'button[id*="getotp" i]',
    'input[type="button"][value*="Get OTP" i]',
    'input[type="submit"][value*="Get OTP" i]',
    'button:has-text("Get OTP")',
    'input[value*="Get OTP" i]'
  ];

  let getOtp: Locator | undefined;
  let getOtpFrame: Frame | undefined;

  await waitUntil(async () => {
    for (const frame of cdacPage.frames()) {
      const candidate = await findActionTarget(
        frame,
        /Get\s*OTP/i,
        getOtpSelectors
      );

      if (candidate) {
        getOtp = candidate;
        getOtpFrame = frame;
        return true;
      }
    }

    return false;
  }, 30000, "Enabled Get OTP control");

  if (!getOtp || !getOtpFrame) {
    throw new Error(
      `[ESIGN] Get OTP control not found or disabled. Frames=${cdacPage.frames().map(frame => frame.url()).join(" | ")}`
    );
  }

  await clickVerified(getOtp, "CDAC Get OTP", 15000);

  console.log("[ESIGN] Get OTP clicked. Enter the received OTP manually.");

  const otpSelectors = [
    "#OtpId",
    "#otpId",
    'input[id*="otp" i]',
    'input[name*="otp" i]',
    'input[formcontrolname*="otp" i]',
    'input[placeholder*="OTP" i]',
    'input[autocomplete="one-time-code"]'
  ];

  let otpFrame: Frame | undefined;
  let otpInputs: Locator[] = [];

  await waitUntil(async () => {
    for (const frame of cdacPage.frames()) {
      const candidates: Locator[] = [];
      const explicit = frame.locator(otpSelectors.join(", "));
      const count = await explicit.count().catch(() => 0);

      for (let i = 0; i < count; i++) {
        const candidate = explicit.nth(i);

        if (await candidate.isVisible().catch(() => false)) {
          candidates.push(candidate);
        }
      }

      if (candidates.length > 0) {
        otpFrame = frame;
        otpInputs = candidates;
        return true;
      }

      for (const selector of ['input[maxlength="6"]', 'input[maxlength="1"]']) {
        const fallback = frame.locator(selector);
        const fallbackCount = await fallback.count().catch(() => 0);

        for (let i = 0; i < fallbackCount; i++) {
          const candidate = fallback.nth(i);

          if (await candidate.isVisible().catch(() => false)) {
            candidates.push(candidate);
          }
        }

        if (candidates.length > 0) {
          otpFrame = frame;
          otpInputs = candidates;
          return true;
        }
      }
    }

    return false;
  }, 180000, "CDAC OTP input after Get OTP");

  if (!otpFrame || otpInputs.length === 0) {
    throw new Error(
      `[ESIGN] OTP input not found. URL=${cdacPage.url()} | Body=${(await readBodyAcrossFrames(cdacPage)).slice(0, 1000)}`
    );
  }

  console.log("[ESIGN] Waiting for manual OTP entry.");

  await waitUntil(async () => {
    const values: string[] = [];

    for (const input of otpInputs) {
      values.push(
        (await input.inputValue().catch(() => "")).replace(/\D/g, "")
      );
    }

    if (values.length > 1) {
      return values.every(value => value.length === 1);
    }

    return (values[0] || "").length >= 6;
  }, 180000, "Complete manual OTP entry");

  const submitSelectors = [
    "#submitId",
    'input[type="submit"][value="Submit" i]',
    'input[type="button"][value="Submit" i]',
    'button:has-text("Submit")'
  ];

  let submit: Locator | undefined;
  let submitFrame: Frame | undefined;

  await waitUntil(async () => {
    for (const frame of cdacPage.frames()) {
      const candidate = await findActionTarget(
        frame,
        /^Submit$/i,
        submitSelectors
      );

      if (candidate) {
        submit = candidate;
        submitFrame = frame;
        return true;
      }
    }

    return false;
  }, 30000, "Enabled CDAC Submit control");

  if (!submit || !submitFrame) {
    throw new Error("[ESIGN] Submit button not found or disabled after OTP entry.");
  }

  await clickVerified(submit, "CDAC OTP Submit", 15000);

  console.log("[ESIGN] CDAC OTP submitted. Waiting for Send anyway or a signing result.");

  const sendAnywayClicked = await clickSendAnyway(context, 90000);
  let signingResultObserved = false;

  for (const currentPage of context.pages().filter(item => !item.isClosed())) {
    const body = await readBodyAcrossFrames(currentPage);

    if (
      /signed successfully|e-sign successful|successfully signed|request processed|submission successful|successfully submitted/i.test(body)
    ) {
      signingResultObserved = true;
      console.log(`[ESIGN] Signing result detected on ${currentPage.url()}`);
      break;
    }
  }

  if (!sendAnywayClicked && !signingResultObserved) {
    const diagnostics = context.pages()
      .filter(item => !item.isClosed())
      .map(item =>
        `${item.url()} | Frames=${item.frames().map(frame => frame.url()).join(", ")}`
      )
      .join(" || ");

    throw new Error(
      `[ESIGN] Neither Send anyway nor a successful signing result was detected after CDAC OTP Submit. ${diagnostics}`
    );
  }

  console.log(
    `[ESIGN] CDAC processing completed. Send anyway clicked=${sendAnywayClicked}.`
  );
}

export async function submitOwnerEsign(page: Page): Promise<void> {
  const context = page.context();
  const pagesBeforeClick = new Set(context.pages());

  const button = page.getByRole("button", {
    name: /^E-Sign\s*&\s*Submit$/i
  }).last();

  const label = page.locator(ModuleSelectors.S0007)
    .filter({ hasText: /^E-Sign\s*&\s*Submit$/i })
    .last();

  const target = await button.isVisible().catch(() => false)
    ? button
    : label.locator(ModuleSelectors.S0008);

  await clickVerified(target, "Owner E-Sign & Submit", 20000);

  await waitUntil(async () => {
    return context.pages().some(current =>
      !current.isClosed() && CDAC_URL.test(current.url())
    ) || (
        !page.isClosed() && CDAC_URL.test(page.url())
      ) || context.pages().some(current =>
        !current.isClosed() &&
        !pagesBeforeClick.has(current) &&
        /esign|e-sign/i.test(current.url())
      );
  }, 90000, "CDAC E-Sign popup or navigation");

  await runCdacEsign(context, page);

  const confirmationPattern =
    /successfully submitted|submission successful|e-sign successful|signed successfully|application submitted|submitted successfully|e-?sign completed/i;

  await waitUntil(async () => {
    for (const currentPage of context.pages().filter(item => !item.isClosed())) {
      if (CDAC_URL.test(currentPage.url())) continue;

      const body = await readBodyAcrossFrames(currentPage);

      if (confirmationPattern.test(body)) {
        console.log(`[ESIGN] Owner confirmation detected at ${currentPage.url()}`);
        return true;
      }
    }

    return false;
  }, 120000, "Owner application callback and explicit confirmation");

  console.log("[ESIGN] Owner application submission confirmed.");
}

export { fs, TEST_DATA };
