import { SELECTORS as ModuleSelectors } from "../selectors/index";
import { expect } from "@playwright/test";
import type { Page, Locator } from "@playwright/test";

import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import { SignupPage } from "../pages";
import { getSignupTestData, type SignupTestData, type SignupRegistrationData } from "../test-data";
import { credentialManager } from "../../../../core/security/credential-manager";

dotenv.config();

const BASE_URL =
    process.env.BASE_URL ||
    "http://35.244.3.22/rni-uat";

const SIGNUP_URL =
    `${BASE_URL}/#/register`;

const ARTIFACT_DIR =
    path.resolve(
        process.cwd(),
        "test",
        "artifacts",
        "signup-registration"
    );

fs.mkdirSync(
    ARTIFACT_DIR,
    {
        recursive: true
    }
);

interface CreatedRegistration {
    testId: string;
    role: string;
    dob: string;
    email: string;
    mobile: string;
    createdAt: string;
    signupUrl: string;
    success: boolean;
}

function loadSignupData(): SignupTestData {
    return getSignupTestData();
}

function randomDigits(length: number): string {
    let value = "";
    for (let i = 0; i < length; i++) {
        value += Math.floor(Math.random() * 10);
    }
    return value;
}

function resolveDynamicValue(value: string): string {
    const timestamp = Date.now().toString();
    const random10 = randomDigits(10);

    return value
        .replace(/\$\{timestamp\}/g, timestamp)
        .replace(/\$\{random10\}/g, random10);
}

function resolveMobile(value: string): string {
    const resolved = resolveDynamicValue(value);

    let digits = resolved.replace(/\D/g, "");

    if (digits.length > 10) {
        digits = digits.slice(-10);
    }

    while (digits.length < 10) {
        digits += randomDigits(1);
    }

    if (!/^[6-9]/.test(digits)) {
        digits =
            String(Math.floor(Math.random() * 4) + 6) +
            digits.slice(1);
    }

    if (!/^[6-9]\d{9}$/.test(digits)) {
        throw new Error(
            `[MOBILE] Invalid generated mobile number: ${digits}`
        );
    }

    return digits;
}

function resolveEmail(value: string): string {
    return resolveDynamicValue(value);
}

async function waitForStableUI(page: Page): Promise<void> {
    await page.waitForLoadState("domcontentloaded").catch(() => { });
    await page.waitForTimeout(500);
}

async function closeRealDialogs(page: Page): Promise<void> {
    page.on("dialog", async dialog => {
        console.log(
            `[DIALOG] ${dialog.type()}: ${dialog.message()}`
        );
        await dialog.dismiss().catch(() => { });
    });
}

async function selectSignupRole(page: Page, role: string): Promise<void> {
    console.log(`[ROLE] Selecting User Type: ${role}`);

    const select = page.locator(
        [
            'mat-select[formcontrolname="userType"]',
            'mat-select[formcontrolname*="userType" i]',
            'mat-select[formcontrolname*="role" i]',
            'mat-select'
        ].join(",")
    ).first();

    await select.waitFor({
        state: "visible",
        timeout: 15000
    });

    await select.scrollIntoViewIfNeeded();
    await select.click({ force: true });

    await page.waitForTimeout(500);

    const options = page.locator(
        ModuleSelectors.S0025
    );

    const count = await options.count();

    console.log(`[ROLE] Available options: ${count}`);

    const availableRoles: string[] = [];

    for (let i = 0; i < count; i++) {
        const text = ((await options.nth(i).textContent()) || "")
            .replace(/\s+/g, " ")
            .trim();

        if (text) {
            availableRoles.push(text);
        }
    }

    console.log("[ROLE] Available roles:", availableRoles);

    const normalizeRole = (value: string): string => {
        return value
            .toLowerCase()
            .replace(/[-–—]/g, " ")
            .replace(/[^\w\s]/g, " ")
            .replace(/\s+/g, " ")
            .trim();
    };

    const requestedRole = normalizeRole(role);

    console.log(
        `[ROLE] Normalized requested role: "${requestedRole}"`
    );

    let matchedOption: Locator | null = null;
    let matchedText = "";

    for (let i = 0; i < count; i++) {
        const option = options.nth(i);

        const text = ((await option.textContent()) || "")
            .replace(/\s+/g, " ")
            .trim();

        if (!text) continue;

        const normalizedOption = normalizeRole(text);

        if (normalizedOption === requestedRole) {
            matchedOption = option;
            matchedText = text;
            break;
        }

        if (
            requestedRole.includes("printer keeper") &&
            normalizedOption.includes("printer keeper") &&
            normalizedOption.includes("owner of printing press")
        ) {
            matchedOption = option;
            matchedText = text;
            break;
        }

        if (
            requestedRole.includes("chartered accountant") &&
            normalizedOption.includes("chartered accountant")
        ) {
            matchedOption = option;
            matchedText = text;
            break;
        }

        if (
            requestedRole.includes("owner applicant") &&
            normalizedOption.includes("owner applicant") &&
            normalizedOption.includes("newspapers") &&
            normalizedOption.includes("periodicals")
        ) {
            matchedOption = option;
            matchedText = text;
            break;
        }
    }

    if (!matchedOption) {
        await page.keyboard.press("Escape").catch(() => { });

        throw new Error(
            `[ROLE] Could not find role "${role}". ` +
            `Available options: ${availableRoles.join(", ")}`
        );
    }

    console.log(
        `[ROLE] Matched requested role "${role}" ` +
        `to actual option "${matchedText}"`
    );

    await matchedOption.scrollIntoViewIfNeeded();

    try {
        await matchedOption.click({
            force: true,
            timeout: 5000
        });
    } catch {
        await matchedOption.evaluate(
            (el: HTMLElement) => el.click()
        );
    }

    await page.waitForTimeout(500);

    const selectedText =
        ((await select.textContent().catch(() => "")) || "")
            .replace(/\s+/g, " ")
            .trim();

    console.log(
        `[ROLE] Selected User Type: "${selectedText}"`
    );

    const selectedNormalized = normalizeRole(selectedText);

    if (
        selectedNormalized !== requestedRole &&
        !(
            requestedRole.includes("printer keeper") &&
            selectedNormalized.includes("printer keeper") &&
            selectedNormalized.includes("owner of printing press")
        )
    ) {
        throw new Error(
            `[ROLE] Selection verification failed. ` +
            `Requested="${role}", Selected="${selectedText}"`
        );
    }

    console.log(
        `[SUCCESS] User Type successfully selected: ${selectedText}`
    );
}

function parseDate(
    value: string
): {
    year: number;
    month: number;
    day: number;
} {
    const match = value.match(
        /^(\d{4})-(\d{2})-(\d{2})$/
    );

    if (!match) {
        throw new Error(
            `[DATE] Invalid DOB "${value}". Expected YYYY-MM-DD`
        );
    }

    return {
        year: Number(match[1]),
        month: Number(match[2]),
        day: Number(match[3])
    };
}

async function selectDateOfBirth(
    page: Page,
    dateValue: string
): Promise<void> {

    const target = parseDate(dateValue);

    console.log(
        `[DOB] Selecting DOB: ${dateValue}`
    );

    const dobInput = page.locator(
        ModuleSelectors.S0008
    ).first();

    console.log(
        "[DOB] DOB input found"
    );

    await dobInput.scrollIntoViewIfNeeded();
    await dobInput.click({ force: true });

    const calendar = page.locator(
        ModuleSelectors.S0009
    ).last();

    await expect(calendar).toBeVisible({
        timeout: 10000
    });

    console.log(
        "[DOB] Material datepicker opened"
    );

    const periodButton = calendar.locator(
        ModuleSelectors.S0010
    ).first();

    if (await periodButton.count() === 0) {
        const fallbackPeriodButton =
            calendar.locator(
                ModuleSelectors.S0011
            ).first();

        if (await fallbackPeriodButton.count() === 0) {
            throw new Error(
                "[DOB] Could not find Material calendar month/year button."
            );
        }

        await fallbackPeriodButton.click();
    } else {
        await periodButton.click();
    }

    await page.waitForTimeout(300);

    console.log(
        `[DOB] Target year: ${target.year}`
    );

    let yearSelected = false;

    const exactYearButton = calendar.locator(
        `button[aria-label="${target.year}"]`
    ).first();

    if (
        await exactYearButton.count() > 0 &&
        await exactYearButton.isVisible()
    ) {
        console.log(
            `[DOB] Year ${target.year} found directly`
        );
        await exactYearButton.click();
        yearSelected = true;
    }

    if (!yearSelected) {
        const yearTextButton = calendar
            .locator(ModuleSelectors.S0012)
            .filter({
                hasText: new RegExp(`^\\s*${target.year}\\s*$`)
            })
            .first();

        if (
            await yearTextButton.count() > 0 &&
            await yearTextButton.isVisible()
        ) {
            console.log(
                `[DOB] Year ${target.year} found by text`
            );
            await yearTextButton.click();
            yearSelected = true;
        }
    }

    if (!yearSelected) {
        console.log(
            `[DOB] Year ${target.year} not currently visible. Navigating year view...`
        );

        for (let attempt = 0; attempt < 30; attempt++) {

            const yearButton = calendar.locator(
                `button[aria-label="${target.year}"]`
            ).first();

            if (
                await yearButton.count() > 0 &&
                await yearButton.isVisible()
            ) {
                await yearButton.click();
                yearSelected = true;
                console.log(
                    `[DOB] Year ${target.year} selected`
                );
                break;
            }

            const visibleYears =
                calendar.locator(ModuleSelectors.S0012);

            const yearValues: number[] = [];
            const yearCount = await visibleYears.count();

            for (let i = 0; i < yearCount; i++) {
                const text =
                    (await visibleYears.nth(i).innerText().catch(() => "")).trim();
                const numeric = Number(text);

                if (
                    Number.isInteger(numeric) &&
                    numeric >= 1900 &&
                    numeric <= 2100
                ) {
                    yearValues.push(numeric);
                }
            }

            console.log(
                `[DOB] Visible years: ${yearValues.join(", ")}`
            );

            if (yearValues.length > 0) {
                const minYear = Math.min(...yearValues);
                const maxYear = Math.max(...yearValues);

                if (target.year < minYear) {
                    const previousButton =
                        calendar.locator(
                            ModuleSelectors.S0013
                        ).first();

                    if (await previousButton.count() === 0) {
                        throw new Error(
                            `[DOB] Previous button not found while looking for year ${target.year}`
                        );
                    }

                    await previousButton.click();
                    await page.waitForTimeout(100);
                    continue;
                }

                if (target.year > maxYear) {
                    const nextButton =
                        calendar.locator(
                            ModuleSelectors.S0014
                        ).first();

                    if (await nextButton.count() === 0) {
                        throw new Error(
                            `[DOB] Next button not found while looking for year ${target.year}`
                        );
                    }

                    await nextButton.click();
                    await page.waitForTimeout(100);
                    continue;
                }
            }

            const previousButton =
                calendar.locator(
                    ModuleSelectors.S0013
                ).first();

            if (target.year < new Date().getFullYear()) {
                if (await previousButton.count() > 0) {
                    await previousButton.click();
                    await page.waitForTimeout(100);
                    continue;
                }
            }

            break;
        }
    }

    if (!yearSelected) {
        const calendarText =
            await calendar.innerText().catch(() => "");

        console.log("[DOB] Calendar contents:");
        console.log(calendarText);

        throw new Error(
            `[DOB] Could not select year ${target.year}`
        );
    }

    await page.waitForTimeout(300);

    const monthNames = [
        "January", "February", "March", "April",
        "May", "June", "July", "August",
        "September", "October", "November", "December"
    ];

    const targetMonth = monthNames[target.month - 1];

    console.log(
        `[DOB] Selecting month: ${targetMonth}`
    );

    let monthSelected = false;

    const monthAriaButton =
        calendar.locator(
            `button[aria-label="${targetMonth} ${target.year}"]`
        ).first();

    if (
        await monthAriaButton.count() > 0 &&
        await monthAriaButton.isVisible()
    ) {
        await monthAriaButton.click();
        monthSelected = true;
        console.log(
            `[DOB] Month selected using aria-label`
        );
    }

    if (!monthSelected) {
        const monthButton =
            calendar
                .locator(ModuleSelectors.S0012)
                .filter({
                    hasText: new RegExp(
                        `^\\s*${targetMonth}\\s*$`,
                        "i"
                    )
                })
                .first();

        if (
            await monthButton.count() > 0 &&
            await monthButton.isVisible()
        ) {
            await monthButton.click();
            monthSelected = true;
            console.log(
                `[DOB] Month selected using text`
            );
        }
    }

    if (!monthSelected) {
        const monthContent =
            calendar
                .locator(ModuleSelectors.S0015)
                .filter({
                    hasText: new RegExp(
                        `^\\s*${targetMonth}\\s*$`,
                        "i"
                    )
                })
                .first();

        if (
            await monthContent.count() > 0 &&
            await monthContent.isVisible()
        ) {
            await monthContent.click();
            monthSelected = true;
            console.log(
                `[DOB] Month selected using body content`
            );
        }
    }

    if (!monthSelected) {
        console.log("[DOB] Current calendar contents:");
        console.log(
            await calendar.innerText().catch(() => "")
        );

        throw new Error(
            `[DOB] Could not select month ${targetMonth} ${target.year}`
        );
    }

    await page.waitForTimeout(300);

    const dateLabel =
        `${targetMonth} ${target.day}, ${target.year}`;

    console.log(
        `[DOB] Selecting date: ${dateLabel}`
    );

    const exactDate =
        calendar.locator(
            `button[aria-label="${dateLabel}"]`
        ).first();

    if (
        await exactDate.count() > 0 &&
        await exactDate.isVisible()
    ) {
        await exactDate.click();
        console.log(
            `[DOB] Date selected using aria-label`
        );
    } else {
        const dayCells =
            calendar.locator(ModuleSelectors.S0016);

        let daySelected = false;
        const count = await dayCells.count();

        for (let i = 0; i < count; i++) {
            const cell = dayCells.nth(i);

            if (!(await cell.isVisible())) {
                continue;
            }

            const ariaLabel =
                await cell.getAttribute("aria-label");

            const text =
                (await cell.innerText().catch(() => "")).trim();

            if (ariaLabel === dateLabel) {
                await cell.click();
                daySelected = true;
                break;
            }

            if (!ariaLabel && text === String(target.day)) {
                await cell.click();
                daySelected = true;
                break;
            }
        }

        if (!daySelected) {
            const dayContent =
                calendar
                    .locator(ModuleSelectors.S0015)
                    .filter({
                        hasText: new RegExp(
                            `^\\s*${target.day}\\s*$`
                        )
                    })
                    .first();

            if (
                await dayContent.count() > 0 &&
                await dayContent.isVisible()
            ) {
                await dayContent.click();
                daySelected = true;
            }
        }

        if (!daySelected) {
            console.log(
                "[DOB] Calendar after month selection:"
            );
            console.log(
                await calendar.innerText().catch(() => "")
            );

            throw new Error(
                `[DOB] Could not select day ${target.day} for ${targetMonth} ${target.year}`
            );
        }
    }

    await page.waitForTimeout(500);

    const selectedValue =
        await dobInput.inputValue();

    console.log(
        `[DOB] Input value after selection: "${selectedValue}"`
    );

    if (!selectedValue) {
        throw new Error(
            `[DOB] Datepicker closed but DOB input is still empty. Expected ${dateValue}`
        );
    }

    const calendarStillVisible =
        await calendar.isVisible().catch(() => false);

    console.log(
        `[DOB] Calendar closed: ${!calendarStillVisible}`
    );

    console.log(
        `[SUCCESS] DOB selected successfully: ${selectedValue}`
    );
}

async function fillEmail(
    page: Page,
    email: string
): Promise<void> {

    console.log(`[EMAIL] ${email}`);

    const input =
        page.locator(ModuleSelectors.S0017);

    await input.fill(email);

    await expect(input).toHaveValue(email);
}

async function fillMobile(
    page: Page,
    mobile: string
): Promise<void> {

    console.log(`[MOBILE] ${mobile}`);

    const input =
        page.locator(ModuleSelectors.S0018);

    await input.fill(mobile);

    await expect(input).toHaveValue(mobile);
}

const DEFAULT_OTP = "123456";

async function handleOtp(
    page: Page,
    type: "email" | "mobile",
    configuredOtp?: string
): Promise<void> {

    const fieldName = type === "email" ? "otpEmail" : "otpMob";
    const label = type.toUpperCase();

    console.log(`\n[OTP-${label}] Starting OTP handling...`);

    const otpInput = page.locator(`[formcontrolname="${fieldName}"]`).first();
    await expect(otpInput).toBeVisible({ timeout: 15000 });
    console.log(`[OTP-${label}] OTP input found`);

    const envOtp = type === "email" ? process.env.EMAIL_OTP : process.env.MOBILE_OTP;
    const otp = configuredOtp || envOtp || DEFAULT_OTP;
    console.log(`[OTP-${label}] OTP configured: ${otp}`);

    const signupPage = page.prgi instanceof SignupPage ? page.prgi : new SignupPage(page);
    await signupPage.requestOtp(type);

    console.log(`[OTP-${label}] Filling OTP: ${otp}`);
    await otpInput.fill(otp);
    await expect(otpInput).toHaveValue(otp, { timeout: 5000 });
    console.log(`[OTP-${label}] OTP entered successfully`);

    const verifyButton = page.locator(ModuleSelectors.S0021)
        .filter({ hasText: /^Verify$/i })
        .first();

    await expect(verifyButton).toBeVisible({ timeout: 10000 });
    await expect(verifyButton).toBeEnabled({ timeout: 10000 });

    console.log(`[OTP-${label}] Clicking Verify...`);
    await verifyButton.click();
    await page.waitForTimeout(2000);

    const errorSelectors = [
        ".mat-mdc-snack-bar-container",
        ".mat-snack-bar-container",
        ".toast",
        ".alert-danger",
        ".text-danger",
        ".invalid-feedback"
    ];

    for (const selector of errorSelectors) {
        const errors = page.locator(selector);
        if (await errors.count() === 0) continue;

        const messages = await errors.allInnerTexts().catch(() => []);
        const message = messages.join(" ").replace(/\s+/g, " ").trim();

        if (message && /invalid|incorrect|wrong|expired|failed|not valid/i.test(message)) {
            throw new Error(`[OTP-${label}] OTP verification failed: ${message}`);
        }
    }

    console.log(`[OTP-${label}] OTP verification completed successfully`);
}

async function fillPassword(
    page: Page,
    password: string
): Promise<void> {

    console.log(
        "[PASSWORD] Filling password"
    );

    const passwordInput =
        page.locator(
            ModuleSelectors.S0019
        );

    const confirmInput =
        page.locator(
            ModuleSelectors.S0020
        );

    await passwordInput.fill(password);
    await confirmInput.fill(password);

    await expect(passwordInput).toHaveValue(password);
    await expect(confirmInput).toHaveValue(password);
}

async function handleCaptcha(
    page: Page,
    configuredCaptcha?: string
): Promise<void> {

    console.log(
        "\n================================================"
    );
    console.log(
        "[CAPTCHA] Starting CAPTCHA handling..."
    );
    console.log(
        "================================================"
    );

    if (page.isClosed()) {
        throw new Error(
            "[CAPTCHA] Page is already closed."
        );
    }

    let pageClosed = false;
    let pageCrashed = false;

    const pageCloseHandler = () => {
        pageClosed = true;
        console.error(
            "[CAPTCHA] Registration page was closed."
        );
    };

    const pageCrashHandler = () => {
        pageCrashed = true;
        console.error(
            "[CAPTCHA] Registration page crashed."
        );
    };

    page.once("close", pageCloseHandler);
    page.once("crash", pageCrashHandler);

    try {

        let input =
            page.locator(
                ModuleSelectors.S0022
            ).first();

        await expect(input).toBeVisible({
            timeout: 15000
        });

        console.log(
            "[CAPTCHA] CAPTCHA input found."
        );

        const captcha =
            configuredCaptcha ||
            process.env.CAPTCHA;

        if (captcha) {
            console.log(
                "[CAPTCHA] Using configured CAPTCHA."
            );

            await input.fill(captcha);

            await expect(input).toHaveValue(captcha, {
                timeout: 10000
            });

            console.log(
                "[CAPTCHA] CAPTCHA entered automatically."
            );
            return;
        }

        console.log(
            "\n================================================"
        );
        console.log(
            "[CAPTCHA] MANUAL INPUT REQUIRED"
        );
        console.log(
            "[CAPTCHA] Click/read the CAPTCHA image."
        );
        console.log(
            "[CAPTCHA] Type the FULL CAPTCHA in the input box."
        );
        console.log(
            "[CAPTCHA] DO NOT CLOSE THE BROWSER."
        );
        console.log(
            "[CAPTCHA] Waiting until CAPTCHA value is stable..."
        );
        console.log(
            "================================================\n"
        );

        const timeout = 5 * 60 * 1000;
        const startTime = Date.now();
        let lastValue = "";
        let stableSince = 0;
        const STABLE_MS = 2500;
        const MIN_LENGTH = 4;

        while (Date.now() - startTime < timeout) {

            if (pageClosed || page.isClosed()) {
                throw new Error(
                    "[CAPTCHA] Page was closed while entering CAPTCHA."
                );
            }

            if (pageCrashed) {
                throw new Error(
                    "[CAPTCHA] Page crashed while entering CAPTCHA."
                );
            }

            try {
                input = page.locator(
                    ModuleSelectors.S0022
                ).first();

                const visible =
                    await input.isVisible().catch(() => false);

                if (!visible) {
                    await page.waitForTimeout(400);
                    continue;
                }

                const value = (
                    await input.inputValue().catch(() => "")
                ).trim();

                if (value && value.length >= MIN_LENGTH) {

                    if (value === lastValue) {
                        if (stableSince === 0) {
                            stableSince = Date.now();
                        }

                        if (Date.now() - stableSince >= STABLE_MS) {
                            console.log(
                                `[CAPTCHA] CAPTCHA received (stable): ${value}`
                            );
                            console.log(
                                "[CAPTCHA] Manual CAPTCHA completed."
                            );
                            return;
                        }
                    } else {
                        lastValue = value;
                        stableSince = 0;
                        console.log(
                            `[CAPTCHA] Typing detected: "${value}" (waiting for stability...)`
                        );
                    }
                } else {
                    lastValue = "";
                    stableSince = 0;
                }

            } catch {
                console.log(
                    "[CAPTCHA] CAPTCHA input temporarily unavailable. Retrying..."
                );
            }

            await page.waitForTimeout(400);
        }

        throw new Error(
            "[CAPTCHA] CAPTCHA was not entered within 5 minutes."
        );

    } finally {
        page.removeListener("close", pageCloseHandler);
        page.removeListener("crash", pageCrashHandler);
        console.log(
            "[CAPTCHA] Finally cleanup completed."
        );
    }
}

async function verifySignupSuccess(
    page: Page
): Promise<void> {

    console.log(
        "[VERIFY] Waiting for registration result..."
    );

    await page.waitForTimeout(3000);

    const currentUrl = page.url();
    console.log(
        "[VERIFY] Current URL:",
        currentUrl
    );

    if (
        /#\/auth|#\/login|\/login|#\/signin|\/signin/i.test(currentUrl)
    ) {
        console.log(
            "[VERIFY] Redirected to Login page after signup."
        );
        console.log(
            "[VERIFY] Registration SUCCESS (redirect is expected behaviour)"
        );
        return;
    }

    const bodyText =
        await page.locator(ModuleSelectors.S0002).innerText().catch(() => "");

    console.log(
        "[VERIFY] Result text (first 2500 chars):",
        bodyText.slice(0, 2500)
    );

    const successPattern =
        /successfully\s*(registered|created)|registration\s*successful|account\s*created|user\s*created|signup\s*successful|sign\s*up\s*successful|registered\s*successfully|registration\s*completed/i;

    const snackbar = page.locator(
        ModuleSelectors.S0026
    );

    if (await snackbar.count() > 0) {
        const toastText =
            await snackbar.allInnerTexts().catch(() => []);

        console.log(
            "[VERIFY] Notifications found:",
            toastText
        );

        if (toastText.some(text => successPattern.test(text))) {
            console.log(
                "[VERIFY] Registration SUCCESS (toast/snackbar)"
            );
            return;
        }
    }

    if (successPattern.test(bodyText)) {
        console.log(
            "[VERIFY] Registration SUCCESS (body text)"
        );
        return;
    }

    const dialogs = page.locator(ModuleSelectors.S0027);
    if (await dialogs.count() > 0) {
        const dialogText =
            await dialogs.allInnerTexts().catch(() => []);

        console.log(
            "[VERIFY] Dialog text:",
            dialogText
        );

        if (dialogText.some(text => successPattern.test(text))) {
            console.log(
                "[VERIFY] Registration SUCCESS (dialog)"
            );
            return;
        }
    }

    console.log(
        "[VERIFY] No success message found yet. Waiting extra 3 seconds..."
    );
    await page.waitForTimeout(3000);

    const finalUrl = page.url();
    console.log(
        "[VERIFY] Final URL:",
        finalUrl
    );

    if (
        /#\/auth|#\/login|\/login|#\/signin|\/signin/i.test(finalUrl)
    ) {
        console.log(
            "[VERIFY] Finally redirected to Login page."
        );
        console.log(
            "[VERIFY] Registration SUCCESS"
        );
        return;
    }

    throw new Error(
        "[VERIFY] Registration success could not be confirmed.\n" +
        `Current URL: ${finalUrl}\n` +
        "No success message and no redirect to login page."
    );
}

function saveRegistrationArtifact(
    registration: CreatedRegistration
): void {

    const file =
        path.join(
            ARTIFACT_DIR,
            `${registration.testId}.json`
        );

    fs.writeFileSync(
        file,
        JSON.stringify(registration, null, 2),
        "utf-8"
    );

    fs.writeFileSync(
        path.join(
            ARTIFACT_DIR,
            "latest-created.json"
        ),
        JSON.stringify(registration, null, 2),
        "utf-8"
    );

    console.log(
        `[ARTIFACT] Registration saved: ${file}`
    );
}

async function registerUser(
    page: Page,
    data: SignupRegistrationData
): Promise<CreatedRegistration> {

    console.log(
        "\n================================================"
    );
    console.log(
        `RNI SIGNUP STARTED: ${data.testId}`
    );
    console.log(
        `ROLE: ${data.role}`
    );
    console.log(
        "================================================\n"
    );

    const email = resolveEmail(data.email);
    const mobile = resolveMobile(data.mobile);

    console.log(
        "[STEP 1] Opening signup page..."
    );

    await page.goto(SIGNUP_URL, {
        waitUntil: "domcontentloaded",
        timeout: 30000
    });

    await waitForStableUI(page);

    await expect(page).toHaveTitle(
        /Press Sewa Portal/i
    );

    console.log(
        "[STEP 2] Selecting User Type..."
    );

    await selectSignupRole(page, data.role);

    console.log(
        "[STEP 3] Selecting DOB / DOI..."
    );

    await selectDateOfBirth(page, data.dob);

    console.log(
        "[STEP 4] Filling email..."
    );

    await fillEmail(page, email);

    console.log(
        "[STEP 5] Handling email OTP..."
    );

    await handleOtp(page, "email", data.emailOtp);

    console.log(
        "[STEP 6] Filling mobile..."
    );

    await fillMobile(page, mobile);

    console.log(
        "[STEP 7] Handling mobile OTP..."
    );

    await handleOtp(page, "mobile", data.mobileOtp);

    console.log(
        "[STEP 8] Filling password..."
    );

    const signupPassword = await credentialManager.getTemplate("ownerApplicant");
    await fillPassword(page, signupPassword);

    console.log(
        "[STEP 9] Handling CAPTCHA..."
    );

    await handleCaptcha(page, data.captcha);

    console.log(
        "[STEP 10] Clicking Sign Up / Register button..."
    );

    const signUpButton = page.locator(
        [
            'button[type="submit"]',
            'button:has-text("Sign Up")',
            'button:has-text("Signup")',
            'button:has-text("Register")',
            'button:has-text("Submit")',
            'button.mat-mdc-raised-button',
            'button.mat-raised-button'
        ].join(", ")
    ).filter({
        hasText: /sign\s*up|register|submit/i
    }).first();

    await expect(signUpButton).toBeVisible({
        timeout: 1000
    });

    await expect(signUpButton).toBeEnabled({
        timeout: 1000
    });

    await signUpButton.click({ force: true });

    console.log(
        "[STEP 10] Sign Up button clicked"
    );

    console.log(
        "[STEP 11] Verifying registration success..."
    );

    await verifySignupSuccess(page);

    const registration: CreatedRegistration = {
        testId: data.testId,
        role: data.role,
        dob: data.dob,
        email,
        mobile,
        createdAt: new Date().toISOString(),
        signupUrl: SIGNUP_URL,
        success: true
    };

    await credentialManager.save({
        email,
        mobile,
        password: signupPassword,
        identity: "ownerApplicant",
        environment: process.env.TEST_ENV
    });

    saveRegistrationArtifact(registration);

    console.log(
        "\n================================================"
    );
    console.log(
        "RNI SIGNUP COMPLETED SUCCESSFULLY"
    );
    console.log(
        `TEST ID : ${data.testId}`
    );
    console.log(
        `ROLE    : ${data.role}`
    );
    console.log(
        `EMAIL   : ${email}`
    );
    console.log(
        `MOBILE  : ${mobile}`
    );
    console.log(
        "================================================\n"
    );

    return registration;
}

export async function executeSignupRegistration(page: Page): Promise<void> {
    await closeRealDialogs(page);

    const testData = loadSignupData();
    const registrations = testData.registrations.filter(item => item.enabled !== false);

    if (registrations.length === 0) {
        throw new Error("[DATA] No enabled registration records found.");
    }

    console.log(`[DATA] Enabled registrations: ${registrations.length}`);

    for (const registrationData of registrations) {
        const registrationPage = await page.context().newPage();

        try {
            await registerUser(registrationPage, registrationData);
        } catch (error) {
            const screenshot = path.join(ARTIFACT_DIR, `${registrationData.testId}-failure.png`);
            await registrationPage.screenshot({ path: screenshot, fullPage: true }).catch(() => undefined);
            console.error(`[FAILURE] ${registrationData.testId}`, error);
            throw error;
        }
    }
}

