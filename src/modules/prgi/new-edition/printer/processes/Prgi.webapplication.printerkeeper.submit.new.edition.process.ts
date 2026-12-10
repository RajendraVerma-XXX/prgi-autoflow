import { credentialManager } from "../../../../../../core/security/credential-manager";
import { expect } from "@playwright/test";
import { SELECTORS as ModuleSelectors } from "../../selectors/index";
import { isLoginUrl } from "../../../../../automation/components/prgi-primitives";
import type { Page, Locator, BrowserContext } from "@playwright/test";

import { TEST_DATA } from "../../../../../../test-data";
export const BASE_URL = process.env.BASE_URL ||
    "http://35.244.3.22/rni-uat";
export const LOGIN_URL = `${BASE_URL}/#/auth/login`;
export const KEEPER_LIST_URL = `${BASE_URL}/#/auth/keeper/keeper-list`;
export const ESIGN_URL = `${BASE_URL}/#/auth/keeper/e-sign`;
export const PRINTER_LOGIN_ID = process.env.PRINTER_LOGIN_ID ||
    "printpedia589@gmail.com";
export const PRINTER_PASSWORD = "";
export const APPROVAL_COMMENT = "APPROVED BY AUTOMATION";
export const AADHAAR_NUMBER = process.env.AADHAAR_NUMBER ||
    "";
export const CDAC_ESIGN_URL_REGEX = /esignservice\.cdac\.in\/esign2\.1/i;
export const CDAC_OTP_URL_REGEX = /esignservice\.cdac\.in\/esign2\.1\/otp/i;
export function normalizeUrl(url: string): string {
    return url.replace(/\/+$/, "").trim();
}

export function isKeeperListUrl(url: string): boolean {
    return (url.includes("/#/auth/keeper/keeper-list") ||
        url.includes("/auth/keeper/keeper-list"));
}
export function isEsignAppUrl(url: string): boolean {
    return (url.includes("/#/auth/keeper/e-sign") ||
        url.includes("/auth/keeper/e-sign"));
}
export function installBrowserDialogHandler(page: Page) {
    page.on("dialog", async (dialog) => {
        console.log("");
        console.log("==================================================");
        console.log("[BROWSER DIALOG DETECTED]");
        console.log(`[DIALOG TYPE] ${dialog.type()}`);
        console.log(`[DIALOG MESSAGE] ${dialog.message()}`);
        console.log("==================================================");
        try {
            const message = dialog.message();
            const isEsignDialog = /e[- ]?sign|esign|digital signature|certificate|token|usb|cdac|aadhaar|signing/i.test(message);
            if (isEsignDialog) {
                console.log("[DIALOG] E-Sign related browser dialog detected.");
                if (/proceed|continue|confirm|allow|yes|ok/i.test(message)) {
                    console.log("[DIALOG] E-Sign confirmation detected -> ACCEPT.");
                    await dialog.accept();
                    console.log("[DIALOG] E-Sign confirmation accepted.");
                }
                else {
                    console.log("[DIALOG] Unknown E-Sign dialog -> DISMISS.");
                    await dialog.dismiss();
                }
                return;
            }
            if (dialog.type() === "prompt") {
                await dialog.dismiss();
                console.log("[DIALOG] Prompt dismissed.");
            }
            else {
                await dialog.accept();
                console.log("[DIALOG] Dialog accepted.");
            }
        }
        catch (error) {
            console.log(`[DIALOG ERROR] ${error instanceof Error
                ? error.message
                : error}`);
        }
    });
    console.log("[SYS] Browser dialog handler installed.");
}
export async function closeRealDialogs(page: Page, label = "dialog"): Promise<void> {
    console.log(`[DIALOG] Checking DOM dialogs: ${label}`);
    const selectors = [
        "p-dialog.p-dialog-open",
        ".p-dialog:visible",
        ".mat-mdc-dialog-container:visible",
        ".mat-dialog-container:visible",
        "[role='dialog']:visible",
        ".cdk-overlay-pane:has([role='dialog'])",
    ];
    const dialogs = page.locator(selectors.join(","));
    const count = await dialogs.count().catch(() => 0);
    if (count === 0) {
        console.log(`[DIALOG] No DOM dialog found: ${label}`);
        return;
    }
    console.log(`[DIALOG] Found ${count} DOM dialog(s): ${label}`);
    for (let i = count - 1; i >= 0; i--) {
        const dialog = dialogs.nth(i);
        if (!(await dialog.isVisible().catch(() => false))) {
            continue;
        }
        console.log(`[DIALOG] Processing dialog ${i + 1}`);
        const closeSelectors = [
            "button.p-dialog-header-close",
            "button[aria-label='Close']",
            "button[aria-label*='close' i]",
            "[title='Close']",
            "[title*='close' i]",
        ];
        let clicked = false;
        for (const selector of closeSelectors) {
            const closeButton = dialog.locator(selector).first();
            if (await closeButton.count().catch(() => 0) &&
                await closeButton.isVisible().catch(() => false)) {
                console.log(`[DIALOG] Clicking close button: ${selector}`);
                await closeButton
                    .click({
                    force: true,
                    timeout: 3000,
                })
                    .catch(async () => {
                    await closeButton
                        .evaluate((el: HTMLElement) => el.click())
                        .catch(() => { });
                });
                clicked = true;
                break;
            }
        }
        if (clicked) {
            await page.waitForTimeout(300);
            continue;
        }
        const preferredTexts = [
            "OK",
            "Close",
            "Cancel",
            "Continue",
            "Proceed",
            "Yes",
            "Accept",
            "Confirm",
        ];
        for (const text of preferredTexts) {
            const button = dialog
                .getByRole("button", {
                name: new RegExp(`^${text}$`, "i"),
            })
                .first();
            if (await button.count().catch(() => 0) &&
                await button.isVisible().catch(() => false)) {
                console.log(`[DIALOG] Clicking action: ${text}`);
                await button
                    .click({
                    force: true,
                    timeout: 3000,
                })
                    .catch(() => { });
                clicked = true;
                break;
            }
        }
        if (clicked) {
            await page.waitForTimeout(300);
            continue;
        }
        const buttons = dialog.locator([
            "button",
            "[role='button']",
            ".p-button",
            ".mat-mdc-button",
            ".mat-mdc-raised-button",
        ].join(","));
        const buttonCount = await buttons.count().catch(() => 0);
        if (buttonCount > 0) {
            console.log("[DIALOG] Available buttons:");
            for (let b = 0; b < buttonCount; b++) {
                const btn = buttons.nth(b);
                const text = (await btn
                    .innerText()
                    .catch(() => "")).trim();
                if (text) {
                    console.log(`[DIALOG BUTTON ${b + 1}] ${text}`);
                }
            }
        }
        if (!clicked) {
            console.log("[DIALOG] Sending Escape fallback.");
            await page.keyboard
                .press("Escape")
                .catch(() => { });
        }
        await page.waitForTimeout(400);
    }
}
export async function printPageData(page: Page, label: string) {
    console.log("");
    console.log("==================================================");
    console.log(`[PAGE DATA] ${label}`);
    console.log("==================================================");
    console.log(`[URL] ${page.url()}`);
    const title = await page
        .title()
        .catch(() => "");
    console.log(`[TITLE] ${title}`);
    const bodyText = await page
        .locator(ModuleSelectors.S0002)
        .innerText()
        .catch(() => "");
    console.log(bodyText
        .replace(/\n{3,}/g, "\n\n")
        .trim()
        .substring(0, 15000));
    console.log("==================================================");
}
export async function safeClick(locator: Locator, name: string, timeout = 15000) {
    console.log(`[CLICK] ${name}`);
    await locator.waitFor({
        state: "visible",
        timeout,
    });
    await locator
        .scrollIntoViewIfNeeded()
        .catch(() => { });
    for (let attempt = 1; attempt <= 3; attempt++) {
        try {
            console.log(`[CLICK] ${name} - Attempt ${attempt}`);
            await locator.click({
                force: true,
                timeout: 5000,
            });
            console.log(`[CLICK SUCCESS] ${name}`);
            return;
        }
        catch (error) {
            console.log(`[CLICK RETRY] ${name} - Attempt ${attempt}`);
            if (attempt === 3) {
                console.log(`[CLICK] DOM click fallback: ${name}`);
                await locator.evaluate((el: HTMLElement) => el.click());
                return;
            }
            await locator
                .page()
                .waitForTimeout(500);
        }
    }
}
export async function waitForPostLoginRouting(page: Page, timeout = 30000): Promise<string> {
    console.log("[ROUTING] Waiting for successful login...");
    const start = Date.now();
    let lastUrl = "";
    while (Date.now() - start < timeout) {
        const currentUrl = normalizeUrl(page.url());
        if (currentUrl !== lastUrl) {
            console.log(`[ROUTING] Current URL: ${currentUrl}`);
            lastUrl = currentUrl;
        }
        if (isLoginUrl(currentUrl)) {
            await page.waitForTimeout(500);
            continue;
        }
        if (currentUrl.includes("/#/auth/")) {
            console.log(`[ROUTING] Login completed: ${currentUrl}`);
            return currentUrl;
        }
        await page.waitForTimeout(500);
    }
    throw new Error(`Login routing timeout. Current URL: ${page.url()}`);
}
export async function loginPrinterKeeper(page: Page) {
    console.log("");
    console.log("==================================================");
    console.log("STEP 1 - PRINTER KEEPER LOGIN");
    console.log("==================================================");
    
    await page.goto(LOGIN_URL, {
        waitUntil: "domcontentloaded",
        timeout: 60000,
    });
    await page.waitForTimeout(1000);
    await closeRealDialogs(page, "before-login");
    const username = page.locator([
        'input[formcontrolname="username"]',
        'input[formcontrolname="email"]',
        'input[type="email"]',
        'input[name="username"]',
        'input[name="email"]',
    ].join(",")).first();
    const password = page.locator([
        'input[formcontrolname="password"]',
        'input[type="password"]',
        'input[name="password"]',
    ].join(",")).first();
    const loginButton = page.locator([
        'button[type="submit"]',
        'button:has-text("Login")',
        'button:has-text("Sign In")',
    ].join(",")).first();
    await username.waitFor({
        state: "visible",
        timeout: 20000,
    });
    const storedCredentials = await credentialManager.get(PRINTER_LOGIN_ID, "printerKeeper");
    await username.fill(PRINTER_LOGIN_ID);
    console.log("[LOGIN] Username entered.");
    await password.fill(storedCredentials.password);
    console.log("[LOGIN] Password entered.");
    const captcha = page.locator([
        'input[formcontrolname="captcha"]',
        'input[placeholder*="Captcha" i]',
        'input[name*="captcha" i]',
    ].join(",")).first();
    if (await captcha.count().catch(() => 0) &&
        await captcha.isVisible().catch(() => false)) {
        console.log("");
        console.log("==================================================");
        console.log("[CAPTCHA] CAPTCHA detected.");
        console.log("[CAPTCHA] Solve CAPTCHA manually.");
        console.log("==================================================");
    }
    await safeClick(loginButton, "Login Button");
    await waitForPostLoginRouting(page);
    await page.waitForTimeout(1000);
    await closeRealDialogs(page, "after-login");
    console.log("[LOGIN SUCCESS]");
}
export async function openKeeperList(page: Page) {
    console.log("");
    console.log("==================================================");
    console.log("STEP 2 - OPEN KEEPER LIST");
    console.log("==================================================");
    await page.goto(KEEPER_LIST_URL, {
        waitUntil: "domcontentloaded",
        timeout: 60000,
    });
    await page.waitForTimeout(1500);
    await closeRealDialogs(page, "keeper-list");
    await page
        .waitForLoadState("networkidle")
        .catch(() => { });
    console.log(`[KEEPER LIST URL] ${page.url()}`);
    await printPageData(page, "KEEPER LIST");
}
export async function getVisibleTableRows(page: Page): Promise<Locator> {
    const candidates = [
        page.locator(ModuleSelectors.S0009),
        page.locator(ModuleSelectors.S0010),
        page.locator(ModuleSelectors.S0011),
        page.locator(ModuleSelectors.S0012),
    ];
    for (const rows of candidates) {
        const count = await rows.count().catch(() => 0);
        if (count === 0) {
            continue;
        }
        let visibleCount = 0;
        for (let i = 0; i < count; i++) {
            if (await rows
                .nth(i)
                .isVisible()
                .catch(() => false)) {
                visibleCount++;
            }
        }
        if (visibleCount > 0) {
            console.log(`[TABLE] Found ${visibleCount} visible row(s).`);
            return rows;
        }
    }
    throw new Error("No visible keeper-list table rows found.");
}
export async function openFirstKeeperView(page: Page) {
    console.log("");
    console.log("==================================================");
    console.log("STEP 3 - OPEN FIRST KEEPER RECORD");
    console.log("==================================================");
    const rows = await getVisibleTableRows(page);
    const rowCount = await rows.count();
    console.log(`[TABLE] Total rows: ${rowCount}`);
    const firstRow = rows.first();
    const firstRowText = (await firstRow
        .innerText()
        .catch(() => "")).trim();
    console.log("[FIRST ROW DATA]");
    console.log(firstRowText);
    const viewCandidates = [
        firstRow.locator(ModuleSelectors.S0013),
        firstRow.locator(ModuleSelectors.S0014),
        firstRow.locator(ModuleSelectors.S0015),
        firstRow.locator(ModuleSelectors.S0016),
        firstRow.locator(ModuleSelectors.S0017),
        firstRow.locator(ModuleSelectors.S0018),
        firstRow.locator(ModuleSelectors.S0019),
        firstRow.locator(ModuleSelectors.S0020),
    ];
    let viewButton: Locator | null = null;
    for (const candidate of viewCandidates) {
        const count = await candidate
            .count()
            .catch(() => 0);
        for (let i = 0; i < count; i++) {
            const item = candidate.nth(i);
            if (await item
                .isVisible()
                .catch(() => false)) {
                viewButton =
                    item;
                break;
            }
        }
        if (viewButton) {
            break;
        }
    }
    if (!viewButton) {
        console.log("[ERROR] First row view button not found.");
        console.log(await firstRow
            .evaluate(el => el.outerHTML)
            .catch(() => ""));
        throw new Error("Could not find View button in first keeper-list row.");
    }
    await safeClick(viewButton, "FIRST KEEPER RECORD VIEW");
    await page.waitForTimeout(1500);
    await page
        .waitForLoadState("networkidle")
        .catch(() => { });
    await closeRealDialogs(page, "after-first-view");
    console.log(`[AFTER VIEW URL] ${page.url()}`);
    await printPageData(page, "FIRST KEEPER RECORD");
}
export async function waitForEsignPage(page: Page) {
    console.log("");
    console.log("==================================================");
    console.log("STEP 4 - VERIFY E-SIGN PAGE");
    console.log("==================================================");
    const start = Date.now();
    while (Date.now() - start < 30000) {
        const currentUrl = normalizeUrl(page.url());
        console.log(`[ESIGN ROUTING] ${currentUrl}`);
        if (isEsignAppUrl(currentUrl)) {
            console.log("[SUCCESS] E-Sign page reached.");
            return;
        }
        if (isKeeperListUrl(currentUrl)) {
            await page.waitForTimeout(500);
            continue;
        }
        await page.waitForTimeout(500);
    }
    console.log("[WARNING] E-Sign route not reached automatically.");
    console.log(`[FALLBACK] Opening ${ESIGN_URL}`);
    await page.goto(ESIGN_URL, {
        waitUntil: "domcontentloaded",
        timeout: 60000,
    });
    await page.waitForTimeout(1500);
    await closeRealDialogs(page, "esign-fallback");
    if (!isEsignAppUrl(normalizeUrl(page.url()))) {
        throw new Error(`Unable to reach e-sign page. Current URL: ${page.url()}`);
    }
}
export async function scrollEsignPage(page: Page) {
    console.log("");
    console.log("==================================================");
    console.log("STEP 5 - SCROLL E-SIGN PAGE");
    console.log("==================================================");
    const bodyHeight = await page
        .locator(ModuleSelectors.S0002)
        .evaluate(body => body.scrollHeight)
        .catch(() => 0);
    console.log(`[PAGE HEIGHT] ${bodyHeight}px`);
    for (let i = 0; i < 8; i++) {
        await page.mouse.wheel(0, 700);
        await page.waitForTimeout(250);
        console.log(`[SCROLL] Position ${i + 1}`);
    }
    await page.evaluate(() => {
        window.scrollTo({
            top: document.body.scrollHeight,
            behavior: "instant",
        });
    });
    await page.waitForTimeout(500);
    console.log("[SCROLL] Bottom reached.");
}
export async function printFormFields(page: Page) {
    console.log("");
    console.log("==================================================");
    console.log("E-SIGN FORM DATA");
    console.log("==================================================");
    const inputs = page.locator(ModuleSelectors.S0021);
    const count = await inputs.count();
    console.log(`[FORM] Visible fields: ${count}`);
    for (let i = 0; i < count; i++) {
        const field = inputs.nth(i);
        const tag = await field
            .evaluate(el => el.tagName)
            .catch(() => "");
        const name = await field.getAttribute("name");
        const formControl = await field.getAttribute("formcontrolname");
        const placeholder = await field.getAttribute("placeholder");
        let value = "";
        if (tag === "SELECT") {
            value =
                await field
                    .locator(ModuleSelectors.S0022)
                    .innerText()
                    .catch(() => "");
        }
        else {
            value =
                await field
                    .inputValue()
                    .catch(() => "");
        }
        console.log(`[FIELD ${i + 1}] tag=${tag} name=${name} formcontrol=${formControl} placeholder=${placeholder} value=${value}`);
    }
    console.log("==================================================");
}
export async function findActionDropdown(page: Page): Promise<Locator> {
    console.log("");
    console.log("==================================================");
    console.log("STEP 6 - FIND ACTION DROPDOWN");
    console.log("==================================================");
    const selects = page.locator(ModuleSelectors.S0023);
    const selectCount = await selects.count();
    console.log(`[ACTION] Visible native selects: ${selectCount}`);
    for (let i = 0; i < selectCount; i++) {
        const select = selects.nth(i);
        const parentText = await select
            .locator(ModuleSelectors.S0024)
            .innerText()
            .catch(() => "");
        const options = await select
            .locator(ModuleSelectors.S0025)
            .allTextContents()
            .catch(() => []);
        console.log(`[SELECT ${i + 1}] ${parentText.trim()}`);
        console.log(`[SELECT ${i + 1} OPTIONS] ${options.join(" | ")}`);
        if (/action|status|decision/i.test(parentText) &&
            options.some(x => /accepted/i.test(x))) {
            console.log(`[ACTION] Native dropdown found: ${i + 1}`);
            return select;
        }
    }
    const materialSelects = page.locator(ModuleSelectors.S0026);
    const materialCount = await materialSelects.count();
    console.log(`[ACTION] Material selects: ${materialCount}`);
    for (let i = 0; i < materialCount; i++) {
        const select = materialSelects.nth(i);
        const parentText = await select
            .locator(ModuleSelectors.S0024)
            .innerText()
            .catch(() => "");
        console.log(`[MATERIAL SELECT ${i + 1}] ${parentText.trim()}`);
        if (/action|status|decision/i.test(parentText)) {
            return select;
        }
    }
    const combos = page.locator([
        "[role='combobox']:visible",
        ".p-dropdown:visible",
        ".ng-select:visible",
        "[class*='dropdown']:visible",
    ].join(","));
    const comboCount = await combos.count();
    console.log(`[ACTION] Generic dropdown candidates: ${comboCount}`);
    for (let i = 0; i < comboCount; i++) {
        const combo = combos.nth(i);
        const text = await combo
            .locator(ModuleSelectors.S0024)
            .innerText()
            .catch(() => "");
        console.log(`[DROPDOWN ${i + 1}] ${text.trim()}`);
        if (/action|status|decision/i.test(text)) {
            return combo;
        }
    }
    throw new Error("Action dropdown was not found on e-sign page.");
}
export async function selectAcceptedAction(page: Page) {
    console.log("");
    console.log("==================================================");
    console.log("STEP 7 - SELECT ACTION = ACCEPTED");
    console.log("==================================================");
    const dropdown = await findActionDropdown(page);
    const tag = await dropdown
        .evaluate(el => el.tagName)
        .catch(() => "");
    console.log(`[ACTION DROPDOWN TAG] ${tag}`);
    if (tag === "SELECT") {
        const options = await dropdown
            .locator(ModuleSelectors.S0025)
            .allTextContents();
        const accepted = options.find(x => /accepted/i.test(x));
        if (!accepted) {
            throw new Error("Accepted option was not found.");
        }
        await dropdown.selectOption({
            label: accepted.trim(),
        });
        await page.waitForTimeout(500);
        console.log("[SUCCESS] Action = Accepted");
        return;
    }
    await safeClick(dropdown, "Action Dropdown");
    await page.waitForTimeout(300);
    const options = page.locator([
        "mat-option:visible",
        ".mat-mdc-option:visible",
        "[role='option']:visible",
        ".p-dropdown-item:visible",
        ".ng-option:visible",
    ].join(","));
    const optionCount = await options.count();
    console.log(`[ACTION OPTIONS FOUND] ${optionCount}`);
    for (let i = 0; i < optionCount; i++) {
        const option = options.nth(i);
        const text = (await option
            .innerText()
            .catch(() => "")).trim();
        console.log(`[ACTION OPTION ${i + 1}] ${text}`);
        if (/^Accepted$/i.test(text) ||
            /Accepted/i.test(text)) {
            await safeClick(option, "Accepted Action");
            await page.waitForTimeout(500);
            console.log("[SUCCESS] Action = Accepted");
            return;
        }
    }
    const acceptedText = page.getByText(ModuleSelectors.S0027, {
        exact: true,
    }).last();
    if (await acceptedText.count().catch(() => 0) &&
        await acceptedText
            .isVisible()
            .catch(() => false)) {
        await safeClick(acceptedText, "Accepted Action Fallback");
        return;
    }
    throw new Error("Accepted option could not be selected.");
}
export async function findCommentField(page: Page): Promise<Locator> {
    console.log("");
    console.log("==================================================");
    console.log("STEP 8 - FIND COMMENT FIELD");
    console.log("==================================================");
    const candidates = [
        page.locator(ModuleSelectors.S0028),
        page.locator(ModuleSelectors.S0029),
        page.locator(ModuleSelectors.S0030),
        page.locator(ModuleSelectors.S0031),
        page.locator(ModuleSelectors.S0032),
        page.locator(ModuleSelectors.S0033),
        page.locator(ModuleSelectors.S0034),
    ];
    for (const candidate of candidates) {
        const count = await candidate
            .count()
            .catch(() => 0);
        for (let i = 0; i < count; i++) {
            const item = candidate.nth(i);
            if (await item
                .isVisible()
                .catch(() => false)) {
                console.log("[COMMENT] Comment field found.");
                return item;
            }
        }
    }
    const labels = [
        "Comment",
        "Comments",
        "Remark",
        "Remarks",
    ];
    for (const labelText of labels) {
        const label = page.getByText(labelText, {
            exact: true,
        }).last();
        if (await label.count().catch(() => 0) &&
            await label
                .isVisible()
                .catch(() => false)) {
            const parent = label.locator(ModuleSelectors.S0024);
            const textarea = parent
                .locator(ModuleSelectors.S0035)
                .first();
            if (await textarea.count().catch(() => 0) &&
                await textarea
                    .isVisible()
                    .catch(() => false)) {
                return textarea;
            }
        }
    }
    throw new Error("Comment field was not found.");
}
export async function enterApprovalComment(page: Page) {
    console.log("");
    console.log("==================================================");
    console.log("STEP 9 - ENTER APPROVAL COMMENT");
    console.log("==================================================");
    const comment = await findCommentField(page);
    await comment
        .scrollIntoViewIfNeeded()
        .catch(() => { });
    await comment.fill(APPROVAL_COMMENT);
    console.log(`[COMMENT ENTERED] ${APPROVAL_COMMENT}`);
    const actualValue = await comment
        .inputValue()
        .catch(() => "");
    console.log(`[COMMENT VERIFIED] ${actualValue}`);
    expect(actualValue).toBe(APPROVAL_COMMENT);
}
export async function printApprovalState(page: Page) {
    console.log("");
    console.log("==================================================");
    console.log("APPROVAL STATE BEFORE E-SIGN");
    console.log("==================================================");
    const bodyText = await page
        .locator(ModuleSelectors.S0002)
        .innerText()
        .catch(() => "");
    console.log(bodyText
        .replace(/\n{3,}/g, "\n\n")
        .trim()
        .substring(0, 20000));
    console.log("==================================================");
}
export async function findEsignButton(page: Page): Promise<Locator> {
    console.log("");
    console.log("==================================================");
    console.log("STEP 10 - FIND E-SIGN BUTTON");
    console.log("==================================================");
    const candidates = [
        page.getByRole("button", {
            name: /^E[- ]?Sign$/i,
        }),
        page.getByRole("button", {
            name: /E[- ]?Sign/i,
        }),
        page.locator(ModuleSelectors.S0036),
        page.locator(ModuleSelectors.S0037),
        page.locator(ModuleSelectors.S0038),
        page.locator(ModuleSelectors.S0039),
    ];
    for (const candidate of candidates) {
        const count = await candidate
            .count()
            .catch(() => 0);
        for (let i = 0; i < count; i++) {
            const item = candidate.nth(i);
            if (await item
                .isVisible()
                .catch(() => false) &&
                await item
                    .isEnabled()
                    .catch(() => false)) {
                console.log("[SUCCESS] E-Sign button found.");
                return item;
            }
        }
    }
    throw new Error("E-Sign button was not found.");
}
export async function findCdacAadhaarInput(page: Page): Promise<Locator> {
    const candidates = [
        page.locator(ModuleSelectors.S0040),
        page.locator(ModuleSelectors.S0041),
        page.locator(ModuleSelectors.S0042),
        page.locator(ModuleSelectors.S0043),
        page.locator(ModuleSelectors.S0044),
        page.locator(ModuleSelectors.S0045),
        page.locator(ModuleSelectors.S0046),
        page.locator(ModuleSelectors.S0047),
    ];
    for (const candidate of candidates) {
        const count = await candidate
            .count()
            .catch(() => 0);
        for (let i = 0; i < count; i++) {
            const input = candidate.nth(i);
            if (await input
                .isVisible()
                .catch(() => false) &&
                await input
                    .isEnabled()
                    .catch(() => false)) {
                return input;
            }
        }
    }
    throw new Error("CDAC Aadhaar input field was not found.");
}
export async function findCdacSubmitButton(page: Page): Promise<Locator> {
    const candidates = [
        page.getByRole("button", {
            name: /^Submit$/i,
        }),
        page.locator(ModuleSelectors.S0048),
        page.locator(ModuleSelectors.S0049),
        page.locator(ModuleSelectors.S0050),
    ];
    for (const candidate of candidates) {
        const count = await candidate
            .count()
            .catch(() => 0);
        for (let i = 0; i < count; i++) {
            const button = candidate.nth(i);
            const text = (await button
                .innerText()
                .catch(() => "")).trim();
            if (await button
                .isVisible()
                .catch(() => false) &&
                await button
                    .isEnabled()
                    .catch(() => false) &&
                (/^Submit$/i.test(text) ||
                    await button
                        .getAttribute("type")
                        .then(value => value === "submit")
                        .catch(() => false))) {
                return button;
            }
        }
    }
    throw new Error("CDAC Aadhaar Submit button was not found.");
}
export const CHROME_ERROR_URL = "chrome-error://chromewebdata";
export async function isChromeWarningPage(page: Page): Promise<boolean> {
    if (page.isClosed()) {
        return false;
    }
    const url = page.url();
    return url.startsWith(CHROME_ERROR_URL);
}
export async function waitForChromeSendAnyway(context: BrowserContext, timeout = 60000): Promise<Page | null> {
    console.log("[CHROME] Waiting for Chrome insecure-form warning...");
    const start = Date.now();
    let lastLoggedUrl = "";
    while (Date.now() - start < timeout) {
        const pages = context
            .pages()
            .filter(p => !p.isClosed());
        for (const candidate of pages) {
            try {
                const url = candidate.url();
                if (url !== lastLoggedUrl) {
                    console.log(`[CHROME] Checking page -> ${url}`);
                    lastLoggedUrl = url;
                }
                if (!url.startsWith(CHROME_ERROR_URL)) {
                    continue;
                }
                console.log("[CHROME] ✓ Chrome warning page detected.");
                console.log(`[CHROME] URL -> ${url}`);
                await candidate
                    .bringToFront()
                    .catch(() => { });
                try {
                    const proceedButton = candidate.locator(ModuleSelectors.S0051);
                    const count = await proceedButton
                        .count()
                        .catch(() => 0);
                    if (count > 0) {
                        console.log("[CHROME] #proceed-button detected.");
                        const visible = await proceedButton
                            .first()
                            .isVisible()
                            .catch(() => false);
                        if (visible) {
                            console.log("[CHROME] Attempting DOM click on Send anyway...");
                            await proceedButton
                                .first()
                                .click({
                                force: true,
                                timeout: 3000
                            })
                                .catch(() => { });
                            await candidate
                                .waitForTimeout(1500)
                                .catch(() => { });
                            if (!candidate.url()
                                .startsWith(CHROME_ERROR_URL)) {
                                console.log("[CHROME] ✓ Send anyway completed.");
                                return candidate;
                            }
                        }
                    }
                }
                catch {
                    console.log("[CHROME] Normal button click unavailable.");
                }
                console.log("[CHROME] Attempting keyboard navigation...");
                await candidate
                    .keyboard
                    .press("Tab")
                    .catch(() => { });
                await candidate
                    .waitForTimeout(300)
                    .catch(() => { });
                await candidate
                    .keyboard
                    .press("Enter")
                    .catch(() => { });
                await candidate
                    .waitForTimeout(2000)
                    .catch(() => { });
                if (!candidate.url()
                    .startsWith(CHROME_ERROR_URL)) {
                    console.log("[CHROME] ✓ Send anyway completed using keyboard.");
                    return candidate;
                }
                console.log("[CHROME] Warning still active - keyboard retry...");
                await candidate
                    .keyboard
                    .press("Tab")
                    .catch(() => { });
                await candidate
                    .waitForTimeout(300)
                    .catch(() => { });
                await candidate
                    .keyboard
                    .press("Enter")
                    .catch(() => { });
                await candidate
                    .waitForTimeout(2000)
                    .catch(() => { });
                if (!candidate.url()
                    .startsWith(CHROME_ERROR_URL)) {
                    console.log("[CHROME] ✓ Send anyway completed on retry.");
                    return candidate;
                }
                console.log("[CHROME] Chrome warning still active. Continuing to poll...");
            }
            catch {
            }
        }
        await new Promise<void>(resolve => setTimeout(resolve, 500));
    }
    console.log("[CHROME] Send anyway warning was not cleared.");
    return null;
}
export async function submitOtpAndSendAnyway(cdacPage: Page): Promise<void> {
    console.log("");
    console.log("==================================================");
    console.log("[CDAC] STEP 11B - SUBMIT OTP");
    console.log("==================================================");
    const context = cdacPage.context();
    const submitButton = cdacPage.getByRole("button", {
        name: "Submit",
        exact: true
    });
    await submitButton.waitFor({
        state: "visible",
        timeout: 30000
    });
    await expect(submitButton).toBeEnabled({
        timeout: 10000
    });
    console.log("[CDAC] ✓ Exact Submit button found.");
    await submitButton.click();
    console.log("[CDAC] ✓ OTP Submit clicked.");
    console.log("[CDAC] Waiting for CDAC/RNI redirection...");
    const redirectStart = Date.now();
    let chromeWarningPage: Page | null = null;
    while (Date.now() - redirectStart < 60000) {
        const pages = context
            .pages()
            .filter(p => !p.isClosed());
        for (const candidate of pages) {
            try {
                const url = candidate.url();
                console.log(`[CDAC REDIRECT] ${url}`);
                if (url.startsWith(CHROME_ERROR_URL)) {
                    chromeWarningPage =
                        candidate;
                    console.log("[CDAC] ✓ Chrome Send Anyway interstitial detected.");
                    break;
                }
                if (/\/esign\/finalResponse/i.test(url)) {
                    console.log("[CDAC] RNI finalResponse detected.");
                    return;
                }
                if (/e-sign-status|esign-status/i.test(url)) {
                    console.log("[CDAC] ✓ RNI eSign status detected.");
                    return;
                }
            }
            catch {
            }
        }
        if (chromeWarningPage) {
            break;
        }
        await cdacPage
            .waitForTimeout(500)
            .catch(() => { });
    }
    if (chromeWarningPage) {
        console.log("[CDAC] Handling Chrome Send Anyway...");
        const handledPage = await waitForChromeSendAnyway(context, 60000);
        if (!handledPage) {
            throw new Error("[CDAC] Chrome Send Anyway warning could not be cleared.");
        }
        console.log("[CDAC] ✓ Chrome Send Anyway handled.");
    }
    console.log("[CDAC] Waiting for final eSign callback...");
    const callbackStart = Date.now();
    while (Date.now() - callbackStart < 120000) {
        const pages = context
            .pages()
            .filter(p => !p.isClosed());
        for (const candidate of pages) {
            try {
                const url = candidate.url();
                console.log(`[CDAC CALLBACK] ${url}`);
                if (url.startsWith(CHROME_ERROR_URL)) {
                    console.log("[CDAC] Chrome warning still active.");
                    await waitForChromeSendAnyway(context, 15000);
                    continue;
                }
                if (/\/esign\/finalResponse/i.test(url)) {
                    console.log("[CDAC] ✓ RNI finalResponse reached.");
                    return;
                }
                if (/e-sign-status|esign-status/i.test(url)) {
                    console.log("[CDAC] ✓ RNI eSign status reached.");
                    return;
                }
            }
            catch {
            }
        }
        await cdacPage
            .waitForTimeout(1000)
            .catch(() => { });
    }
    const openPages = context
        .pages()
        .filter(p => !p.isClosed())
        .map((p, index) => `${index + 1}. ${p.url()}`)
        .join("\n");
    throw new Error("[CDAC] Timeout waiting for final eSign callback.\n" +
        `Open pages:\n${openPages}`);
}
export async function handleSendAnywayAfterCdac(cdacPage: Page, timeout = 60000): Promise<Page> {
    const context = cdacPage.context();
    const deadline = Date.now() + timeout;
    console.log("[CDAC] Waiting for Send anyway or the e-sign callback.");
    while (Date.now() < deadline) {
        if (cdacPage.isClosed()) {
            console.log("[CDAC] CDAC popup closed after OTP submission.");
            return cdacPage;
        }
        const pages = context.pages().filter(candidate => !candidate.isClosed());
        for (const candidate of pages) {
            const url = candidate.url();
            const proceedButton = candidate.locator(ModuleSelectors.S0051).first();
            const proceedVisible = await proceedButton.isVisible().catch(() => false);
            const sendAnywayButton = candidate.getByRole("button", { name: /send anyway/i }).first();
            const sendAnywayVisible = await sendAnywayButton.isVisible().catch(() => false);
            if (proceedVisible || sendAnywayVisible || url.startsWith("chrome-error://chromewebdata")) {
                await candidate.bringToFront().catch(() => { });
                const button = proceedVisible ? proceedButton : sendAnywayButton;
                const buttonVisible = await button.isVisible().catch(() => false);
                if (buttonVisible && await button.isEnabled().catch(() => true)) {
                    await button.click({ force: true, timeout: 5000 }).catch(async () => {
                        await button.evaluate((element: HTMLElement) => element.click()).catch(() => { });
                    });
                }
                else {
                    await candidate.keyboard.press("Tab").catch(() => { });
                    await candidate.waitForTimeout(250).catch(() => { });
                    await candidate.keyboard.press("Enter").catch(() => { });
                }
                await candidate.waitForTimeout(1000).catch(() => { });
                const currentUrl = candidate.isClosed() ? "" : candidate.url();
                const stillChromeWarning = currentUrl.startsWith("chrome-error://chromewebdata");
                const buttonStillVisible = !candidate.isClosed() &&
                    await candidate.locator(ModuleSelectors.S0051).isVisible().catch(() => false);
                if (!stillChromeWarning && !buttonStillVisible) {
                    console.log("[CDAC] Send anyway completed or the warning was dismissed.");
                    return candidate;
                }
            }
            if (candidate === cdacPage && !CDAC_ESIGN_URL_REGEX.test(url) && !url.startsWith("chrome-error://")) {
                console.log(`[CDAC] Callback URL detected: ${url}`);
                return candidate;
            }
            if (/\/esign\/finalResponse|e-sign-status|esign-status/i.test(url)) {
                console.log(`[CDAC] Final callback endpoint detected: ${url}`);
                return candidate;
            }
        }
        await cdacPage.waitForTimeout(500).catch(() => { });
    }
    const openPages = context.pages()
        .filter(candidate => !candidate.isClosed())
        .map(candidate => candidate.url());
    throw new Error("[CDAC] Neither a Send anyway warning nor a final callback was completed within the timeout.\\n" +
        `Open pages:\\n${openPages.join("\\n")}`);
}
export async function waitForManualOtpEntry(page: Page, timeout = 180000): Promise<void> {
    const selectors = [
        'input[placeholder*="OTP" i]',
        'input[name*="otp" i]',
        'input[id*="otp" i]',
        'input[aria-label*="OTP" i]'
    ];
    const deadline = Date.now() + timeout;
    console.log("[CDAC] Waiting for manual OTP entry without opening Playwright Inspector.");
    while (Date.now() < deadline) {
        if (page.isClosed()) {
            throw new Error("[CDAC] Page closed before OTP entry completed.");
        }
        for (const selector of selectors) {
            const inputs = page.locator(selector);
            const count = await inputs.count().catch(() => 0);
            for (let i = 0; i < count; i++) {
                const input = inputs.nth(i);
                if (!(await input.isVisible().catch(() => false)) ||
                    !(await input.isEnabled().catch(() => false))) {
                    continue;
                }
                const value = (await input.inputValue().catch(() => "")).replace(/\D/g, "");
                if (/^\d{4,8}$/.test(value)) {
                    console.log("[CDAC] Manual OTP entry detected.");
                    return;
                }
            }
        }
        await page.waitForTimeout(500);
    }
    throw new Error(`[CDAC] OTP was not entered within ${timeout}ms.`);
}
export async function handleCdacEsign(cdacPage: Page): Promise<void> {
    await cdacPage.waitForLoadState("domcontentloaded").catch(() => { });
    await cdacPage.waitForTimeout(1000);
    console.log(`[CDAC] URL: ${cdacPage.url()}`);
    const aadhaar = TEST_DATA?.esign?.aadhaar;
    if (!aadhaar) {
        throw new Error("[CDAC] TEST_DATA.esign.aadhaar is missing.");
    }
    const aadhaarInput = cdacPage.locator(ModuleSelectors.S0052);
    await aadhaarInput.waitFor({ state: "visible", timeout: 30000 });
    await expect(aadhaarInput).toBeEnabled({ timeout: 10000 });
    await aadhaarInput.fill(String(aadhaar).trim());
    const enteredAadhaar = await aadhaarInput.inputValue();
    if (enteredAadhaar !== String(aadhaar).trim()) {
        throw new Error("[CDAC] Aadhaar value was not entered correctly.");
    }
    console.log("[CDAC] Aadhaar field verified.");
    const getOtpButton = cdacPage.locator(ModuleSelectors.S0053);
    await getOtpButton.waitFor({ state: "visible", timeout: 30000 });
    await expect(getOtpButton).toBeEnabled({ timeout: 10000 });
    await getOtpButton.click();
    console.log("[CDAC] Get OTP clicked.");
    const otpInput = cdacPage.locator([
        'input[placeholder*="OTP" i]',
        'input[name*="otp" i]',
        'input[id*="otp" i]',
        'input[aria-label*="OTP" i]'
    ].join(", ")).first();
    await otpInput.waitFor({ state: "visible", timeout: 30000 });
    await waitForManualOtpEntry(cdacPage, 180000);
    const submitButton = await findCdacSubmitButton(cdacPage);
    await expect(submitButton).toBeEnabled({ timeout: 10000 });
    await submitButton.click();
    console.log("[CDAC] OTP Submit clicked.");
    const callbackPage = await handleSendAnywayAfterCdac(cdacPage, 60000);
    const context = cdacPage.context();
    const callbackDeadline = Date.now() + 120000;
    while (Date.now() < callbackDeadline) {
        if (cdacPage.isClosed()) {
            console.log("[CDAC] CDAC popup closed after submission.");
            console.log("[CDAC] E-sign callback flow completed.");
            return;
        }
        const pages = context.pages().filter(candidate => !candidate.isClosed());
        for (const candidate of pages) {
            const url = candidate.url();
            if (/\/esign\/finalResponse|e-sign-status|esign-status/i.test(url) ||
                (candidate === cdacPage &&
                    !CDAC_ESIGN_URL_REGEX.test(url) &&
                    !url.startsWith("chrome-error://"))) {
                console.log(`[CDAC] Final callback confirmed: ${url}`);
                return;
            }
        }
        if (callbackPage === cdacPage &&
            !CDAC_ESIGN_URL_REGEX.test(cdacPage.url()) &&
            !cdacPage.url().startsWith("chrome-error://")) {
            console.log(`[CDAC] Final redirect confirmed: ${cdacPage.url()}`);
            return;
        }
        await cdacPage.waitForTimeout(1000).catch(() => { });
    }
    const openPages = context.pages()
        .filter(candidate => !candidate.isClosed())
        .map(candidate => candidate.url());
    throw new Error("[CDAC] Timed out waiting for the final e-sign callback.\\n" +
        `Open pages:\\n${openPages.join("\\n")}`);
}
export async function waitForCdacOtpManually(cdacPage: Page): Promise<void> {
    await waitForManualOtpEntry(cdacPage, 180000);
}
export async function clickEsign(page: Page): Promise<void> {
    await scrollEsignPage(page);
    const button = await findEsignButton(page);
    const context = page.context();
    const initialPages = new Set(context.pages());
    await safeClick(button, "E-Sign & Submit");
    let cdacPage: Page | null = null;
    const deadline = Date.now() + 45000;
    while (Date.now() < deadline && !cdacPage) {
        for (const candidate of context.pages()) {
            if (candidate.isClosed())
                continue;
            if (CDAC_ESIGN_URL_REGEX.test(candidate.url())) {
                cdacPage = candidate;
                break;
            }
            if (!initialPages.has(candidate) && candidate.url() === "about:blank") {
                await candidate.waitForURL(CDAC_ESIGN_URL_REGEX, { timeout: 1500 }).catch(() => { });
                if (CDAC_ESIGN_URL_REGEX.test(candidate.url())) {
                    cdacPage = candidate;
                    break;
                }
            }
        }
        if (!cdacPage) {
            await page.waitForTimeout(300);
        }
    }
    if (!cdacPage) {
        const openPages = context.pages()
            .filter(candidate => !candidate.isClosed())
            .map(candidate => candidate.url());
        throw new Error("[E-SIGN] CDAC page was not detected after clicking E-Sign & Submit.\\n" +
            `Current URL: ${page.url()}\\nOpen pages:\\n${openPages.join("\\n")}`);
    }
    console.log(`[E-SIGN] CDAC page detected: ${cdacPage.url()}`);
    await handleCdacEsign(cdacPage);
    if (!page.isClosed() && CDAC_ESIGN_URL_REGEX.test(page.url())) {
        throw new Error("[E-SIGN] The main page is still on CDAC after the signing handler returned.");
    }
    console.log(`[E-SIGN] Application page after callback: ${page.url()}`);
    await printPageData(page, "AFTER E-SIGN CALLBACK");
}
export async function findSubmitButton(page: Page): Promise<Locator> {
    const exactCandidates = [
        page.getByRole("button", {
            name: "Submit",
            exact: true,
        }),
        page.locator(ModuleSelectors.S0054).filter({
            hasText: /^Submit$/i,
        }),
        page.locator(ModuleSelectors.S0007).filter({
            hasText: /^Submit$/i,
        }).locator(ModuleSelectors.S0055),
    ];
    for (const candidate of exactCandidates) {
        const count = await candidate
            .count()
            .catch(() => 0);
        for (let i = 0; i < count; i++) {
            const item = candidate.nth(i);
            if (await item
                .isVisible()
                .catch(() => false) &&
                await item
                    .isEnabled()
                    .catch(() => false)) {
                const text = (await item
                    .innerText()
                    .catch(() => "")).trim();
                if (/^Submit$/i.test(text)) {
                    return item;
                }
            }
        }
    }
    throw new Error("Exact Submit button was not found.");
}
export async function findConfirmAndSubmitButton(page: Page): Promise<Locator> {
    const candidates = [
        page.getByRole("button", {
            name: "Confirm and Submit",
            exact: true,
        }),
        page.locator(ModuleSelectors.S0054).filter({
            hasText: /^Confirm and Submit$/i,
        }),
        page.locator(ModuleSelectors.S0007).filter({
            hasText: /^Confirm and Submit$/i,
        }).locator(ModuleSelectors.S0055),
        page.getByText(ModuleSelectors.S0056, {
            exact: true,
        }),
    ];
    for (const candidate of candidates) {
        const count = await candidate
            .count()
            .catch(() => 0);
        for (let i = 0; i < count; i++) {
            const item = candidate.nth(i);
            if (await item
                .isVisible()
                .catch(() => false) &&
                await item
                    .isEnabled()
                    .catch(() => false)) {
                return item;
            }
        }
    }
    throw new Error("Confirm and Submit button was not found.");
}
export async function waitForSuccessMessage(page: Page, expectedText: string, timeout = 15000): Promise<void> {
    console.log(`[SUCCESS WAIT] ${expectedText}`);
    const successLocator = page.getByText(expectedText, {
        exact: false,
    });
    try {
        await expect(successLocator.first()).toBeVisible({
            timeout,
        });
        console.log(`[SUCCESS MESSAGE FOUND] ${expectedText}`);
    }
    catch {
        const bodyText = await page
            .locator(ModuleSelectors.S0002)
            .innerText()
            .catch(() => "");
        console.log("[SUCCESS MESSAGE NOT FOUND]");
        console.log(bodyText.substring(0, 12000));
        throw new Error(`Expected success message was not found: ${expectedText}`);
    }
}
export async function clickSubmit(page: Page) {
    console.log("");
    console.log("==================================================");
    console.log("STEP 12 - CLICK SUBMIT");
    console.log("==================================================");
    const submitButton = await findSubmitButton(page);
    await safeClick(submitButton, "Exact Submit Button");
    console.log("[SUBMIT] Submit clicked.");
    await page.waitForTimeout(1500);
    await waitForSuccessMessage(page, "Registration application saved successfully.", 15000);
    console.log("[SUBMIT] First success message confirmed.");
    const confirmSubmitButton = await findConfirmAndSubmitButton(page);
    await safeClick(confirmSubmitButton, "Confirm and Submit Button");
    console.log("[SUBMIT] Confirm and Submit clicked.");
    await page.waitForTimeout(2000);
    await waitForSuccessMessage(page, "Your application has been sent to Printer for his acceptance", 20000);
    console.log("");
    console.log("==================================================");
    console.log("✓ FINAL SUBMISSION SUCCESS");
    console.log("✓ Your application has been sent to Printer for his acceptance");
    console.log("==================================================");
}
export async function enterAadhaarAndGetOtp(page: Page): Promise<void> {
    console.log("");
    console.log("==================================================");
    console.log("STEP 11A - CDAC AADHAAR + GET OTP");
    console.log("==================================================");
    const aadhaar = TEST_DATA?.esign?.aadhaar;
    if (!aadhaar) {
        throw new Error("[CDAC] Aadhaar number is missing in TEST_DATA.esign.aadhar");
    }
    console.log("[CDAC] Aadhaar loaded from TEST_DATA.esign.aadhar");
    const aadhaarInput = page.locator(ModuleSelectors.S0052);
    await expect(aadhaarInput).toBeVisible({
        timeout: 30000,
    });
    await expect(aadhaarInput).toBeEnabled({
        timeout: 30000,
    });
    console.log("[CDAC] #VidId Aadhaar field found.");
    await aadhaarInput.fill(String(aadhaar).trim());
    console.log("[CDAC] Aadhaar number entered automatically.");
    const enteredAadhaar = await aadhaarInput.inputValue();
    console.log(`[CDAC] Aadhaar field length: ${enteredAadhaar.length}`);
    if (enteredAadhaar !==
        String(aadhaar).trim()) {
        throw new Error("[CDAC] Aadhaar value was not entered correctly.");
    }
    const getOtpButton = page.locator(ModuleSelectors.S0053);
    await expect(getOtpButton).toBeVisible({
        timeout: 30000,
    });
    await expect(getOtpButton).toBeEnabled({
        timeout: 30000,
    });
    console.log("[CDAC] #getOtpId button found.");
    await getOtpButton.click();
    console.log("[CDAC] Get OTP clicked successfully.");
    await page.waitForTimeout(2000);
    console.log(`[CDAC] URL after Get OTP: ${page.url()}`);
    const bodyText = await page
        .locator(ModuleSelectors.S0002)
        .innerText()
        .catch(() => "");
    console.log("");
    console.log("==================================================");
    console.log("[CDAC] PAGE AFTER GET OTP");
    console.log("==================================================");
    console.log(bodyText
        .replace(/\n{3,}/g, "\n\n")
        .trim()
        .substring(0, 12000));
    console.log("");
    console.log("==================================================");
    console.log("[CDAC] OTP REQUIRED");
    console.log("[CDAC] Please enter OTP MANUALLY.");
    console.log("[CDAC] Complete OTP verification manually.");
    console.log("[CDAC] DO NOT CLOSE CDAC PAGE.");
    console.log("==================================================");
    await page.waitForTimeout(3000);
    console.log("");
    console.log("==================================================");
    console.log("[CDAC] AFTER MANUAL OTP");
    console.log("==================================================");
    console.log(`[CDAC] CURRENT URL: ${page.url()}`);
    const buttons = page.locator(ModuleSelectors.S0057);
    const buttonCount = await buttons
        .count()
        .catch(() => 0);
    console.log(`[CDAC] Interactive elements found: ${buttonCount}`);
    for (let i = 0; i < buttonCount; i++) {
        const element = buttons.nth(i);
        try {
            if (!await element
                .isVisible()
                .catch(() => false)) {
                continue;
            }
            const tag = await element
                .evaluate(el => el.tagName)
                .catch(() => "");
            const text = (await element
                .innerText()
                .catch(() => ""))
                .replace(/\s+/g, " ")
                .trim();
            const id = await element
                .getAttribute("id")
                .catch(() => null);
            const name = await element
                .getAttribute("name")
                .catch(() => null);
            const type = await element
                .getAttribute("type")
                .catch(() => null);
            const href = await element
                .getAttribute("href")
                .catch(() => null);
            console.log(`[CDAC ELEMENT ${i + 1}] ` +
                `tag=${tag} ` +
                `text="${text}" ` +
                `id="${id}" ` +
                `name="${name}" ` +
                `type="${type}" ` +
                `href="${href}"`);
        }
        catch {
        }
    }
    console.log("==================================================");
}
export async function completeKeeperApprovalFlow(page: Page): Promise<void> {
    console.log("[KEEPER] Starting approval flow.");
    await loginPrinterKeeper(page);
    await openKeeperList(page);
    await openFirstKeeperView(page);
    await waitForEsignPage(page);
    await printPageData(page, "E-SIGN PAGE");
    await printFormFields(page);
    await scrollEsignPage(page);
    await selectAcceptedAction(page);
    await enterApprovalComment(page);
    await printApprovalState(page);
    await clickEsign(page);
    if (CDAC_ESIGN_URL_REGEX.test(page.url())) {
        throw new Error("[KEEPER] CDAC page is still active after the e-sign handler returned.");
    }
    console.log(`[KEEPER] E-sign flow returned to application: ${page.url()}`);
    console.log("[KEEPER] Approval flow completed.");
}
export async function processPublisherRequestsEsignPending(page: Page): Promise<void> {
    const context = page.context();
    const statusPattern = /e[\s-]?sign\s+pending/i;
    const cdacPattern = /esignservice\.cdac\.in\/esign2\.1/i;
    const rowSelectors = [
        "table tbody tr",
        "mat-table mat-row",
        ".p-datatable-tbody > tr",
        "[role='row']"
    ];
    const nextSelectors = [
        "button.mat-mdc-paginator-navigation-next",
        "button.mat-paginator-navigation-next",
        "button[aria-label*='Next page' i]",
        "button[aria-label*='Next' i]",
        ".p-paginator-next",
        "button[title*='Next' i]"
    ];
    const findVisibleRows = async (): Promise<Locator | null> => {
        for (const selector of rowSelectors) {
            const rows = page.locator(selector);
            const count = await rows.count().catch(() => 0);
            for (let i = 0; i < count; i++) {
                if (await rows.nth(i).isVisible().catch(() => false)) {
                    return rows;
                }
            }
        }
        return null;
    };
    const getPageSignature = async (): Promise<string> => {
        const rows = await findVisibleRows();
        if (!rows)
            return "";
        const count = await rows.count();
        const values: string[] = [];
        for (let i = 0; i < count; i++) {
            const row = rows.nth(i);
            if (!(await row.isVisible().catch(() => false)))
                continue;
            values.push((await row.innerText().catch(() => ""))
                .replace(/\s+/g, " ")
                .trim());
        }
        return values.join(" || ");
    };
    console.log("[PUBLISHER REQUESTS] Opening dashboard menu.");
    const menuCandidates = [
        page.locator(ModuleSelectors.S0058)
            .filter({ hasText: /^\s*Publisher Requests\s*$/i }),
        page.getByText(ModuleSelectors.S0059, { exact: true })
    ];
    let menuItem: Locator | null = null;
    for (const candidate of menuCandidates) {
        const count = await candidate.count().catch(() => 0);
        for (let i = 0; i < count; i++) {
            const item = candidate.nth(i);
            if (await item.isVisible().catch(() => false) &&
                await item.isEnabled().catch(() => true)) {
                menuItem = item;
                break;
            }
        }
        if (menuItem)
            break;
    }
    if (!menuItem) {
        throw new Error("[PUBLISHER REQUESTS] Menu item was not found.");
    }
    await safeClick(menuItem, "Publisher Requests menu");
    await page.waitForTimeout(1000);
    let matchedRow: Locator | null = null;
    let matchedPageNumber = 0;
    const visitedSignatures = new Set<string>();
    for (let pageNumber = 1; pageNumber <= 100; pageNumber++) {
        let rows = await findVisibleRows();
        if (!rows) {
            await page.waitForTimeout(1000);
            rows = await findVisibleRows();
        }
        if (!rows) {
            throw new Error(`[PUBLISHER REQUESTS] Table rows were not found on page ${pageNumber}.`);
        }
        const signature = await getPageSignature();
        if (!signature) {
            throw new Error(`[PUBLISHER REQUESTS] Page ${pageNumber} contains no readable rows.`);
        }
        if (visitedSignatures.has(signature)) {
            throw new Error(`[PUBLISHER REQUESTS] Pagination repeated page ${pageNumber}; stopping to prevent an infinite loop.`);
        }
        visitedSignatures.add(signature);
        const count = await rows.count();
        console.log(`[PUBLISHER REQUESTS] Page ${pageNumber}: ${count} row elements.`);
        for (let i = 0; i < count; i++) {
            const row = rows.nth(i);
            if (!(await row.isVisible().catch(() => false)))
                continue;
            const rowText = (await row.innerText().catch(() => ""))
                .replace(/\s+/g, " ")
                .trim();
            console.log(`[PUBLISHER REQUESTS] Row ${i + 1}: ${rowText}`);
            if (!statusPattern.test(rowText))
                continue;
            const viewIcon = row.locator(ModuleSelectors.S0001).first();
            if (await viewIcon.count().catch(() => 0) > 0 &&
                await viewIcon.isVisible().catch(() => false)) {
                matchedRow = row;
                matchedPageNumber = pageNumber;
                break;
            }
        }
        if (matchedRow)
            break;
        let nextButton: Locator | null = null;
        for (const selector of nextSelectors) {
            const candidates = page.locator(selector);
            const count = await candidates.count().catch(() => 0);
            for (let i = 0; i < count; i++) {
                const button = candidates.nth(i);
                if (await button.isVisible().catch(() => false) &&
                    await button.isEnabled().catch(() => false)) {
                    nextButton = button;
                    break;
                }
            }
            if (nextButton)
                break;
        }
        if (!nextButton) {
            const candidates = [
                page.getByRole("button", { name: /^Next$/i }),
                page.getByRole("button", { name: /^Next Page$/i })
            ];
            for (const candidate of candidates) {
                if (await candidate.count().catch(() => 0) > 0 &&
                    await candidate.isVisible().catch(() => false) &&
                    await candidate.isEnabled().catch(() => false)) {
                    nextButton = candidate;
                    break;
                }
            }
        }
        if (!nextButton) {
            console.log("[PUBLISHER REQUESTS] Last available page reached.");
            break;
        }
        await safeClick(nextButton, `Next page after ${pageNumber}`);
        let changed = false;
        const changeDeadline = Date.now() + 15000;
        while (Date.now() < changeDeadline) {
            await page.waitForTimeout(300);
            const newSignature = await getPageSignature();
            if (newSignature && newSignature !== signature) {
                changed = true;
                break;
            }
        }
        if (!changed) {
            throw new Error(`[PUBLISHER REQUESTS] Next was clicked on page ${pageNumber}, but the table did not change.`);
        }
    }
    if (!matchedRow) {
        throw new Error("[PUBLISHER REQUESTS] No Esign Pending registration with a View Registration icon was found.");
    }
    console.log(`[PUBLISHER REQUESTS] Matching registration found on page ${matchedPageNumber}.`);
    const viewIcon = matchedRow.locator(ModuleSelectors.S0001).first();
    await safeClick(viewIcon, "View Registration");
    await page.waitForTimeout(1000);
    const esignSubmitButton = page.getByRole("button", {
        name: /^\s*E-Sign\s*&\s*Submit\s*$/i
    });
    await esignSubmitButton.waitFor({
        state: "visible",
        timeout: 30000
    });
    await expect(esignSubmitButton).toBeEnabled({
        timeout: 15000
    });
    console.log("[PUBLISHER REQUESTS] E-Sign & Submit button found.");
    await safeClick(esignSubmitButton, "E-Sign & Submit");
    console.log("[PUBLISHER REQUESTS] E-Sign & Submit clicked.");
    const dialogSelector = [
        ".mat-mdc-dialog-container:visible",
        ".mat-dialog-container:visible",
        ".p-dialog:visible",
        "[role='dialog']:visible"
    ].join(", ");
    const confirmNames = [
        /^Confirm$/i,
        /^Yes$/i,
        /^Proceed$/i,
        /^Continue$/i,
        /^Submit$/i,
        /^Confirm and Submit$/i,
        /^E-Sign\s*&\s*Submit$/i
    ];
    const confirmationDeadline = Date.now() + 10000;
    while (Date.now() < confirmationDeadline) {
        let actionTaken = false;
        for (const candidatePage of context.pages()) {
            if (candidatePage.isClosed())
                continue;
            const dialogs = candidatePage.locator(dialogSelector);
            const dialogCount = await dialogs.count().catch(() => 0);
            for (let i = dialogCount - 1; i >= 0; i--) {
                const dialog = dialogs.nth(i);
                if (!(await dialog.isVisible().catch(() => false)))
                    continue;
                const dialogText = (await dialog.innerText().catch(() => "")).replace(/\s+/g, " ").trim();
                if (!dialogText)
                    continue;
                console.log(`[PUBLISHER REQUESTS] Confirmation dialog detected: ${dialogText}`);
                for (const name of confirmNames) {
                    const button = dialog.getByRole("button", { name }).first();
                    if (await button.count().catch(() => 0) > 0 &&
                        await button.isVisible().catch(() => false) &&
                        await button.isEnabled().catch(() => false)) {
                        await safeClick(button, `Confirmation: ${name}`);
                        await dialog.waitFor({ state: "hidden", timeout: 5000 }).catch(() => { });
                        actionTaken = true;
                        break;
                    }
                }
                if (actionTaken)
                    break;
            }
            if (actionTaken)
                break;
        }
        if (!actionTaken) {
            const cdacAlreadyOpen = context.pages().some(candidate => !candidate.isClosed() &&
                cdacPattern.test(candidate.url()));
            if (cdacAlreadyOpen)
                break;
        }
        await page.waitForTimeout(actionTaken ? 500 : 300);
    }
    let cdacPage: Page | null = null;
    const cdacDeadline = Date.now() + 45000;
    while (Date.now() < cdacDeadline) {
        for (const candidate of context.pages()) {
            if (candidate.isClosed())
                continue;
            if (cdacPattern.test(candidate.url())) {
                cdacPage = candidate;
                break;
            }
        }
        if (cdacPage)
            break;
        await page.waitForTimeout(500);
    }
    if (cdacPage) {
        console.log(`[PUBLISHER REQUESTS] CDAC page detected: ${cdacPage.url()}`);
        await handleCdacEsign(cdacPage);
        console.log("[PUBLISHER REQUESTS] CDAC handler completed.");
        return;
    }
    const visibleText = await page.locator(ModuleSelectors.S0002)
        .innerText()
        .catch(() => "");
    if (/e-sign(?:ature)?\s+(?:completed|successful|successfully submitted)|application\s+(?:submitted|successfully submitted)/i.test(visibleText)) {
        console.log("[PUBLISHER REQUESTS] Application success message detected.");
        return;
    }
    const openPages = context.pages()
        .filter(candidate => !candidate.isClosed())
        .map(candidate => candidate.url());
    throw new Error("[PUBLISHER REQUESTS] E-Sign & Submit was clicked, but neither the CDAC page nor an explicit success message was detected.\n" +
        `Current URL: ${page.url()}\n` +
        `Open pages:\n${openPages.join("\n")}`);
}



export { TEST_DATA, isLoginUrl, Page, Locator, BrowserContext };
