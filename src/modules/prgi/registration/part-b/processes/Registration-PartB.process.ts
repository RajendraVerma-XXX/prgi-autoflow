import { SELECTORS as ModuleSelectors } from "../selectors/index";
import { logger } from "../../../../../infrastructure/logging/logger";
import type { Page } from "@playwright/test";

import { TEST_DATA } from "../../../../../../test-data";
import { RegistrationPartBPage } from "../pages";

import * as path from "path";
import * as fs from "fs";

import { completePublisherProfile } from "../../../publisher-profile/processes/profile-flow";

export const BASE_URL = process.env.BASE_URL || "http://35.244.3.22/rni-uat";

export const LOGIN_URL = `${BASE_URL}/#/auth/login`;

export const OWNER_PROFILE_URL = `${BASE_URL}/#/auth/profile/owner-profile`;

export const REGISTRATION_LIST_URL = `${BASE_URL}/#/auth/publisher/registration/registration-list`;

export const PUBLISHER_PASSWORD =
  process.env.PART_B_PUBLISHER_PASSWORD ||
  process.env.PUBLISHER_PASSWORD ||
  "";

export type CreatedPublisherCredentials = {
  email: string;
  mobile: string;
  password: string;
  createdAt: string;
};

export function getCreatedPublisherCredentials(page: Page): CreatedPublisherCredentials {
  const handoff = new RegistrationPartBPage(page).requirePublisherHandoff();
  const credentialPath = handoff.filePath;

  if (!fs.existsSync(credentialPath)) {
    throw new Error(
      `[AUTH] Part-A publisher artifact is missing: ${credentialPath}. Run Registration Part-A successfully before Part-B.`,
    );
  }

  let parsed: unknown;

  try {
    parsed = JSON.parse(fs.readFileSync(credentialPath, "utf8"));
  } catch (error) {
    logger.error("Part A publisher handoff file could not be parsed", { errorName: error instanceof Error ? error.name : "UnknownError" });
    throw new Error(
      `[AUTH] Part-A publisher artifact is not valid JSON: ${credentialPath}. ${error instanceof Error ? error.message : String(error)}`,
    );
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("[AUTH] Part-A publisher artifact must contain a JSON object.");
  }

  const value = parsed as Record<string, unknown>;
  const email = typeof value.email === "string" ? value.email.trim() : "";
  const mobile = typeof value.mobile === "string" ? value.mobile.trim() : "";
  let password = typeof value.password === "string" ? value.password : "";
  const createdAt = typeof value.createdAt === "string" ? value.createdAt.trim() : "";

  if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
    throw new Error("[AUTH] Part-A publisher artifact has a missing or invalid email address.");
  }

  if (!mobile) {
    throw new Error("[AUTH] Part-A publisher artifact has no mobile value.");
  }

  if (!password) {
    const automationDirectory = process.env.AUTOMATION_DIR?.trim()
      ? path.resolve(process.env.AUTOMATION_DIR.trim())
      : path.resolve(process.cwd(), "artifacts");

    const credentialSources = [
      path.join(automationDirectory, "signup-credentials.json"),
      path.resolve(process.cwd(), "test", "artifacts", "signup-registration", "latest-created.json"),
    ];

    for (const sourcePath of credentialSources) {
      if (!fs.existsSync(sourcePath)) {
        continue;
      }

      try {
        const stored = JSON.parse(fs.readFileSync(sourcePath, "utf8")) as unknown;
        const records = Array.isArray(stored) ? stored : [stored];
        const validRecords = records.filter((record): record is Record<string, unknown> =>
          Boolean(record) && typeof record === "object" && (record as Record<string, unknown>).success !== false,
        );
        const emailMatches = validRecords.filter((record) =>
          typeof record.email === "string" && record.email.trim().toLowerCase() === email.toLowerCase(),
        );
        const mobileMatches = validRecords.filter((record) =>
          typeof record.mobile === "string" && Boolean(mobile) && record.mobile.trim() === mobile,
        );
        const matchingRecord = emailMatches.length === 1
          ? emailMatches[0]
          : emailMatches.length > 1
            ? undefined
            : mobileMatches.length === 1
              ? mobileMatches[0]
              : undefined;

        if (matchingRecord && typeof matchingRecord.password === "string" && matchingRecord.password.length > 0) {
          password = matchingRecord.password;
          logger.info("Publisher password recovered from Signup credential store", {
            source: path.basename(sourcePath),
            matchedBy: typeof matchingRecord.email === "string" && matchingRecord.email.trim().toLowerCase() === email.toLowerCase() ? "email" : "mobile",
          });
          break;
        }
      } catch (error) {
        logger.warn("Signup credential store could not be read", {
          source: path.basename(sourcePath),
          errorName: error instanceof Error ? error.name : "UnknownError",
        });
      }
    }
  }

  if (!password) {
    throw new Error(
      "[AUTH] Publisher password is missing from the Part-A handoff and no matching successful Signup credential was found. Verify that Signup and Part-A use the same publisher email/mobile and that Signup completed successfully.",
    );
  }

  return { email, mobile, password, createdAt };
}

export let PUBLISHER_LOGIN_ID = "";
export let CREDENTIALS: { username: string; password: string };
export function setPublisherCredentials(email: string, password: string): void {
  PUBLISHER_LOGIN_ID = email;
  CREDENTIALS = { username: email, password };
}


export function normalizeUrl(url: string): string {
  return url.replace(/\/+$/, "").trim();
}

export function isOwnerProfileUrl(url: string): boolean {
  return normalizeUrl(url).includes("/#/auth/profile/owner-profile");
}

export function isLoginUrl(url: string): boolean {
  return url.includes("/#/auth/login") || url.includes("/auth/login");
}

export function isRegistrationListUrl(url: string): boolean {
  return url.includes("/#/auth/publisher/registration/registration-list");
}

export async function waitForPostLoginRouting(
  page: Page,
  timeout = 30000,
): Promise<string> {


  const startTime = Date.now();
  let lastUrl = "";

  while (Date.now() - startTime < timeout) {
    const currentUrl = page.url();

    if (currentUrl !== lastUrl) {


      lastUrl = currentUrl;
    }

    if (isLoginUrl(currentUrl)) {
      await page.waitForTimeout(500);
      continue;
    }

    if (
      isOwnerProfileUrl(currentUrl) ||
      isRegistrationListUrl(currentUrl) ||
      currentUrl.includes("/#/auth/")
    ) {
      await page.waitForTimeout(1000);



      return page.url();
    }

    await page.waitForTimeout(500);
  }

  logger.error("Part B post-login routing timed out", { timeoutMs: timeout });
  throw new Error("Part B application did not complete post-login routing.");
}

export async function closeRealDialogs(page: Page, label = "dialog"): Promise<void> {
  const dialogs = page.locator(
    [
      "p-dialog.p-dialog-open",
      ".p-dialog:visible",
      ".mat-mdc-dialog-container",
      ".mat-dialog-container",
      "[role='dialog']:visible",
    ].join(","),
  );

  const count = await dialogs.count().catch(() => 0);

  if (count === 0) {
    return;
  }



  for (let i = 0; i < count; i++) {
    const dialog = dialogs.nth(i);

    if (!(await dialog.isVisible().catch(() => false))) {
      continue;
    }

    const closeButton = dialog
      .locator(
        [
          "button.p-dialog-header-close",
          "button[aria-label='Close']",
          "button:has-text('Close')",
          "button:has-text('OK')",
          "button:has-text('Proceed')",
          "button:has-text('Continue')",
          "button:has-text('Yes')",
          "button:has-text('Accept')",
        ].join(","),
      )
      .first();

    if (await closeButton.isVisible().catch(() => false)) {


      await closeButton
        .click({
          force: true,
          timeout: 2000,
        })
        .catch(() => {});
    } else {


      await page.keyboard.press("Escape").catch(() => {});
    }

    await page.waitForTimeout(500);
  }
}

export async function fillByFC(
  page: Page,
  fc: string,
  value: string,
): Promise<boolean> {
  if (!value) {
    return true;
  }

  try {
    const input = page
      .locator(
        `input[formcontrolname="${fc}"], textarea[formcontrolname="${fc}"]`,
      )
      .first();

    if ((await input.count()) === 0) {


      return false;
    }

    await input
      .waitFor({
        state: "attached",
        timeout: 3000,
      })
      .catch(() => {});

    const existingValue = (await input.inputValue().catch(() => "")) || "";

    if (existingValue.trim() !== "" && existingValue.trim() !== "0") {


      return true;
    }



    await input
      .evaluate((el: HTMLInputElement | HTMLTextAreaElement) => {
        el.removeAttribute("disabled");
        el.removeAttribute("readonly");

        el.readOnly = false;

        el.scrollIntoView({
          block: "center",
          behavior: "instant",
        });
      })
      .catch(() => {});

    await page.waitForTimeout(150);

    try {
      await input.fill(value, {
        timeout: 3000,
      });
    } catch {

      await input.evaluate(
        (el: HTMLInputElement | HTMLTextAreaElement, v: string) => {
          const prototype = Object.getPrototypeOf(el);

          const descriptor = Object.getOwnPropertyDescriptor(
            prototype,
            "value",
          );

          if (descriptor?.set) {
            descriptor.set.call(el, v);
          } else {
            el.value = v;
          }

          el.dispatchEvent(
            new Event("input", {
              bubbles: true,
            }),
          );

          el.dispatchEvent(
            new Event("change", {
              bubbles: true,
            }),
          );

          el.dispatchEvent(
            new Event("blur", {
              bubbles: true,
            }),
          );
        },
        value,
      );
    }

    await page.waitForTimeout(200);



    return true;
  } catch (e: any) {
    logger.error("Part B form field population failed", { field: fc, errorName: e instanceof Error ? e.name : "UnknownError" });


    return false;
  }
}

export async function selectByFC(
  page: Page,
  fc: string,
  optionPattern: RegExp | number,
): Promise<boolean> {


  try {
    await page.keyboard.press("Escape").catch(() => {});

    const select = page.locator(`mat-select[formcontrolname="${fc}"]`).first();

    if ((await select.count()) === 0) {


      return false;
    }

    const current = (await select.textContent().catch(() => "")) || "";

    if (
      typeof optionPattern !== "number" &&
      optionPattern.test(current) &&
      !/select|choose|none/i.test(current)
    ) {


      return true;
    }

    await select.scrollIntoViewIfNeeded().catch(() => {});

    await page.waitForTimeout(200);

    let overlay: ReturnType<Page["locator"]> | null = null;
    let optionsCount = 0;

    for (let attempt = 1; attempt <= 4; attempt++) {


      await page.keyboard.press("Escape").catch(() => {});

      await page.waitForTimeout(200);

      try {
        await select.click({
          force: true,
          timeout: 3000,
        });
      } catch {
        await select.evaluate((el: HTMLElement) => el.click());
      }

      const candidateOverlay = page.locator(ModuleSelectors.S0001).last();

      try {
        await candidateOverlay.waitFor({
          state: "visible",
          timeout: 3000,
        });
      } catch {
        continue;
      }

      await page.waitForTimeout(700);

      const candidateOptions = candidateOverlay.locator(ModuleSelectors.S0002);

      optionsCount = await candidateOptions.count();

      if (optionsCount > 0) {
        overlay = candidateOverlay;



        break;
      }



      await page.keyboard.press("Escape").catch(() => {});

      await page.waitForTimeout(500);
    }

    if (!overlay || optionsCount === 0) {


      await page.keyboard.press("Escape").catch(() => {});

      return false;
    }

    const options = overlay.locator(ModuleSelectors.S0002);

    let option: ReturnType<typeof options.first>;

    if (typeof optionPattern === "number") {
      option =
        optionsCount > optionPattern
          ? options.nth(optionPattern)
          : options.first();
    } else {

      option = options
        .filter({
          hasText: optionPattern,
        })
        .first();

      if ((await option.count()) === 0) {


        const available = await options.allTextContents().catch(() => []);



        await page.keyboard.press("Escape").catch(() => {});

        return false;
      }
    }

    await option.scrollIntoViewIfNeeded().catch(() => {});

    const selectedText = (await option.textContent().catch(() => "")) || "";



    try {
      await option.click({
        force: true,
        timeout: 3000,
      });
    } catch {
      await option.evaluate((el: HTMLElement) => el.click());
    }

    await page.waitForTimeout(500);



    return true;
  } catch (e: any) {
    logger.error("Part B dropdown selection failed", { field: fc, errorName: e instanceof Error ? e.name : "UnknownError" });


    await page.keyboard.press("Escape").catch(() => {});

    return false;
  }
}

export async function setCheckboxByFC(
  page: Page,
  fc: string,
  checked: boolean,
): Promise<boolean> {
  try {
    const checkbox = page
      .locator(
        [
          `mat-checkbox[formcontrolname="${fc}"]`,
          `input[type="checkbox"][formcontrolname="${fc}"]`,
        ].join(","),
      )
      .first();

    if ((await checkbox.count()) === 0) {


      return false;
    }

    await checkbox.scrollIntoViewIfNeeded().catch(() => {});

    const isChecked = await checkbox
      .evaluate((el: any) => {
        if (el.tagName.toLowerCase() === "mat-checkbox") {
          return (
            el.classList.contains("mat-checkbox-checked") ||
            el.classList.contains("mdc-checkbox--selected") ||
            el.getAttribute("aria-checked") === "true"
          );
        }

        return Boolean(el.checked);
      })
      .catch(() => false);

    if (isChecked === checked) {


      return true;
    }

    await checkbox
      .click({
        force: true,
        timeout: 3000,
      })
      .catch(async () => {
        await checkbox.evaluate((el: HTMLElement) => el.click());
      });

    await page.waitForTimeout(300);



    return true;
  } catch (e: any) {
    logger.error("Part B checkbox update failed", { errorName: e instanceof Error ? e.name : "UnknownError" });


    return false;
  }
}

export async function uploadDocumentByLabel(
  page: Page,
  labelPattern: RegExp,
  filePath: string,
): Promise<boolean> {


  let targetPath = filePath;

  if (!path.isAbsolute(targetPath)) {
    targetPath = path.resolve(process.cwd() + "/test", filePath);
  }

  if (!fs.existsSync(targetPath)) {


    return false;
  }

  try {
    const containers = page.locator(
      [
        "div.mat-mdc-form-field-infix",
        "mat-form-field",
        ".form-group",
        ".upload-container",
      ].join(","),
    );

    const count = await containers.count();

    let fileInput: ReturnType<Page["locator"]> | null = null;

    for (let i = 0; i < count; i++) {
      const container = containers.nth(i);

      const text = (await container.textContent().catch(() => "")) || "";

      if (!labelPattern.test(text)) {
        continue;
      }

      const candidate = container.locator(ModuleSelectors.S0003).first();

      if ((await candidate.count()) > 0) {
        fileInput = candidate;
        break;
      }
    }

    if (!fileInput) {
      const inputs = page.locator(ModuleSelectors.S0003);

      const inputCount = await inputs.count();



      for (let i = 0; i < inputCount; i++) {
        const candidate = inputs.nth(i);

        const parentText =
          (await candidate
            .locator(ModuleSelectors.S0004)
            .textContent()
            .catch(() => "")) || "";

        if (labelPattern.test(parentText)) {
          fileInput = candidate;
          break;
        }
      }
    }

    if (!fileInput) {


      return false;
    }

    await fileInput.setInputFiles(targetPath);

    await page.waitForTimeout(1500);



    return true;
  } catch (e: any) {
    logger.error("Part B document upload failed", { errorName: e instanceof Error ? e.name : "UnknownError" });


    return false;
  }
}

export async function selectPrintingPress(
  page: Page,
  optionPattern: RegExp | number,
): Promise<boolean> {


  try {
    const allSelects = page.locator(ModuleSelectors.S0005);

    const count = await allSelects.count();

    let targetSelect: ReturnType<Page["locator"]> | null = null;

    for (let i = 0; i < count; i++) {
      const candidate = allSelects.nth(i);

      const parent = candidate
        .locator(ModuleSelectors.S0006)
        .first();

      const text = (await parent.textContent().catch(() => "")) || "";

      if (/Printing Press|Press Name/i.test(text)) {
        targetSelect = candidate;
        break;
      }
    }

    if (!targetSelect) {


      targetSelect = allSelects.last();
    }

    if ((await targetSelect.count()) === 0) {
      return false;
    }

    await targetSelect.scrollIntoViewIfNeeded().catch(() => {});

    let overlay: ReturnType<Page["locator"]> | null = null;

    let optionsCount = 0;

    for (let attempt = 1; attempt <= 4; attempt++) {
      await page.keyboard.press("Escape").catch(() => {});

      try {
        await targetSelect.click({
          force: true,
          timeout: 3000,
        });
      } catch {
        await targetSelect.evaluate((el: HTMLElement) => el.click());
      }

      const candidateOverlay = page.locator(ModuleSelectors.S0001).last();

      try {
        await candidateOverlay.waitFor({
          state: "visible",
          timeout: 3000,
        });
      } catch {
        continue;
      }

      await page.waitForTimeout(700);

      optionsCount = await candidateOverlay.locator(ModuleSelectors.S0002).count();

      if (optionsCount > 0) {
        overlay = candidateOverlay;
        break;
      }
    }

    if (!overlay || optionsCount === 0) {


      await page.keyboard.press("Escape").catch(() => {});

      return false;
    }

    const options = overlay.locator(ModuleSelectors.S0002);

    let option;

    if (typeof optionPattern === "number") {
      option =
        optionsCount > optionPattern
          ? options.nth(optionPattern)
          : options.first();
    } else {
      option = options
        .filter({
          hasText: optionPattern,
        })
        .first();

      if ((await option.count()) === 0) {
        const available = await options.allTextContents().catch(() => []);



        await page.keyboard.press("Escape").catch(() => {});

        return false;
      }
    }

    await option
      .click({
        force: true,
        timeout: 3000,
      })
      .catch(async () => {
        await option.evaluate((el: HTMLElement) => el.click());
      });

    await page.waitForTimeout(500);



    return true;
  } catch (e: any) {
    logger.error("Part B printing press selection failed", { errorName: e instanceof Error ? e.name : "UnknownError" });


    await page.keyboard.press("Escape").catch(() => {});

    return false;
  }
}

export async function handleMatDatepicker(page: Page): Promise<void> {
  try {
    const toggles = page.locator(ModuleSelectors.S0007);

    const count = await toggles.count();

    if (count === 0) {
      return;
    }

    for (let i = 0; i < count; i++) {
      const toggle = toggles.nth(i);

      if (!(await toggle.isVisible().catch(() => false))) {
        continue;
      }

      const container = toggle
        .locator(ModuleSelectors.S0006)
        .first();

      const inputField = container.locator(ModuleSelectors.S0008).first();

      const val = (await inputField.inputValue().catch(() => "")) || "";

      if (val.trim() !== "") {
        continue;
      }

      await toggle.scrollIntoViewIfNeeded().catch(() => {});

      const toggleBtn = toggle.locator(ModuleSelectors.S0009).first();

      await toggleBtn
        .click({
          force: true,
          timeout: 3000,
        })
        .catch(() => {});

      const calendarPopup = page.locator(ModuleSelectors.S0010).last();

      await calendarPopup
        .waitFor({
          state: "visible",
          timeout: 3000,
        })
        .catch(() => {});

      const dayCell = calendarPopup
        .locator(
          ModuleSelectors.S0011,
        )
        .first();

      if ((await dayCell.count()) > 0) {
        await dayCell
          .click({
            force: true,
            timeout: 3000,
          })
          .catch(() => {});
      } else {
        await page.keyboard.press("Escape").catch(() => {});
      }

      await page.waitForTimeout(300);
    }
  } catch {
    await page.keyboard.press("Escape").catch(() => {});
  }
}

export async function fillScannedForm(page: Page): Promise<void> {
  logger.info("Registration Part B form population started");








  await page
    .waitForSelector("form, mat-card, .container", {
      timeout: 15000,
    })
    .catch(() => {});

  await fillByFC(
    page,
    "titleOfTheNewspaper",
    TEST_DATA.title?.nameInEnglish || "Daily Noida Times",
  );

  await selectByFC(
    page,
    "periodicity",
    TEST_DATA.proposedPublication?.periodicity ||
      /Bimonthly|Daily|Weekly|Monthly/i,
  );

  await handleMatDatepicker(page);



  logger.info("Registration Part B price details started");
  await setCheckboxByFC(page, "checkboxretailPrice", true);

  await setCheckboxByFC(page, "checkboxannualSubscription", true);

  await setCheckboxByFC(page, "checkboxfreeDistribution", true);

  await setCheckboxByFC(page, "checkboxmonthlySubscription", true);

  await setCheckboxByFC(page, "checkboxotherPrice", true);

  await page.waitForTimeout(500);

  await fillByFC(page, "retailPrice", TEST_DATA.pricing?.retailPrice || "5.00");

  await fillByFC(
    page,
    "annualSubscription",
    TEST_DATA.pricing?.annualSubscription || "1500.00",
  );

  await fillByFC(
    page,
    "freeDistribution",
    TEST_DATA.pricing?.freeDistribution || "100",
  );

  await fillByFC(
    page,
    "monthlySubscription",
    TEST_DATA.pricing?.monthlySubscription || "150.00",
  );

  await fillByFC(page, "otherPrice", TEST_DATA.pricing?.otherPrice || "10.00");

  await fillByFC(page, "other", "Special Edition");

  await fillByFC(
    page,
    "publisherNameInEnglish",
    TEST_DATA.publisher?.nameInEnglish ||
      TEST_DATA.publisherProfile?.userName ||
      "Maddy Publications",
  );

  await fillByFC(
    page,
    "publisherDOB",
    TEST_DATA.publisherProfile?.dob || "15/01/1990",
  );

  logger.info("Registration Part B publisher details started");
  const dobSamplePath = path.join(process.cwd() + "/test", "sample-doc.png");

  await uploadDocumentByLabel(
    page,
    /Document in Support of DOB|DOB Proof|Date of Birth/i,
    dobSamplePath,
  );

  await selectByFC(
    page,
    "publisherNationality",
    TEST_DATA.owner?.nationality || /Indian/i,
  );

  await fillByFC(
    page,
    "publisherPanNo",
    TEST_DATA.publisherProfile?.panNo || "AAAAA0000A",
  );

  await fillByFC(
    page,
    "publisherAddress",
    TEST_DATA.publisher?.address ||
      TEST_DATA.publisherProfile?.address ||
      "Shop No. 12, Main Street",
  );

  await selectByFC(
    page,
    "publisherState",
    TEST_DATA.publisher?.state || /Uttar Pradesh/i,
  );

  await page.waitForTimeout(800);

  await selectByFC(
    page,
    "publisherDistrict",
    TEST_DATA.publisher?.district || /Gautam Buddha Nagar|GB Nagar/i,
  );

  await fillByFC(
    page,
    "publisherPincode",
    TEST_DATA.publisher?.pincode ||
      TEST_DATA.publisherProfile?.pincode ||
      "201307",
  );









  await fillByFC(page, "publisherEmailId", PUBLISHER_LOGIN_ID);

  await fillByFC(
    page,
    "publisherMobileNo",
    TEST_DATA.publisher?.mobile ||
      TEST_DATA.publisherProfile?.mobileNo ||
      "9876543210",
  );

  await setCheckboxByFC(page, "sameAsOwnerDetailForEditor", true);

  await fillByFC(
    page,
    "editorName",
    TEST_DATA.editor?.name || "Rajendra Verma",
  );

  await fillByFC(page, "editorDob", TEST_DATA.editor?.dob || "15-08-1990");

  await fillByFC(
    page,
    "editorAddress",
    TEST_DATA.editor?.address || "Sector 62",
  );

  await selectByFC(
    page,
    "editorState",
    TEST_DATA.editor?.state || /Uttar Pradesh/i,
  );

  await page.waitForTimeout(500);

  await selectByFC(
    page,
    "editorDistrict",
    TEST_DATA.editor?.district || /Gautam Buddha Nagar|GB Nagar/i,
  );

  await fillByFC(page, "editotPincode", TEST_DATA.editor?.pincode || "201301");

  await fillByFC(
    page,
    "editorEmail",
    TEST_DATA.editor?.email || "editor@example.com",
  );

  await fillByFC(
    page,
    "editorMobile",
    TEST_DATA.editor?.mobile || "9876543210",
  );

  await fillByFC(
    page,
    "publicationAddress",
    TEST_DATA.proposedPublication?.address || "Plot 45, Sector 62",
  );

  await fillByFC(
    page,
    "publicationPincode",
    TEST_DATA.proposedPublication?.pincode || "201307",
  );

  await selectByFC(
    page,
    "publicationState",
    TEST_DATA.proposedPublication?.state || /Uttar Pradesh/i,
  );



  await selectByFC(page, "printingPressState", /Delhi/i);

  await page.waitForTimeout(1000);

  await selectByFC(page, "printingPressDistrict", /New Delhi/i);

  await page.waitForTimeout(1500);

  await page
    .waitForLoadState("networkidle", {
      timeout: 8000,
    })
    .catch(() => {});

  logger.info("Registration Part B printing press details started");
  await selectPrintingPress(page, 1);

  const sampleFilePath = path.resolve(
  process.cwd(),
  "test-data",
  "assets",
  "sample-affidavit.pdf"
);

  await uploadDocumentByLabel(
    page,
    /Eligibility and Content Affidavit Document/i,
    sampleFilePath,
  );

  await page
    .locator(ModuleSelectors.S0012)
    .filter({ hasText: /Printing Press Distance from Place of Publication/i })
    .locator(ModuleSelectors.S0008)
    .first()
    .fill("11");









  logger.info("Registration Part B form population completed");
  const actionBtn = page
    .locator(
      [
        'button:has-text("Save & Next")',
        'button:has-text("Submit")',
        'button:has-text("Save")',
        'button[type="submit"]',
      ].join(","),
    )
    .first();

  if (await actionBtn.isVisible().catch(() => false)) {
    logger.info("Registration Part B submitting form");


    await actionBtn
      .click({
        force: true,
        timeout: 5000,
      })
      .catch(async () => {
        await actionBtn.evaluate((el: HTMLElement) => el.click());
      });

    await page.waitForTimeout(2000);
    logger.info("Registration Part B submission triggered");
  } else {
    logger.error("Registration Part B submit button was not found");
  }
}

export { TEST_DATA, RegistrationPartBPage, path, fs, completePublisherProfile, Page };
