import { credentialManager } from "../../../../../core/security/credential-manager";
import { expect } from "@playwright/test";
import { SELECTORS as ModuleSelectors } from "../selectors/index";
import type { Page, Locator, BrowserContext } from "@playwright/test";

import { TEST_DATA } from "../../../../../test-data";
export const BASE_URL =
    process.env.BASE_URL ||
    "http://35.244.3.22/rni-uat";

export const LOGIN_URL =
    `${BASE_URL}/#/auth/login`;

export const KEEPER_LIST_URL =
    `${BASE_URL}/#/auth/keeper/keeper-list`;

export const ESIGN_URL =
    `${BASE_URL}/#/auth/keeper/e-sign`;

export const PRINTER_LOGIN_ID =
    process.env.PRINTER_LOGIN_ID ||
    "printpedia589@gmail.com";

export const PRINTER_PASSWORD =
    "";

export const APPROVAL_COMMENT =
    "APPROVED BY AUTOMATION";

export const AADHAAR_NUMBER =
    process.env.AADHAAR_NUMBER ||
    "";

export const CDAC_ESIGN_URL_REGEX =
    /esignservice\.cdac\.in\/esign2\.1/i;

export const CDAC_OTP_URL_REGEX =
    /esignservice\.cdac\.in\/esign2\.1\/otp/i;

export function normalizeUrl(url: string): string {
    return url.replace(/\/+$/, "").trim();
}

export function isLoginUrl(url: string): boolean {
    return (
        url.includes("/#/auth/login") ||
        url.includes("/auth/login")
    );
}

export function isKeeperListUrl(url: string): boolean {
    return (
        url.includes("/#/auth/keeper/keeper-list") ||
        url.includes("/auth/keeper/keeper-list")
    );
}

export function isEsignAppUrl(url: string): boolean {
    return (
        url.includes("/#/auth/keeper/e-sign") ||
        url.includes("/auth/keeper/e-sign")
    );
}

export function installBrowserDialogHandler(page: Page) {
    page.on("dialog", async dialog => {
        console.log("");
        console.log("==================================================");
        console.log("[BROWSER DIALOG DETECTED]");
        console.log(`[DIALOG TYPE] ${dialog.type()}`);
        console.log(`[DIALOG MESSAGE] ${dialog.message()}`);
        console.log("==================================================");

        try {
            const message = dialog.message();

            const isEsignDialog =
                /e[- ]?sign|esign|digital signature|certificate|token|usb|cdac|aadhaar|signing/i.test(
                    message
                );

            if (isEsignDialog) {
                console.log(
                    "[DIALOG] E-Sign related browser dialog detected."
                );

                if (
                    /proceed|continue|confirm|allow|yes|ok/i.test(
                        message
                    )
                ) {
                    console.log(
                        "[DIALOG] E-Sign confirmation detected -> ACCEPT."
                    );

                    await dialog.accept();

                    console.log(
                        "[DIALOG] E-Sign confirmation accepted."
                    );
                } else {
                    console.log(
                        "[DIALOG] Unknown E-Sign dialog -> DISMISS."
                    );

                    await dialog.dismiss();
                }

                return;
            }

            if (dialog.type() === "prompt") {
                await dialog.dismiss();

                console.log(
                    "[DIALOG] Prompt dismissed."
                );
            } else {
                await dialog.accept();

                console.log(
                    "[DIALOG] Dialog accepted."
                );
            }
        } catch (error) {
            console.log(
                `[DIALOG ERROR] ${error instanceof Error
                    ? error.message
                    : error
                }`
            );
        }
    });

    console.log(
        "[SYS] Browser dialog handler installed."
    );
}

export async function closeRealDialogs(
    page: Page,
    label = "dialog"
): Promise<void> {

    console.log(
        `[DIALOG] Checking DOM dialogs: ${label}`
    );

    const selectors = [
        "p-dialog.p-dialog-open",
        ".p-dialog:visible",
        ".mat-mdc-dialog-container:visible",
        ".mat-dialog-container:visible",
        "[role='dialog']:visible",
        ".cdk-overlay-pane:has([role='dialog'])",
    ];

    const dialogs =
        page.locator(
            selectors.join(",")
        );

    const count =
        await dialogs.count().catch(() => 0);

    if (count === 0) {
        console.log(
            `[DIALOG] No DOM dialog found: ${label}`
        );

        return;
    }

    console.log(
        `[DIALOG] Found ${count} DOM dialog(s): ${label}`
    );

    for (let i = count - 1; i >= 0; i--) {

        const dialog =
            dialogs.nth(i);

        if (
            !(await dialog.isVisible().catch(() => false))
        ) {
            continue;
        }

        console.log(
            `[DIALOG] Processing dialog ${i + 1}`
        );

        const closeSelectors = [
            "button.p-dialog-header-close",
            "button[aria-label='Close']",
            "button[aria-label*='close' i]",
            "[title='Close']",
            "[title*='close' i]",
        ];

        let clicked = false;

        for (const selector of closeSelectors) {

            const closeButton =
                dialog.locator(selector).first();

            if (
                await closeButton.count().catch(() => 0) &&
                await closeButton.isVisible().catch(() => false)
            ) {

                console.log(
                    `[DIALOG] Clicking close button: ${selector}`
                );

                await closeButton
                    .click({
                        force: true,
                        timeout: 3000,
                    })
                    .catch(async () => {

                        await closeButton
                            .evaluate(
                                (el: HTMLElement) => el.click()
                            )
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

            const button =
                dialog
                    .getByRole("button", {
                        name: new RegExp(
                            `^${text}$`,
                            "i"
                        ),
                    })
                    .first();

            if (
                await button.count().catch(() => 0) &&
                await button.isVisible().catch(() => false)
            ) {

                console.log(
                    `[DIALOG] Clicking action: ${text}`
                );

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

        const buttons =
            dialog.locator(
                [
                    "button",
                    "[role='button']",
                    ".p-button",
                    ".mat-mdc-button",
                    ".mat-mdc-raised-button",
                ].join(",")
            );

        const buttonCount =
            await buttons.count().catch(() => 0);

        if (buttonCount > 0) {

            console.log(
                "[DIALOG] Available buttons:"
            );

            for (let b = 0; b < buttonCount; b++) {

                const btn =
                    buttons.nth(b);

                const text =
                    (
                        await btn
                            .innerText()
                            .catch(() => "")
                    ).trim();

                if (text) {
                    console.log(
                        `[DIALOG BUTTON ${b + 1}] ${text}`
                    );
                }
            }
        }

        if (!clicked) {

            console.log(
                "[DIALOG] Sending Escape fallback."
            );

            await page.keyboard
                .press("Escape")
                .catch(() => { });
        }

        await page.waitForTimeout(400);
    }
}

export async function printPageData(
    page: Page,
    label: string
) {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        `[PAGE DATA] ${label}`
    );

    console.log(
        "=================================================="
    );

    console.log(
        `[URL] ${page.url()}`
    );

    const title =
        await page
            .title()
            .catch(() => "");

    console.log(
        `[TITLE] ${title}`
    );

    const bodyText =
        await page
            .locator(ModuleSelectors.S0001)
            .innerText()
            .catch(() => "");

    console.log(
        bodyText
            .replace(/\n{3,}/g, "\n\n")
            .trim()
            .substring(0, 15000)
    );

    console.log(
        "=================================================="
    );
}

export async function safeClick(
    locator: Locator,
    name: string,
    timeout = 15000
) {

    console.log(
        `[CLICK] ${name}`
    );

    await locator.waitFor({
        state: "visible",
        timeout,
    });

    await locator
        .scrollIntoViewIfNeeded()
        .catch(() => { });

    for (
        let attempt = 1;
        attempt <= 3;
        attempt++
    ) {

        try {

            console.log(
                `[CLICK] ${name} - Attempt ${attempt}`
            );

            await locator.click({
                force: true,
                timeout: 5000,
            });

            console.log(
                `[CLICK SUCCESS] ${name}`
            );

            return;

        } catch (error) {

            console.log(
                `[CLICK RETRY] ${name} - Attempt ${attempt}`
            );

            if (attempt === 3) {

                console.log(
                    `[CLICK] DOM click fallback: ${name}`
                );

                await locator.evaluate(
                    (el: HTMLElement) => el.click()
                );

                return;
            }

            await locator
                .page()
                .waitForTimeout(500);
        }
    }
}

export async function waitForPostLoginRouting(
    page: Page,
    timeout = 30000
): Promise<string> {

    console.log(
        "[ROUTING] Waiting for successful login..."
    );

    const start =
        Date.now();

    let lastUrl = "";

    while (
        Date.now() - start < timeout
    ) {

        const currentUrl =
            normalizeUrl(page.url());

        if (currentUrl !== lastUrl) {

            console.log(
                `[ROUTING] Current URL: ${currentUrl}`
            );

            lastUrl = currentUrl;
        }

        if (isLoginUrl(currentUrl)) {

            await page.waitForTimeout(500);

            continue;
        }

        if (
            currentUrl.includes("/#/auth/")
        ) {

            console.log(
                `[ROUTING] Login completed: ${currentUrl}`
            );

            return currentUrl;
        }

        await page.waitForTimeout(500);
    }

    throw new Error(
        `Login routing timeout. Current URL: ${page.url()}`
    );
}

export async function loginPrinterKeeper(
    page: Page
) {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "STEP 1 - PRINTER KEEPER LOGIN"
    );

    console.log(
        "=================================================="
    );

    

    await page.goto(
        LOGIN_URL,
        {
            waitUntil: "domcontentloaded",
            timeout: 60000,
        }
    );

    await page.waitForTimeout(1000);

    await closeRealDialogs(
        page,
        "before-login"
    );

    const username =
        page.locator(
            [
                'input[formcontrolname="username"]',
                'input[formcontrolname="email"]',
                'input[type="email"]',
                'input[name="username"]',
                'input[name="email"]',
            ].join(",")
        ).first();

    const password =
        page.locator(
            [
                'input[formcontrolname="password"]',
                'input[type="password"]',
                'input[name="password"]',
            ].join(",")
        ).first();

    const loginButton =
        page.locator(
            [
                'button[type="submit"]',
                'button:has-text("Login")',
                'button:has-text("Sign In")',
            ].join(",")
        ).first();

    await username.waitFor({
        state: "visible",
        timeout: 20000,
    });

    const storedCredentials = await credentialManager.get(PRINTER_LOGIN_ID, "printerKeeper");

    await username.fill(
        PRINTER_LOGIN_ID
    );

    console.log(
        "[LOGIN] Username entered."
    );

    await password.fill(
        storedCredentials.password
    );

    console.log(
        "[LOGIN] Password entered."
    );

    const captcha =
        page.locator(
            [
                'input[formcontrolname="captcha"]',
                'input[placeholder*="Captcha" i]',
                'input[name*="captcha" i]',
            ].join(",")
        ).first();

    if (
        await captcha.count().catch(() => 0) &&
        await captcha.isVisible().catch(() => false)
    ) {

        console.log("");
        console.log(
            "=================================================="
        );

        console.log(
            "[CAPTCHA] CAPTCHA detected."
        );

        console.log(
            "[CAPTCHA] Solve CAPTCHA manually."
        );

        console.log(
            "=================================================="
        );

        // await page.pause();

    }

    await safeClick(
        loginButton,
        "Login Button"
    );

    await waitForPostLoginRouting(
        page
    );

    await page.waitForTimeout(1000);

    await closeRealDialogs(
        page,
        "after-login"
    );

    console.log(
        "[LOGIN SUCCESS]"
    );
}

export async function openKeeperList(
    page: Page
) {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "STEP 2 - OPEN KEEPER LIST"
    );

    console.log(
        "=================================================="
    );

    await page.goto(
        KEEPER_LIST_URL,
        {
            waitUntil: "domcontentloaded",
            timeout: 60000,
        }
    );

    await page.waitForTimeout(1500);

    await closeRealDialogs(
        page,
        "keeper-list"
    );

    await page
        .waitForLoadState("networkidle")
        .catch(() => { });

    console.log(
        `[KEEPER LIST URL] ${page.url()}`
    );

    await printPageData(
        page,
        "KEEPER LIST"
    );
}

export async function getVisibleTableRows(
    page: Page
): Promise<Locator> {

    const candidates = [
        page.locator(ModuleSelectors.S0002),
        page.locator(ModuleSelectors.S0003),
        page.locator(ModuleSelectors.S0004),
        page.locator(ModuleSelectors.S0005),
    ];

    for (const rows of candidates) {

        const count =
            await rows.count().catch(() => 0);

        if (count === 0) {
            continue;
        }

        let visibleCount = 0;

        for (
            let i = 0;
            i < count;
            i++
        ) {

            if (
                await rows
                    .nth(i)
                    .isVisible()
                    .catch(() => false)
            ) {
                visibleCount++;
            }
        }

        if (visibleCount > 0) {

            console.log(
                `[TABLE] Found ${visibleCount} visible row(s).`
            );

            return rows;
        }
    }

    throw new Error(
        "No visible keeper-list table rows found."
    );
}

export async function openFirstKeeperView(
    page: Page
) {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "STEP 3 - OPEN FIRST KEEPER RECORD"
    );

    console.log(
        "=================================================="
    );

    const rows =
        await getVisibleTableRows(page);

    const rowCount =
        await rows.count();

    console.log(
        `[TABLE] Total rows: ${rowCount}`
    );

    const firstRow =
        rows.first();

    const firstRowText =
        (
            await firstRow
                .innerText()
                .catch(() => "")
        ).trim();

    console.log(
        "[FIRST ROW DATA]"
    );

    console.log(
        firstRowText
    );

    const viewCandidates = [

        firstRow.locator(
            ModuleSelectors.S0006
        ),

        firstRow.locator(
            ModuleSelectors.S0007
        ),

        firstRow.locator(
            ModuleSelectors.S0008
        ),

        firstRow.locator(
            ModuleSelectors.S0009
        ),

        firstRow.locator(
            ModuleSelectors.S0010
        ),

        firstRow.locator(
            ModuleSelectors.S0011
        ),

        firstRow.locator(
            ModuleSelectors.S0012
        ),

        firstRow.locator(
            ModuleSelectors.S0013
        ),
    ];

    let viewButton:
        Locator | null = null;

    for (
        const candidate of viewCandidates
    ) {

        const count =
            await candidate
                .count()
                .catch(() => 0);

        for (
            let i = 0;
            i < count;
            i++
        ) {

            const item =
                candidate.nth(i);

            if (
                await item
                    .isVisible()
                    .catch(() => false)
            ) {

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

        console.log(
            "[ERROR] First row view button not found."
        );

        console.log(
            await firstRow
                .evaluate(
                    el => el.outerHTML
                )
                .catch(() => "")
        );

        throw new Error(
            "Could not find View button in first keeper-list row."
        );
    }

    await safeClick(
        viewButton,
        "FIRST KEEPER RECORD VIEW"
    );

    await page.waitForTimeout(1500);

    await page
        .waitForLoadState("networkidle")
        .catch(() => { });

    await closeRealDialogs(
        page,
        "after-first-view"
    );

    console.log(
        `[AFTER VIEW URL] ${page.url()}`
    );

    await printPageData(
        page,
        "FIRST KEEPER RECORD"
    );
}

export async function waitForEsignPage(
    page: Page
) {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "STEP 4 - VERIFY E-SIGN PAGE"
    );

    console.log(
        "=================================================="
    );

    const start =
        Date.now();

    while (
        Date.now() - start < 30000
    ) {

        const currentUrl =
            normalizeUrl(page.url());

        console.log(
            `[ESIGN ROUTING] ${currentUrl}`
        );

        if (
            isEsignAppUrl(currentUrl)
        ) {

            console.log(
                "[SUCCESS] E-Sign page reached."
            );

            return;
        }

        if (
            isKeeperListUrl(currentUrl)
        ) {

            await page.waitForTimeout(500);

            continue;
        }

        await page.waitForTimeout(500);
    }

    console.log(
        "[WARNING] E-Sign route not reached automatically."
    );

    console.log(
        `[FALLBACK] Opening ${ESIGN_URL}`
    );

    await page.goto(
        ESIGN_URL,
        {
            waitUntil: "domcontentloaded",
            timeout: 60000,
        }
    );

    await page.waitForTimeout(1500);

    await closeRealDialogs(
        page,
        "esign-fallback"
    );

    if (
        !isEsignAppUrl(
            normalizeUrl(page.url())
        )
    ) {

        throw new Error(
            `Unable to reach e-sign page. Current URL: ${page.url()}`
        );
    }
}

export async function scrollEsignPage(
    page: Page
) {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "STEP 5 - SCROLL E-SIGN PAGE"
    );

    console.log(
        "=================================================="
    );

    const bodyHeight =
        await page
            .locator(ModuleSelectors.S0001)
            .evaluate(
                body => body.scrollHeight
            )
            .catch(() => 0);

    console.log(
        `[PAGE HEIGHT] ${bodyHeight}px`
    );

    for (
        let i = 0;
        i < 8;
        i++
    ) {

        await page.mouse.wheel(
            0,
            700
        );

        await page.waitForTimeout(
            250
        );

        console.log(
            `[SCROLL] Position ${i + 1}`
        );
    }

    await page.evaluate(() => {

        window.scrollTo({
            top:
                document.body.scrollHeight,
            behavior: "instant",
        });

    });

    await page.waitForTimeout(
        500
    );

    console.log(
        "[SCROLL] Bottom reached."
    );
}

export async function printFormFields(
    page: Page
) {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "E-SIGN FORM DATA"
    );

    console.log(
        "=================================================="
    );

    const inputs =
        page.locator(
            ModuleSelectors.S0014
        );

    const count =
        await inputs.count();

    console.log(
        `[FORM] Visible fields: ${count}`
    );

    for (
        let i = 0;
        i < count;
        i++
    ) {

        const field =
            inputs.nth(i);

        const tag =
            await field
                .evaluate(
                    el => el.tagName
                )
                .catch(() => "");

        const name =
            await field.getAttribute(
                "name"
            );

        const formControl =
            await field.getAttribute(
                "formcontrolname"
            );

        const placeholder =
            await field.getAttribute(
                "placeholder"
            );

        let value = "";

        if (
            tag === "SELECT"
        ) {

            value =
                await field
                    .locator(ModuleSelectors.S0015)
                    .innerText()
                    .catch(() => "");

        } else {

            value =
                await field
                    .inputValue()
                    .catch(() => "");
        }

        console.log(
            `[FIELD ${i + 1}] tag=${tag} name=${name} formcontrol=${formControl} placeholder=${placeholder} value=${value}`
        );
    }

    console.log(
        "=================================================="
    );
}

export async function findActionDropdown(
    page: Page
): Promise<Locator> {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "STEP 6 - FIND ACTION DROPDOWN"
    );

    console.log(
        "=================================================="
    );

    const selects =
        page.locator(
            ModuleSelectors.S0016
        );

    const selectCount =
        await selects.count();

    console.log(
        `[ACTION] Visible native selects: ${selectCount}`
    );

    for (
        let i = 0;
        i < selectCount;
        i++
    ) {

        const select =
            selects.nth(i);

        const parentText =
            await select
                .locator(ModuleSelectors.S0017)
                .innerText()
                .catch(() => "");

        const options =
            await select
                .locator(ModuleSelectors.S0018)
                .allTextContents()
                .catch(() => []);

        console.log(
            `[SELECT ${i + 1}] ${parentText.trim()}`
        );

        console.log(
            `[SELECT ${i + 1} OPTIONS] ${options.join(" | ")}`
        );

        if (
            /action|status|decision/i.test(
                parentText
            ) &&
            options.some(
                x => /accepted/i.test(x)
            )
        ) {

            console.log(
                `[ACTION] Native dropdown found: ${i + 1}`
            );

            return select;
        }
    }

    const materialSelects =
        page.locator(
            ModuleSelectors.S0019
        );

    const materialCount =
        await materialSelects.count();

    console.log(
        `[ACTION] Material selects: ${materialCount}`
    );

    for (
        let i = 0;
        i < materialCount;
        i++
    ) {

        const select =
            materialSelects.nth(i);

        const parentText =
            await select
                .locator(ModuleSelectors.S0017)
                .innerText()
                .catch(() => "");

        console.log(
            `[MATERIAL SELECT ${i + 1}] ${parentText.trim()}`
        );

        if (
            /action|status|decision/i.test(
                parentText
            )
        ) {

            return select;
        }
    }

    const combos =
        page.locator(
            [
                "[role='combobox']:visible",
                ".p-dropdown:visible",
                ".ng-select:visible",
                "[class*='dropdown']:visible",
            ].join(",")
        );

    const comboCount =
        await combos.count();

    console.log(
        `[ACTION] Generic dropdown candidates: ${comboCount}`
    );

    for (
        let i = 0;
        i < comboCount;
        i++
    ) {

        const combo =
            combos.nth(i);

        const text =
            await combo
                .locator(ModuleSelectors.S0017)
                .innerText()
                .catch(() => "");

        console.log(
            `[DROPDOWN ${i + 1}] ${text.trim()}`
        );

        if (
            /action|status|decision/i.test(
                text
            )
        ) {

            return combo;
        }
    }

    throw new Error(
        "Action dropdown was not found on e-sign page."
    );
}

export async function selectAcceptedAction(
    page: Page
) {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "STEP 7 - SELECT ACTION = ACCEPTED"
    );

    console.log(
        "=================================================="
    );

    const dropdown =
        await findActionDropdown(page);

    const tag =
        await dropdown
            .evaluate(
                el => el.tagName
            )
            .catch(() => "");

    console.log(
        `[ACTION DROPDOWN TAG] ${tag}`
    );

    if (
        tag === "SELECT"
    ) {

        const options =
            await dropdown
                .locator(ModuleSelectors.S0018)
                .allTextContents();

        const accepted =
            options.find(
                x => /accepted/i.test(x)
            );

        if (!accepted) {

            throw new Error(
                "Accepted option was not found."
            );
        }

        await dropdown.selectOption({
            label: accepted.trim(),
        });

        await page.waitForTimeout(
            500
        );

        console.log(
            "[SUCCESS] Action = Accepted"
        );

        return;
    }

    await safeClick(
        dropdown,
        "Action Dropdown"
    );

    await page.waitForTimeout(
        300
    );

    const options =
        page.locator(
            [
                "mat-option:visible",
                ".mat-mdc-option:visible",
                "[role='option']:visible",
                ".p-dropdown-item:visible",
                ".ng-option:visible",
            ].join(",")
        );

    const optionCount =
        await options.count();

    console.log(
        `[ACTION OPTIONS FOUND] ${optionCount}`
    );

    for (
        let i = 0;
        i < optionCount;
        i++
    ) {

        const option =
            options.nth(i);

        const text =
            (
                await option
                    .innerText()
                    .catch(() => "")
            ).trim();

        console.log(
            `[ACTION OPTION ${i + 1}] ${text}`
        );

        if (
            /^Accepted$/i.test(text) ||
            /Accepted/i.test(text)
        ) {

            await safeClick(
                option,
                "Accepted Action"
            );

            await page.waitForTimeout(
                500
            );

            console.log(
                "[SUCCESS] Action = Accepted"
            );

            return;
        }
    }

    const acceptedText =
        page.getByText(
            ModuleSelectors.S0020,
            {
                exact: true,
            }
        ).last();

    if (
        await acceptedText.count().catch(() => 0) &&
        await acceptedText
            .isVisible()
            .catch(() => false)
    ) {

        await safeClick(
            acceptedText,
            "Accepted Action Fallback"
        );

        return;
    }

    throw new Error(
        "Accepted option could not be selected."
    );
}

export async function findCommentField(
    page: Page
): Promise<Locator> {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "STEP 8 - FIND COMMENT FIELD"
    );

    console.log(
        "=================================================="
    );

    const candidates = [

        page.locator(
            ModuleSelectors.S0021
        ),

        page.locator(
            ModuleSelectors.S0022
        ),

        page.locator(
            ModuleSelectors.S0023
        ),

        page.locator(
            ModuleSelectors.S0024
        ),

        page.locator(
            ModuleSelectors.S0025
        ),

        page.locator(
            ModuleSelectors.S0026
        ),

        page.locator(
            ModuleSelectors.S0027
        ),
    ];

    for (
        const candidate of candidates
    ) {

        const count =
            await candidate
                .count()
                .catch(() => 0);

        for (
            let i = 0;
            i < count;
            i++
        ) {

            const item =
                candidate.nth(i);

            if (
                await item
                    .isVisible()
                    .catch(() => false)
            ) {

                console.log(
                    "[COMMENT] Comment field found."
                );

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

    for (
        const labelText of labels
    ) {

        const label =
            page.getByText(
                labelText,
                {
                    exact: true,
                }
            ).last();

        if (
            await label.count().catch(() => 0) &&
            await label
                .isVisible()
                .catch(() => false)
        ) {

            const parent =
                label.locator(
                    ModuleSelectors.S0017
                );

            const textarea =
                parent
                    .locator(
                        ModuleSelectors.S0028
                    )
                    .first();

            if (
                await textarea.count().catch(() => 0) &&
                await textarea
                    .isVisible()
                    .catch(() => false)
            ) {

                return textarea;
            }
        }
    }

    throw new Error(
        "Comment field was not found."
    );
}

export async function enterApprovalComment(
    page: Page
) {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "STEP 9 - ENTER APPROVAL COMMENT"
    );

    console.log(
        "=================================================="
    );

    const comment =
        await findCommentField(page);

    await comment
        .scrollIntoViewIfNeeded()
        .catch(() => { });

    await comment.fill(
        APPROVAL_COMMENT
    );

    console.log(
        `[COMMENT ENTERED] ${APPROVAL_COMMENT}`
    );

    const actualValue =
        await comment
            .inputValue()
            .catch(() => "");

    console.log(
        `[COMMENT VERIFIED] ${actualValue}`
    );

    expect(actualValue).toBe(
        APPROVAL_COMMENT
    );
}

export async function printApprovalState(
    page: Page
) {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "APPROVAL STATE BEFORE E-SIGN"
    );

    console.log(
        "=================================================="
    );

    const bodyText =
        await page
            .locator(ModuleSelectors.S0001)
            .innerText()
            .catch(() => "");

    console.log(
        bodyText
            .replace(/\n{3,}/g, "\n\n")
            .trim()
            .substring(0, 20000)
    );

    console.log(
        "=================================================="
    );
}

export async function findEsignButton(
    page: Page
): Promise<Locator> {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "STEP 10 - FIND E-SIGN BUTTON"
    );

    console.log(
        "=================================================="
    );

    const candidates = [

        page.getByRole(
            "button",
            {
                name: /^E[- ]?Sign$/i,
            }
        ),

        page.getByRole(
            "button",
            {
                name: /E[- ]?Sign/i,
            }
        ),

        page.locator(
            ModuleSelectors.S0029
        ),

        page.locator(
            ModuleSelectors.S0030
        ),

        page.locator(
            ModuleSelectors.S0031
        ),

        page.locator(
            ModuleSelectors.S0032
        ),
    ];

    for (
        const candidate of candidates
    ) {

        const count =
            await candidate
                .count()
                .catch(() => 0);

        for (
            let i = 0;
            i < count;
            i++
        ) {

            const item =
                candidate.nth(i);

            if (
                await item
                    .isVisible()
                    .catch(() => false) &&
                await item
                    .isEnabled()
                    .catch(() => false)
            ) {

                console.log(
                    "[SUCCESS] E-Sign button found."
                );

                return item;
            }
        }
    }

    throw new Error(
        "E-Sign button was not found."
    );
}

export async function findCdacAadhaarInput(
    page: Page
): Promise<Locator> {

    const candidates = [

        page.locator(
            ModuleSelectors.S0033
        ),

        page.locator(
            ModuleSelectors.S0034
        ),

        page.locator(
            ModuleSelectors.S0035
        ),

        page.locator(
            ModuleSelectors.S0036
        ),

        page.locator(
            ModuleSelectors.S0037
        ),

        page.locator(
            ModuleSelectors.S0038
        ),

        page.locator(
            ModuleSelectors.S0039
        ),

        page.locator(
            ModuleSelectors.S0040
        ),
    ];

    for (
        const candidate of candidates
    ) {

        const count =
            await candidate
                .count()
                .catch(() => 0);

        for (
            let i = 0;
            i < count;
            i++
        ) {

            const input =
                candidate.nth(i);

            if (
                await input
                    .isVisible()
                    .catch(() => false) &&
                await input
                    .isEnabled()
                    .catch(() => false)
            ) {

                return input;
            }
        }
    }

    throw new Error(
        "CDAC Aadhaar input field was not found."
    );
}

export async function findCdacSubmitButton(
    page: Page
): Promise<Locator> {

    const candidates = [

        page.getByRole(
            "button",
            {
                name: /^Submit$/i,
            }
        ),

        page.locator(
            ModuleSelectors.S0041
        ),

        page.locator(
            ModuleSelectors.S0042
        ),

        page.locator(
            ModuleSelectors.S0043
        ),
    ];

    for (
        const candidate of candidates
    ) {

        const count =
            await candidate
                .count()
                .catch(() => 0);

        for (
            let i = 0;
            i < count;
            i++
        ) {

            const button =
                candidate.nth(i);

            const text =
                (
                    await button
                        .innerText()
                        .catch(() => "")
                ).trim();

            if (
                await button
                    .isVisible()
                    .catch(() => false) &&
                await button
                    .isEnabled()
                    .catch(() => false) &&
                (
                    /^Submit$/i.test(text) ||
                    await button
                        .getAttribute("type")
                        .then(
                            value =>
                                value === "submit"
                        )
                        .catch(() => false)
                )
            ) {

                return button;
            }
        }
    }

    throw new Error(
        "CDAC Aadhaar Submit button was not found."
    );
}

export const CHROME_ERROR_URL =
    "chrome-error://chromewebdata";

export async function isChromeWarningPage(
    page: Page
): Promise<boolean> {

    if (page.isClosed()) {
        return false;
    }

    const url = page.url();

    return url.startsWith(
        CHROME_ERROR_URL
    );
}

export async function waitForChromeSendAnyway(
    context: BrowserContext,
    timeout = 60000
): Promise<Page | null> {

    console.log(
        "[CHROME] Waiting for Chrome insecure-form warning..."
    );

    const start =
        Date.now();

    let lastLoggedUrl = "";

    while (
        Date.now() - start < timeout
    ) {

        const pages =
            context
                .pages()
                .filter(
                    p => !p.isClosed()
                );

        for (
            const candidate of pages
        ) {

            try {

                const url =
                    candidate.url();

                if (
                    url !== lastLoggedUrl
                ) {

                    console.log(
                        `[CHROME] Checking page -> ${url}`
                    );

                    lastLoggedUrl = url;
                }

                if (
                    !url.startsWith(
                        CHROME_ERROR_URL
                    )
                ) {
                    continue;
                }

                console.log(
                    "[CHROME] ✓ Chrome warning page detected."
                );

                console.log(
                    `[CHROME] URL -> ${url}`
                );

                await candidate
                    .bringToFront()
                    .catch(() => { });

                try {

                    const proceedButton =
                        candidate.locator(
                            ModuleSelectors.S0044
                        );

                    const count =
                        await proceedButton
                            .count()
                            .catch(() => 0);

                    if (
                        count > 0
                    ) {

                        console.log(
                            "[CHROME] #proceed-button detected."
                        );

                        const visible =
                            await proceedButton
                                .first()
                                .isVisible()
                                .catch(() => false);

                        if (visible) {

                            console.log(
                                "[CHROME] Attempting DOM click on Send anyway..."
                            );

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

                            if (
                                !candidate.url()
                                    .startsWith(
                                        CHROME_ERROR_URL
                                    )
                            ) {

                                console.log(
                                    "[CHROME] ✓ Send anyway completed."
                                );

                                return candidate;
                            }
                        }
                    }

                } catch {
                    console.log(
                        "[CHROME] Normal button click unavailable."
                    );
                }

                console.log(
                    "[CHROME] Attempting keyboard navigation..."
                );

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

                if (
                    !candidate.url()
                        .startsWith(
                            CHROME_ERROR_URL
                        )
                ) {

                    console.log(
                        "[CHROME] ✓ Send anyway completed using keyboard."
                    );

                    return candidate;
                }

                console.log(
                    "[CHROME] Warning still active - keyboard retry..."
                );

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

                if (
                    !candidate.url()
                        .startsWith(
                            CHROME_ERROR_URL
                        )
                ) {

                    console.log(
                        "[CHROME] ✓ Send anyway completed on retry."
                    );

                    return candidate;
                }

                console.log(
                    "[CHROME] Chrome warning still active. Continuing to poll..."
                );
            } catch {
                // Page may be navigating/closing.
                // Continue polling.
            }
        }

        await new Promise<void>(
            resolve =>
                setTimeout(
                    resolve,
                    500
                )
        );
    }

    console.log(
        "[CHROME] Send anyway warning was not cleared."
    );

    return null;
}

export async function submitOtpAndSendAnyway(
    cdacPage: Page
): Promise<void> {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "[CDAC] STEP 11B - SUBMIT OTP"
    );

    console.log(
        "=================================================="
    );

    const context =
        cdacPage.context();

    const submitButton =
        cdacPage.getByRole(
            "button",
            {
                name: "Submit",
                exact: true
            }
        );

    await submitButton.waitFor({
        state: "visible",
        timeout: 30000
    });

    await expect(
        submitButton
    ).toBeEnabled({
        timeout: 10000
    });

    console.log(
        "[CDAC] ✓ Exact Submit button found."
    );

    await submitButton.click();

    console.log(
        "[CDAC] ✓ OTP Submit clicked."
    );

    console.log(
        "[CDAC] Waiting for CDAC/RNI redirection..."
    );

    const redirectStart =
        Date.now();

    let chromeWarningPage:
        Page | null = null;

    while (
        Date.now() - redirectStart < 60000
    ) {

        const pages =
            context
                .pages()
                .filter(
                    p => !p.isClosed()
                );

        for (
            const candidate of pages
        ) {

            try {

                const url =
                    candidate.url();

                console.log(
                    `[CDAC REDIRECT] ${url}`
                );

                if (
                    url.startsWith(
                        CHROME_ERROR_URL
                    )
                ) {

                    chromeWarningPage =
                        candidate;

                    console.log(
                        "[CDAC] ✓ Chrome Send Anyway interstitial detected."
                    );

                    break;
                }

                if (
                    /\/esign\/finalResponse/i.test(
                        url
                    )
                ) {

                    console.log(
                        "[CDAC] RNI finalResponse detected."
                    );

                    return;
                }

                if (
                    /e-sign-status|esign-status/i.test(
                        url
                    )
                ) {

                    console.log(
                        "[CDAC] ✓ RNI eSign status detected."
                    );

                    return;
                }

            } catch {
                // Page may be navigating.
            }
        }

        if (
            chromeWarningPage
        ) {
            break;
        }

        await cdacPage
            .waitForTimeout(500)
            .catch(() => { });
    }

    if (
        chromeWarningPage
    ) {

        console.log(
            "[CDAC] Handling Chrome Send Anyway..."
        );

        const handledPage =
            await waitForChromeSendAnyway(
                context,
                60000
            );

        if (
            !handledPage
        ) {

            throw new Error(
                "[CDAC] Chrome Send Anyway warning could not be cleared."
            );
        }

        console.log(
            "[CDAC] ✓ Chrome Send Anyway handled."
        );
    }

    console.log(
        "[CDAC] Waiting for final eSign callback..."
    );

    const callbackStart =
        Date.now();

    while (
        Date.now() - callbackStart < 120000
    ) {

        const pages =
            context
                .pages()
                .filter(
                    p => !p.isClosed()
                );

        for (
            const candidate of pages
        ) {

            try {

                const url =
                    candidate.url();

                console.log(
                    `[CDAC CALLBACK] ${url}`
                );

                if (
                    url.startsWith(
                        CHROME_ERROR_URL
                    )
                ) {

                    console.log(
                        "[CDAC] Chrome warning still active."
                    );

                    await waitForChromeSendAnyway(
                        context,
                        15000
                    );

                    continue;
                }

                if (
                    /\/esign\/finalResponse/i.test(
                        url
                    )
                ) {

                    console.log(
                        "[CDAC] ✓ RNI finalResponse reached."
                    );

                    return;
                }

                if (
                    /e-sign-status|esign-status/i.test(
                        url
                    )
                ) {

                    console.log(
                        "[CDAC] ✓ RNI eSign status reached."
                    );

                    return;
                }

            } catch {
                // Continue polling.
            }
        }

        await cdacPage
            .waitForTimeout(1000)
            .catch(() => { });
    }

    const openPages =
        context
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
        "[CDAC] Timeout waiting for final eSign callback.\n" +
        `Open pages:\n${openPages}`
    );
}

export async function handleSendAnywayAfterCdac(
    cdacPage: Page,
    timeout = 60000
): Promise<Page> {

    const context = cdacPage.context();
    const startTime = Date.now();

    console.log(
        "[CDAC] Waiting for Chrome 'Send anyway' interstitial..."
    );

    while (Date.now() - startTime < timeout) {

        const pages = context
            .pages()
            .filter((p) => !p.isClosed());

        for (const page of pages) {

            try {

                const url = page.url();

                console.log(
                    `[CDAC] Checking page -> ${url}`
                );

                const proceedButton =
                    page.locator(ModuleSelectors.S0044).first();

                const buttonCount =
                    await page
                        .locator(ModuleSelectors.S0044)
                        .count()
                        .catch(() => 0);

                if (buttonCount > 0) {

                    console.log(
                        `[CDAC] #proceed-button detected on page. Count=${buttonCount}`
                    );

                    await page.bringToFront().catch(() => {});

                    await new Promise<void>((resolve) =>
                        setTimeout(resolve, 300)
                    );

                    const visible =
                        await proceedButton
                            .isVisible()
                            .catch(() => false);

                    if (visible) {

                        console.log(
                            "[CDAC] ✓ Send anyway button is visible."
                        );

                        const enabled =
                            await proceedButton
                                .isEnabled()
                                .catch(() => true);

                        console.log(
                            `[CDAC] Send anyway enabled=${enabled}`
                        );

                        if (enabled) {

                            try {

                                await proceedButton.click({
                                    force: true,
                                    timeout: 5000
                                });

                                console.log(
                                    "[CDAC] ✓ Send anyway clicked directly."
                                );

                            } catch (clickError) {

                                console.log(
                                    "[CDAC] Normal click failed. Trying DOM click..."
                                );

                                try {

                                    await proceedButton.evaluate(
                                        (element) => {
                                            (element as HTMLElement).click();
                                        }
                                    );

                                    console.log(
                                        "[CDAC] ✓ Send anyway clicked using DOM fallback."
                                    );

                                } catch {

                                    console.log(
                                        "[CDAC] DOM click failed."
                                    );
                                }
                            }

                            const navigationStart =
                                Date.now();

                            while (
                                Date.now() -
                                    navigationStart <
                                15000
                            ) {

                                if (page.isClosed()) {
                                    return page;
                                }

                                const stillThere =
                                    await page
                                        .locator(
                                            ModuleSelectors.S0044
                                        )
                                        .isVisible()
                                        .catch(() => false);

                                const currentUrl =
                                    page.url();

                                console.log(
                                    `[CDAC] After click -> ${currentUrl}`
                                );

                                if (!stillThere) {

                                    console.log(
                                        "[CDAC] ✓ Chrome interstitial disappeared."
                                    );

                                    return page;
                                }

                                await new Promise<void>(
                                    (resolve) =>
                                        setTimeout(
                                            resolve,
                                            500
                                        )
                                );
                            }

                            console.log(
                                "[CDAC] Proceed button still visible after click. Trying keyboard fallback..."
                            );
                        }
                    }
                }

                if (
                    url.startsWith(
                        "chrome-error://chromewebdata"
                    )
                ) {

                    await page.bringToFront().catch(() => {});

                    console.log(
                        "[CDAC] Chrome error/interstitial page detected."
                    );

                    try {

                        await page
                            .keyboard
                            .press("Tab");

                        await new Promise<void>(
                            (resolve) =>
                                setTimeout(
                                    resolve,
                                    250
                                )
                        );

                        await page
                            .keyboard
                            .press("Enter");

                        console.log(
                            "[CDAC] ✓ Keyboard Send anyway fallback executed."
                        );

                    } catch {

                        console.log(
                            "[CDAC] Keyboard fallback failed."
                        );
                    }

                    await new Promise<void>(
                        (resolve) =>
                            setTimeout(
                                resolve,
                                1500
                            )
                    );

                    const afterUrl =
                        page.url();

                    const buttonStillVisible =
                        await page
                            .locator(ModuleSelectors.S0044)
                            .isVisible()
                            .catch(() => false);

                    if (
                        !afterUrl.startsWith(
                            "chrome-error://chromewebdata"
                        ) &&
                        !buttonStillVisible
                    ) {

                        console.log(
                            "[CDAC] ✓ Send anyway completed using keyboard fallback."
                        );

                        return page;
                    }
                }

            } catch (error) {

                console.log(
                    "[CDAC] Page changed while handling Send anyway. Retrying..."
                );
            }
        }

        await new Promise<void>(
            (resolve) =>
                setTimeout(
                    resolve,
                    300
                )
        );
    }

    const openPages =
        context
            .pages()
            .filter((p) => !p.isClosed())
            .map(
                (p, index) =>
                    `${index + 1}. ${p.url()}`
            )
            .join("\n");

    throw new Error(
        "[CDAC] Chrome 'Send anyway' could not be completed within " +
        `${timeout}ms.\nOpen pages:\n${openPages}`
    );
}
export async function handleCdacEsign(
    cdacPage: Page
): Promise<void> {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "STEP 11A - CDAC E-SIGN / AADHAAR"
    );

    console.log(
        "=================================================="
    );

    await cdacPage
        .waitForLoadState(
            "domcontentloaded"
        )
        .catch(() => { });

    await cdacPage.waitForTimeout(
        2000
    );

    console.log(
        `[CDAC] URL: ${cdacPage.url()}`
    );

    const bodyText =
        await cdacPage
            .locator(ModuleSelectors.S0001)
            .innerText()
            .catch(() => "");

    console.log(
        "[CDAC] PAGE TEXT:"
    );

    console.log(
        bodyText.substring(
            0,
            12000
        )
    );

    if (
        CDAC_OTP_URL_REGEX.test(
            cdacPage.url()
        )
    ) {

        console.log(
            "[CDAC] OTP URL detected."
        );

        console.log(
            "[CDAC] Aadhaar authentication page detected."
        );

        const aadhaar =
            TEST_DATA?.esign?.aadhaar;

        if (!aadhaar) {

            throw new Error(
                "[CDAC] TEST_DATA.esign.aadhar is missing."
            );
        }

        console.log(
            "[CDAC] Aadhaar value found in TEST_DATA."
        );

        const aadhaarInput =
            cdacPage.locator(
                ModuleSelectors.S0045
            );

        console.log(
            "[CDAC] Waiting for #VidId..."
        );

        await aadhaarInput.waitFor({
            state: "visible",
            timeout: 30000
        });

        console.log(
            "[CDAC] #VidId is visible."
        );

        await expect(
            aadhaarInput
        ).toBeEnabled({
            timeout: 10000
        });

        await aadhaarInput.fill("");

        await aadhaarInput.fill(
            String(aadhaar).trim()
        );

        const enteredAadhaar =
            await aadhaarInput.inputValue();

        console.log(
            `[CDAC] Aadhaar field value length: ${enteredAadhaar.length}`
        );

        if (
            enteredAadhaar !==
            String(aadhaar).trim()
        ) {

            throw new Error(
                "[CDAC] Aadhaar was not filled correctly into #VidId."
            );
        }

        console.log(
            "[CDAC] ✓ Aadhaar number filled successfully."
        );

        const getOtpButton =
            cdacPage.locator(
                ModuleSelectors.S0046
            );

        console.log(
            "[CDAC] Waiting for #getOtpId..."
        );

        await getOtpButton.waitFor({
            state: "visible",
            timeout: 30000
        });

        await expect(
            getOtpButton
        ).toBeEnabled({
            timeout: 10000
        });

        console.log(
            "[CDAC] #getOtpId is visible and enabled."
        );

        await getOtpButton.click();

        console.log(
            "[CDAC] ✓ Get OTP clicked successfully."
        );

        const otpInput =
            cdacPage.locator(
                [
                    'input[placeholder*="OTP" i]',
                    'input[name*="otp" i]',
                    'input[id*="otp" i]',
                    'input[aria-label*="OTP" i]'
                ].join(", ")
            ).first();

        try {

            await otpInput.waitFor({
                state: "visible",
                timeout: 30000
            });

            console.log(
                "[CDAC] ✓ OTP input is visible."
            );

        } catch {

            console.log(
                "[CDAC] OTP input not detected yet."
            );

            console.log(
                `[CDAC] Current URL: ${cdacPage.url()}`
            );

            const currentText =
                await cdacPage
                    .locator(ModuleSelectors.S0001)
                    .innerText()
                    .catch(() => "");

            console.log(
                "[CDAC] CURRENT PAGE TEXT:"
            );

            console.log(
                currentText.substring(
                    0,
                    12000
                )
            );
        }

        console.log("");
        console.log(
            "=================================================="
        );

        console.log(
            "[CDAC] OTP REQUIRED"
        );

        console.log(
            "[CDAC] Aadhaar has been filled automatically."
        );

        console.log(
            "[CDAC] Get OTP has been clicked automatically."
        );

        console.log(
            "[CDAC] Enter OTP manually in CDAC page."
        );

        console.log(
            "[CDAC] Do NOT close or refresh the CDAC page."
        );

        console.log(
            "=================================================="
        );

        await cdacPage.pause();

        console.log(
            "[CDAC] Playwright resumed after manual OTP."
        );

        console.log(
            "[CDAC] Looking for exact Submit button..."
        );

        const submitButton =
            cdacPage.getByRole(
                "button",
                {
                    name: "Submit",
                    exact: true,
                }
            );

        await submitButton.waitFor({
            state: "visible",
            timeout: 30000,
        });

        await expect(
            submitButton
        ).toBeEnabled({
            timeout: 10000,
        });

        console.log(
            "[CDAC] ✓ Exact Submit button found."
        );

        await submitButton.click();

        console.log(
            "[CDAC] ✓ OTP Submit clicked."
        );

        console.log(
            "[CDAC] Waiting for redirection after OTP Submit..."
        );

        await cdacPage.waitForTimeout(
            5000
        );

        console.log(
            `[CDAC] URL after Submit: ${cdacPage.url()}`
        );

        console.log(
            "[CDAC] Waiting for Chrome insecure-form warning..."
        );

        const sendAnywayPage =
            await handleSendAnywayAfterCdac(
                cdacPage,
                60000
            );

        console.log(
            "[CDAC] ✓ Send anyway handling completed."
        );

        console.log(
            `[CDAC] Page after Send anyway -> ${sendAnywayPage.url()}`
        );

        console.log(
            "[CDAC] ✓ Send anyway clicked successfully."
        );

        console.log(
            "[CDAC] Waiting for final eSign callback..."
        );

        const callbackStart =
            Date.now();

        while (
            Date.now() -
            callbackStart <
            120000
        ) {

            if (
                sendAnywayPage.isClosed()
            ) {

                console.log(
                    "[CDAC] Send anyway page closed."
                );

                break;
            }

            const currentUrl =
                sendAnywayPage.url();

            console.log(
                `[CDAC CALLBACK] ${currentUrl}`
            );

            if (
                !CDAC_ESIGN_URL_REGEX.test(
                    currentUrl
                ) &&
                !CDAC_OTP_URL_REGEX.test(
                    currentUrl
                )
            ) {

                console.log(
                    "[CDAC] ✓ Final callback/redirect detected."
                );

                break;
            }

            await sendAnywayPage.waitForTimeout(
                1000
            );
        }

        console.log(
            `[CDAC] FINAL URL: ${sendAnywayPage.url()}`
        );

        const finalText =
            await sendAnywayPage
                .locator(ModuleSelectors.S0001)
                .innerText()
                .catch(() => "");

        console.log(
            "[CDAC] FINAL PAGE TEXT:"
        );

        console.log(
            finalText.substring(
                0,
                12000
            )
        );

        console.log(
            "[CDAC] ✓ CDAC eSign flow completed."
        );

        return;
    }

    console.log(
        "[CDAC] URL is not matching CDAC_OTP_URL_REGEX."
    );

    console.log(
        "[CDAC] Searching for Aadhaar field directly..."
    );

    const aadhaarInput =
        cdacPage.locator(
            ModuleSelectors.S0045
        );

    try {

        await aadhaarInput.waitFor({
            state: "visible",
            timeout: 30000
        });

        console.log(
            "[CDAC] #VidId found in fallback mode."
        );

        const aadhaar =
            TEST_DATA?.esign?.aadhaar;

        if (!aadhaar) {

            throw new Error(
                "[CDAC] TEST_DATA.esign.aadhar is missing."
            );
        }

        await aadhaarInput.fill(
            String(aadhaar).trim()
        );

        console.log(
            "[CDAC] ✓ Aadhaar filled."
        );

        const getOtpButton =
            cdacPage.locator(
                ModuleSelectors.S0046
            );

        await getOtpButton.waitFor({
            state: "visible",
            timeout: 30000
        });

        await expect(
            getOtpButton
        ).toBeEnabled({
            timeout: 10000
        });

        await getOtpButton.click();

        console.log(
            "[CDAC] ✓ Get OTP clicked."
        );

        console.log(
            "[CDAC] Enter OTP manually..."
        );

        await cdacPage.pause();

        console.log(
            "[CDAC] Playwright resumed after manual OTP."
        );

        const submitButton =
            cdacPage.getByRole(
                "button",
                {
                    name: "Submit",
                    exact: true,
                }
            );

        await submitButton.waitFor({
            state: "visible",
            timeout: 30000
        });

        await expect(
            submitButton
        ).toBeEnabled({
            timeout: 10000
        });

        await submitButton.click();

        console.log(
            "[CDAC] ✓ OTP Submit clicked."
        );

        await cdacPage.waitForTimeout(
            5000
        );

        const context =
            cdacPage.context();

        let sendAnywayPage:
            Page | null = null;

        let sendAnywayButton:
            Locator | null = null;

        const start =
            Date.now();

        while (
            Date.now() -
            start <
            60000
        ) {

            for (
                const candidatePage
                of context.pages()
            ) {

                try {

                    if (
                        candidatePage.isClosed()
                    ) {
                        continue;
                    }

                    const button =
                        candidatePage.locator(
                            ModuleSelectors.S0044
                        );

                    if (
                        await button
                            .first()
                            .isVisible()
                            .catch(() => false)
                    ) {

                        sendAnywayPage =
                            candidatePage;

                        sendAnywayButton =
                            button.first();

                        break;
                    }

                } catch {
                    // Ignore navigation/closed-page errors.
                }
            }

            if (
                sendAnywayPage &&
                sendAnywayButton
            ) {
                break;
            }

            await cdacPage.waitForTimeout(
                1000
            );
        }

        if (
            !sendAnywayPage ||
            !sendAnywayButton
        ) {

            throw new Error(
                "[CDAC] Send anyway button was not found after fallback redirection."
            );
        }

        await sendAnywayButton.click();

        console.log(
            "[CDAC] ✓ Send anyway clicked."
        );

        await sendAnywayPage.waitForTimeout(
            5000
        );

        console.log(
            `[CDAC] Final URL: ${sendAnywayPage.url()}`
        );

        return;

    } catch (error) {

        console.log(
            "[CDAC] Aadhaar field #VidId was not found."
        );

        const inputs =
            cdacPage.locator(
                ModuleSelectors.S0047
            );

        const count =
            await inputs.count();

        console.log(
            `[CDAC] Visible inputs: ${count}`
        );

        for (
            let i = 0;
            i < count;
            i++
        ) {

            const input =
                inputs.nth(i);

            console.log(
                `[CDAC INPUT ${i + 1}] ` +
                `type=${await input.getAttribute("type").catch(() => null)} ` +
                `name=${await input.getAttribute("name").catch(() => null)} ` +
                `id=${await input.getAttribute("id").catch(() => null)} ` +
                `placeholder=${await input.getAttribute("placeholder").catch(() => null)}`
            );
        }

        throw error;
    }
}

export async function waitForCdacOtpManually(
    cdacPage: Page
): Promise<void> {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "[CDAC] OTP REQUIRED"
    );

    console.log(
        "Enter the OTP manually in the CDAC page."
    );

    console.log(
        "Do NOT close the CDAC page."
    );

    console.log(
        "=================================================="
    );

    await cdacPage.pause();

    console.log(
        "[CDAC] Playwright pause completed."
    );

    await cdacPage.waitForTimeout(
        3000
    );
}

export async function clickEsign(
    page: Page
): Promise<void> {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "STEP 10 - CLICK E-SIGN"
    );

    console.log(
        "=================================================="
    );

    await scrollEsignPage(
        page
    );

    const button =
        await findEsignButton(
            page
        );

    console.log(
        "[E-SIGN] Starting E-Sign flow..."
    );

    const context =
        page.context();

    const existingPages =
        context.pages();

    const existingPageCount =
        existingPages.length;

    await safeClick(
        button,
        "E-Sign Button"
    );

    console.log(
        "[E-SIGN] E-Sign button clicked."
    );

    let cdacPage:
        Page | null = null;

    const start =
        Date.now();

    while (
        Date.now() - start < 30000
    ) {

        if (
            CDAC_ESIGN_URL_REGEX.test(
                page.url()
            )
        ) {

            console.log(
                "[E-SIGN] CDAC opened in SAME PAGE."
            );

            cdacPage =
                page;

            break;
        }

        const currentPages =
            context.pages();

        if (
            currentPages.length >
            existingPageCount
        ) {

            for (
                const candidate of currentPages
            ) {

                if (
                    candidate === page
                ) {
                    continue;
                }

                const candidateUrl =
                    candidate.url();

                console.log(
                    `[E-SIGN] New page detected: ${candidateUrl}`
                );

                if (
                    CDAC_ESIGN_URL_REGEX.test(
                        candidateUrl
                    ) ||
                    candidateUrl === "about:blank"
                ) {

                    cdacPage =
                        candidate;

                    break;
                }
            }

            if (cdacPage) {
                break;
            }
        }

        await page.waitForTimeout(
            500
        );
    }

    if (
        !cdacPage
    ) {

        const currentPages =
            context.pages();

        for (
            const candidate of currentPages
        ) {

            if (
                candidate === page
            ) {
                continue;
            }

            try {

                await candidate
                    .waitForLoadState(
                        "domcontentloaded",
                        {
                            timeout: 5000,
                        }
                    )
                    .catch(() => { });

                const url =
                    candidate.url();

                console.log(
                    `[E-SIGN] Checking popup URL: ${url}`
                );

                if (
                    CDAC_ESIGN_URL_REGEX.test(
                        url
                    )
                ) {

                    cdacPage =
                        candidate;

                    break;
                }

            } catch {
                // Ignore closed/unavailable popup.
            }
        }
    }

    if (
        !cdacPage
    ) {

        console.log(
            `[E-SIGN] Current application URL: ${page.url()}`
        );

        console.log(
            "[E-SIGN] No CDAC popup/page detected."
        );

        const bodyText =
            await page
                .locator(ModuleSelectors.S0001)
                .innerText()
                .catch(() => "");

        console.log(
            "[E-SIGN] Application page text:"
        );

        console.log(
            bodyText.substring(
                0,
                12000
            )
        );

        throw new Error(
            "CDAC E-Sign page/popup was not detected after clicking E-Sign."
        );
    }

    console.log(
        `[E-SIGN] CDAC page URL: ${cdacPage.url()}`
    );

    await handleCdacEsign(
        cdacPage
    );

    if (
        cdacPage !== page
    ) {

        console.log(
            "[E-SIGN] CDAC is running in popup/new tab."
        );

        console.log(
            "[E-SIGN] Waiting for signing completion..."
        );

        const returnStart =
            Date.now();

        while (
            Date.now() - returnStart < 120000
        ) {

            const mainUrl =
                page.url();

            if (
                isEsignAppUrl(mainUrl) &&
                !CDAC_ESIGN_URL_REGEX.test(
                    mainUrl
                )
            ) {

                console.log(
                    "[E-SIGN] Main application page available."
                );

                break;
            }

            if (
                cdacPage.isClosed()
            ) {

                console.log(
                    "[E-SIGN] CDAC popup closed."
                );

                break;
            }

            await page.waitForTimeout(
                1000
            );
        }
    }

    console.log(
        "[E-SIGN] Waiting for application callback..."
    );

    const callbackStart =
        Date.now();

    while (
        Date.now() - callbackStart < 120000
    ) {

        const currentUrl =
            page.url();

        console.log(
            `[E-SIGN CALLBACK] ${currentUrl}`
        );

        if (
            isEsignAppUrl(
                currentUrl
            )
        ) {

            console.log(
                "[SUCCESS] Returned to application E-Sign page."
            );

            break;
        }

        if (
            currentUrl.includes(
                "/#/auth/keeper/"
            ) &&
            !CDAC_ESIGN_URL_REGEX.test(
                currentUrl
            )
        ) {

            console.log(
                "[E-SIGN] Returned to keeper application."
            );

            break;
        }

        await page.waitForTimeout(
            1000
        );
    }

    await page.waitForTimeout(
        2000
    );

    console.log(
        `[E-SIGN] FINAL URL AFTER SIGN: ${page.url()}`
    );

    await printPageData(
        page,
        "AFTER E-SIGN CALLBACK"
    );

    console.log(
        "[E-SIGN] E-Sign flow completed/returned to application."
    );
}

export async function findSubmitButton(
    page: Page
): Promise<Locator> {

    const exactCandidates = [

        page.getByRole(
            "button",
            {
                name: "Submit",
                exact: true,
            }
        ),

        page.locator(
            ModuleSelectors.S0048
        ).filter({
            hasText: /^Submit$/i,
        }),

        page.locator(
            ModuleSelectors.S0050
        ).filter({
            hasText: /^Submit$/i,
        }).locator(ModuleSelectors.S0049),
    ];

    for (
        const candidate of exactCandidates
    ) {

        const count =
            await candidate
                .count()
                .catch(() => 0);

        for (
            let i = 0;
            i < count;
            i++
        ) {

            const item =
                candidate.nth(i);

            if (
                await item
                    .isVisible()
                    .catch(() => false) &&
                await item
                    .isEnabled()
                    .catch(() => false)
            ) {

                const text =
                    (
                        await item
                            .innerText()
                            .catch(() => "")
                    ).trim();

                if (
                    /^Submit$/i.test(text)
                ) {

                    return item;
                }
            }
        }
    }

    throw new Error(
        "Exact Submit button was not found."
    );
}

export async function findConfirmAndSubmitButton(
    page: Page
): Promise<Locator> {

    const candidates = [

        page.getByRole(
            "button",
            {
                name: "Confirm and Submit",
                exact: true,
            }
        ),

        page.locator(
            ModuleSelectors.S0048
        ).filter({
            hasText: /^Confirm and Submit$/i,
        }),

        page.locator(
            ModuleSelectors.S0050
        ).filter({
            hasText: /^Confirm and Submit$/i,
        }).locator(ModuleSelectors.S0049),

        page.getByText(
            ModuleSelectors.S0051,
            {
                exact: true,
            }
        ),
    ];

    for (
        const candidate of candidates
    ) {

        const count =
            await candidate
                .count()
                .catch(() => 0);

        for (
            let i = 0;
            i < count;
            i++
        ) {

            const item =
                candidate.nth(i);

            if (
                await item
                    .isVisible()
                    .catch(() => false) &&
                await item
                    .isEnabled()
                    .catch(() => false)
            ) {

                return item;
            }
        }
    }

    throw new Error(
        "Confirm and Submit button was not found."
    );
}

export async function waitForSuccessMessage(
    page: Page,
    expectedText: string,
    timeout = 15000
): Promise<void> {

    console.log(
        `[SUCCESS WAIT] ${expectedText}`
    );

    const successLocator =
        page.getByText(
            expectedText,
            {
                exact: false,
            }
        );

    try {

        await expect(
            successLocator.first()
        ).toBeVisible({
            timeout,
        });

        console.log(
            `[SUCCESS MESSAGE FOUND] ${expectedText}`
        );

    } catch {

        const bodyText =
            await page
                .locator(ModuleSelectors.S0001)
                .innerText()
                .catch(() => "");

        console.log(
            "[SUCCESS MESSAGE NOT FOUND]"
        );

        console.log(
            bodyText.substring(
                0,
                12000
            )
        );

        throw new Error(
            `Expected success message was not found: ${expectedText}`
        );
    }
}

export async function clickSubmit(
    page: Page
) {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "STEP 12 - CLICK SUBMIT"
    );

    console.log(
        "=================================================="
    );

    const submitButton =
        await findSubmitButton(
            page
        );

    await safeClick(
        submitButton,
        "Exact Submit Button"
    );

    console.log(
        "[SUBMIT] Submit clicked."
    );

    await page.waitForTimeout(
        1500
    );

    await waitForSuccessMessage(
        page,
        "Registration application saved successfully.",
        15000
    );

    console.log(
        "[SUBMIT] First success message confirmed."
    );

    const confirmSubmitButton =
        await findConfirmAndSubmitButton(
            page
        );

    await safeClick(
        confirmSubmitButton,
        "Confirm and Submit Button"
    );

    console.log(
        "[SUBMIT] Confirm and Submit clicked."
    );

    await page.waitForTimeout(
        2000
    );

    await waitForSuccessMessage(
        page,
        "Your application has been sent to Printer for his acceptance",
        20000
    );

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "✓ FINAL SUBMISSION SUCCESS"
    );

    console.log(
        "✓ Your application has been sent to Printer for his acceptance"
    );

    console.log(
        "=================================================="
    );
}

export async function enterAadhaarAndGetOtp(
    page: Page
): Promise<void> {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "STEP 11A - CDAC AADHAAR + GET OTP"
    );

    console.log(
        "=================================================="
    );

    const aadhaar =
        TEST_DATA?.esign?.aadhaar

    if (!aadhaar) {

        throw new Error(
            "[CDAC] Aadhaar number is missing in TEST_DATA.esign.aadhar"
        );
    }

    console.log(
        "[CDAC] Aadhaar loaded from TEST_DATA.esign.aadhar"
    );

    const aadhaarInput =
        page.locator(ModuleSelectors.S0045);

    await expect(
        aadhaarInput
    ).toBeVisible({
        timeout: 30000,
    });

    await expect(
        aadhaarInput
    ).toBeEnabled({
        timeout: 30000,
    });

    console.log(
        "[CDAC] #VidId Aadhaar field found."
    );

    await aadhaarInput.fill(
        String(aadhaar).trim()
    );

    console.log(
        "[CDAC] Aadhaar number entered automatically."
    );

    const enteredAadhaar =
        await aadhaarInput.inputValue();

    console.log(
        `[CDAC] Aadhaar field length: ${enteredAadhaar.length}`
    );

    if (
        enteredAadhaar !==
        String(aadhaar).trim()
    ) {

        throw new Error(
            "[CDAC] Aadhaar value was not entered correctly."
        );
    }

    const getOtpButton =
        page.locator(ModuleSelectors.S0046);

    await expect(
        getOtpButton
    ).toBeVisible({
        timeout: 30000,
    });

    await expect(
        getOtpButton
    ).toBeEnabled({
        timeout: 30000,
    });

    console.log(
        "[CDAC] #getOtpId button found."
    );

    await getOtpButton.click();

    console.log(
        "[CDAC] Get OTP clicked successfully."
    );

    await page.waitForTimeout(
        2000
    );

    console.log(
        `[CDAC] URL after Get OTP: ${page.url()}`
    );

    const bodyText =
        await page
            .locator(ModuleSelectors.S0001)
            .innerText()
            .catch(() => "");

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "[CDAC] PAGE AFTER GET OTP"
    );

    console.log(
        "=================================================="
    );

    console.log(
        bodyText
            .replace(/\n{3,}/g, "\n\n")
            .trim()
            .substring(
                0,
                12000
            )
    );

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "[CDAC] OTP REQUIRED"
    );

    console.log(
        "[CDAC] Please enter OTP MANUALLY."
    );

    console.log(
        "[CDAC] Complete OTP verification manually."
    );

    console.log(
        "[CDAC] DO NOT CLOSE CDAC PAGE."
    );

    console.log(
        "=================================================="
    );

    await page.waitForTimeout(
        3000
    );

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "[CDAC] AFTER MANUAL OTP"
    );

    console.log(
        "=================================================="
    );

    console.log(
        `[CDAC] CURRENT URL: ${page.url()}`
    );

    const buttons =
        page.locator(
            ModuleSelectors.S0052
        );

    const buttonCount =
        await buttons
            .count()
            .catch(() => 0);

    console.log(
        `[CDAC] Interactive elements found: ${buttonCount}`
    );

    for (
        let i = 0;
        i < buttonCount;
        i++
    ) {

        const element =
            buttons.nth(i);

        try {

            if (
                !await element
                    .isVisible()
                    .catch(() => false)
            ) {
                continue;
            }

            const tag =
                await element
                    .evaluate(
                        el => el.tagName
                    )
                    .catch(() => "");

            const text =
                (
                    await element
                        .innerText()
                        .catch(() => "")
                )
                    .replace(/\s+/g, " ")
                    .trim();

            const id =
                await element
                    .getAttribute("id")
                    .catch(() => null);

            const name =
                await element
                    .getAttribute("name")
                    .catch(() => null);

            const type =
                await element
                    .getAttribute("type")
                    .catch(() => null);

            const href =
                await element
                    .getAttribute("href")
                    .catch(() => null);

            console.log(
                `[CDAC ELEMENT ${i + 1}] ` +
                `tag=${tag} ` +
                `text="${text}" ` +
                `id="${id}" ` +
                `name="${name}" ` +
                `type="${type}" ` +
                `href="${href}"`
            );

        } catch {
            // Ignore elements removed during navigation
        }
    }

    console.log(
        "=================================================="
    );
}

export async function completeKeeperApprovalFlow(
    page: Page
) {

    console.log("");
    console.log(
        "##################################################"
    );

    console.log(
        "# KEEPER APPROVAL AUTOMATION STARTED"
    );

    console.log(
        "##################################################"
    );

    await loginPrinterKeeper(
        page
    );

    await openKeeperList(
        page
    );

    await openFirstKeeperView(
        page
    );

    await waitForEsignPage(
        page
    );

    await printPageData(
        page,
        "E-SIGN PAGE"
    );

    await printFormFields(
        page
    );

    await scrollEsignPage(
        page
    );

    await selectAcceptedAction(
        page
    );

    await enterApprovalComment(
        page
    );

    await printApprovalState(
        page
    );

    await clickEsign(
        page
    );

    await clickSubmit(
        page
    );

    await enterAadhaarAndGetOtp(page)

    console.log("");
    console.log(
        "##################################################"
    );

    console.log(
        "# KEEPER APPROVAL AUTOMATION COMPLETED"
    );

    console.log(
        "##################################################"
    );

    console.log(
        `[FINAL URL] ${page.url()}`
    );

    console.log(
        "##################################################"
    );
}

export { TEST_DATA, Page, Locator, BrowserContext };
