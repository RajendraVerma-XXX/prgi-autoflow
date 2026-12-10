import { expect } from "@playwright/test";
import { SELECTORS as ModuleSelectors } from "../selectors/index";
import type { Page, BrowserContext } from "@playwright/test";

import { UniversalFormEngine } from "../../../../../playwright/UniversalFormEngine";
import * as path from "path";
import * as fs from "fs";
import process from "node:process";
import { Buffer } from "node:buffer";
import { TEST_DATA } from "../../../../../../test-data";
import { RegistrationPartAPage } from "../pages";
import { logger } from "../../../../../infrastructure/logging/logger";
import dotenv from "dotenv";
dotenv.config();

export const BASE_URL = process.env.BASE_URL || "http://35.244.3.22/rni-uat";
export const KEEP_BROWSER_OPEN = false;
function resolveUploadAsset(environmentKey: string, testFixture: string, expectedExtension: string): string {
  const configured = process.env[environmentKey]?.trim();
  const testMode = /^(1|true|yes)$/i.test(process.env.PRGI_TEST_MODE || "false");
  const selected = configured || (testMode ? testFixture : "");
  if (!selected) {
    throw new Error(`[UPLOAD] ${environmentKey} is required. Configure a genuine authorized document path in the selected environment file.`);
  }
  const resolved = path.isAbsolute(selected) ? selected : path.resolve(process.cwd(), selected);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile() || fs.statSync(resolved).size < 1024) {
    throw new Error(`[UPLOAD] ${environmentKey} file is missing or too small: ${resolved}`);
  }
  const extension = path.extname(resolved).toLowerCase();
  if (extension !== expectedExtension) {
    throw new Error(`[UPLOAD] ${environmentKey} must use ${expectedExtension}; received ${extension || "no extension"}.`);
  }
  const signature = fs.readFileSync(resolved).subarray(0, 8);
  const valid = expectedExtension === ".pdf"
    ? signature.subarray(0, 5).toString("ascii") === "%PDF-" && fs.readFileSync(resolved).includes(Buffer.from("%%EOF"))
    : expectedExtension === ".png" && signature.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  if (!valid) throw new Error(`[UPLOAD] ${environmentKey} file content does not match ${expectedExtension}: ${resolved}`);
  if (!testMode && fs.readFileSync(resolved).includes(Buffer.from("TEST ONLY"))) {
    throw new Error(`[UPLOAD] Synthetic test fixture cannot be used when PRGI_TEST_MODE is disabled: ${resolved}`);
  }
  return resolved;
}

export const CONFIG = {
  BASE_URL,
  LOGIN_URL: `${BASE_URL}/${process.env.LOGIN_PATH || "#/auth/login"}`,
  APPLY_URL: `${BASE_URL}/${process.env.APPLY_PATH || "#/auth/publisher/title-verification/apply-title-verification"}`,
  get ID_PROOF_FILE_PATH(): string { return resolveUploadAsset("PART_A_ID_PROOF_FILE", "test-data/assets/test-only-id-proof.pdf", ".pdf"); },
  get ADDRESS_PROOF_FILE_PATH(): string { return resolveUploadAsset("PART_A_ADDRESS_PROOF_FILE", "test-data/assets/test-only-address-proof.pdf", ".pdf"); },
  get APPLICANT_IMAGE_FILE_PATH(): string { return resolveUploadAsset("PART_A_APPLICANT_IMAGE_FILE", "test-data/assets/test-only-applicant-image.png", ".png"); },
  get AFFIDAVIT_FILE_PATH(): string { return resolveUploadAsset("PART_A_AFFIDAVIT_FILE", "test-data/assets/sample-affidavit.pdf", ".pdf"); },
  get DUMMY_FILE_PATH(): string { return this.APPLICANT_IMAGE_FILE_PATH; },
};

export async function closeRealDialogs(page: Page, label = "dialog") {
  const dialogs = page.locator(
    ModuleSelectors.S0019
  );
  const count = await dialogs.count().catch(() => 0);
  if (count === 0) return;
  logger.info("Closing active dialog overlays");
  for (let i = 0; i < count; i++) {
    const d = dialogs.nth(i);
    if (!(await d.isVisible().catch(() => false))) continue;
    const btn = d
      .locator(
        ModuleSelectors.S0020
      )
      .first();
    if (await btn.isVisible().catch(() => false)) {
      await btn.click({ force: true }).catch(() => { });
    } else {
      await page.keyboard.press("Escape").catch(() => { });
    }
    await page.waitForTimeout(350);
  }
}

export async function expandPanel(page: Page, headerText: RegExp) {
  const header = page.locator(ModuleSelectors.S0021).filter({ hasText: headerText }).first();
  await expect(header).toBeVisible({ timeout: 20_000 });
  await header.scrollIntoViewIfNeeded();
  if ((await header.getAttribute("aria-expanded")) !== "true") {

    await header.click({ force: true });
    await page.waitForTimeout(800);
  }
}

export async function checkCheckboxByKeywords(page: Page, keywords: string[], section: string) {

  await page.waitForTimeout(600);
  for (const kw of keywords) {
    const loc = page
      .locator(ModuleSelectors.S0022)
      .filter({ hasText: new RegExp(kw, "i") })
      .first();
    if ((await loc.count()) && (await loc.isVisible().catch(() => false))) {

      await loc.scrollIntoViewIfNeeded();
      const input = loc.locator(ModuleSelectors.S0023).first();
      if (await input.count()) await input.click({ force: true });
      else await loc.click({ force: true });
      await page.waitForTimeout(500);
      return true;
    }
  }
  logger.warn("Registration -A  Compliance target could not be resolved");
  return false;
}

export async function fillByFC(page: Page, fc: string, value: string): Promise<boolean> {

  try {
    const input = page
      .locator(`input[formcontrolname="${fc}"], textarea[formcontrolname="${fc}"]`)
      .first();

    if ((await input.count()) === 0) {

      return false;
    }

    const disabled = await input.isDisabled().catch(() => true);
    const readonly = await input
      .evaluate((el: HTMLInputElement) => el.readOnly)
      .catch(() => true);
    if (disabled || readonly) {

      return true;
    }

    await input.evaluate((el: HTMLElement) =>
      el.scrollIntoView({ block: "center", behavior: "instant" })
    );
    await page.waitForTimeout(100);

    await input.click({ force: true, timeout: 3000 }).catch(() => { });
    await input.press("Control+a").catch(() => { });
    await input.press("Backspace").catch(() => { });
    await page.waitForTimeout(80);

    try {
      await input.fill(value, { timeout: 3000 });
    } catch {
      await input.evaluate((el: HTMLInputElement, v: string) => {
        el.focus();
        el.value = "";
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.value = v;
        el.dispatchEvent(
          new InputEvent("input", {
            bubbles: true,
            cancelable: true,
            inputType: "insertText",
            data: v,
          })
        );
        el.dispatchEvent(new Event("change", { bubbles: true }));
        el.dispatchEvent(new Event("blur", { bubbles: true }));
      }, value);
    }

    await input.press("Tab").catch(() => { });
    await page.waitForTimeout(150);

    let actual = ((await input.inputValue().catch(() => "")) || "").trim();
    if (actual !== value.trim()) {

      await input.evaluate((el: HTMLInputElement, v: string) => {
        const setter = Object.getOwnPropertyDescriptor(
          window.HTMLInputElement.prototype,
          "value"
        )?.set;
        setter?.call(el, v);
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        el.dispatchEvent(new Event("blur", { bubbles: true }));
      }, value);
      actual = ((await input.inputValue().catch(() => "")) || "").trim();
      if (actual !== value.trim()) {
        logger.warn("Registration form field value could not be verified after retry");
        return false;
      }
    }

    const classes = (await input.getAttribute("class").catch(() => "")) || "";
    if (/ng-invalid/.test(classes) && !actual) {
      logger.warn("Registration Required form field remains invalid and empty");
      return false;
    }

    return true;
  } catch (e: any) {
    logger.warn("Registration form field interaction failed");
    return false;
  }
}

export async function selectByFC(page: Page, fc: string, optionPattern: RegExp): Promise<boolean> {

  try {
    await page.keyboard.press("Escape").catch(() => { });
    await page.waitForTimeout(100);

    const select = page.locator(`mat-select[formcontrolname="${fc}"]`).first();
    if ((await select.count()) === 0) {

      return false;
    }

    const current = (await select.textContent().catch(() => "")) || "";
    if (optionPattern.test(current) && !/select|choose|none/i.test(current)) {

      return true;
    }

    await select.evaluate((el: HTMLElement) =>
      el.scrollIntoView({ block: "center", behavior: "instant" })
    );
    await page.waitForTimeout(200);

    let optionsCount = 0;
    let overlay = page.locator(ModuleSelectors.S0001).last();

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await select.click({ force: true, timeout: 3000 });
      } catch {
        await select.evaluate((el: any) => el.click());
      }
      overlay = page.locator(ModuleSelectors.S0001).last();
      try {
        await overlay.waitFor({ state: "visible", timeout: 4000 });
      } catch {

        continue;
      }
      await page.waitForTimeout(400);
      optionsCount = await overlay.locator(ModuleSelectors.S0002).count();
      if (optionsCount > 0) break;

      await page.keyboard.press("Escape").catch(() => { });
      await page.waitForTimeout(400);
    }

    if (optionsCount === 0) {
      logger.warn("[PART-A] Dropdown has no available options");
      await page.keyboard.press("Escape").catch(() => { });
      return false;
    }

    let option = overlay.locator(ModuleSelectors.S0002).filter({ hasText: optionPattern }).first();
    if ((await option.count()) === 0) {
      const allOpts = overlay.locator(ModuleSelectors.S0002);
      const n = await allOpts.count();
      let found = false;
      for (let i = 0; i < n; i++) {
        const t = ((await allOpts.nth(i).textContent()) || "").trim();
        if (optionPattern.test(t)) {
          option = allOpts.nth(i);
          found = true;
          break;
        }
      }
      if (!found) {

        option = allOpts.filter({ hasNotText: /select|choose|none|--/i }).first();
        if ((await option.count()) === 0) {
          await page.keyboard.press("Escape").catch(() => { });
          return false;
        }
        logger.warn(" Dropdown matcher not found; fallback option will be used");
      }
    }

    await option.evaluate((el: HTMLElement) => el.scrollIntoView({ block: "center" }));
    try {
      await option.click({ force: true, timeout: 2000 });
    } catch {
      await option.evaluate((el: any) => el.click());
    }

    await overlay.waitFor({ state: "hidden", timeout: 2000 }).catch(() => { });
    await page.waitForTimeout(250);

    return true;
  } catch (e: any) {
    logger.warn(" Dropdown interaction failed");
    await page.keyboard.press("Escape").catch(() => { });
    return false;
  }
}

export async function selectLanguageAutocomplete(page: Page, language: string): Promise<boolean> {

  let combobox = page
    .locator(ModuleSelectors.S0025)
    .filter({ hasText: /Language in which Proposed Periodical|Language/i })
    .locator(ModuleSelectors.S0024)
    .first();

  if ((await combobox.count()) === 0) {
    combobox = page.locator(ModuleSelectors.S0026).first();
  }

  if ((await combobox.count()) === 0) {
    logger.warn(" Language autocomplete control not found");
    return false;
  }

  await combobox.scrollIntoViewIfNeeded();
  await combobox.click({ force: true });
  await page.waitForTimeout(200);

  await combobox.fill("");
  await combobox.press("Control+a").catch(() => { });
  await combobox.press("Backspace").catch(() => { });
  await combobox.type(language, { delay: 80 });
  await page.waitForTimeout(1200);

  const option = page
    .locator(
      ModuleSelectors.S0027
    )
    .filter({ hasText: new RegExp(`^\\s*${language}\\s*$`, "i") })
    .first();

  if (await option.isVisible({ timeout: 3000 }).catch(() => false)) {
    await option.click({ force: true });

  } else {
    const partial = page
      .locator(ModuleSelectors.S0028)
      .filter({ hasText: new RegExp(language, "i") })
      .first();
    if (await partial.isVisible({ timeout: 1500 }).catch(() => false)) {
      await partial.click({ force: true });

    } else {
      await page.keyboard.press("Enter");

    }
  }

  await page.waitForTimeout(400);
  await page.keyboard.press("Escape").catch(() => { });

  const shown =
    ((await combobox.inputValue().catch(() => "")) || "").trim() ||
    ((await combobox.evaluate((el) => el.parentElement?.textContent || "").catch(() => "")) || "");

  if (new RegExp(language, "i").test(shown)) {

    return true;
  }

  const chip = page
    .locator(ModuleSelectors.S0029)
    .filter({ hasText: new RegExp(language, "i") });
  if ((await chip.count()) > 0) {

    return true;
  }

  logger.warn("Registration part a Language selection could not be verified");
  return false;
}

export async function uploadByLabel(page: Page, labelPattern: RegExp, filePath: string) {

  try {
    const container = page.locator(ModuleSelectors.S0030).filter({ hasText: labelPattern }).first();
    await container.evaluate((el: HTMLElement) =>
      el.scrollIntoView({ block: "center", behavior: "instant" })
    );
    const fi = container.locator(ModuleSelectors.S0004).first();
    if (await fi.count()) {
      await fi.setInputFiles(filePath);

      await page.waitForTimeout(400);
      return true;
    }
  } catch { }
  logger.warn(" File upload input could not be resolved");
  return false;
}

export async function clickSaveAndNext(page: Page) {

  const selectors = [
    'button.btn-success:has-text("Save & Next"):visible',
    'button:has-text("Save & Next"):visible',
    'button:has-text("Submit"):visible',
    'button.mat-mdc-button:has-text("Save & Next"):visible',
    'button[type="submit"]:has-text("Save & Next"):visible',
    'button:has-text("Next"):visible',
  ];

  for (const sel of selectors) {
    const btn = page.locator(sel).first();
    if ((await btn.count()) === 0) continue;

    const isVis = await btn.isVisible().catch(() => false);
    if (!isVis) continue;

    await btn.evaluate((el: HTMLElement) => {
      el.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
    });
    await page.waitForTimeout(400);

    try {
      await btn.click({ force: true, timeout: 5000 });

      return true;
    } catch {
      try {
        await btn.evaluate((el: HTMLElement) => (el as HTMLButtonElement).click());

        return true;
      } catch { }
    }
  }

  logger.error("Save and Next transition failed");
  return false;
}

export async function collectPageErrors(page: Page): Promise<string[]> {
  const texts = await page
    .locator(
      ModuleSelectors.S0031
    )
    .allTextContents()
    .catch(() => []);
  return texts.map((t) => t.trim()).filter(Boolean);
}

export async function handleConfirmAndESign(page: Page, context?: BrowserContext) {

  const browserContext = context ?? page.context();

  logger.info(" Waiting for Confirm & E-sign dialog");

  try {

    const confirmDialog =
      page.locator(
        ModuleSelectors.S0019
      )
        .filter({
          has: page.locator(ModuleSelectors.S0032)
            .filter({
              hasText: /Confirm\s*&\s*E-?sign|Confirm\s*and\s*E-?sign|E-?Sign/i
            })
        })
        .first();

    await confirmDialog.waitFor({
      state: "visible",
      timeout: 25000
    });

    const confirmBtn =
      confirmDialog.locator(
        [
          "button:has-text('Confirm & E-sign')",
          "button:has-text('Confirm & E-Sign')",
          "button:has-text('Confirm and E-sign')",
          "button:has-text('Confirm and E-Sign')",
          "button:has-text('E-sign')",
          "button:has-text('E-Sign')"
        ].join(",")
      )
        .first();

    await confirmBtn.scrollIntoViewIfNeeded();

    await expect(confirmBtn)
      .toBeVisible({
        timeout: 10000
      });

    let authPage: Page = page;

    let newPageOpened = false;

    const authPagePromise =
      browserContext.waitForEvent(
        "page",
        {
          timeout: 10000
        }
      )
        .then(p => {

          newPageOpened = true;

          return p;

        })
        .catch(() => null);

    await confirmBtn.click({
      force: true
    });

    const newAuthPage =
      await authPagePromise;

    if (newAuthPage) {

      authPage = newAuthPage;

      await authPage.waitForLoadState(
        "domcontentloaded",
        {
          timeout: 30000
        }
      )
        .catch(() => { });

    }
    else {

      await page.waitForTimeout(3000);

    }

    await handleEAuthPage(authPage);

    if (newPageOpened) {

      await page.waitForTimeout(5000);

      await page.bringToFront();

    }

    await page.waitForTimeout(5000);

    await page.waitForLoadState(
      "networkidle",
      {
        timeout: 30000
      }
    )
      .catch(() => { });

    const errors =
      await collectPageErrors(page);

    const eSignErrors =
      errors.filter(
        e =>
          /Invalid transaction|ESP|e-authentication failed|failed/i
            .test(e)
      );

    if (eSignErrors.length) {

      throw new Error(
        eSignErrors.join(" | ")
      );

    }

    await closeRealDialogs(
      page,
      "after Confirm & E-sign"
    );

    logger.info("[PART-A] Confirm & E-sign flow completed");

    return true;

  }
  catch (err: any) {

    logger.error("[PART-A] Confirm & E-sign flow failed");

    await page.screenshot({
      path: "artifacts/confirm-esign-failure.png",
      fullPage: true
    });

    throw err;

  }

}

export async function waitForESignSuccessPage(
    page: Page,
    context?: BrowserContext
): Promise<boolean> {

    const browserContext =
        context ?? page.context();

    logger.info("Registration Waiting for eSign success redirect");

    const timeout = 180000;

    const start = Date.now();

    let finalResponseSeen = false;
    let sendAnywayAttempted = false;

    async function handleSendAnyway(
        currentPage: Page
    ): Promise<boolean> {

        if (
            currentPage.isClosed()
        ) {
            return false;
        }

        const currentUrl =
            currentPage.url();

        if (
            !currentUrl.startsWith(
                "chrome-error://"
            )
        ) {
            return false;
        }

        logger.warn(" Browser certificate warning detected during eSign");

        sendAnywayAttempted = true;

        try {

            const proceedButton =
                currentPage.locator(
                    ModuleSelectors.S0033
                );

            const count =
                await proceedButton
                    .count()
                    .catch(() => 0);

            if (
                count > 0
            ) {

                await proceedButton
                    .click({
                        force: true,
                        timeout: 3000
                    })
                    .catch(() => {});

                await currentPage
                    .waitForTimeout(1500);

                if (
                    !currentPage
                        .url()
                        .startsWith(
                            "chrome-error://"
                        )
                ) {

                    logger.info("Browser certificate warning action completed");

                    return true;
                }
            }

        } catch {

        }

        try {

            const clicked =
                await currentPage
                    .evaluate(() => {

                        const button =
                            document.querySelector(
                                "#proceed-button"
                            ) as HTMLElement | null;

                        if (
                            !button
                        ) {
                            return false;
                        }

                        button.click();

                        return true;
                    })
                    .catch(() => false);

            if (
                clicked
            ) {

                await currentPage
                    .waitForTimeout(1500);

                if (
                    !currentPage
                        .url()
                        .startsWith(
                            "chrome-error://"
                        )
                ) {

                    return true;
                }
            }

        } catch {
            // Continue
        }

        try {

            await currentPage
                .bringToFront()
                .catch(() => {});

            await currentPage
                .keyboard
                .press("Tab")
                .catch(() => {});

            await currentPage
                .waitForTimeout(300);

            await currentPage
                .keyboard
                .press("Enter")
                .catch(() => {});

            await currentPage
                .waitForTimeout(1500);

            if (
                !currentPage
                    .url()
                    .startsWith(
                        "chrome-error://"
                    )
            ) {

                return true;
            }

        } catch {
            // Continue
        }

        try {

            await currentPage
                .keyboard
                .press("Tab")
                .catch(() => {});

            await currentPage
                .waitForTimeout(300);

            await currentPage
                .keyboard
                .press("Enter")
                .catch(() => {});

            await currentPage
                .waitForTimeout(1500);

            if (
                !currentPage
                    .url()
                    .startsWith(
                        "chrome-error://"
                    )
            ) {

                return true;
            }

        } catch {
            // Continue
        }

        logger.warn("Browser certificate warning could not be cleared");

        return false;
    }

    while (
        Date.now() - start <
        timeout
    ) {

        const pages =
            browserContext
                .pages()
                .filter(
                    p =>
                        !p.isClosed()
                );

        for (
            const currentPage of pages
        ) {

            if (
                currentPage.isClosed()
            ) {
                continue;
            }

            const url =
                currentPage.url();

            if (
                url.startsWith(
                    "chrome-error://"
                )
            ) {

                await handleSendAnyway(
                    currentPage
                );

                continue;
            }

            if (
                /esignservice\.cdac\.in/i
                    .test(url)
            ) {

                continue;
            }

            if (
                url.includes(
                    "/esign/finalResponse"
                )
            ) {

                if (
                    !finalResponseSeen
                ) {

                    finalResponseSeen = true;

                }

                continue;
            }

            if (
                /rni-uat/i.test(url)
            ) {

                const isESignStatus =
                    /e-sign-status|esign-status/i
                        .test(url);

                if (
                    !isESignStatus
                ) {

                    continue;
                }

                await currentPage
                    .waitForLoadState(
                        "domcontentloaded",
                        {
                            timeout: 30000
                        }
                    )
                    .catch(() => {});

                await currentPage
                    .waitForTimeout(1500);

                const body =
                    await currentPage
                        .locator(ModuleSelectors.S0034)
                        .innerText()
                        .catch(() => "");

                if (
                    /e-authentication failed|invalid transaction|transaction failed|esign failed|e-sign failed|authentication failed/i
                        .test(body)
                ) {

                    throw new Error(
                        "[ESIGN] RNI returned eSign failure:\n" +
                        body.substring(
                            0,
                            2500
                        )
                    );
                }

                logger.info(" eSign status page reached");

                logger.info(" eSign callback confirmed");

                return true;
            }
        }

        await page
            .waitForTimeout(500)
            .catch(() => {});
    }

    await page
        .screenshot({
            path:
                "artifacts/esign-timeout.png",
            fullPage: true
        })
        .catch(() => {});

    const openPages =
        browserContext
            .pages()
            .filter(
                p =>
                    !p.isClosed()
            )
            .map(
                (p, index) =>
                    `${index + 1}. ${p.url()}`
            )
            .join("\n");

    throw new Error(
        `[ESIGN] eSign success redirect timeout after ${Math.round(timeout / 1000)} seconds.\n` +
        `finalResponseSeen=${finalResponseSeen}\n` +
        `sendAnywayAttempted=${sendAnywayAttempted}\n` +
        `Open pages:\n${openPages}`
    );
}
export async function handleEAuthPage(authPage: Page) {

  logger.info(" eAuth flow started");

  await authPage.waitForLoadState("domcontentloaded", {
    timeout: 30000
  });

  await authPage.waitForTimeout(2000);

  const vidInput = authPage.locator(ModuleSelectors.S0035);

  if (await vidInput.isVisible().catch(() => false)) {

    logger.info(" eAuth identity verification page detected");

    await vidInput.fill(
      TEST_DATA.esign.aadhaar
    );

    const aadhaarValue =
      await vidInput.inputValue();

    if (!aadhaarValue || aadhaarValue.length < 12) {
      throw new Error(
        "Aadhaar / VID value was not entered correctly"
      );

    }

    const getOtpBtn =
      authPage.locator(ModuleSelectors.S0036);

    await getOtpBtn.waitFor({
      state: "visible",
      timeout: 10000
    });

    await getOtpBtn.click();

    logger.info(" eAuth OTP request submitted");

    await authPage.waitForTimeout(3000);
  }
  else {

  }

  const otpInput =
    authPage.locator(
      [
        "#otp",
        "#OtpId",
        "#otpId",
        "input[name*='otp' i]",
        "input[id*='otp' i]",
        "input[placeholder*='OTP' i]",
        "input[maxlength='6']",
        "input[type='text']"
      ].join(",")
    ).first();

  await otpInput.waitFor({
    state: "visible",
    timeout: 30000
  });

  logger.info(" eAuth OTP input is ready for manual entry");

}

export async function fillInviteMobile(
  page: Page,
  mobile: string
) {

  const selectors = [

    'input[formcontrolname="mobileNo"]',

    'input[formcontrolname*="mobile" i]',

    'input[name*="mobile" i]',

    'input[id*="mobile" i]',

    'input[placeholder*="mobile" i]',

    'input[type="tel"]'

  ];

  for (const selector of selectors) {

    const input =
      page.locator(selector)
        .first();

    if (
      await input.isVisible()
        .catch(() => false)
    ) {

      await input.fill(
        mobile
      );

      const value =
        await input.inputValue();

      return true;
    }
  }

  throw new Error(
    "Invite Publisher mobile field not found"
  );
}

export async function invitePublisherRegistration(page: Page) {
  const email = String(TEST_DATA.publisher.email || "").trim().toLowerCase();
  const mobile = String(TEST_DATA.publisher.mobile || "").replace(/\D/g, "");

  if (!/^\S+@\S+\.\S+$/.test(email)) {
    throw new Error("Part-A publisher email is missing or invalid.");
  }

  if (!/^[6-9]\d{9}$/.test(mobile)) {
    throw new Error("Part-A publisher mobile is missing or invalid.");
  }

  logger.info("Publisher invitation started");

  await page.goto(
    `${CONFIG.BASE_URL}/#/auth/publisher/invite/invite-publisher`,
    { waitUntil: "networkidle", timeout: 60000 },
  );

  await closeRealDialogs(page);
  await page.waitForTimeout(1500);
  await selectByFC(page, "registrationType", /New Registration/i);
  await page.waitForTimeout(800);

  const applicationSelect = page.locator(ModuleSelectors.S0037).first();
  await applicationSelect.waitFor({ state: "visible", timeout: 10000 });
  await applicationSelect.click({ force: true });
  await page.waitForTimeout(500);

  const firstOption = page.locator(ModuleSelectors.S0002)
    .filter({ hasNotText: /Select|Choose|--/i })
    .first();
  await firstOption.click({ force: true });
  await page.waitForTimeout(1000);

  const emailFilled = await fillByFC(page, "emailId", email);
  if (!emailFilled) {
    throw new Error("Publisher invitation email field could not be populated.");
  }

  await fillInviteMobile(page, mobile);

  const submitButton = page.locator(ModuleSelectors.S0038).first();
  await submitButton.scrollIntoViewIfNeeded();
  await submitButton.click({ force: true });
  await page.waitForTimeout(2500);

  const validationText = (await page.locator(ModuleSelectors.S0039).allTextContents())
    .join(" ")
    .trim();

  if (/already exist|already exists|duplicate|invalid email|invalid mobile|failed|error/i.test(validationText)) {
    throw new Error(`Publisher invitation was rejected. ${validationText}`);
  }

  const credentialFile = new RegistrationPartAPage(page).savePublisherHandoff(email, mobile);
  logger.info("Publisher invitation submitted and identity handoff saved", {
    handoffCreated: Boolean(credentialFile),
  });

  return { email, mobile };
}

export { UniversalFormEngine, path, fs, process, Buffer, TEST_DATA, RegistrationPartAPage, dotenv, Page, BrowserContext };
