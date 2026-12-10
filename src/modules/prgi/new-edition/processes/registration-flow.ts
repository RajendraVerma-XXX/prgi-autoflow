import { SELECTORS as ModuleSelectors } from "../selectors/index";
import { expect, Page, BrowserContext } from "@playwright/test";
import * as path from "path";
import * as fs from "fs";
import process from "node:process";
import { Buffer } from "node:buffer";
import { TEST_DATA } from "../../../../../test-data";
import dotenv from "dotenv";

dotenv.config();

const BASE_URL =
  process.env.BASE_URL ||
  "http://35.244.3.22/rni-uat";

const CONFIG = {
  BASE_URL,
  APPLY_URL:
    `${BASE_URL}/${process.env.APPLY_PATH || "#/auth/publisher/title-verification/apply-title-verification"}`,
  DUMMY_FILE_PATH:
    path.join(
      process.cwd(),
      "artifacts",
      "sample-doc.png"
    )
};

const detailsFilePath = "new-edition-details.json";

if (!fs.existsSync(detailsFilePath)) {
  fs.writeFileSync(detailsFilePath, "{}", "utf8");
}

let newEditionDetailsLanguageState: Record<string, any> = {};

try {
  const fileContent = fs.readFileSync(detailsFilePath, "utf8").trim();

  if (fileContent) {
    const parsedData: unknown = JSON.parse(fileContent);

    if (parsedData !== null && typeof parsedData === "object" && !Array.isArray(parsedData)) {
      newEditionDetailsLanguageState = parsedData as Record<string, any>;
    }
  }
} catch (error) {
  throw new Error(
    `Failed to read or parse ${detailsFilePath}: ${error instanceof Error ? error.message : String(error)
    }`
  );
}

async function closeRealDialogs(
  page: Page,
  label = "dialog"
): Promise<void> {

  const dialogs = page.locator(
    ModuleSelectors.S0077
  );

  const count =
    await dialogs.count().catch(() => 0);

  if (count === 0) {
    return;
  }

  console.log(
    `[SYS] Closing ${count} active overlay(s) [${label}]`
  );

  for (let i = 0; i < count; i++) {

    const dialog = dialogs.nth(i);

    if (
      !(await dialog.isVisible().catch(() => false))
    ) {
      continue;
    }

    const button = dialog
      .locator(
        ModuleSelectors.S0078
      )
      .first();

    if (
      await button.isVisible().catch(() => false)
    ) {

      await button
        .click({ force: true })
        .catch(() => { });

    } else {

      await page.keyboard
        .press("Escape")
        .catch(() => { });
    }

    await page.waitForTimeout(350);
  }
}

async function expandPanel(
  page: Page,
  headerText: RegExp
): Promise<void> {

  const header = page
    .locator(ModuleSelectors.S0079)
    .filter({
      hasText: headerText
    })
    .first();

  await expect(header).toBeVisible({
    timeout: 20000
  });

  await header.scrollIntoViewIfNeeded();

  if (
    (await header.getAttribute("aria-expanded")) !==
    "true"
  ) {

    await header.click({
      force: true
    });

    await page.waitForTimeout(800);
  }
}

async function checkCheckboxByKeywords(
  page: Page,
  keywords: string[],
  section: string
): Promise<boolean> {

  console.log(
    `[VALIDATION] Processing ${section}`
  );

  await page.waitForTimeout(600);

  for (const keyword of keywords) {

    const locator = page
      .locator(
        ModuleSelectors.S0080
      )
      .filter({
        hasText: new RegExp(
          keyword,
          "i"
        )
      })
      .first();

    if (
      await locator.count() &&
      await locator.isVisible().catch(() => false)
    ) {

      await locator.scrollIntoViewIfNeeded();

      const input =
        locator
          .locator(
            ModuleSelectors.S0081
          )
          .first();

      if (
        await input.count()
      ) {

        await input.click({
          force: true
        });

      } else {

        await locator.click({
          force: true
        });
      }

      await page.waitForTimeout(500);

      console.log(
        `[SUCCESS] ${section} acknowledged`
      );

      return true;
    }
  }

  return false;
}

async function fillByFC(
  page: Page,
  fc: string,
  value: string
): Promise<boolean> {

  console.log(
    `[INPUT] ${fc} -> ${value}`
  );

  try {

    const input = page
      .locator(
        `input[formcontrolname="${fc}"], textarea[formcontrolname="${fc}"]`
      )
      .first();

    if (
      await input.count() === 0
    ) {

      console.log(
        `[WARN] Field not found: ${fc}`
      );

      return false;
    }

    const disabled =
      await input
        .isDisabled()
        .catch(() => true);

    const readonly =
      await input
        .evaluate(
          (el: HTMLInputElement) =>
            el.readOnly
        )
        .catch(() => true);

    if (
      disabled ||
      readonly
    ) {

      console.log(
        `[SKIP] Field disabled/read-only: ${fc}`
      );

      return true;
    }

    await input.scrollIntoViewIfNeeded();

    await input.click({
      force: true
    }).catch(() => { });

    await input
      .press("Control+a")
      .catch(() => { });

    await input
      .press("Backspace")
      .catch(() => { });

    try {

      await input.fill(value, {
        timeout: 5000
      });

    } catch {

      await input.evaluate(
        (
          el: HTMLInputElement,
          v: string
        ) => {

          el.focus();

          el.value = "";

          el.dispatchEvent(
            new Event(
              "input",
              {
                bubbles: true
              }
            )
          );

          el.value = v;

          el.dispatchEvent(
            new InputEvent(
              "input",
              {
                bubbles: true,
                cancelable: true,
                inputType: "insertText",
                data: v
              }
            )
          );

          el.dispatchEvent(
            new Event(
              "change",
              {
                bubbles: true
              }
            )
          );

          el.dispatchEvent(
            new Event(
              "blur",
              {
                bubbles: true
              }
            )
          );

        },
        value
      );
    }

    await input
      .press("Tab")
      .catch(() => { });

    await page.waitForTimeout(150);

    let actual =
      (
        await input
          .inputValue()
          .catch(() => "")
      ).trim();

    if (
      actual !== value.trim()
    ) {

      await input.evaluate(
        (
          el: HTMLInputElement,
          v: string
        ) => {

          const setter =
            Object.getOwnPropertyDescriptor(
              window.HTMLInputElement.prototype,
              "value"
            )?.set;

          setter?.call(el, v);

          el.dispatchEvent(
            new Event(
              "input",
              {
                bubbles: true
              }
            )
          );

          el.dispatchEvent(
            new Event(
              "change",
              {
                bubbles: true
              }
            )
          );

          el.dispatchEvent(
            new Event(
              "blur",
              {
                bubbles: true
              }
            )
          );
        },
        value
      );

      actual =
        (
          await input
            .inputValue()
            .catch(() => "")
        ).trim();
    }

    if (
      actual !== value.trim()
    ) {

      console.log(
        `[FAIL] ${fc} value mismatch`
      );

      return false;
    }

    console.log(
      `[SUCCESS] ${fc} = ${actual}`
    );

    return true;

  } catch (error: any) {

    console.log(
      `[ERROR] ${fc}: ${error?.message || error}`
    );

    return false;
  }
}

async function selectByFC(page: Page, fc: string, optionPattern: RegExp): Promise<boolean> {
  console.log(`[DROPDOWN] Resolving selection [formcontrolname="${fc}"] -> Pattern: ${optionPattern}`);
  try {
    await page.keyboard.press("Escape").catch(() => { });
    await page.waitForTimeout(100);

    const select = page.locator(`mat-select[formcontrolname="${fc}"]`).first();
    if ((await select.count()) === 0) {
      console.log(`[WARN] Select element missing from DOM: ${fc}`);
      return false;
    }

    const current = (await select.textContent().catch(() => "")) || "";
    if (optionPattern.test(current) && !/select|choose|none/i.test(current)) {
      console.log(`[SUCCESS] Selection already satisfied: "${current.trim()}"`);
      return true;
    }

    await select.evaluate((el: HTMLElement) =>
      el.scrollIntoView({ block: "center", behavior: "instant" })
    );
    await page.waitForTimeout(200);

    let optionsCount = 0;
    let overlay = page.locator(ModuleSelectors.S0082).last();

    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await select.click({ force: true, timeout: 3000 });
      } catch {
        await select.evaluate((el: any) => el.click());
      }
      overlay = page.locator(ModuleSelectors.S0082).last();
      try {
        await overlay.waitFor({ state: "visible", timeout: 4000 });
      } catch {
        console.log(`[RETRY] Attempt ${attempt}: overlay not visible for [${fc}]`);
        continue;
      }
      await page.waitForTimeout(400);
      optionsCount = await overlay.locator(ModuleSelectors.S0083).count();
      if (optionsCount > 0) break;
      console.log(`[RETRY] Attempt ${attempt}: empty options for [${fc}]`);
      await page.keyboard.press("Escape").catch(() => { });
      await page.waitForTimeout(400);
    }

    if (optionsCount === 0) {
      console.log(`[FAIL] No options available for [${fc}]`);
      await page.keyboard.press("Escape").catch(() => { });
      return false;
    }

    let option = overlay.locator(ModuleSelectors.S0083).filter({ hasText: optionPattern }).first();
    if ((await option.count()) === 0) {
      const allOpts = overlay.locator(ModuleSelectors.S0083);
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
        console.log(`[FAIL] Option constraint not found for matcher: ${optionPattern}`);
        option = allOpts.filter({ hasNotText: /select|choose|none|--/i }).first();
        if ((await option.count()) === 0) {
          await page.keyboard.press("Escape").catch(() => { });
          return false;
        }
        console.log(`[WARN] Falling back to first available option for [${fc}]`);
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
    console.log(`[SUCCESS] Dropdown selection applied successfully for [${fc}].`);
    return true;
  } catch (e: any) {
    console.log(`[ERROR] Dropdown interaction failed [${fc}]: ${e?.message?.slice(0, 80)}`);
    await page.keyboard.press("Escape").catch(() => { });
    return false;
  }
}

async function selectLanguageAutocomplete(
  page: Page,
  language: string
): Promise<boolean> {

  let combobox =
    page
      .locator(
        ModuleSelectors.S0085
      )
      .filter({
        hasText:
          /Language in which Proposed Periodical|Language/i
      })
      .locator(
        ModuleSelectors.S0084
      )
      .first();

  if (
    await combobox.count() === 0
  ) {

    combobox =
      page
        .locator(
          ModuleSelectors.S0086
        )
        .first();
  }

  if (
    await combobox.count() === 0
  ) {

    return false;
  }

  await combobox.scrollIntoViewIfNeeded();

  await combobox.click({
    force: true
  });

  await combobox.fill("");

  await combobox.type(
    language,
    {
      delay: 80
    }
  );

  await page.waitForTimeout(1200);

  const exact =
    page
      .locator(
        ModuleSelectors.S0087
      )
      .filter({
        hasText:
          new RegExp(
            `^\\s*${language}\\s*$`,
            "i"
          )
      })
      .first();

  if (
    await exact.isVisible({
      timeout: 3000
    }).catch(() => false)
  ) {

    await exact.click({
      force: true
    });

  } else {

    const partial =
      page
        .locator(
          ModuleSelectors.S0088
        )
        .filter({
          hasText:
            new RegExp(
              language,
              "i"
            )
        })
        .first();

    if (
      await partial.isVisible({
        timeout: 1500
      }).catch(() => false)
    ) {

      await partial.click({
        force: true
      });

    } else {

      await page.keyboard
        .press("Enter");
    }
  }

  await page.waitForTimeout(500);

  await page.keyboard
    .press("Escape")
    .catch(() => { });

  const shown =
    (
      await combobox
        .inputValue()
        .catch(() => "")
    ).trim();

  if (
    new RegExp(
      language,
      "i"
    ).test(shown)
  ) {

    return true;
  }

  const chip =
    page
      .locator(
        ModuleSelectors.S0089
      )
      .filter({
        hasText:
          new RegExp(
            language,
            "i"
          )
      });

  return (
    await chip.count()
  ) > 0;
}

async function uploadByLabel(
  page: Page,
  labelPattern: RegExp,
  filePath: string
): Promise<boolean> {

  try {

    const container =
      page
        .locator(
          ModuleSelectors.S0090
        )
        .filter({
          hasText: labelPattern
        })
        .first();

    await container
      .scrollIntoViewIfNeeded();

    const fileInput =
      container
        .locator(
          ModuleSelectors.S0068
        )
        .first();

    if (
      await fileInput.count()
    ) {

      await fileInput
        .setInputFiles(filePath);

      await page.waitForTimeout(400);

      return true;
    }

  } catch {
    // continue
  }

  return false;
}

async function clickSaveAndNext(
  page: Page
): Promise<boolean> {

  const selectors = [
    'button.btn-success:has-text("Save & Next"):visible',
    'button:has-text("Save & Next"):visible',
    'button:has-text("Submit"):visible',
    'button.mat-mdc-button:has-text("Save & Next"):visible',
    'button[type="submit"]:has-text("Save & Next"):visible',
    'button:has-text("Next"):visible'
  ];

  for (const selector of selectors) {

    const button =
      page
        .locator(selector)
        .first();

    if (
      await button.count() === 0
    ) {
      continue;
    }

    if (
      !(await button.isVisible().catch(() => false))
    ) {
      continue;
    }

    await button.scrollIntoViewIfNeeded();

    try {

      await button.click({
        force: true,
        timeout: 5000
      });

      return true;

    } catch {

      try {

        await button.evaluate(
          (el: HTMLElement) =>
            el.click()
        );

        return true;

      } catch {
        // continue
      }
    }
  }

  return false;
}

async function collectPageErrors(
  page: Page
): Promise<string[]> {

  const texts =
    await page
      .locator(
        ModuleSelectors.S0091
      )
      .allTextContents()
      .catch(() => []);

  return texts
    .map(text => text.trim())
    .filter(Boolean);
}

async function handleEAuthPage(
  authPage: Page
): Promise<void> {

  console.log(
    "[E-AUTH] Started"
  );

  await authPage
    .waitForLoadState(
      "domcontentloaded",
      {
        timeout: 30000
      }
    )
    .catch(() => { });

  await authPage.waitForTimeout(2000);

  const vidInput =
    authPage.locator(ModuleSelectors.S0052);

  if (
    await vidInput.isVisible()
      .catch(() => false)
  ) {

    console.log(
      "[E-AUTH] Aadhaar / VID page detected"
    );

    await vidInput.fill(
      TEST_DATA.esign.aadhaar
    );

    const value =
      await vidInput.inputValue();

    if (
      !value ||
      value.length < 12
    ) {

      throw new Error(
        "Aadhaar / VID value was not entered correctly"
      );
    }

    const getOtp =
      authPage.locator(
        ModuleSelectors.S0053
      );

    await getOtp.waitFor({
      state: "visible",
      timeout: 10000
    });

    await getOtp.click();

    console.log(
      "[E-AUTH] Get OTP clicked"
    );

    await authPage.waitForTimeout(
      3000
    );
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
        "input[maxlength='6']"
      ].join(",")
    ).first();

  await otpInput.waitFor({
    state: "visible",
    timeout: 30000
  });

  console.log(
    "[E-AUTH] OTP input visible"
  );

  console.log(
    "[E-AUTH] Waiting for manual OTP entry..."
  );
}

async function handleConfirmAndESign(
  page: Page,
  context?: BrowserContext
): Promise<boolean> {

  const browserContext =
    context ?? page.context();

  console.log(
    "[STAGE 11] Waiting for Confirm & E-sign dialog..."
  );

  try {

    const confirmDialog =
      page
        .locator(
          ModuleSelectors.S0077
        )
        .filter({
          has:
            page
              .locator(ModuleSelectors.S0092)
              .filter({
                hasText:
                  /Confirm\s*&\s*E-?sign|Confirm\s*and\s*E-?sign|E-?Sign/i
              })
        })
        .first();

    await confirmDialog.waitFor({
      state: "visible",
      timeout: 25000
    });

    const confirmBtn =
      confirmDialog
        .locator(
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

    await expect(confirmBtn)
      .toBeVisible({
        timeout: 10000
      });

    let authPage = page;

    let newPageOpened = false;

    const authPagePromise =
      browserContext
        .waitForEvent(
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

    console.log(
      "[SUCCESS] Confirm & E-sign clicked"
    );

    const newAuthPage =
      await authPagePromise;

    if (newAuthPage) {

      authPage =
        newAuthPage;

      await authPage
        .waitForLoadState(
          "domcontentloaded",
          {
            timeout: 30000
          }
        )
        .catch(() => { });

    } else {

      await page.waitForTimeout(
        3000
      );
    }

    await handleEAuthPage(
      authPage
    );

    if (
      newPageOpened
    ) {

      await page.waitForTimeout(
        5000
      );

      await page.bringToFront();
    }

    await page.waitForTimeout(
      5000
    );

    await page
      .waitForLoadState(
        "networkidle",
        {
          timeout: 30000
        }
      )
      .catch(() => { });

    const errors =
      await collectPageErrors(
        page
      );

    const eSignErrors =
      errors.filter(
        error =>
          /Invalid transaction|ESP|e-authentication failed|failed/i
            .test(error)
      );

    if (
      eSignErrors.length
    ) {

      throw new Error(
        eSignErrors.join(" | ")
      );
    }

    await closeRealDialogs(
      page,
      "after Confirm & E-sign"
    );

    console.log(
      "[SUCCESS] Confirm & E-sign flow completed"
    );

    return true;

  } catch (error: any) {

    console.error(
      "[ERROR] Confirm & E-sign failed:",
      error?.message || error
    );

    await page
      .screenshot({
        path:
          "artifacts/confirm-esign-failure.png",
        fullPage: true
      })
      .catch(() => { });

    throw error;
  }
}

async function waitForESignSuccessPage(
  page: Page,
  context?: BrowserContext
): Promise<boolean> {

  const browserContext =
    context ?? page.context();

  const timeout =
    180000;

  const start =
    Date.now();

  let finalResponseSeen =
    false;

  let sendAnywayAttempted =
    false;

  async function handleSendAnyway(
    currentPage: Page
  ): Promise<boolean> {

    if (
      currentPage.isClosed()
    ) {
      return false;
    }

    if (
      !currentPage
        .url()
        .startsWith(
          "chrome-error://"
        )
    ) {
      return false;
    }

    sendAnywayAttempted =
      true;

    const proceed =
      currentPage.locator(
        ModuleSelectors.S0051
      );

    if (
      await proceed.count() > 0
    ) {

      await proceed
        .click({
          force: true,
          timeout: 3000
        })
        .catch(() => { });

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

    try {

      const clicked =
        await currentPage.evaluate(
          () => {

            const button =
              document.querySelector(
                "#proceed-button"
              ) as HTMLElement | null;

            if (!button) {
              return false;
            }

            button.click();

            return true;
          }
        );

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
      // continue
    }

    await currentPage
      .bringToFront()
      .catch(() => { });

    await currentPage
      .keyboard
      .press("Tab")
      .catch(() => { });

    await currentPage
      .keyboard
      .press("Enter")
      .catch(() => { });

    await currentPage
      .waitForTimeout(1500);

    return !currentPage
      .url()
      .startsWith(
        "chrome-error://"
      );
  }

  while (
    Date.now() - start <
    timeout
  ) {

    const pages =
      browserContext
        .pages()
        .filter(
          p => !p.isClosed()
        );

    for (
      const currentPage of pages
    ) {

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

        finalResponseSeen =
          true;

        continue;
      }

      if (
        /rni-uat/i.test(url) &&
        /e-sign-status|esign-status/i.test(url)
      ) {

        await currentPage
          .waitForLoadState(
            "domcontentloaded",
            {
              timeout: 30000
            }
          )
          .catch(() => { });

        await currentPage
          .waitForTimeout(1500);

        const body =
          await currentPage
            .locator(ModuleSelectors.S0002)
            .innerText()
            .catch(() => "");

        if (
          /e-authentication failed|invalid transaction|transaction failed|esign failed|e-sign failed|authentication failed/i
            .test(body)
        ) {

          throw new Error(
            `[ESIGN] RNI returned eSign failure:\n${body.substring(0, 2500)}`
          );
        }

        console.log(
          "[ESIGN] RNI eSign success page reached"
        );

        return true;
      }
    }

    await page
      .waitForTimeout(500)
      .catch(() => { });
  }

  await page
    .screenshot({
      path:
        "artifacts/esign-timeout.png",
      fullPage: true
    })
    .catch(() => { });

  const openPages =
    browserContext
      .pages()
      .filter(
        p => !p.isClosed()
      )
      .map(
        (p, index) =>
          `${index + 1}. ${p.url()}`
      )
      .join("\n");

  throw new Error(
    `[ESIGN] Success redirect timeout after 180 seconds.\n` +
    `finalResponseSeen=${finalResponseSeen}\n` +
    `sendAnywayAttempted=${sendAnywayAttempted}\n` +
    `Open pages:\n${openPages}`
  );
}

async function fillInviteMobile(
  page: Page,
  mobile: string
): Promise<boolean> {

  const selectors = [
    'input[formcontrolname="mobileNo"]',
    'input[formcontrolname*="mobile" i]',
    'input[name*="mobile" i]',
    'input[id*="mobile" i]',
    'input[placeholder*="mobile" i]',
    'input[type="tel"]'
  ];

  for (
    const selector of selectors
  ) {

    const input =
      page
        .locator(selector)
        .first();

    if (
      await input.isVisible()
        .catch(() => false)
    ) {

      await input.fill(
        mobile
      );

      return true;
    }
  }

  throw new Error(
    "Invite Publisher mobile field not found"
  );
}

async function invitePublisherRegistration(
  page: Page
) {

  console.log(
    "[INVITE] Starting Invite Publisher"
  );

  await page.goto(
    `${CONFIG.BASE_URL}/#/auth/publisher/invite/invite-publisher`,
    {
      waitUntil: "networkidle",
      timeout: 60000
    }
  );

  await closeRealDialogs(
    page
  );

  await page.waitForTimeout(
    3000
  );

  await selectByFC(
    page,
    "registrationType",
    /New Registration/i
  );

  await page.waitForTimeout(
    1500
  );

  const applicationSelect =
    page
      .locator(
        ModuleSelectors.S0093
      )
      .first();

  await applicationSelect.waitFor({
    state: "visible",
    timeout: 10000
  });

  await applicationSelect.click({
    force: true
  });

  await page.waitForTimeout(
    700
  );

  const firstOption =
    page
      .locator(ModuleSelectors.S0083)
      .filter({
        hasNotText:
          /Select|Choose|--/i
      })
      .first();

  await firstOption.click({
    force: true
  });

  await page.waitForTimeout(
    1500
  );

  let email =
    TEST_DATA.publisher.email;

  let mobile =
    `9${Math.floor(
      100000000 +
      Math.random() *
      900000000
    )}`;

  await fillByFC(
    page,
    "emailId",
    email
  );

  await fillInviteMobile(
    page,
    mobile
  );

  await page.waitForTimeout(
    1000
  );

  const submitBtn =
    page
      .locator(
        ModuleSelectors.S0094
      )
      .first();

  await submitBtn.scrollIntoViewIfNeeded();

  await submitBtn.click({
    force: true
  });

  await page.waitForTimeout(
    5000
  );

  let validationText =
    (
      await page
        .locator(
          ModuleSelectors.S0095
        )
        .allTextContents()
    )
      .join(" ")
      .trim();

  if (
    /already exist|already exists|duplicate|email|mobile/i
      .test(validationText)
  ) {

    email =
      `publisher${Date.now()}@gmail.com`;

    mobile =
      `9${Math.floor(
        100000000 +
        Math.random() *
        900000000
      )}`;

    await fillByFC(
      page,
      "emailId",
      email
    );

    await fillByFC(
      page,
      "mobileNo",
      mobile
    );

    await page.waitForTimeout(
      700
    );

    await submitBtn.click({
      force: true
    });

    await page.waitForTimeout(
      5000
    );
  }

  const artifactDir =
    path.join(
      process.cwd(),
      "artifacts"
    );

  if (
    !fs.existsSync(artifactDir)
  ) {

    fs.mkdirSync(
      artifactDir,
      {
        recursive: true
      }
    );
  }

  const credentialFile =
    path.join(
      artifactDir,
      "invite-publisher-user.json"
    );

  fs.writeFileSync(
    credentialFile,
    JSON.stringify(
      {
        email,
        mobile,
        createdAt:
          new Date().toISOString()
      },
      null,
      2
    ),
    "utf-8"
  );

  console.log(
    `[INVITE] Credentials saved: ${credentialFile}`
  );

  return {
    email,
    mobile
  };
}

export async function completeRegistrationPartA(
  page: Page
): Promise<void> {

  console.log(
    "============================================================"
  );

  console.log(
    "New Edition PART-A STARTED"
  );

  console.log(
    "============================================================"
  );

  console.log(
    "[STAGE 2] Opening Title Verification application..."
  );

  const currentUrl =
    page.url();

  if (
    !/title-verification\/apply-title-verification/i
      .test(currentUrl)
  ) {

    await page.goto(
      CONFIG.APPLY_URL,
      {
        waitUntil: "networkidle",
        timeout: 60000
      }
    );

  } else {

    console.log(
      "[STAGE 2] Already on Title Verification application page"
    );

    await page
      .waitForLoadState(
        "networkidle",
        {
          timeout: 30000
        }
      )
      .catch(() => { });
  }

  await page.waitForTimeout(
    1800
  );

  await closeRealDialogs(
    page,
    "Part-A initialization"
  );

  console.log(
    "[STAGE 3] Processing Procedure acknowledgment..."
  );

  await expandPanel(
    page,
    /PROCEDURE/i
  );

  if (
    !await checkCheckboxByKeywords(
      page,
      [
        "I have read and understood the Procedure"
      ],
      "PROCEDURE"
    )
  ) {

    throw new Error(
      "Procedure compliance acknowledgment failed."
    );
  }

  console.log(
    "[STAGE 4] Processing Guidelines acknowledgment..."
  );

  await expandPanel(
    page,
    /GUIDELINES/i
  );

  if (
    !await checkCheckboxByKeywords(
      page,
      [
        "I have read and understood the Guidelines"
      ],
      "GUIDELINES"
    )
  ) {

    throw new Error(
      "Guidelines compliance acknowledgment failed."
    );
  }

  console.log(
    "[STAGE 5] Clicking Apply Now..."
  );

  const applyBtn =
    page
      .locator(
        ModuleSelectors.S0096
      )
      .last();

  await applyBtn.scrollIntoViewIfNeeded();

  await expect(applyBtn).toBeVisible({
    timeout: 12000
  });

  await applyBtn.click({
    force: true
  });

  await page.waitForTimeout(
    1400
  );

  await closeRealDialogs(
    page,
    "after Apply Now"
  );

  const extra =
    page
      .locator(
        ModuleSelectors.S0097
      )
      .first();

  if (
    await extra.isVisible({
      timeout: 2000
    }).catch(() => false)
  ) {

    await extra.click({
      force: true
    });

    await page.waitForTimeout(
      600
    );
  }
  console.log(
    "[STAGE 6] Waiting for Step 1 form..."
  );

  await page
    .waitForLoadState(
      "networkidle"
    )
    .catch(() => { });

  await page.waitForTimeout(
    2500
  );

  const artifactDir =
    path.dirname(
      CONFIG.DUMMY_FILE_PATH
    );

  if (
    !fs.existsSync(artifactDir)
  ) {

    fs.mkdirSync(
      artifactDir,
      {
        recursive: true
      }
    );
  }

  if (
    !fs.existsSync(
      CONFIG.DUMMY_FILE_PATH
    )
  ) {

    fs.writeFileSync(
      CONFIG.DUMMY_FILE_PATH,
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
        "base64"
      )
    );
  }
  console.log(
    "[STAGE 7.1] Owner Profile & Verification Documents"
  );

  await fillByFC(
    page,
    "ownerNameInHindi",
    TEST_DATA.owner.nameInHindi
  );

  await selectByFC(
    page,
    "publicationType",
    TEST_DATA.owner.publicationType
  );

  await selectByFC(
    page,
    "ownerNationality",
    TEST_DATA.owner.nationality
  );

  await selectByFC(
    page,
    "proposedTitleSameAsForeignPublicationn",
    TEST_DATA.owner.sameAsForeign
  );

  await selectByFC(
    page,
    "whetherOwnerIsForeignInvestment",
    TEST_DATA.owner.foreignInvestment
  );

  await uploadByLabel(
    page,
    /ID Proof Document/i,
    CONFIG.DUMMY_FILE_PATH
  );

  await uploadByLabel(
    page,
    /Upload Address proof Document/i,
    CONFIG.DUMMY_FILE_PATH
  );

  await uploadByLabel(
    page,
    /Upload Applicant Image/i,
    CONFIG.DUMMY_FILE_PATH
  );

  await uploadByLabel(
    page,
    /Upload Eligibility and Content Affidavit/i,
    CONFIG.DUMMY_FILE_PATH
  );

  await page.keyboard
    .press("Tab")
    .catch(() => { });

  const savedPart1 =
    await clickSaveAndNext(
      page
    );

  if (!savedPart1) {

    throw new Error(
      "Owner/Documents Save & Next failed."
    );
  }

  await page.waitForTimeout(
    3500
  );

  await closeRealDialogs(
    page,
    "after Part 1 Save & Next"
  );

  console.log(
    "[STAGE 7.2] Publisher Details & Proposed Publication"
  );

  await fillByFC(
    page,
    "proposedPublicationAddress",
    TEST_DATA.proposedPublication.address
  );

  const sameAsOwner = page.getByText(ModuleSelectors.S0098, { exact: true }).first();

  await sameAsOwner.waitFor({
    state: "visible",
    timeout: 10000
  });

  const sameAsOwnerContainer = sameAsOwner.locator(
    ModuleSelectors.S0099
  );

  const checkbox = sameAsOwnerContainer.locator(
    ModuleSelectors.S0100
  );

  if (await checkbox.count()) {
    if (!(await checkbox.isChecked())) {
      await checkbox.check();
    }
  } else {
    await sameAsOwner.click();
  }

  await page.waitForTimeout(1000);

  await page.keyboard
    .press("Tab")
    .catch(() => { });

  const savedStep1Final =
    await clickSaveAndNext(
      page
    );

  if (!savedStep1Final) {

    throw new Error(
      "Step 1 final transition failed."
    );
  }

  await page.waitForTimeout(
    4000
  );

  await closeRealDialogs(
    page,
    "after Step 1"
  );

  console.log(
    "[STAGE 8] Periodical Language, Periodicity & Title"
  );

  await page
    .waitForLoadState(
      "domcontentloaded"
    )
    .catch(() => { });

  await page.waitForTimeout(
    2000
  );

  await page
    .locator(
      ModuleSelectors.S0101
    )
    .first()
    .waitFor({
      state: "visible",
      timeout: 20000
    });

  const languageOk =
    await selectLanguageAutocomplete(
      page,
      newEditionDetailsLanguageState.language

    );

  if (!languageOk) {

    throw new Error(
      `Language selection failed: ${TEST_DATA.proposedPublication.language}`
    );
  }

  const periodOk =
    await selectByFC(
      page,
      "periodOfProposedPublication",
      TEST_DATA.proposedPublication.periodicity
    );

  if (!periodOk) {

    throw new Error(
      "periodOfProposedPublication selection failed."
    );
  }

  const titleEnglish =
    await fillByFC(
      page,
      "titleNameInEnglish",
      TEST_DATA.title.nameInEnglish
    );

  const titleHindi =
    await fillByFC(
      page,
      "titleNameInHindi",
      TEST_DATA.title.nameInHindi
    );

  const titleMeaning =
    await fillByFC(
      page,
      "meaningOfTitleInEnglish",
      TEST_DATA.title.meaningInEnglish
    );

  if (
    !titleEnglish ||
    !titleHindi ||
    !titleMeaning
  ) {

    await page
      .screenshot({
        path:
          "artifacts/step2-title-fields-failed.png",
        fullPage: true
      });

    throw new Error(
      "Step 2 title fields failed."
    );
  }

  const step2Checkboxes =
    page.locator(
      ModuleSelectors.S0102
    );

  const checkboxCount =
    await step2Checkboxes.count()
      .catch(() => 0);

  for (
    let i = 0;
    i < checkboxCount;
    i++
  ) {

    const checkbox =
      step2Checkboxes.nth(i);

    if (
      await checkbox.isVisible()
        .catch(() => false)
    ) {

      await checkbox.scrollIntoViewIfNeeded();

      await checkbox
        .click({
          force: true
        })
        .catch(() => { });

      await page.waitForTimeout(
        200
      );
    }
  }

  await page.keyboard
    .press("Escape")
    .catch(() => { });

  const savedStep2 =
    await clickSaveAndNext(
      page
    );

  if (!savedStep2) {

    const fallback =
      await page.evaluate(() => {

        const buttons =
          Array.from(
            document.querySelectorAll(
              "button, a.btn, input[type='button'], input[type='submit']"
            )
          );

        const target =
          buttons.find(
            button =>
              /Save\s*&\s*Next|Next|Submit/i.test(
                button.textContent || ""
              ) &&
              (
                button as HTMLElement
              ).offsetParent !== null
          );

        if (!target) {
          return false;
        }

        (
          target as HTMLElement
        ).click();

        return true;
      });

    if (!fallback) {

      throw new Error(
        "Step 2 transition failed."
      );
    }
  }

  await page.waitForTimeout(
    4000
  );

  await closeRealDialogs(
    page,
    "after Step 2"
  );
  console.log(
    "[STAGE 9] Verification History & Notary Details"
  );

  await page
    .waitForLoadState(
      "domcontentloaded"
    )
    .catch(() => { });

  await page.waitForTimeout(
    2000
  );

  const step3Marker =
    page
      .locator(
        ModuleSelectors.S0103
      )
      .first();

  await expect(step3Marker)
    .toBeVisible({
      timeout: 20000
    });

  const alreadyVerifiedPattern =
    (TEST_DATA as any)
      .notary
      ?.alreadyVerifiedTitle ??
    /No/i;

  await selectByFC(
    page,
    "alreadyVerifiedTitle",
    alreadyVerifiedPattern
  );

  const imageContainer =
    page
      .locator(ModuleSelectors.S0065)
      .filter({
        hasText:
          /Upload Applicant Image/i
      })
      .first();

  const imageInput =
    imageContainer
      .locator(
        ModuleSelectors.S0068
      )
      .first();

  if (
    await imageInput.count() > 0
  ) {

    await imageInput
      .setInputFiles(
        CONFIG.DUMMY_FILE_PATH
      )
      .catch(() => { });
  }

  const affidavitContainer =
    page
      .locator(ModuleSelectors.S0065)
      .filter({
        hasText:
          /Upload Eligibility and Content Affidavit/i
      })
      .first();

  const affidavitInput =
    affidavitContainer
      .locator(
        ModuleSelectors.S0068
      )
      .first();

  if (
    await affidavitInput.count() > 0
  ) {

    await affidavitInput
      .setInputFiles(
        CONFIG.DUMMY_FILE_PATH
      )
      .catch(() => { });
  }

  const requiredFill =
    async (
      fc: string,
      value: string
    ) => {

      const success =
        await fillByFC(
          page,
          fc,
          value
        );

      if (!success) {

        throw new Error(
          `Step 3 failed to fill ${fc}`
        );
      }
    };

  const requiredSelect =
    async (
      fc: string,
      pattern: RegExp
    ) => {

      const success =
        await selectByFC(
          page,
          fc,
          pattern
        );

      if (!success) {

        throw new Error(
          `Step 3 failed to select ${fc}`
        );
      }
    };

  await requiredFill(
    "notaryRegNo",
    TEST_DATA.notary.regNo
  );

  await requiredFill(
    "notaryName",
    TEST_DATA.notary.name
  );

  await requiredFill(
    "notaryAddress",
    TEST_DATA.notary.address
  );

  await requiredFill(
    "notaryPincode",
    TEST_DATA.notary.pincode
  );

  await requiredSelect(
    "notaryStateId",
    TEST_DATA.notary.state
  );

  await page.waitForTimeout(
    1000
  );

  await requiredSelect(
    "notaryDistrictId",
    TEST_DATA.notary.district
  );

  await page.waitForTimeout(
    1000
  );

  await requiredSelect(
    "notaryCity",
    TEST_DATA.notary.city
  );

  const attestationBoxes =
    page
      .locator(ModuleSelectors.S0104)
      .filter({
        hasText:
          /I\s+(hereby\s+)?(declare|confirm|agree|certify|undertake)|terms|conditions|affidavit|correct|true|understood/i
      });

  let attestationCount =
    await attestationBoxes
      .count()
      .catch(() => 0);

  if (
    attestationCount === 0
  ) {

    const unchecked =
      page.locator(
        ModuleSelectors.S0105
      );

    attestationCount =
      await unchecked
        .count()
        .catch(() => 0);

    for (
      let i = 0;
      i < attestationCount;
      i++
    ) {

      const checkbox =
        unchecked.nth(i);

      if (
        await checkbox.isVisible()
          .catch(() => false)
      ) {

        await checkbox
          .click({
            force: true
          })
          .catch(() => { });

        await page.waitForTimeout(
          200
        );
      }
    }

  } else {

    for (
      let i = 0;
      i < attestationCount;
      i++
    ) {

      const checkbox =
        attestationBoxes.nth(i);

      if (
        !(await checkbox.isVisible()
          .catch(() => false))
      ) {
        continue;
      }

      const checked =
        await checkbox.evaluate(
          element =>
            element.classList.contains(
              "mat-checkbox-checked"
            ) ||
            element.classList.contains(
              "mdc-checkbox--selected"
            )
        ).catch(() => false);

      if (!checked) {

        await checkbox
          .click({
            force: true
          })
          .catch(() => { });

        await page.waitForTimeout(
          200
        );
      }
    }
  }

  const step3Errors =
    await collectPageErrors(
      page
    );

  const requiredErrors =
    step3Errors.filter(
      error =>
        /required/i.test(error)
    );

  if (
    requiredErrors.length
  ) {

    await page
      .screenshot({
        path:
          "artifacts/step3-validation-errors.png",
        fullPage: true
      });
  }

  console.log(
    "[STAGE 10] Final submission"
  );

  await page.waitForTimeout(
    1000
  );

  const submitBtn =
    page
      .locator(
        ModuleSelectors.S0106
      )
      .filter({
        hasText:
          /^Submit$/i
      })
      .first();

  let clickedFinal =
    false;

  if (
    await submitBtn.count() > 0 &&
    await submitBtn.isVisible()
      .catch(() => false)
  ) {

    await submitBtn
      .scrollIntoViewIfNeeded();

    await submitBtn.click({
      force: true
    });

    clickedFinal =
      true;

  } else {

    const fallback =
      page
        .locator(
          ModuleSelectors.S0107
        )
        .filter({
          hasText:
            /Submit/i
        })
        .first();

    if (
      await fallback.count() > 0 &&
      await fallback.isVisible()
        .catch(() => false)
    ) {

      await fallback
        .scrollIntoViewIfNeeded();

      await fallback.click({
        force: true
      });

      clickedFinal =
        true;

    } else {

      clickedFinal =
        await page.evaluate(() => {

          const buttons =
            Array.from(
              document.querySelectorAll(
                "button"
              )
            );

          const target =
            buttons.find(
              button => {

                const label =
                  button.querySelector(
                    ".mdc-button__label"
                  );

                const text =
                  label
                    ?.textContent
                    ?.trim() ||
                  button.textContent
                    ?.trim() ||
                  "";

                return (
                  text === "Submit" &&
                  (
                    button as HTMLElement
                  ).offsetParent !== null
                );
              }
            );

          if (!target) {
            return false;
          }

          (
            target as HTMLElement
          ).click();

          return true;
        });
    }
  }

  if (!clickedFinal) {

    throw new Error(
      "Final submission failed."
    );
  }

  await page.waitForTimeout(
    2000
  );

  await handleConfirmAndESign(
    page
  );
  await waitForESignSuccessPage(
    page
  );

  console.log(
    "[SUCCESS] eSign success confirmed"
  );

  await page
    .screenshot({
      path:
        "artifacts/form-final.png",
      fullPage: true
    });

  console.log(
    "============================================================"
  );

  console.log(
    "REGISTRATION PART-A COMPLETED"
  );

  console.log(
    "============================================================"
  );
}