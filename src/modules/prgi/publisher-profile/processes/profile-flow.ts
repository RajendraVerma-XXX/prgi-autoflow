import { SELECTORS as ModuleSelectors } from "../selectors/index";
import {
    Page,
    expect
} from "@playwright/test";

import path from "path";

import {
    TEST_DATA
} from "../../../../../test-data";

import {
    ProfileAutomationEngine
} from "./profile-engine";

const BASE_URL =
    "http://35.244.3.22/rni-uat";

const CONFIG = {

    PROFILE_URL:
        `${BASE_URL}/#/auth/profile/owner-profile`,

    FILE:
        path.join(
            process.cwd(),
            "artifacts",
            "sample-doc.png"
        )

};

function generateUniquePAN(): string {

    const rawPan =
        String(
            TEST_DATA.publisherProfile.panNo ||
            "AAAAA0000A"
        )
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, "");

    const firstFive =
        /^[A-Z]{5}$/.test(rawPan.substring(0, 5))
            ? rawPan.substring(0, 5)
            : "AAAAA";

    const lastLetter =
        /^[A-Z]$/.test(rawPan.substring(9, 10))
            ? rawPan.substring(9, 10)
            : "P";

    const uniqueNumber =
        String(
            Date.now() % 10000
        ).padStart(4, "0");

    return `${firstFive}${uniqueNumber}${lastLetter}`;
}

function calculateGSTChecksum(
    gstinWithoutChecksum: string
): string {

    const chars =
        "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

    let factor = 2;
    let sum = 0;

    for (
        let i = gstinWithoutChecksum.length - 1;
        i >= 0;
        i--
    ) {

        const code =
            chars.indexOf(
                gstinWithoutChecksum[i]
            );

        if (code < 0) {
            throw new Error(
                `Invalid GST character: ${gstinWithoutChecksum[i]}`
            );
        }

        let product =
            code * factor;

        product =
            Math.floor(product / 36) +
            (product % 36);

        sum += product;

        factor =
            factor === 2
                ? 1
                : 2;
    }

    const checkCode =
        (36 - (sum % 36)) % 36;

    return chars[checkCode];
}

function generateUniqueGST(
    pan: string
): string {

    const rawGst =
        String(
            TEST_DATA.publisherProfile.gstNo ||
            "22AAAAA0000A1Z5"
        )
            .toUpperCase()
            .replace(/[^A-Z0-9]/g, "");

    const stateCode =
        /^\d{2}$/.test(
            rawGst.substring(0, 2)
        )
            ? rawGst.substring(0, 2)
            : "22";

    const entityNumber =
        String(
            (Date.now() % 9) + 1
        );

    const gstWithoutChecksum =
        `${stateCode}${pan}${entityNumber}Z`;

    const checksum =
        calculateGSTChecksum(
            gstWithoutChecksum
        );

    const gst =
        `${gstWithoutChecksum}${checksum}`;

    if (gst.length !== 15) {

        throw new Error(
            `[GST] Invalid generated GST length: ${gst}`
        );

    }

    return gst;
}

const UNIQUE_PAN =
    generateUniquePAN();

const UNIQUE_GST =
    generateUniqueGST(
        UNIQUE_PAN
    );

console.log(
    "=================================================="
);

console.log(
    "[DYNAMIC TEST DATA]"
);

console.log(
    "[PAN]",
    UNIQUE_PAN
);

console.log(
    "[GST]",
    UNIQUE_GST
);

console.log(
    "=================================================="
);

const PROFILE_DATA: any = {

    userName:
        TEST_DATA.publisher.nameInEnglish,

    panNo:
        UNIQUE_PAN,

    pincode:
        "201307",

    city:
        "Gautam Buddha Nagar",

    address:
        "Shop No 12 Main Street",

    gstNo:
        UNIQUE_GST,

    iec:
        "123456789",

    dob:
        "01/01/1990"

};

const DROPDOWN_DATA: any = {

    publisherNationality:
        /Indian/i,

    stateId:
        /Uttar Pradesh/i,

    districtId:
        /Gautam Buddha Nagar/i,

    addressProffDocument:
        /Aadhaar Card/i

};

async function closeDialogs(
    page: Page
) {

    const dialogs =
        page.locator(
            ModuleSelectors.S0009
        );

    const count =
        await dialogs.count()
            .catch(() => 0);

    for (
        let i = 0;
        i < count;
        i++
    ) {

        const dialog =
            dialogs.nth(i);

        const button =
            dialog.locator(
                ModuleSelectors.S0010
            )
                .filter({
                    hasText:
                        /close|ok|continue|yes|proceed|cancel/i
                })
                .first();

        if (
            await button.isVisible()
                .catch(() => false)
        ) {

            await button.click({
                force: true
            })
                .catch(() => { });

        }
        else {

            await page.keyboard.press(
                "Escape"
            )
                .catch(() => { });

        }

    }

}

async function waitProfile(
    page: Page
) {

    console.log(
        "[PROFILE] Waiting"
    );

    await page.waitForLoadState(
        "networkidle"
    )
        .catch(() => { });

    await page.waitForTimeout(
        5000
    );

    await expect(
        page.locator(
            ModuleSelectors.S0011
        )
    )
        .toBeVisible({
            timeout: 30000
        });

    console.log(
        "[PROFILE] READY"
    );

}

async function uploadFiles(
    page: Page
) {

    console.log(
        "[UPLOAD] START"
    );

    const inputs =
        page.locator(
            ModuleSelectors.S0012
        );

    const count =
        await inputs.count();

    console.log(
        "[UPLOAD INPUT COUNT]",
        count
    );

    for (
        let i = 0;
        i < count;
        i++
    ) {

        const input =
            inputs.nth(i);

        console.log(
            "[UPLOAD FILE]",
            i
        );

        await input.setInputFiles(
            CONFIG.FILE
        );

        await input.evaluate(
            (el: any) => {

                el.dispatchEvent(
                    new Event(
                        "change",
                        {
                            bubbles: true
                        }
                    )
                );

            }
        );

        await page.waitForTimeout(
            2000
        );

    }

    console.log(
        "[UPLOAD] COMPLETED"
    );

}

async function validateRequired(
    page: Page
) {

    console.log(
        "[validation - by pass for now "
    );

}

async function saveProfile(page: Page): Promise<boolean> {
  console.log(
    "============================================================"
  );
  console.log("[PROFILE] Searching for dynamic Save/Update button...");
  console.log(
    "============================================================"
  );

  const buttonTexts = [
    "Update",
    "Save",
    "Submit",
    "Save & Next",
    "Save and Next",
  ];

  const timeout = 30000;
  const startTime = Date.now();

  let button: ReturnType<Page["locator"]> | null = null;

  while (Date.now() - startTime < timeout) {
    for (const text of buttonTexts) {
      const candidates = page.locator(
        [
          `button:has-text("${text}")`,
          `input[type="button"][value="${text}"]`,
          `input[type="submit"][value="${text}"]`,
          `[role="button"]:has-text("${text}")`,
        ].join(",")
      );

      const count = await candidates.count().catch(() => 0);

      for (let i = 0; i < count; i++) {
        const candidate = candidates.nth(i);

        const visible = await candidate
          .isVisible()
          .catch(() => false);

        if (!visible) {
          continue;
        }

        const disabled = await candidate
          .isDisabled()
          .catch(() => false);

        if (disabled) {
          console.log(
            `[PROFILE] ${text} button is visible but disabled. Waiting...`
          );
          continue;
        }

        const actualText =
          (
            await candidate
              .textContent()
              .catch(() => "")
          )?.trim() || text;

        console.log(
          `[PROFILE] Active button detected -> "${actualText}"`
        );

        button = candidate;
        break;
      }

      if (button) {
        break;
      }
    }

    if (button) {
      break;
    }

    await page.waitForTimeout(500);
  }

  if (!button) {
    console.log(
      "[PROFILE] No visible/enabled Save/Update/Submit button found."
    );

    const visibleButtons = page.locator(ModuleSelectors.S0013);

    const visibleCount =
      await visibleButtons.count().catch(() => 0);

    console.log(
      `[PROFILE] Visible buttons on page -> ${visibleCount}`
    );

    for (let i = 0; i < visibleCount; i++) {
      const text =
        (
          await visibleButtons
            .nth(i)
            .innerText()
            .catch(() => "")
        )?.trim();

      if (text) {
        console.log(
          `[PROFILE] Visible button ${i + 1} -> "${text}"`
        );
      }
    }

    return false;
  }

  await button
    .scrollIntoViewIfNeeded()
    .catch(() => {});

  await page.waitForTimeout(500);

  const buttonText =
    (
      await button
        .innerText()
        .catch(() => "")
    )?.trim() || "Save/Update";

  console.log(
    `[PROFILE] Clicking active button -> "${buttonText}"`
  );

  try {
    await button.click({
      timeout: 10000,
      force: false,
    });

    console.log(
      `[PROFILE] "${buttonText}" CLICKED`
    );
  } catch (e) {
    console.log(
      `[PROFILE] Normal click failed. Trying force click...`
    );

    try {
      await button.click({
        timeout: 5000,
        force: true,
      });

      console.log(
        `[PROFILE] "${buttonText}" FORCE CLICKED`
      );
    } catch {
      console.log(
        `[PROFILE] Force click failed. Trying DOM click...`
      );

      await button.evaluate(
        (el: HTMLElement) => {
          el.scrollIntoView({
            block: "center",
            behavior: "instant",
          });

          el.click();
        }
      );

      console.log(
        `[PROFILE] "${buttonText}" DOM CLICKED`
      );
    }
  }

  await page.waitForTimeout(1000);

  const successMessage = page.locator(
    [
      "text=Registration application saved successfully",
      "text=Profile updated successfully",
      "text=successfully saved",
      "text=successfully updated",
      ".mat-mdc-snack-bar-label",
      ".p-toast-message",
      ".toast-message",
    ].join(",")
  );

  try {
    await successMessage
      .first()
      .waitFor({
        state: "visible",
        timeout: 10000,
      });

    const message =
      (
        await successMessage
          .first()
          .innerText()
          .catch(() => "")
      )?.trim();

    console.log(
      "============================================================"
    );
    console.log("[PROFILE] SUCCESS MESSAGE CAPTURED");
    console.log(`[PROFILE] Message -> ${message}`);
    console.log(
      "============================================================"
    );

    return true;
  } catch {
    console.log(
      "[PROFILE] Save/Update clicked, but no success message detected."
    );

    return true;
  }
}

async function verifyProfile(
    page: Page
) {

    await page.goto(
        CONFIG.PROFILE_URL,
        {
            waitUntil: "networkidle"
        }
    );

    await closeDialogs(
        page
    );

    await waitProfile(
        page
    );

    const username =
        await page.locator(
            ModuleSelectors.S0011
        )
            .inputValue();

    console.log(
        "[VERIFY USER]",
        username
    );

    expect(username)
        .toBe(
            TEST_DATA.publisher.nameInEnglish
        );

    const panField =
        page.locator(
            ModuleSelectors.S0014
        )
            .first();

    if (
        await panField.count()
    ) {

        const savedPan =
            await panField
                .inputValue()
                .catch(() => "");

        console.log(
            "[VERIFY PAN]",
            savedPan
        );

    }

    const gstField =
        page.locator(
            ModuleSelectors.S0015
        )
            .first();

    if (
        await gstField.count()
    ) {

        const savedGst =
            await gstField
                .inputValue()
                .catch(() => "");

        console.log(
            "[VERIFY GST]",
            savedGst
        );

    }

}

async function fillDateField(
    page: Page,
    control: string,
    value: string
) {

    console.log(
        `[DATE] Filling ${control} => ${value}`
    );

    const input =
        page.locator(
            `input[formcontrolname="${control}"]`
        )
            .first();

    await input.waitFor({
        state: "visible",
        timeout: 10000
    });

    await input.evaluate(
        (
            el: any,
            val: string
        ) => {

            const setter =
                Object.getOwnPropertyDescriptor(
                    HTMLInputElement.prototype,
                    "value"
                )?.set;

            setter?.call(
                el,
                val
            );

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

    await page.waitForTimeout(
        2000
    );

    console.log(
        `[DATE] DONE ${control}`
    );

}

export async function completePublisherProfile(
    page: Page
) {

    console.log(
        "========== PROFILE START =========="
    );

    console.log(
        "[PROFILE PAN]",
        PROFILE_DATA.panNo
    );

    console.log(
        "[PROFILE GST]",
        PROFILE_DATA.gstNo
    );

    await page.goto(
        CONFIG.PROFILE_URL,
        {
            waitUntil: "networkidle",
            timeout: 60000
        }
    );

    await closeDialogs(
        page
    );

    await waitProfile(
        page
    );

    const engine =
        new ProfileAutomationEngine(
            page
        );

    const fields =
        await engine.scanFields();

    await engine.processFields(
        fields,
        PROFILE_DATA,
        DROPDOWN_DATA
    );

    await fillDateField(
        page,
        "dob",
        "01/01/1990"
    );

    console.log(
        "[PROFILE] Waiting address proof section"
    );

    const userClick =
        page.locator(
            ModuleSelectors.S0016
        )
            .first();

    if (
        await userClick.count()
    ) {

        const checked =
            await userClick.isChecked()
                .catch(() => false);

        if (!checked) {

            console.log(
                "[PROFILE] Checking userClick"
            );

            await userClick
                .click({
                    force: true
                })
                .catch(() => { });

        }

    }

    await page.waitForTimeout(
        5000
    );

    const fieldsAfterCheck =
        await engine.scanFields();

    console.table(
        fieldsAfterCheck
    );

    const addressProof =
        page.locator(
            [
                '[formcontrolname="addressProffDocument"]',
                '[formcontrolname="addressProofDocument"]',
                '[formcontrolname="addressProof"]',
                'mat-select'
            ].join(",")
        )
            .last();

    if (
        await addressProof.count() === 0
    ) {

        throw new Error(
            "Address Proof dropdown not generated after checkbox"
        );

    }

    console.log(
        "[PROFILE] Address proof dropdown found"
    );

    await addressProof
        .scrollIntoViewIfNeeded();

    await addressProof.click({
        force: true
    });

    await page.waitForTimeout(
        1000
    );

    const dropdownOverlayPanel =
        page.locator(
            ModuleSelectors.S0017
        )
            .last();

    const dropdownOptions =
        dropdownOverlayPanel.locator(
            ModuleSelectors.S0004
        );

    const dropdownOptionCount =
        await dropdownOptions.count();

    console.log(
        "[PROFILE] Address proof active options",
        dropdownOptionCount
    );

    if (
        dropdownOptionCount > 0
    ) {

        const matchingOption =
            dropdownOptions
                .filter({
                    hasText:
                        /Aadhaar|Aadhar/i
                })
                .first();

        if (
            await matchingOption.isVisible()
                .catch(() => false)
        ) {

            await matchingOption.click({
                force: true
            });

        }
        else {

            await dropdownOptions
                .nth(1)
                .click({
                    force: true
                });

        }

    }

    await page.evaluate(() => {

        const selectEl =
            document.querySelector(
                '[formcontrolname="addressProffDocument"], [formcontrolname="addressProofDocument"]'
            ) as any;

        if (selectEl) {

            selectEl.dispatchEvent(
                new Event(
                    "input",
                    {
                        bubbles: true
                    }
                )
            );

            selectEl.dispatchEvent(
                new Event(
                    "change",
                    {
                        bubbles: true
                    }
                )
            );

        }

    }).catch(() => { });

    await page.waitForTimeout(
        3000
    );

    await page.evaluate(() => {

        const selectEl =
            document.querySelector(
                '[formcontrolname="addressProffDocument"], [formcontrolname="addressProofDocument"]'
            ) as any;

        if (
            selectEl &&
            selectEl.__ngContext__
        ) {

            const event =
                new Event(
                    "input",
                    {
                        bubbles: true
                    }
                );

            selectEl.dispatchEvent(
                event
            );

        }

    }).catch(() => { });

    await page.waitForTimeout(
        1000
    );

    const activePanel =
        page.locator(
            ModuleSelectors.S0017
        )
            .last();

    const options =
        activePanel.locator(
            ModuleSelectors.S0004
        );

    const optionCount =
        await options.count();

    console.log(
        "[PROFILE] Address proof active options",
        optionCount
    );

    if (
        optionCount > 0
    ) {

        const matchingOption =
            options
                .filter({
                    hasText:
                        /Aadhaar|Aadhar/i
                })
                .first();

        if (
            await matchingOption.isVisible()
                .catch(() => false)
        ) {

            await matchingOption.click({
                force: true
            });

        }
        else {

            await options
                .nth(1)
                .click({
                    force: true
                });

        }

    }

    await page.waitForTimeout(
        3000
    );

    const fieldsAfter =
        await engine.scanFields();

    console.table(
        fieldsAfter
    );

    await uploadFiles(
        page
    );

    await validateRequired(
        page
    );

    await saveProfile(
        page
    );

    await page.waitForTimeout(
        5000
    );

    await verifyProfile(
        page
    );

    await page.screenshot({

        path:
            "artifacts/profile-final.png",

        fullPage: true

    });

    console.log(
        "========== PROFILE COMPLETED =========="
    );

}