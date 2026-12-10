import { credentialManager } from "../../../../../core/security/credential-manager";
import { expect } from "@playwright/test";
import { SELECTORS as ModuleSelectors } from "../selectors/index";
import { sleep, isVisible, isEnabled, textOf, normalizedUrl } from "../../../../automation/components/prgi-primitives";
import type { Page, Locator, BrowserContext } from "@playwright/test";

import { TEST_DATA } from "../../../../../test-data";

export const BASE_URL =
    process.env.BASE_URL ||
    "http://35.244.3.22/rni-uat";

export const LOGIN_URL =
    `${BASE_URL}/#/auth/login`;

export const REGISTRATION_LIST_URL =
    `${BASE_URL}/#/auth/rni/title-verification/verification-list`;

export const PUBLISHER_LOGIN_ID = "dmgbn@nic.in"

export const PUBLISHER_PASSWORD =
    "";

export const TIMEOUT = {
    element: 30000,
    navigation: 60000,
    cdac: 60000,
    otp: 120000,
    callback: 120000,
    success: 30000,
    payment: 120000,
    retry: 5000
};

export const CDAC_ESIGN_REGEX =
    /esignservice\.cdac\.in\/esign2\.1/i;

export const CDAC_OTP_REGEX =
    /esignservice\.cdac\.in\/esign2\.1\/otp/i;

export const dialogInstalled =
    new WeakSet<Page>();

export const pageTracked =
    new WeakSet<Page>();

export function isLoginUrl(
    url: string
): boolean {

    return normalizedUrl(url)
        .includes("/#/auth/login");
}

export function isRniUrl(
    url: string
): boolean {

    const value =
        normalizedUrl(url);

    return (
        value.includes("/#/auth/") &&
        !CDAC_ESIGN_REGEX.test(value) &&
        !CDAC_OTP_REGEX.test(value)
    );
}

export function isCdacUrl(
    url: string
): boolean {

    return (
        CDAC_ESIGN_REGEX.test(url) ||
        CDAC_OTP_REGEX.test(url)
    );
}

export function installDialogHandler(
    page: Page
): void {

    if (dialogInstalled.has(page)) {
        return;
    }

    dialogInstalled.add(page);

    page.on(
        "dialog",
        async dialog => {

            const type =
                dialog.type();

            const message =
                dialog.message();

            console.log("");
            console.log(
                "--------------------------------------------------"
            );

            console.log(
                `[BROWSER DIALOG] Type: ${type}`
            );

            console.log(
                `[BROWSER DIALOG] Message: ${message}`
            );

            console.log(
                "--------------------------------------------------"
            );

            try {

                if (
                    type === "prompt"
                ) {

                    await dialog.dismiss();

                    console.log(
                        "[BROWSER DIALOG] Prompt dismissed."
                    );

                } else {

                    await dialog.accept();

                    console.log(
                        "[BROWSER DIALOG] Dialog accepted."
                    );
                }

            } catch {

                console.log(
                    "[BROWSER DIALOG] Dialog was already handled."
                );
            }
        }
    );
}

export function trackPage(
    page: Page
): void {

    if (pageTracked.has(page)) {
        return;
    }

    pageTracked.add(page);

    installDialogHandler(page);

    page.on(
        "close",
        () => {

            let url = "";

            try {
                url = page.url();
            } catch {
                url = "unknown";
            }

            console.log(
                `[PAGE] Page closed externally: ${url}`
            );
        }
    );
}

export function trackAllPages(
    context: BrowserContext
): void {

    for (
        const page of context.pages()
    ) {

        if (!page.isClosed()) {
            trackPage(page);
        }
    }

    context.on(
        "page",
        page => {

            console.log(
                "[PAGE] New browser page detected."
            );

            trackPage(page);
        }
    );
}

export async function waitForApplication(
    page: Page
): Promise<void> {

    if (page.isClosed()) {
        return;
    }

    await page
        .waitForLoadState(
            "domcontentloaded",
            {
                timeout:
                    TIMEOUT.navigation
            }
        )
        .catch(() => { });

    await page
        .waitForFunction(
            () =>
                document.readyState === "interactive" ||
                document.readyState === "complete",
            undefined,
            {
                timeout:
                    TIMEOUT.element
            }
        )
        .catch(() => { });
}

export function ensurePageOpen(
    page: Page,
    name: string
): void {

    if (page.isClosed()) {

        throw new Error(
            `${name} page was unexpectedly closed.`
        );
    }
}

export async function safeClick(
    locator: Locator,
    name: string,
    timeout: number = TIMEOUT.element
): Promise<void> {

    await locator.waitFor({
        state: "visible",
        timeout
    });

    await expect(
        locator
    ).toBeEnabled({
        timeout
    });

    await locator
        .scrollIntoViewIfNeeded()
        .catch(() => { });

    let lastError: unknown = null;

    for (
        let attempt = 1;
        attempt <= 4;
        attempt++
    ) {

        try {

            console.log(
                `[CLICK] ${name} - attempt ${attempt}`
            );

            await locator.click({
                timeout,
                force: attempt >= 3
            });

            console.log(
                `[CLICK] ✓ ${name}`
            );

            return;

        } catch (error) {

            lastError = error;

            console.log(
                `[CLICK] Attempt ${attempt} failed: ${name}`
            );

            if (
                attempt === 2
            ) {

                await locator
                    .evaluate(
                        element => {

                            (
                                element as HTMLElement
                            ).click();
                        }
                    )
                    .catch(() => { });
            }

            await locator
                .page()
                .waitForTimeout(500)
                .catch(() => { });
        }
    }

    throw lastError ||
    new Error(
        `Unable to click ${name}.`
    );
}

export async function fillInput(
    input: Locator,
    value: string,
    name: string
): Promise<void> {

    await input.waitFor({
        state: "visible",
        timeout:
            TIMEOUT.element
    });

    await expect(
        input
    ).toBeEnabled({
        timeout:
            TIMEOUT.element
    });

    await input
        .scrollIntoViewIfNeeded()
        .catch(() => { });

    for (
        let attempt = 1;
        attempt <= 4;
        attempt++
    ) {

        try {

            console.log(
                `[INPUT] ${name} - attempt ${attempt}`
            );

            await input.fill(value);

        } catch {

            await input.click({
                force: true
            });

            await input
                .press("Control+A")
                .catch(() => { });

            await input
                .press("Backspace")
                .catch(() => { });

            await input.type(
                value,
                {
                    delay: 10
                }
            );
        }

        const actual =
            await input
                .inputValue()
                .catch(() => "");

        if (
            actual === value
        ) {

            console.log(
                `[INPUT] ✓ ${name}`
            );

            return;
        }

        await input
            .press("Control+A")
            .catch(() => { });

        await input
            .press("Backspace")
            .catch(() => { });

        await sleep(
            input.page(),
            300
        );
    }

    throw new Error(
        `Unable to fill ${name}.`
    );
}

export async function getVisibleApplicationDialogs(
    page: Page
): Promise<Locator[]> {

    if (page.isClosed()) {
        return [];
    }

    const selectors = [
        ".p-dialog:visible",
        ".mat-mdc-dialog-container:visible",
        ".mat-dialog-container:visible",
        "[role='dialog']:visible"
    ];

    const result: Locator[] = [];

    for (
        const selector of selectors
    ) {

        const locator =
            page.locator(selector);

        const count =
            await locator.count()
                .catch(() => 0);

        for (
            let i = 0;
            i < count;
            i++
        ) {

            const dialog =
                locator.nth(i);

            if (
                await isVisible(dialog)
            ) {

                result.push(dialog);
            }
        }
    }

    return result;
}

export async function closeBlockingApplicationDialogs(
    page: Page,
    label = "dialog"
): Promise<void> {

    const dialogs = page.locator(
        [
            "p-dialog.p-dialog-open",
            ".p-dialog:visible",
            ".mat-mdc-dialog-container",
            ".mat-dialog-container",
            "[role='dialog']:visible",
        ].join(",")
    );

    const count =
        await dialogs.count().catch(() => 0);

    if (count === 0) {
        return;
    }

    console.log(
        `[SYS] Closing ${count} dialog(s) -> ${label}`
    );

    for (let i = 0; i < count; i++) {

        const dialog = dialogs.nth(i);

        if (
            !await dialog.isVisible().catch(() => false)
        ) {
            continue;
        }

        const closeButton = dialog.locator(
            [
                "button.p-dialog-header-close",
                "button[aria-label='Close']",
                "button:has-text('Close')",
                "button:has-text('OK')",
                "button:has-text('Proceed')",
                "button:has-text('Continue')",
                "button:has-text('Yes')",
                "button:has-text('Accept')",
            ].join(",")
        ).first();

        if (
            await closeButton.isVisible().catch(() => false)
        ) {

            console.log(
                "[SYS] Clicking dialog action button"
            );

            await closeButton
                .click({
                    force: true,
                    timeout: 2000,
                })
                .catch(() => { });

        } else {

            console.log(
                "[SYS] No button found. Sending ESC"
            );

            await page.keyboard
                .press("Escape")
                .catch(() => { });
        }

        await page.waitForTimeout(500);
    }
}

export async function debugLoginPage(
    page: Page
): Promise<void> {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "[LOGIN DEBUG]"
    );

    console.log(
        "URL:",
        page.url()
    );

    console.log(
        "TITLE:",
        await page.title()
            .catch(() => "")
    );

    const inputs =
        page.locator(ModuleSelectors.S0053);

    const count =
        await inputs.count()
            .catch(() => 0);

    console.log(
        `[LOGIN DEBUG] Input count: ${count}`
    );

    for (
        let i = 0;
        i < count;
        i++
    ) {

        const input =
            inputs.nth(i);

        if (!(await isVisible(input))) {
            continue;
        }

        console.log(
            `[LOGIN INPUT ${i}]`,
            {
                id:
                    await input
                        .getAttribute("id")
                        .catch(() => ""),

                name:
                    await input
                        .getAttribute("name")
                        .catch(() => ""),

                type:
                    await input
                        .getAttribute("type")
                        .catch(() => ""),

                placeholder:
                    await input
                        .getAttribute("placeholder")
                        .catch(() => ""),

                formControlName:
                    await input
                        .getAttribute("formcontrolname")
                        .catch(() => "")
            }
        );
    }

    console.log(
        "=================================================="
    );
}

export async function findLoginUsername(
    page: Page
): Promise<Locator> {

    const selectors = [

        'input[formcontrolname="username"]',
        'input[formcontrolname="userName"]',

        'input[formcontrolname="email"]',
        'input[formcontrolname="loginId"]',
        'input[formcontrolname="userId"]',

        'input[name="username"]',
        'input[name="Username"]',

        'input[name="userName"]',
        'input[name="UserName"]',

        'input[name="email"]',
        'input[name="Email"]',

        'input[name="loginId"]',
        'input[name="LoginId"]',

        'input[name="userId"]',
        'input[name="UserId"]',

        "#username",
        "#Username",

        "#userName",
        "#UserName",

        "#email",
        "#Email",

        "#loginId",
        "#LoginId",

        "#userId",
        "#UserId",

        'input[type="email"]',

        'input[placeholder*="username" i]',
        'input[placeholder*="user name" i]',
        'input[placeholder*="email" i]',
        'input[placeholder*="login" i]',
        'input[placeholder*="user id" i]',
        'input[placeholder*="userid" i]'
    ];

    const start =
        Date.now();

    while (
        Date.now() - start <
        TIMEOUT.element
    ) {

        await closeBlockingApplicationDialogs(
            page
        );

        for (
            const selector of selectors
        ) {

            const locator =
                page
                    .locator(selector)
                    .first();

            if (
                await isVisible(locator) &&
                await isEnabled(locator)
            ) {

                console.log(
                    `[LOGIN] Username found: ${selector}`
                );

                return locator;
            }
        }

        await sleep(
            page,
            300
        );
    }

    const genericInputs =
        page.locator(
            ModuleSelectors.S0054
        );

    const count =
        await genericInputs.count()
            .catch(() => 0);

    for (
        let i = 0;
        i < count;
        i++
    ) {

        const input =
            genericInputs.nth(i);

        if (
            await isVisible(input) &&
            await isEnabled(input)
        ) {

            console.log(
                `[LOGIN] Generic username input found: ${i}`
            );

            return input;
        }
    }

    await debugLoginPage(page);

    throw new Error(
        "Publisher username/email field not found."
    );
}

export async function findLoginPassword(
    page: Page
): Promise<Locator> {

    const selectors = [

        'input[formcontrolname="password"]',
        'input[formcontrolname="Password"]',

        'input[name="password"]',
        'input[name="Password"]',

        "#password",
        "#Password",

        'input[type="password"]',

        'input[placeholder*="password" i]'
    ];

    const start =
        Date.now();

    while (
        Date.now() - start <
        TIMEOUT.element
    ) {

        await closeBlockingApplicationDialogs(
            page
        );

        for (
            const selector of selectors
        ) {

            const locator =
                page
                    .locator(selector)
                    .first();

            if (
                await isVisible(locator) &&
                await isEnabled(locator)
            ) {

                console.log(
                    `[LOGIN] Password found: ${selector}`
                );

                return locator;
            }
        }

        await sleep(
            page,
            300
        );
    }

    await debugLoginPage(page);

    throw new Error(
        "Publisher password field not found."
    );
}

export async function findLoginButton(
    page: Page
): Promise<Locator> {

    const candidates = [

        page.getByRole(
            "button",
            {
                name: /^login$/i
            }
        ),

        page.getByRole(
            "button",
            {
                name: /login/i
            }
        ),

        page.getByText(
            /^login$/i,
            {
                exact: true
            }
        ),

        page.locator(
            ModuleSelectors.S0055
        ),

        page.locator(
            ModuleSelectors.S0042
        ),

        page.locator(
            ModuleSelectors.S0056
        )
    ];

    const start =
        Date.now();

    while (
        Date.now() - start <
        TIMEOUT.element
    ) {

        await closeBlockingApplicationDialogs(
            page
        );

        for (
            const candidate of candidates
        ) {

            const count =
                await candidate.count()
                    .catch(() => 0);

            for (
                let i = 0;
                i < count;
                i++
            ) {

                const button =
                    candidate.nth(i);

                if (
                    await isVisible(button) &&
                    await isEnabled(button)
                ) {

                    return button;
                }
            }
        }

        await sleep(
            page,
            300
        );
    }

    throw new Error(
        "Publisher Login button not found."
    );
}

export async function loginPublisher(
    page: Page
): Promise<void> {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "STEP 1 - DM (Specified Authority) LOGIN "
    );

    console.log(
        "=================================================="
    );

    ensurePageOpen(
        page,
        "Publisher"
    );

    trackPage(page);

    await closeBlockingApplicationDialogs(page);

    await page.goto(
        LOGIN_URL,
        {
            waitUntil: "domcontentloaded",
            timeout: TIMEOUT.navigation
        }
    );

    await waitForApplication(page);

    for (
        let i = 0;
        i < 6;
        i++
    ) {

        await closeBlockingApplicationDialogs(
            page
        );

        await sleep(
            page,
            400
        );
    }

    const username =
        await findLoginUsername(page);

    const password =
        await findLoginPassword(page);

    const storedCredentials = await credentialManager.get(PUBLISHER_LOGIN_ID, "invitedPublisher");

    await fillInput(
        username,
        PUBLISHER_LOGIN_ID,
        "Publisher Login ID"
    );

    await fillInput(
        password,
        storedCredentials.password,
        "Publisher Password"
    );

    const captcha =
        page.locator(
            [
                'input[placeholder*="captcha" i]',
                'input[name*="captcha" i]',
                'input[id*="captcha" i]',
                'input[formcontrolname*="captcha" i]'
            ].join(",")
        ).first();

    if (
        await isVisible(captcha)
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
            "[CAPTCHA] Resume Playwright."
        );

        console.log(
            "=================================================="
        );

        await page.pause();
    }

    const loginButton =
        await findLoginButton(page);

    await safeClick(
        loginButton,
        "Publisher Login"
    );

    console.log(
        "[LOGIN] Waiting for login..."
    );

    const start =
        Date.now();

    while (
        Date.now() - start <
        TIMEOUT.navigation
    ) {

        ensurePageOpen(
            page,
            "Publisher"
        );

        await closeBlockingApplicationDialogs(
            page
        );

        const currentUrl =
            page.url();

        if (
            !isLoginUrl(currentUrl) &&
            isRniUrl(currentUrl)
        ) {

            console.log(
                "[LOGIN] ✓ Login successful."
            );

            console.log(
                "[LOGIN] URL:",
                currentUrl
            );

            return;
        }

        await sleep(
            page,
            400
        );
    }

    const body =
        await page
            .locator(ModuleSelectors.S0001)
            .innerText()
            .catch(() => "");

    const lowerBody =
        body.toLowerCase();

    const indicators = [
        "dashboard",
        "application status",
        "registration",
        "logout",
        "publisher"
    ];

    const appearsLoggedIn =
        indicators.some(
            value =>
                lowerBody.includes(value)
        );

    if (
        appearsLoggedIn &&
        !isLoginUrl(page.url())
    ) {

        console.log(
            "[LOGIN] ✓ Login appears successful."
        );

        return;
    }

    await debugLoginPage(page);

    throw new Error(
        "Publisher login did not complete."
    );
}

export async function openRegistrationList(page: Page): Promise<void> {
    console.log("");
    console.log("==================================================");
    console.log("TITLE VERIFICATION AUTOMATION");
    console.log("==================================================");

    const TITLE_VERIFICATION_URL =
        `${BASE_URL}/#/auth/rni/title-verification/verification-list`;

    const TARGET_TITLE = (process.env.TARGET_TITLE || "tit").trim();
    const SEARCH_PREFIX = TARGET_TITLE.slice(0, 3) || "tit";
    const REASON =
        process.env.REASON || "Approved via Automation";

    const sleep = (ms: number) =>
        new Promise<void>(resolve => setTimeout(resolve, ms));

    const textOf = async (locator: Locator): Promise<string> =>
        (await locator.innerText().catch(() => ""))
            .replace(/\s+/g, " ")
            .trim();

    const bodyText = async (): Promise<string> =>
        (await page.locator(ModuleSelectors.S0001).innerText().catch(() => ""))
            .replace(/\s+/g, " ")
            .trim();

    const dumpPage = async (label: string): Promise<void> => {
        console.log("");
        console.log(`================ ${label} ================`);
        console.log(`URL: ${page.url()}`);
        console.log((await bodyText()).substring(0, 15000));
        console.log("==================================================");
    };

    const safeClickEl = async (
        el: Locator,
        name: string
    ): Promise<boolean> => {
        try {
            await el.scrollIntoViewIfNeeded().catch(() => { });
            await sleep(120);
            await el.click({ timeout: 10000 });
            console.log(`[CLICK] ✓ ${name}`);
            return true;
        } catch {
            try {
                await el.evaluate((e: HTMLElement) => e.click());
                console.log(`[CLICK] ✓ ${name} (DOM)`);
                return true;
            } catch (err) {
                console.log(`[CLICK] ✗ ${name}: ${err}`);
                return false;
            }
        }
    };

    const getDate = (text: string): string | null => {
        const match = text.match(
            /\b(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})\b/
        );
        if (!match) return null;
        return `${match[1].padStart(2, "0")}/${match[2].padStart(2, "0")}/${match[3]}`;
    };

    const dateNumber = (date: string): number => {
        const [dd, mm, yyyy] = date.split("/").map(Number);
        return new Date(yyyy, mm - 1, dd).getTime();
    };

    const openList = async (): Promise<void> => {
        console.log("");
        console.log("STEP 0 - OPEN TITLE VERIFICATION LIST");
        console.log(`TARGET URL: ${TITLE_VERIFICATION_URL}`);

        await page.goto(TITLE_VERIFICATION_URL, {
            waitUntil: "domcontentloaded",
            timeout: 45000
        });

        await sleep(1200);
        await closeBlockingApplicationDialogs(page).catch(() => { });

        console.log(`CURRENT URL: ${page.url()}`);

        if (
            !page.url().includes(
                "/auth/rni/title-verification/verification-list"
            )
        ) {
            throw new Error(`Wrong URL after navigation: ${page.url()}`);
        }
        console.log("Correct title verification URL");
    };

    const scanDates = async (): Promise<string[]> => {
        console.log("");
        console.log("SCANNING ENTIRE PAGE FOR DATES...");

        const found = new Set<string>();
        const text = await bodyText();
        const matches = text.matchAll(
            /\b(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})\b/g
        );

        for (const match of matches) {
            const date =
                `${match[1].padStart(2, "0")}/` +
                `${match[2].padStart(2, "0")}/` +
                `${match[3]}`;
            found.add(date);
        }

        const candidates = page.locator(
            ModuleSelectors.S0057
        );
        const count = await candidates.count().catch(() => 0);

        for (let i = 0; i < Math.min(count, 200); i++) {
            const element = candidates.nth(i);
            if (!(await element.isVisible().catch(() => false))) continue;
            const elementText = await textOf(element);
            if (!elementText || elementText.length > 120) continue;
            const date = getDate(elementText);
            if (date) found.add(date);
        }

        const dates = [...found].sort(
            (a, b) => dateNumber(b) - dateNumber(a)
        );
        console.log(`DATES FOUND: ${dates.length}`);
        console.log(`SEARCH ORDER (latest first): ${dates.join(" -> ")}`);
        return dates;
    };

    const clickDate = async (targetDate: string): Promise<boolean> => {
        console.log("");
        console.log(`SEARCHING DATE: ${targetDate}`);

        const rowSelectors = [
            "table tbody tr",
            ".p-datatable-tbody > tr",
            "[role='row']",
            "mat-row",
            ".mat-mdc-row",
            "tr"
        ];

        for (const rowSel of rowSelectors) {
            const rows = page.locator(rowSel);
            const rowCount = await rows.count().catch(() => 0);

            for (let r = 0; r < rowCount; r++) {
                const row = rows.nth(r);
                if (!(await row.isVisible().catch(() => false))) continue;

                const rowText = await textOf(row);
                const rowDate = getDate(rowText);
                if (rowDate !== targetDate) continue;
                if (rowText.length > 200) continue;

                console.log(`DATE ROW FOUND: "${rowText.substring(0, 120)}"`);

                const actionSelectors = [
                    "a", "button", "[role='button']",
                    "[ptooltip*='View' i]", "[title*='View' i]",
                    "td >> nth=0", "td"
                ];

                for (const asel of actionSelectors) {
                    const acts = row.locator(asel);
                    const ac = await acts.count().catch(() => 0);
                    for (let a = 0; a < ac; a++) {
                        const act = acts.nth(a);
                        if (!(await act.isVisible().catch(() => false))) continue;
                        const at = await textOf(act);
                        if (
                            getDate(at) === targetDate ||
                            at === "" ||
                            /view|open/i.test(at)
                        ) {
                            console.log(`Clicking date action in row: ${asel} text="${at}"`);
                            if (await safeClickEl(act, `Date ${targetDate} (${asel})`)) {
                                await sleep(1500);
                                console.log(`URL AFTER DATE CLICK: ${page.url()}`);
                                return true;
                            }
                        }
                    }
                }

                console.log("Clicking entire date row");
                if (await safeClickEl(row, `Date row ${targetDate}`)) {
                    await sleep(1500);
                    console.log(`URL AFTER DATE CLICK: ${page.url()}`);
                    return true;
                }
            }
        }

        const loose = page.locator(ModuleSelectors.S0058);
        const lc = await loose.count().catch(() => 0);
        for (let i = 0; i < lc; i++) {
            const el = loose.nth(i);
            if (!(await el.isVisible().catch(() => false))) continue;
            const t = await textOf(el);
            if (t !== targetDate && getDate(t) !== targetDate) continue;
            if (t.length > 30) continue;
            console.log(`Fallback date element: "${t}"`);
            if (await safeClickEl(el, `Date fallback ${targetDate}`)) {
                await sleep(1500);
                console.log(`URL AFTER DATE CLICK: ${page.url()}`);
                return true;
            }
        }

        console.log(`DATE NOT CLICKED: ${targetDate}`);
        return false;
    };

    const knownStates = [
        "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar",
        "Chhattisgarh", "Goa", "Gujarat", "Haryana", "Himachal Pradesh",
        "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra",
        "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab",
        "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura",
        "Uttar Pradesh", "Uttarakhand", "West Bengal", "Delhi",
        "Jammu and Kashmir", "Jammu & Kashmir", "Ladakh", "Puducherry",
        "Chandigarh"
    ];

    const clickStateHyperlink = async (): Promise<boolean> => {
        console.log("");
        console.log("FINDING STATE HYPERLINK...");

        await sleep(1500);
        await closeBlockingApplicationDialogs(page).catch(() => { });
        await dumpPage("PAGE AFTER DATE CLICK");

        for (let w = 0; w < 12; w++) {
            const body = await bodyText();
            if (knownStates.some(s => body.includes(s))) break;
            await sleep(400);
        }

        const anchors = page.locator(ModuleSelectors.S0059);
        const ac = await anchors.count().catch(() => 0);
        console.log(`Total <a> on page: ${ac}`);

        for (let i = 0; i < ac; i++) {
            const a = anchors.nth(i);
            if (!(await a.isVisible().catch(() => false))) continue;
            const t = (await textOf(a)).trim();
            if (!t || t.length > 40) continue;

            const stateName = knownStates.find(
                s => s.toLowerCase() === t.toLowerCase()
            );
            if (!stateName) continue;

            console.log(`STATE LINK <a>: "${stateName}" — clicking now`);
            await a.scrollIntoViewIfNeeded().catch(() => { });
            await sleep(200);

            try {
                await a.click({ timeout: 10000 });
                console.log(`[CLICK] ✓ State <a> ${stateName}`);
            } catch {
                try {
                    await a.click({ force: true, timeout: 5000 });
                    console.log(`[CLICK] ✓ State <a> ${stateName} (force)`);
                } catch {
                    await a.evaluate((el: HTMLElement) => el.click());
                    console.log(`[CLICK] ✓ State <a> ${stateName} (DOM)`);
                }
            }

            await sleep(2000);
            console.log(`URL AFTER STATE CLICK: ${page.url()}`);
            console.log(`✅ STATE CLICK SUCCESS: ${stateName}`);
            return true;
        }

        for (const state of knownStates) {
            const roleLink = page.getByRole("link", {
                name: new RegExp(`^${state}$`, "i")
            });
            const rc = await roleLink.count().catch(() => 0);
            for (let i = 0; i < rc; i++) {
                const el = roleLink.nth(i);
                if (!(await el.isVisible().catch(() => false))) continue;
                console.log(`STATE ROLE LINK: "${state}" — clicking now`);
                await el.scrollIntoViewIfNeeded().catch(() => { });
                try {
                    await el.click({ timeout: 10000 });
                } catch {
                    await el.click({ force: true }).catch(async () => {
                        await el.evaluate((e: HTMLElement) => e.click());
                    });
                }
                await sleep(2000);
                console.log(`URL AFTER STATE CLICK: ${page.url()}`);
                console.log(`✅ STATE CLICK SUCCESS: ${state}`);
                return true;
            }
        }

        for (const state of knownStates) {
            const byText = page.getByText(state, { exact: true });
            const tc = await byText.count().catch(() => 0);
            for (let i = 0; i < tc; i++) {
                const el = byText.nth(i);
                if (!(await el.isVisible().catch(() => false))) continue;
                const full = await textOf(el);
                if (full.length > 40) continue;

                let clickable = el;
                const parentLink = el.locator(ModuleSelectors.S0060).first();
                if (
                    (await parentLink.count().catch(() => 0)) &&
                    (await parentLink.isVisible().catch(() => false))
                ) {
                    clickable = parentLink;
                } else {
                    const parentBtn = el.locator(ModuleSelectors.S0061).first();
                    if (
                        (await parentBtn.count().catch(() => 0)) &&
                        (await parentBtn.isVisible().catch(() => false))
                    ) {
                        clickable = parentBtn;
                    }
                }

                console.log(`STATE TEXT/CELL: "${state}" — clicking now`);
                await clickable.scrollIntoViewIfNeeded().catch(() => { });
                try {
                    await clickable.click({ timeout: 10000 });
                } catch {
                    await clickable.click({ force: true }).catch(async () => {
                        await clickable.evaluate((e: HTMLElement) => e.click());
                    });
                }
                await sleep(2000);
                console.log(`URL AFTER STATE CLICK: ${page.url()}`);
                console.log(`✅ STATE CLICK SUCCESS: ${state}`);
                return true;
            }
        }

        console.log("NO STATE HYPERLINK FOUND / CLICK FAILED");
        await dumpPage("STATE CLICK FAILED");
        return false;
    };

    const clickRadioIfPresent = async (): Promise<boolean> => {
        console.log("");
        console.log("STEP - CHECKBOX");
        console.log("Waiting for verification checkbox...");

        const checkbox = page.locator(ModuleSelectors.S0062);
        try {
            await checkbox.waitFor({ state: "visible", timeout: 15000 });
            console.log("✅ Checkbox found: #mat-mdc-checkbox-0-input");
            if (await checkbox.isChecked()) {
                console.log("✅ Checkbox is already checked");
                return true;
            }
            await checkbox.check({ force: true, timeout: 5000 });
            await page.waitForTimeout(300);
            if (await checkbox.isChecked()) {
                console.log("✅ Checkbox checked successfully");
                return true;
            }
            console.log("❌ Checkbox click completed but it is not checked");
            return false;
        } catch (error) {
            console.log("❌ Checkbox failed:", error);
            return false;
        }
    };

    const openActionDropdownAndVerify = async (): Promise<boolean> => {
        console.log("");
        console.log("STEP - ACTION DROPDOWN → VERIFY");

        const actionTriggerSelectors = [
            "button:has-text('Action')",
            "button:has-text('Actions')",
            "a:has-text('Action')",
            "a:has-text('Actions')",
            "[role='button']:has-text('Action')",
            "[aria-label*='Action' i]",
            "[title*='Action' i]",
            "[ptooltip*='Action' i]",
            "button.p-button:has-text('Action')",
            ".p-dropdown:has-text('Action')",
            "mat-select",
            ".mat-mdc-select",
            "[role='combobox']",
            ".p-dropdown",
            ".p-menu-button",
            "button:has(.pi-ellipsis-v)",
            "button:has(.pi-bars)",
            "button:has(.pi-cog)",
            "i.pi-ellipsis-v",
            "i.pi-bars"
        ];

        let opened = false;

        for (const sel of actionTriggerSelectors) {
            const triggers = page.locator(sel);
            const n = await triggers.count().catch(() => 0);
            for (let i = 0; i < n; i++) {
                const trigger = triggers.nth(i);
                if (!(await trigger.isVisible().catch(() => false))) continue;

                const t = (
                    await textOf(trigger) +
                    " " +
                    ((await trigger.getAttribute("aria-label").catch(() => "")) || "") +
                    " " +
                    ((await trigger.getAttribute("title").catch(() => "")) || "") +
                    " " +
                    ((await trigger.getAttribute("ptooltip").catch(() => "")) || "")
                ).toLowerCase();

                const looksLikeAction =
                    t.includes("action") ||
                    sel.includes("ellipsis") ||
                    sel.includes("bars") ||
                    sel.includes("cog") ||
                    sel.includes("p-menu");

                if (!looksLikeAction && !sel.toLowerCase().includes("action")) {
                    if (
                        !sel.includes("mat-select") &&
                        !sel.includes("combobox") &&
                        !sel.includes("p-dropdown")
                    ) continue;
                }

                console.log(`Trying Action trigger: ${sel} #${i} text="${t.trim()}"`);
                if (await safeClickEl(trigger, `Action trigger ${sel}`)) {
                    opened = true;
                    await sleep(700);
                    break;
                }
            }
            if (opened) break;
        }

        if (!opened) {
            console.log("⚠️ Action dropdown trigger not found — trying direct Verify");
        } else {
            console.log("✅ Action dropdown opened");
        }

        const verifyOptionSelectors = [
            "[role='menuitem']:has-text('Verify')",
            "[role='option']:has-text('Verify')",
            "mat-option:has-text('Verify')",
            ".mat-mdc-option:has-text('Verify')",
            ".p-menuitem:has-text('Verify')",
            ".p-dropdown-item:has-text('Verify')",
            ".p-menu-list :has-text('Verify')",
            "li:has-text('Verify')",
            "a:has-text('Verify')",
            "button:has-text('Verify')",
            "span:has-text('Verify')",
            "div:has-text('Verify')"
        ];

        for (const sel of verifyOptionSelectors) {
            const opts = page.locator(sel);
            const n = await opts.count().catch(() => 0);
            for (let i = 0; i < n; i++) {
                const opt = opts.nth(i);
                if (!(await opt.isVisible().catch(() => false))) continue;
                const t = (await textOf(opt)).trim();
                if (!/^verify$/i.test(t) && t.toLowerCase() !== "verify") {
                    if (!(t.length <= 20 && t.toLowerCase().includes("verify"))) continue;
                }
                console.log(`VERIFY option found via ${sel}: "${t}"`);
                if (await safeClickEl(opt, `Verify option "${t}"`)) {
                    await sleep(1000);
                    console.log("✅ VERIFY selected from Action dropdown");
                    return true;
                }
            }
        }

        console.log("❌ Verify not found in Action dropdown or page");
        return false;
    };

    const clickForward = async (): Promise<boolean> => {
        console.log("");
        console.log("STEP - FORWARD");

        await sleep(500);
        await closeBlockingApplicationDialogs(page).catch(() => { });

        const allBtns = page.locator(
            ModuleSelectors.S0063
        );
        const btnCount = await allBtns.count().catch(() => 0);
        console.log(`Visible controls to scan for Forward: ${btnCount}`);

        const candidates: { el: Locator; label: string; score: number }[] = [];

        for (let i = 0; i < Math.min(btnCount, 80); i++) {
            const el = allBtns.nth(i);
            if (!(await el.isVisible().catch(() => false))) continue;

            const text = (await textOf(el)).toLowerCase().trim();
            const value = ((await el.getAttribute("value").catch(() => "")) ?? "").toLowerCase();
            const aria = ((await el.getAttribute("aria-label").catch(() => "")) ?? "").toLowerCase();
            const title = ((await el.getAttribute("title").catch(() => "")) ?? "").toLowerCase();
            const blob = `${text} ${value} ${aria} ${title}`.trim();

            if (!blob || blob.length > 60) continue;
            console.log(`  btn[${i}]: "${blob}"`);

            let score = 0;
            if (/\bforward\b/.test(blob)) score = 100;
            else if (/\bnext\b/.test(blob)) score = 80;
            else if (/\bproceed\b/.test(blob)) score = 75;
            else if (/\bsubmit\b/.test(blob)) score = 70;

            if (score > 0) candidates.push({ el, label: blob, score });
        }

        candidates.sort((a, b) => b.score - a.score);

        for (const c of candidates) {
            console.log(`Trying Forward candidate (score ${c.score}): "${c.label}"`);
            if (await safeClickEl(c.el, `Forward "${c.label}"`)) {
                await sleep(1200);
                console.log("✅ FORWARD CLICKED");
                return true;
            }
            try {
                await c.el.evaluate((e: HTMLElement) => e.click());
                console.log(`[CLICK] ✓ Forward "${c.label}" (DOM force)`);
                await sleep(1200);
                return true;
            } catch { /* next */ }
        }

        console.log("❌ FORWARD BUTTON NOT FOUND");
        return false;
    };

    const handleForwardDialog = async (): Promise<void> => {
        console.log("");
        console.log("STEP 9/10/11 - FORWARD DIALOG (Designation + Employee)");

        const dialogSelectors = [
            ".p-dialog:visible",
            ".p-confirm-dialog:visible",
            ".mat-mdc-dialog-container:visible",
            ".mat-dialog-container:visible",
            "[role='dialog']:visible",
            ".cdk-overlay-pane:visible"
        ];

        let dialog: Locator | null = null;

        for (let attempt = 0; attempt < 20; attempt++) {
            for (const sel of dialogSelectors) {
                const d = page.locator(sel).first();
                if ((await d.count().catch(() => 0)) > 0 &&
                    (await d.isVisible().catch(() => false))) {
                    const t = await textOf(d);
                    if (
                        /designation|employee|forward|select|officer/i.test(t) ||
                        attempt > 8
                    ) {
                        dialog = d;
                        console.log(`Dialog found via ${sel} (attempt ${attempt})`);
                        break;
                    }
                }
            }
            if (dialog) break;
            await sleep(300);
        }

        if (!dialog) {
            for (const sel of dialogSelectors) {
                const d = page.locator(sel).first();
                if ((await d.count().catch(() => 0)) > 0 &&
                    (await d.isVisible().catch(() => false))) {
                    dialog = d;
                    console.log(`Dialog found (fallback) via ${sel}`);
                    break;
                }
            }
        }

        if (!dialog) {
            await dumpPage("NO FORWARD DIALOG FOUND");
            throw new Error("❌ Forward dialog not found after clicking Forward");
        }

        await sleep(500);
        console.log(`Dialog text preview: "${(await textOf(dialog)).substring(0, 200)}"`);

        console.log("");
        console.log("Selecting DESIGNATION (2nd option) inside dialog...");

        const desigTriggers = dialog.locator(
            ModuleSelectors.S0064
        );
        let desigCount = await desigTriggers.count().catch(() => 0);
        console.log(`Dropdowns inside dialog: ${desigCount}`);

        let desigOpened = false;
        for (let i = 0; i < desigCount; i++) {
            const dd = desigTriggers.nth(i);
            if (!(await dd.isVisible().catch(() => false))) continue;

            const nearby = await dd
                .evaluate((el: HTMLElement) => {
                    return (
                        el.closest(
                            "div, mat-form-field, .field, .p-field, .form-group, td, th, label"
                        )?.textContent || el.textContent || ""
                    )
                        .replace(/\s+/g, " ")
                        .trim()
                        .slice(0, 100);
                })
                .catch(() => "");

            console.log(`  Dialog dropdown ${i}: "${nearby}"`);

            if (/designation|desig|role|post/i.test(nearby) || i === 0) {
                await dd.click({ force: true, timeout: 5000 }).catch(async () => {
                    await dd.evaluate((e: HTMLElement) => e.click());
                });
                console.log(`✅ Designation dropdown opened (dialog index ${i})`);
                desigOpened = true;
                break;
            }
        }

        if (!desigOpened && desigCount > 0) {
            await desigTriggers.first().click({ force: true }).catch(async () => {
                await desigTriggers.first().evaluate((e: HTMLElement) => e.click());
            });
            console.log("✅ Designation dropdown opened (first in dialog)");
            desigOpened = true;
        }

        if (!desigOpened) {
            await dumpPage("DESIGNATION IN DIALOG NOT FOUND");
            throw new Error("❌ Designation dropdown not found inside forward dialog");
        }

        await sleep(400);

        let optLocator = page.locator(
            ModuleSelectors.S0065
        );
        let optCount = 0;
        for (let w = 0; w < 15; w++) {
            optCount = await optLocator.count().catch(() => 0);
            if (optCount >= 2) break;
            await sleep(250);
        }

        console.log(`Designation options available (${optCount}):`);
        for (let i = 0; i < optCount; i++) {
            console.log(`  [${i}] ${await textOf(optLocator.nth(i))}`);
        }

        if (optCount < 2) {
            await dumpPage("DESIGNATION OPTIONS < 2");
            throw new Error(`❌ Need ≥2 designation options, found ${optCount}`);
        }

        let chosenDesig = -1;

        for (let i = 0; i < optCount; i++) {
            const t = (await textOf(optLocator.nth(i))).trim();

            if (t.toLowerCase() === "press registrar general") {
                chosenDesig = i;
                break;
            }
        }

        if (chosenDesig === -1) {
            throw new Error('❌ "Press Registrar General" designation not found');
        }

        const desigText = await textOf(optLocator.nth(chosenDesig));
        console.log(`Selecting designation option [${chosenDesig}]: "${desigText}"`);

        await optLocator.nth(chosenDesig).click({ force: true }).catch(async () => {
            await optLocator.nth(chosenDesig).evaluate((e: HTMLElement) => e.click());
        });

        console.log("✅ DESIGNATION SELECTED");
        await sleep(600);

        console.log("");
        console.log("Selecting EMPLOYEE (2nd option) inside dialog...");

        const empTriggers = dialog.locator(
            ModuleSelectors.S0064
        );
        let empDdCount = 0;
        for (let w = 0; w < 12; w++) {
            empDdCount = await empTriggers.count().catch(() => 0);
            if (empDdCount >= 1) break;
            await sleep(300);
        }
        console.log(`Dropdowns in dialog after designation: ${empDdCount}`);

        let empOpened = false;
        for (let i = 0; i < empDdCount; i++) {
            const dd = empTriggers.nth(i);
            if (!(await dd.isVisible().catch(() => false))) continue;

            const nearby = await dd
                .evaluate((el: HTMLElement) => {
                    return (
                        el.closest(
                            "div, mat-form-field, .field, .p-field, .form-group, td, th, label"
                        )?.textContent || el.textContent || ""
                    )
                        .replace(/\s+/g, " ")
                        .trim()
                        .slice(0, 100);
                })
                .catch(() => "");

            console.log(`  Dialog dropdown ${i}: "${nearby}"`);

            const looksEmp = /employee|emp|officer|name|user|staff/i.test(nearby);
            if (looksEmp || i === 1) {
                await dd.click({ force: true, timeout: 5000 }).catch(async () => {
                    await dd.evaluate((e: HTMLElement) => e.click());
                });
                console.log(`✅ Employee dropdown opened (dialog index ${i})`);
                empOpened = true;
                break;
            }
        }

        if (!empOpened && empDdCount > 0) {
            for (let i = empDdCount - 1; i >= 0; i--) {
                const dd = empTriggers.nth(i);
                if (!(await dd.isVisible().catch(() => false))) continue;
                await dd.click({ force: true }).catch(async () => {
                    await dd.evaluate((e: HTMLElement) => e.click());
                });
                console.log(`✅ Employee dropdown opened (fallback index ${i})`);
                empOpened = true;
                break;
            }
        }

        if (!empOpened) {
            await dumpPage("EMPLOYEE IN DIALOG NOT FOUND");
            throw new Error("❌ Employee dropdown not found inside forward dialog");
        }

        await sleep(400);

        optLocator = page.locator(
            ModuleSelectors.S0065
        );
        optCount = 0;
        for (let w = 0; w < 15; w++) {
            optCount = await optLocator.count().catch(() => 0);
            if (optCount >= 2) break;
            await sleep(250);
        }

        console.log(`Employee options available (${optCount}):`);
        for (let i = 0; i < optCount; i++) {
            console.log(`  [${i}] ${await textOf(optLocator.nth(i))}`);
        }

        if (optCount < 2) {
            await dumpPage("EMPLOYEE OPTIONS < 2");
            throw new Error(`❌ Need ≥2 employee options, found ${optCount}`);
        }

        let chosenEmp = 1;
        for (let i = 1; i < optCount; i++) {
            const t = (await textOf(optLocator.nth(i))).trim();
            if (t && !/^--?\s*select/i.test(t) && t.length > 0) {
                chosenEmp = i;
                break;
            }
        }

        const empText = await textOf(optLocator.nth(chosenEmp));
        console.log(`Selecting employee option [${chosenEmp}]: "${empText}"`);
        await optLocator.nth(chosenEmp).click({ force: true }).catch(async () => {
            await optLocator.nth(chosenEmp).evaluate((e: HTMLElement) => e.click());
        });
        console.log("✅ EMPLOYEE SELECTED");
        await sleep(500);

        console.log("");
        console.log("Confirming forward dialog...");

        const confirmLabels = ["ok", "yes", "confirm", "submit", "proceed", "forward", "save"];
        const dialogBtns = dialog.locator(
            ModuleSelectors.S0066
        );
        const bc = await dialogBtns.count().catch(() => 0);

        let confirmed = false;
        for (let i = 0; i < bc; i++) {
            const b = dialogBtns.nth(i);
            if (!(await b.isVisible().catch(() => false))) continue;
            const t = (await textOf(b)).toLowerCase().trim();
            console.log(`  Dialog button: "${t}"`);
            if (confirmLabels.some(l => t === l || t.includes(l))) {
                if (await safeClickEl(b, `Dialog confirm "${t}"`)) {
                    confirmed = true;
                    await sleep(1000);
                    break;
                }
            }
        }

        if (!confirmed) {
            for (const label of ["OK", "Yes", "Confirm", "Submit", "Proceed"]) {
                const byRole = page.getByRole("button", {
                    name: new RegExp(`^${label}$`, "i")
                });
                const n = await byRole.count().catch(() => 0);
                for (let i = 0; i < n; i++) {
                    const b = byRole.nth(i);
                    if (!(await b.isVisible().catch(() => false))) continue;
                    if (await safeClickEl(b, label)) {
                        confirmed = true;
                        await sleep(1000);
                        break;
                    }
                }
                if (confirmed) break;
            }
        }

        if (!confirmed) {
            console.log("⚠️ No confirm button clicked — dialog may auto-close or need manual OK");
        } else {
            console.log("✅ Forward dialog confirmed");
        }
    };

    await openList();

    console.log("");
    console.log("STEP 1 - WAIT FOR DATA");

    let dates: string[] = [];
    for (let attempt = 1; attempt <= 25; attempt++) {
        await closeBlockingApplicationDialogs(page).catch(() => { });
        dates = await scanDates();
        if (dates.length > 0) break;
        console.log(`Waiting for data ${attempt}/25`);
        await sleep(200);
    }

    if (!dates.length) {
        await dumpPage("NO DATES FOUND");
        await page.pause();
        return;
    }

    console.log("");
    console.log("STEP 2 - LATEST DATE -> STATE");

    let selectedDate = "";
    let stateClicked = false;

    for (const date of dates) {
        console.log("");
        console.log("--------------------------------------------------");
        console.log(`TRYING DATE: ${date}`);
        console.log("--------------------------------------------------");

        if (
            !page.url().includes(
                "/auth/rni/title-verification/verification-list"
            )
        ) {
            await openList();
        }

        await sleep(200);
        const opened = await clickDate(date);
        if (!opened) {
            console.log(`Could not click date: ${date}`);
            continue;
        }

        const stateOpened = await clickStateHyperlink();
        if (!stateOpened) {
            console.log(`No state found for date: ${date}`);
            await openList();
            continue;
        }

        selectedDate = date;
        stateClicked = true;
        console.log("");
        console.log("DATE + STATE SUCCESS");
        console.log(`SELECTED DATE: ${selectedDate}`);
        console.log(`CURRENT URL: ${page.url()}`);
        break;
    }

    if (!stateClicked) {
        console.log("DATE -> STATE FLOW FAILED");
        await dumpPage("FINAL DATE STATE DEBUG");
        await page.pause();
        return;
    }

    console.log("");
    console.log("STEP 3 - WAIT FOR DETAILS PAGE");

    let detailsReached = false;
    for (let i = 0; i < 30; i++) {
        const url = page.url();
        if (
            url.includes("verification-details") ||
            url.includes("title-verification")
        ) {
            detailsReached = true;
            break;
        }
        const hasControls =
            (await page
                .locator(
                    ModuleSelectors.S0067
                )
                .count()
                .catch(() => 0)) > 0;
        if (hasControls) {
            detailsReached = true;
            break;
        }
        await sleep(500);
    }

    console.log(`DETAILS URL: ${page.url()}`);
    if (!detailsReached) {
        console.log("DETAILS PAGE NOT REACHED");
        await dumpPage("DETAILS PAGE DEBUG");
        await page.pause();
        return;
    }

    console.log("VERIFICATION DETAILS PAGE OPENED");
    await page.waitForLoadState("domcontentloaded").catch(() => { });
    await sleep(1200);
    await dumpPage("VERIFICATION DETAILS");

    await clickRadioIfPresent();

    console.log("");
    console.log("STEP 5 - TITLE SEARCH");
    console.log(`TARGET TITLE: ${TARGET_TITLE}`);
    console.log(`SEARCH PREFIX: ${SEARCH_PREFIX}`);

    const inputs = page.locator(
        ModuleSelectors.S0068
    );
    const inputCount = await inputs.count().catch(() => 0);
    let titleInput: Locator | null = null;

    for (let i = 0; i < inputCount; i++) {
        const input = inputs.nth(i);
        if (
            !(await input.isVisible().catch(() => false)) ||
            !(await input.isEnabled().catch(() => false))
        ) continue;

        const info = (
            `${await input.getAttribute("name").catch(() => "")} ` +
            `${await input.getAttribute("id").catch(() => "")} ` +
            `${await input.getAttribute("placeholder").catch(() => "")} ` +
            `${await input.getAttribute("aria-label").catch(() => "")} ` +
            `${await input.getAttribute("formcontrolname").catch(() => "")}`
        ).toLowerCase();

        console.log(`INPUT ${i}: ${info}`);
        if (
            info.includes("title") ||
            info.includes("reference") ||
            info.includes("search") ||
            info.includes("name")
        ) {
            titleInput = input;
            break;
        }
    }

    if (!titleInput) {
        for (let i = 0; i < inputCount; i++) {
            const input = inputs.nth(i);
            if (
                (await input.isVisible().catch(() => false)) &&
                (await input.isEnabled().catch(() => false))
            ) {
                titleInput = input;
                console.log(`Using fallback input ${i}`);
                break;
            }
        }
    }

    if (titleInput) {
        console.log("TITLE SEARCH INPUT FOUND");
        await titleInput.click({ force: true }).catch(() => { });
        await titleInput.fill("");
        await titleInput.type(SEARCH_PREFIX, { delay: 50 });
        console.log(`FILLED TITLE SEARCH: ${SEARCH_PREFIX}`);
        await sleep(1200);
        await sleep(800);

        const suggestionSelectors = [
            "[role='option']",
            "mat-option",
            ".mat-mdc-option",
            ".p-autocomplete-item",
            ".p-autocomplete-items li",
            ".autocomplete-item",
            ".ng-option",
            "ul.p-autocomplete-items li",
            ".cdk-overlay-pane [role='option']",
            ".cdk-overlay-pane mat-option"
        ];

        let picked = false;
        for (const sel of suggestionSelectors) {
            const suggestions = page.locator(sel);
            const suggestionCount = await suggestions.count().catch(() => 0);
            for (let i = 0; i < suggestionCount; i++) {
                const suggestion = suggestions.nth(i);
                if (!(await suggestion.isVisible().catch(() => false))) continue;
                const sText = await textOf(suggestion);
                if (!sText || sText.length > 200) continue;
                console.log(`SUGGESTION ${i}: "${sText}"`);
                const matches = sText.toLowerCase().includes(SEARCH_PREFIX.toLowerCase());
                if (matches || i === 0) {
                    console.log(matches ? `MATCHING TITLE: ${sText}` : `FIRST SUGGESTION: ${sText}`);
                    if (await safeClickEl(suggestion, `Suggestion "${sText}"`)) {
                        picked = true;
                        await sleep(900);
                        break;
                    }
                }
            }
            if (picked) break;
        }

        if (!picked) {
            await titleInput.press("ArrowDown").catch(() => { });
            await sleep(250);
            await titleInput.press("Enter").catch(() => { });
            console.log("Tried ArrowDown+Enter for first suggestion");
            await sleep(700);
        }
    } else {
        console.log("TITLE SEARCH INPUT NOT FOUND");
    }

    const verified = await openActionDropdownAndVerify();
    if (!verified) {
        await dumpPage("ACTION/VERIFY DEBUG");
    }

    console.log("");
    console.log("STEP 7 - REASON FOR ACTION");

    let reasonFilled = false;
    const textareas = page.locator(ModuleSelectors.S0069);
    const textareaCount = await textareas.count().catch(() => 0);

    for (let i = 0; i < textareaCount; i++) {
        const textarea = textareas.nth(i);
        if (
            !(await textarea.isVisible().catch(() => false)) ||
            !(await textarea.isEnabled().catch(() => false))
        ) continue;
        console.log(`TEXTAREA ${i}`);
        await textarea.fill(REASON);
        reasonFilled = true;
        console.log("REASON FILLED");
        break;
    }

    if (!reasonFilled) {
        console.log("Reason field not found — continuing");
    }

    console.log("");
    console.log("STEP 8 - FORWARD");

    await sleep(800);
    await closeBlockingApplicationDialogs(page).catch(() => { });

    let forwarded = await clickForward();
    if (!forwarded) {
        console.log("Forward not found — waiting 1.5s and retrying...");
        await sleep(1500);
        forwarded = await clickForward();
    }

    if (!forwarded) {
        console.log("❌ FORWARD FAILED");
        await dumpPage("FORWARD DEBUG");
        await page.pause();
        return;
    }
    console.log("FORWARD CLICKED");

    await handleForwardDialog();

    console.log("");
    console.log("==================================================");
    console.log("FLOW COMPLETED");
    console.log(`DATE: ${selectedDate}`);
    console.log(`URL: ${page.url()}`);
    console.log(`REASON FILLED: ${reasonFilled}`);
    console.log("BROWSER KEPT OPEN");
    console.log("==================================================");

    await dumpPage("FINAL PAGE");
    await page.pause();
}

export async function openDmApplicationList(page: Page): Promise<void> {

    console.log("");
    console.log("==================================================");
    console.log("DM REGISTRATION APPROVAL + E-SIGN AUTOMATION");
    console.log("==================================================");

    const REGISTRATION_LIST_URL =
        `${BASE_URL}/#/auth/dm/registration/registration-list`;

    const APPROVAL_COMMENT =
        "approved via automation";

    const sleep = async (ms: number): Promise<void> => {
        await new Promise<void>(resolve =>
            setTimeout(resolve, ms)
        );
    };

    const textOf = async (
        locator: Locator
    ): Promise<string> => {

        return (
            await locator
                .innerText()
                .catch(() => "")
        )
            .replace(/\s+/g, " ")
            .trim();
    };

    const bodyText = async (): Promise<string> => {

        return (
            await page
                .locator(ModuleSelectors.S0001)
                .innerText()
                .catch(() => "")
        )
            .replace(/\s+/g, " ")
            .trim();
    };

    const dumpPage = async (
        label: string
    ): Promise<void> => {

        console.log("");
        console.log(
            `================ ${label} ================`
        );

        console.log(
            `URL: ${page.url()}`
        );

        const body =
            await bodyText();

        console.log(
            body.substring(0, 15000)
        );

        console.log(
            "=================================================="
        );
    };

    const safeClickEl = async (
        locator: Locator,
        name: string
    ): Promise<boolean> => {

        try {

            await locator
                .scrollIntoViewIfNeeded()
                .catch(() => {});

            await sleep(150);

            await locator.click({
                timeout: 10000
            });

            console.log(
                `[CLICK] ✓ ${name}`
            );

            return true;

        } catch {

            console.log(
                `[CLICK] Normal click failed: ${name}`
            );

            try {

                await locator.click({
                    force: true,
                    timeout: 5000
                });

                console.log(
                    `[CLICK] ✓ ${name} (force)`
                );

                return true;

            } catch {

                try {

                    await locator.evaluate(
                        (element: HTMLElement) => {
                            element.click();
                        }
                    );

                    console.log(
                        `[CLICK] ✓ ${name} (DOM)`
                    );

                    return true;

                } catch (error) {

                    console.log(
                        `[CLICK] ✗ ${name}: ${error}`
                    );

                    return false;
                }
            }
        }
    };

    const isRealRegistrationRow =
        async (
            row: Locator
        ): Promise<boolean> => {

            if (
                !(await row
                    .isVisible()
                    .catch(() => false))
            ) {
                return false;
            }

            const rowText =
                (
                    await row
                        .innerText()
                        .catch(() => "")
                )
                    .replace(/\s+/g, " ")
                    .trim();

            if (!rowText) {
                return false;
            }

            if (
                /^no record found$/i.test(rowText) ||
                /^no records found$/i.test(rowText) ||
                /no data available/i.test(rowText) ||
                /no results found/i.test(rowText)
            ) {
                return false;
            }

            if (
                /registration number.*application number/i
                    .test(rowText) ||
                /^sr\.?\s*no/i.test(rowText)
            ) {
                return false;
            }

            const viewCount =
                await row
                    .locator(
                        [
                            'i[ptooltip="View"]',
                            '[ptooltip="View"]',
                            '[title="View"]',
                            '[aria-label="View"]',
                            "i.pi-eye",
                            ".pi-eye",
                            "button:has(i.pi-eye)",
                            "a:has(i.pi-eye)"
                        ].join(",")
                    )
                    .count()
                    .catch(() => 0);

            return (
                viewCount > 0 ||
                /\b20\d{2}\b/.test(rowText) ||
                /registration/i.test(rowText) ||
                /new registration/i.test(rowText) ||
                /renewal/i.test(rowText) ||
                /pending/i.test(rowText)
            );
        };

    console.log("");
    console.log(
        "STEP 1 - OPEN DM REGISTRATION LIST"
    );

    await page.goto(
        REGISTRATION_LIST_URL,
        {
            waitUntil: "domcontentloaded",
            timeout: 45000
        }
    );

    await sleep(1500);

    console.log(
        `CURRENT URL: ${page.url()}`
    );

    if (
        !page.url().includes(
            "/auth/dm/registration/registration-list"
        )
    ) {

        throw new Error(
            `DM Registration List did not open. URL: ${page.url()}`
        );
    }

    console.log(
        "✅ DM Registration List opened"
    );

    console.log("");
    console.log(
        "STEP 2 - WAIT FOR REAL REGISTRATION DATA"
    );

    const rowSelectors = [
        "table tbody tr",
        ".p-datatable-tbody > tr",
        "mat-row",
        ".mat-mdc-row",
        "[role='row']"
    ];

    let dataRows: Locator | null = null;
    let realRowCount = 0;

    for (
        let attempt = 1;
        attempt <= 30;
        attempt++
    ) {

        dataRows = null;
        realRowCount = 0;

        for (
            const selector of rowSelectors
        ) {

            const rows =
                page.locator(selector);

            const count =
                await rows.count()
                    .catch(() => 0);

            if (count === 0) {
                continue;
            }

            let validCount = 0;

            for (
                let i = 0;
                i < count;
                i++
            ) {

                if (
                    await isRealRegistrationRow(
                        rows.nth(i)
                    )
                ) {
                    validCount++;
                }
            }

            if (validCount > 0) {

                dataRows = rows;
                realRowCount = validCount;

                console.log(
                    `Rows selector: ${selector}`
                );

                break;
            }
        }

        if (
            dataRows &&
            realRowCount > 0
        ) {
            break;
        }

        console.log(
            `Waiting for real registration records ${attempt}/30`
        );

        await sleep(500);
    }

    console.log(
        `REAL REGISTRATION ROWS FOUND: ${realRowCount}`
    );

    if (
        !dataRows ||
        realRowCount === 0
    ) {

        await dumpPage(
            "NO REAL REGISTRATION DATA"
        );

        throw new Error(
            "❌ No real DM registration records found."
        );
    }

    console.log("");
    console.log(
        "STEP 3 - SCAN ALL REAL REGISTRATION ROWS"
    );

    const viewSelectors = [
        'i[ptooltip="View"]',
        '[ptooltip="View"]',
        '[title="View"]',
        '[aria-label="View"]',
        "i.pi-eye",
        ".pi-eye",
        "button:has(i.pi-eye)",
        "a:has(i.pi-eye)"
    ];

    let firstViewRow: Locator | null = null;
    let firstViewRowIndex = -1;

    const totalRows =
        await dataRows.count()
            .catch(() => 0);

    let realPrinted = 0;

    for (
        let i = 0;
        i < totalRows;
        i++
    ) {

        const row =
            dataRows.nth(i);

        if (
            !(await isRealRegistrationRow(row))
        ) {
            continue;
        }

        realPrinted++;

        const rowText =
            await textOf(row);

        console.log(
            `ROW ${realPrinted}: ${rowText}`
        );

        let foundView = false;

        for (
            const selector of viewSelectors
        ) {

            const views =
                row.locator(selector);

            const count =
                await views.count()
                    .catch(() => 0);

            for (
                let v = 0;
                v < count;
                v++
            ) {

                const view =
                    views.nth(v);

                if (
                    !(await view
                        .isVisible()
                        .catch(() => false))
                ) {
                    continue;
                }

                console.log(
                    `  ✓ VIEW FOUND: ${selector}`
                );

                firstViewRow =
                    row;

                firstViewRowIndex =
                    i;

                foundView = true;

                break;
            }

            if (foundView) {
                break;
            }
        }

        if (foundView) {
            break;
        }
    }

    console.log("");
    console.log(
        "STEP 4 - CLICK FIRST VIEW"
    );

    if (
        !firstViewRow ||
        firstViewRowIndex < 0
    ) {

        await dumpPage(
            "VIEW NOT FOUND"
        );

        throw new Error(
            "❌ No View action found."
        );
    }

    console.log(
        `FIRST REAL VIEW ROW: ${firstViewRowIndex + 1}`
    );

    let viewClicked = false;

    for (
        const selector of viewSelectors
    ) {

        const views =
            firstViewRow.locator(selector);

        const count =
            await views.count()
                .catch(() => 0);

        for (
            let i = 0;
            i < count;
            i++
        ) {

            const view =
                views.nth(i);

            if (
                !(await view
                    .isVisible()
                    .catch(() => false))
            ) {
                continue;
            }

            if (
                await safeClickEl(
                    view,
                    `View - row ${firstViewRowIndex + 1}`
                )
            ) {

                viewClicked = true;
                break;
            }
        }

        if (viewClicked) {
            break;
        }
    }

    if (!viewClicked) {

        throw new Error(
            "❌ Could not click View."
        );
    }

    await sleep(1500);

    console.log(
        `URL AFTER VIEW: ${page.url()}`
    );

    console.log(
        "✅ FIRST REGISTRATION RECORD OPENED"
    );

    console.log("");
    console.log(
        "STEP 5 - WAIT FOR REGISTRATION DETAILS"
    );

    let detailsReady = false;

    for (
        let attempt = 1;
        attempt <= 30;
        attempt++
    ) {

        const commentCount =
            await page
                .locator(
                    ModuleSelectors.S0070
                )
                .count()
                .catch(() => 0);

        const selectCount =
            await page
                .locator(ModuleSelectors.S0071)
                .count()
                .catch(() => 0);

        if (
            commentCount > 0 ||
            selectCount > 0
        ) {

            detailsReady = true;
            break;
        }

        await sleep(500);
    }

    if (!detailsReady) {

        await dumpPage(
            "REGISTRATION DETAILS NOT READY"
        );

        throw new Error(
            "❌ Registration details not detected."
        );
    }

    console.log(
        "✅ Registration Details page detected"
    );

    console.log("");
    console.log(
        "STEP 6 - SCROLL DOWN AND FIND APPROVAL SECTION"
    );

    for (
        let i = 0;
        i < 30;
        i++
    ) {

        await page.mouse
            .wheel(0, 800)
            .catch(() => {});

        await sleep(200);
    }

    await page.evaluate(() => {

        window.scrollTo({
            top: document.body.scrollHeight,
            behavior: "instant"
        });

        const elements =
            Array.from(
                document.querySelectorAll("*")
            );

        for (
            const element of elements
        ) {

            const html =
                element as HTMLElement;

            if (
                html.scrollHeight >
                html.clientHeight + 200
            ) {

                html.scrollTop =
                    html.scrollHeight;
            }
        }

    }).catch(() => {});

    await sleep(700);

    console.log(
        "✅ Page scrolled to approval section"
    );

    console.log("");
    console.log(
        'STEP 7 - FIND AND SELECT "NO OBJECTION"'
    );

    let noObjectionSelected = false;

    const matSelects =
        page.locator(ModuleSelectors.S0071);

    const matSelectCount =
        await matSelects.count()
            .catch(() => 0);

    console.log(
        `Visible mat-select dropdowns found: ${matSelectCount}`
    );

    for (
        let i = 0;
        i < matSelectCount;
        i++
    ) {

        const select =
            matSelects.nth(i);

        if (
            !(await select
                .isVisible()
                .catch(() => false))
        ) {
            continue;
        }

        if (
            !(await select
                .isEnabled()
                .catch(() => false))
        ) {
            continue;
        }

        const currentText =
            await textOf(select);

        console.log(
            `Checking dropdown #${i + 1}: "${currentText}"`
        );

        if (
            /^No Objection$/i.test(
                currentText
            )
        ) {

            noObjectionSelected = true;

            console.log(
                '✅ "No Objection" already selected'
            );

            break;
        }

        if (
            !(await safeClickEl(
                select,
                `Dropdown #${i + 1}`
            ))
        ) {
            continue;
        }

        await sleep(400);

        const options =
            page.locator(
                [
                    ".cdk-overlay-container mat-option",
                    ".cdk-overlay-container [role='option']",
                    "mat-option",
                    "[role='option']"
                ].join(",")
            );

        const optionCount =
            await options.count()
                .catch(() => 0);

        for (
            let j = 0;
            j < optionCount;
            j++
        ) {

            const option =
                options.nth(j);

            if (
                !(await option
                    .isVisible()
                    .catch(() => false))
            ) {
                continue;
            }

            const optionText =
                await textOf(option);

            console.log(
                `  Dropdown #${i + 1} option: "${optionText}"`
            );

            if (
                /^No Objection$/i.test(
                    optionText
                )
            ) {

                console.log(
                    '  ✓ "No Objection" option FOUND'
                );

                if (
                    await safeClickEl(
                        option,
                        "No Objection option"
                    )
                ) {

                    noObjectionSelected = true;

                    console.log(
                        '✅ "No Objection" selected'
                    );
                }

                break;
            }
        }

        if (noObjectionSelected) {
            break;
        }

        await page.keyboard
            .press("Escape")
            .catch(() => {});
    }

    if (!noObjectionSelected) {

        await dumpPage(
            "NO OBJECTION NOT SELECTED"
        );

        throw new Error(
            '❌ "No Objection" could not be selected.'
        );
    }

    console.log(
        '✅ STEP 7 COMPLETE - "No Objection" selected'
    );

    console.log("");
    console.log(
        "STEP 8 - FIND COMMENT TEXTAREA"
    );

    const commentBoxes =
        page.locator(
            ModuleSelectors.S0070
        );

    const commentCount =
        await commentBoxes.count()
            .catch(() => 0);

    console.log(
        `Comment textarea count: ${commentCount}`
    );

    let commentBox: Locator | null = null;

    for (
        let i = 0;
        i < commentCount;
        i++
    ) {

        const candidate =
            commentBoxes.nth(i);

        if (
            await candidate
                .isVisible()
                .catch(() => false) &&
            await candidate
                .isEnabled()
                .catch(() => false)
        ) {

            commentBox =
                candidate;

            console.log(
                `✅ Comment textarea found #${i + 1}`
            );

            break;
        }
    }

    if (!commentBox) {

        throw new Error(
            "❌ Visible comment textarea not found."
        );
    }

    console.log("");
    console.log(
        "STEP 9 - FILL APPROVAL COMMENT"
    );

    await commentBox
        .scrollIntoViewIfNeeded()
        .catch(() => {});

    await commentBox.fill(
        APPROVAL_COMMENT
    );

    const actualComment =
        await commentBox
            .inputValue()
            .catch(() => "");

    console.log(
        `COMMENT VALUE: "${actualComment}"`
    );

    if (
        actualComment.trim() !==
        APPROVAL_COMMENT
    ) {

        throw new Error(
            "❌ Approval comment was not filled correctly."
        );
    }

    console.log(
        "✅ APPROVAL COMMENT FILLED"
    );

    console.log("");
    console.log(
        "STEP 10 - FIND AND CLICK SUBMIT"
    );

    const submitControls =
        page.locator(
            [
                "button",
                "[role='button']"
            ].join(",")
        );

    const submitCount =
        await submitControls.count()
            .catch(() => 0);

    console.log(
        `Submit controls scanned: ${submitCount}`
    );

    let submitClicked = false;

    for (
        let i = 0;
        i < submitCount;
        i++
    ) {

        const button =
            submitControls.nth(i);

        if (
            !(await button
                .isVisible()
                .catch(() => false))
        ) {
            continue;
        }

        if (
            !(await button
                .isEnabled()
                .catch(() => false))
        ) {
            continue;
        }

        const label =
            button.locator(
                ModuleSelectors.S0050
            ).first();

        let buttonText = "";

        if (
            await label
                .count()
                .catch(() => 0) > 0
        ) {

            buttonText =
                await textOf(label);

        } else {

            buttonText =
                await textOf(button);
        }

        console.log(
            `Button #${i + 1}: "${buttonText}"`
        );

        if (
            !/^Submit$/i.test(buttonText)
        ) {
            continue;
        }

        console.log(
            `✓ EXACT SUBMIT FOUND at button #${i + 1}`
        );

        if (
            await safeClickEl(
                button,
                "Submit"
            )
        ) {

            submitClicked = true;

            console.log(
                "✅ SUBMIT CLICKED"
            );

            break;
        }
    }

    if (!submitClicked) {

        await dumpPage(
            "SUBMIT NOT FOUND"
        );

        throw new Error(
            "❌ Exact Submit button could not be clicked."
        );
    }

    console.log("");
    console.log(
        "STEP 11 - WAIT FOR AUTOMATIC CDAC E-SIGN"
    );

    console.log(
        "⏳ Submit completed. Waiting for CDAC E-Sign..."
    );

    const cdacPage =
        await findCdacPage(
            page.context(),
            page
        );

    if (
        cdacPage.isClosed()
    ) {

        throw new Error(
            "❌ CDAC page was closed before E-Sign processing."
        );
    }

    console.log(
        "[CDAC] ✓ CDAC page acquired."
    );

    console.log(
        `[CDAC] URL: ${cdacPage.url()}`
    );

    console.log("");
    console.log(
        "STEP 12 - FIND CDAC AADHAAR"
    );

    const aadhaarInput =
        await findAadhaarInput(
            cdacPage
        );

    console.log(
        "[CDAC] ✓ Aadhaar field found."
    );

    console.log("");
    console.log(
        "STEP 13 - FILL CDAC AADHAAR"
    );

    const aadhaar =
        TEST_DATA.esign.aadhaar;

    if (!aadhaar) {

        throw new Error(
            "❌ TEST_DATA.esign.aadhaar is empty."
        );
    }

    await aadhaarInput.fill(
        aadhaar
    );

    console.log(
        "[CDAC] ✓ Aadhaar entered."
    );

    console.log("");
    console.log(
        "STEP 14 - GET OTP"
    );

    const getOtp =
        cdacPage.locator(
            ModuleSelectors.S0046
        );

    if (
        !(await isVisible(getOtp))
    ) {

        throw new Error(
            "❌ CDAC Get OTP button not found."
        );
    }

    if (
        !(await isEnabled(getOtp))
    ) {

        throw new Error(
            "❌ CDAC Get OTP button is disabled."
        );
    }

    await safeClick(
        getOtp,
        "CDAC Get OTP"
    );

    console.log(
        "[CDAC] ✓ Get OTP clicked."
    );

    console.log("");
    console.log(
        "STEP 15 - WAIT FOR OTP INPUT"
    );

    let otpInput: Locator | null = null;

    const otpStart =
        Date.now();

    while (
        Date.now() - otpStart <
        TIMEOUT.otp
    ) {

        otpInput =
            await findOtpInput(
                cdacPage
            );

        if (otpInput) {
            break;
        }

        await sleep(500);
    }

    if (!otpInput) {

        throw new Error(
            "❌ CDAC OTP input was not detected."
        );
    }

    console.log(
        "[CDAC] ✓ OTP field detected."
    );

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "STEP 16 - ENTER CDAC OTP MANUALLY"
    );

    console.log(
        "Please enter the OTP in the CDAC page."
    );

    console.log(
        "Automation is paused for manual OTP."
    );

    console.log(
        "=================================================="
    );

    await cdacPage.pause();

    console.log(
        "[CDAC] ✓ Manual OTP step completed."
    );

    console.log("");
    console.log(
        "STEP 17 - FIND CDAC SUBMIT"
    );

    const cdacSubmit =
        await findCdacSubmit(
            cdacPage
        );

    console.log(
        "[CDAC] ✓ Exact Submit button found."
    );

    console.log("");
    console.log(
        "STEP 18 - CLICK CDAC SUBMIT"
    );

    await safeClick(
        cdacSubmit,
        "CDAC Submit"
    );

    console.log(
        "[CDAC] ✓ Submit clicked."
    );

    console.log("");
    console.log(
        "STEP 19 - FIND SEND ANYWAY / PROCEED"
    );

    const sendAnyway =
        await findSendAnyway(
            page.context(),
            60000
        );

    console.log(
        "[CDAC] ✓ Send anyway / proceed detected."
    );

    console.log("");
    console.log(
        "STEP 20 - CLICK SEND ANYWAY / PROCEED ONCE"
    );

    await clickSendAnywayOnce(
        sendAnyway
    );

    console.log(
        "[CDAC] ✓ Send anyway / proceed clicked ONCE."
    );

    console.log("");
    console.log(
        "STEP 21 - WAIT FOR RNI CALLBACK"
    );

    await waitForCallback(
        page,
        page.context()
    );

    console.log(
        "[CDAC] ✓ RNI callback received."
    );

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "✅ DM APPROVAL + E-SIGN FLOW COMPLETED"
    );

    console.log(
        "=================================================="
    );

    console.log(
        `Approval: No Objection`
    );

    console.log(
        `Comment: ${APPROVAL_COMMENT}`
    );

    console.log(
        `Final URL: ${page.url()}`
    );

    console.log(
        "Browser cleanup is NOT performed here."
    );

    console.log(
        "=================================================="
    );
}

export async function findRegistrationRows(
    page: Page
): Promise<Locator> {

    const selectors = [
        "table tbody tr",
        ".p-datatable-tbody > tr",
        "mat-table mat-row",
        "[role='row']"
    ];

    const start =
        Date.now();

    while (
        Date.now() - start <
        TIMEOUT.element
    ) {

        await closeBlockingApplicationDialogs(
            page
        );

        for (
            const selector of selectors
        ) {

            const rows =
                page.locator(selector);

            const count =
                await rows.count()
                    .catch(() => 0);

            let visibleCount = 0;

            for (
                let i = 0;
                i < count;
                i++
            ) {

                if (
                    await isVisible(
                        rows.nth(i)
                    )
                ) {

                    const text =
                        await textOf(
                            rows.nth(i)
                        );

                    if (text.length > 0) {
                        visibleCount++;
                    }
                }
            }

            if (
                visibleCount > 0
            ) {

                console.log(
                    `[LIST] Found ${visibleCount} visible row(s).`
                );

                return rows;
            }
        }

        await sleep(
            page,
            500
        );
    }

    throw new Error(
        "Registration rows not found."
    );
}

export async function findViewButton(
    row: Locator
): Promise<Locator> {

    const selectors = [

        'i[ptooltip="View"]',

        "i.pi.pi-eye",

        '[ptooltip="View"]',

        '[title="View"]',

        '[aria-label*="View" i]',

        'button:has(i.pi-eye)',

        'a:has(i.pi-eye)'
    ];

    for (
        const selector of selectors
    ) {

        const locator =
            row.locator(selector);

        const count =
            await locator.count()
                .catch(() => 0);

        for (
            let i = 0;
            i < count;
            i++
        ) {

            const item =
                locator.nth(i);

            if (
                await isVisible(item) &&
                await isEnabled(item)
            ) {

                return item;
            }
        }
    }

    throw new Error(
        "View button not found in registration row."
    );
}

export async function openFirstRegistration(
    page: Page
): Promise<void> {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "STEP 3 - FIND FIRST REGISTRATION"
    );

    console.log(
        "=================================================="
    );

    const rows =
        await findRegistrationRows(page);

    const count =
        await rows.count();

    let selectedRow:
        Locator | null = null;

    for (
        let i = 0;
        i < count;
        i++
    ) {

        const row =
            rows.nth(i);

        if (!(await isVisible(row))) {
            continue;
        }

        const text =
            await textOf(row);

        if (!text) {
            continue;
        }

        try {

            await findViewButton(row);

            selectedRow = row;

            console.log(
                `[LIST] Selected row ${i + 1}: ${text}`
            );

            break;

        } catch {
            // Header/non-data row.
        }
    }

    if (!selectedRow) {

        throw new Error(
            "No registration row containing View action was found."
        );
    }

    const viewButton =
        await findViewButton(
            selectedRow
        );

    await safeClick(
        viewButton,
        "Registration View"
    );

    await waitForApplication(page);

    console.log(
        "[LIST] ✓ Registration opened."
    );

    console.log(
        "[LIST] URL:",
        page.url()
    );
}

export async function findExactButton(
    page: Page,
    pattern: RegExp
): Promise<Locator | null> {

    if (page.isClosed()) {
        return null;
    }

    const labels =
        page.locator(
            ModuleSelectors.S0072
        );

    const labelCount =
        await labels.count()
            .catch(() => 0);

    for (
        let i = 0;
        i < labelCount;
        i++
    ) {

        const label =
            labels.nth(i);

        if (!(await isVisible(label))) {
            continue;
        }

        const text =
            await textOf(label);

        pattern.lastIndex = 0;

        if (!pattern.test(text)) {
            continue;
        }

        const button =
            label.locator(
                ModuleSelectors.S0073
            );

        if (
            await isVisible(button) &&
            await isEnabled(button)
        ) {

            return button;
        }
    }

    const buttons =
        page.locator(ModuleSelectors.S0013);

    const count =
        await buttons.count()
            .catch(() => 0);

    for (
        let i = 0;
        i < count;
        i++
    ) {

        const button =
            buttons.nth(i);

        if (
            !(await isVisible(button)) ||
            !(await isEnabled(button))
        ) {
            continue;
        }

        const text =
            await textOf(button);

        pattern.lastIndex = 0;

        if (
            pattern.test(text)
        ) {

            return button;
        }
    }

    const inputs =
        page.locator(
            ModuleSelectors.S0074
        );

    const inputCount =
        await inputs.count()
            .catch(() => 0);

    for (
        let i = 0;
        i < inputCount;
        i++
    ) {

        const input =
            inputs.nth(i);

        if (
            !(await isVisible(input)) ||
            !(await isEnabled(input))
        ) {
            continue;
        }

        const value =
            await input
                .getAttribute("value")
                .catch(() => "");

        pattern.lastIndex = 0;

        if (
            pattern.test(
                value || ""
            )
        ) {

            return input;
        }
    }

    return null;
}

export async function findExactButtonAcrossPages(
    context: BrowserContext,
    pattern: RegExp,
    name: string,
    timeout: number = TIMEOUT.navigation
): Promise<{
    page: Page;
    button: Locator;
}> {

    console.log("");
    console.log(
        `[SEARCH] Looking for "${name}" across all open pages...`
    );

    const start =
        Date.now();

    while (
        Date.now() - start <
        timeout
    ) {

        const pages =
            context.pages();

        for (
            const candidatePage of pages
        ) {

            if (candidatePage.isClosed()) {
                continue;
            }

            trackPage(candidatePage);

            await closeBlockingApplicationDialogs(
                candidatePage
            );

            const button =
                await findExactButton(
                    candidatePage,
                    pattern
                );

            if (button) {

                console.log(
                    `[SEARCH] ✓ "${name}" found.`
                );

                console.log(
                    `[SEARCH] Page URL: ${candidatePage.url()}`
                );

                return {
                    page: candidatePage,
                    button
                };
            }
        }

        await new Promise<void>(
            resolve =>
                setTimeout(
                    resolve,
                    400
                )
        );
    }

    console.log(
        `[SEARCH] "${name}" not found.`
    );

    console.log(
        "[SEARCH] Open pages:"
    );

    for (
        const candidatePage of context.pages()
    ) {

        if (!candidatePage.isClosed()) {

            console.log(
                `  - ${candidatePage.url()}`
            );
        }
    }

    throw new Error(
        `Exact "${name}" button not found across any open page.`
    );
}

export async function waitForAction(
    page: Page
): Promise<"ESIGN" | "PAYMENT"> {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "STEP 4 - DETECT NEXT ACTION"
    );

    console.log(
        "=================================================="
    );

    const context =
        page.context();

    const start =
        Date.now();

    while (
        Date.now() - start <
        TIMEOUT.navigation
    ) {

        for (
            const candidatePage of context.pages()
        ) {

            if (
                candidatePage.isClosed()
            ) {
                continue;
            }

            trackPage(candidatePage);

            await closeBlockingApplicationDialogs(
                candidatePage
            );

            const esign =
                await findExactButton(
                    candidatePage,
                    /^E-Sign\s*&\s*Submit$/i
                );

            if (esign) {

                console.log(
                    "[FLOW] ✓ E-Sign & Submit detected."
                );

                console.log(
                    "[FLOW] Page:",
                    candidatePage.url()
                );

                return "ESIGN";
            }

            const payment =
                await findExactButton(
                    candidatePage,
                    /^Payment\s+of\s+Registration\s+Fee$/i
                );

            if (payment) {

                console.log(
                    "[FLOW] ✓ Payment detected."
                );

                console.log(
                    "[FLOW] Page:",
                    candidatePage.url()
                );

                return "PAYMENT";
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
        "[FLOW] Open pages at detection failure:"
    );

    for (
        const candidatePage of context.pages()
    ) {

        if (!candidatePage.isClosed()) {

            console.log(
                `  - ${candidatePage.url()}`
            );
        }
    }

    throw new Error(
        "Neither E-Sign & Submit nor Payment of Registration Fee was found."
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
        "STEP 5 - CLICK E-SIGN & SUBMIT"
    );

    console.log(
        "=================================================="
    );

    const result =
        await findExactButtonAcrossPages(
            page.context(),
            /^E-Sign\s*&\s*Submit$/i,
            "E-Sign & Submit",
            TIMEOUT.element
        );

    await safeClick(
        result.button,
        "E-Sign & Submit"
    );

    console.log(
        "[ESIGN] ✓ E-Sign clicked."
    );
}

export async function findCdacPage(
    context: BrowserContext,
    mainPage: Page
): Promise<Page> {

    console.log(
        "[CDAC] Waiting for CDAC page..."
    );

    const start =
        Date.now();

    while (
        Date.now() - start <
        TIMEOUT.cdac
    ) {

        for (
            const candidate of context.pages()
        ) {

            if (candidate.isClosed()) {
                continue;
            }

            trackPage(candidate);

            const url =
                candidate.url();

            if (
                isCdacUrl(url)
            ) {

                console.log(
                    "[CDAC] ✓ CDAC URL:",
                    url
                );

                return candidate;
            }

            const aadhaar =
                candidate.locator(
                    ModuleSelectors.S0045
                );

            if (
                await isVisible(aadhaar)
            ) {

                console.log(
                    "[CDAC] ✓ CDAC Aadhaar page detected."
                );

                return candidate;
            }
        }

        await sleep(
            mainPage,
            500
        );
    }

    throw new Error(
        "CDAC page was not detected."
    );
}

export async function findAadhaarInput(
    page: Page
): Promise<Locator> {

    const selectors = [

        "#VidId",

        'input[name*="aadhaar" i]',

        'input[name*="aadhar" i]',

        'input[id*="aadhaar" i]',

        'input[id*="aadhar" i]',

        'input[placeholder*="aadhaar" i]',

        'input[placeholder*="aadhar" i]'
    ];

    const start =
        Date.now();

    while (
        Date.now() - start <
        TIMEOUT.element
    ) {

        for (
            const selector of selectors
        ) {

            const locator =
                page
                    .locator(selector)
                    .first();

            if (
                await isVisible(locator) &&
                await isEnabled(locator)
            ) {

                return locator;
            }
        }

        await sleep(
            page,
            300
        );
    }

    throw new Error(
        "CDAC Aadhaar field not found."
    );
}

export async function findOtpInput(
    page: Page
): Promise<Locator | null> {

    const selectors = [

        'input[placeholder*="OTP" i]',

        'input[name*="otp" i]',

        'input[id*="otp" i]',

        'input[aria-label*="OTP" i]'
    ];

    for (
        const selector of selectors
    ) {

        const locator =
            page
                .locator(selector)
                .first();

        if (
            await isVisible(locator)
        ) {

            return locator;
        }
    }

    return null;
}

export async function findCdacSubmit(
    page: Page
): Promise<Locator> {

    const selectors = [

        page.getByRole(
            "button",
            {
                name: /^Submit$/i
            }
        ),

        page.locator(
            ModuleSelectors.S0041
        ),

        page.locator(
            ModuleSelectors.S0075
        ),

        page.locator(
            ModuleSelectors.S0076
        )
    ];

    for (
        const candidate of selectors
    ) {

        const count =
            await candidate.count()
                .catch(() => 0);

        for (
            let i = 0;
            i < count;
            i++
        ) {

            const button =
                candidate.nth(i);

            if (
                await isVisible(button) &&
                await isEnabled(button)
            ) {

                const text =
                    (
                        await textOf(button)
                    ) ||
                    (
                        await button
                            .getAttribute("value")
                            .catch(() => "")
                    ) ||
                    "";

                if (
                    /^Submit$/i.test(
                        text.trim()
                    )
                ) {

                    return button;
                }
            }
        }
    }

    throw new Error(
        "CDAC Submit button not found."
    );
}

export async function findSendAnyway(
    context: BrowserContext,
    timeout: number = 60000
): Promise<Locator> {

    console.log(
        "[CDAC] Waiting for Send anyway / proceed..."
    );

    const start =
        Date.now();

    while (
        Date.now() - start <
        timeout
    ) {

        for (
            const page of context.pages()
        ) {

            if (page.isClosed()) {
                continue;
            }

            trackPage(page);

            const proceed =
                page.locator(
                    ModuleSelectors.S0044
                );

            if (
                await isVisible(proceed) &&
                await isEnabled(proceed)
            ) {

                console.log(
                    "[CDAC] ✓ #proceed-button found."
                );

                return proceed;
            }

            const sendAnyway =
                page.getByRole(
                    "button",
                    {
                        name: /^Send anyway$/i
                    }
                );

            const count =
                await sendAnyway.count()
                    .catch(() => 0);

            for (
                let i = 0;
                i < count;
                i++
            ) {

                const button =
                    sendAnyway.nth(i);

                if (
                    await isVisible(button) &&
                    await isEnabled(button)
                ) {

                    console.log(
                        "[CDAC] ✓ Send anyway found."
                    );

                    return button;
                }
            }

            const textButton =
                page.getByText(
                    /^Send anyway$/i,
                    {
                        exact: true
                    }
                ).first();

            if (
                await isVisible(textButton) &&
                await isEnabled(textButton)
            ) {

                console.log(
                    "[CDAC] ✓ Send anyway text found."
                );

                return textButton;
            }
        }

        await new Promise<void>(
            resolve =>
                setTimeout(
                    resolve,
                    400
                )
        );
    }

    throw new Error(
        "Send anyway / #proceed-button not found."
    );
}

export async function clickSendAnywayOnce(
    button: Locator
): Promise<void> {

    console.log(
        "[CDAC] Clicking Send anyway / proceed ONLY ONCE."
    );

    await safeClick(
        button,
        "Send anyway / proceed"
    );

    console.log(
        "[CDAC] ✓ Send anyway / proceed clicked ONCE."
    );
}

export async function waitForCallback(
    mainPage: Page,
    context: BrowserContext
): Promise<void> {

    console.log(
        "[CDAC] Waiting for RNI callback..."
    );

    const start =
        Date.now();

    while (
        Date.now() - start <
        TIMEOUT.callback
    ) {

        for (
            const page of context.pages()
        ) {

            if (page.isClosed()) {
                continue;
            }

            const url =
                page.url();

            if (
                isRniUrl(url)
            ) {

                console.log(
                    "[CDAC] ✓ RNI callback detected:",
                    url
                );

                return;
            }
        }

        if (
            !mainPage.isClosed() &&
            isRniUrl(mainPage.url())
        ) {

            console.log(
                "[CDAC] ✓ Callback detected on main page."
            );

            return;
        }

        if (
            !mainPage.isClosed()
        ) {

            await closeBlockingApplicationDialogs(
                mainPage
            );
        }

        await sleep(
            mainPage,
            500
        );
    }

    throw new Error(
        "RNI callback was not detected."
    );
}

export async function handleCdacEsign(
    cdacPage: Page,
    mainPage: Page
): Promise<void> {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "STEP 6 - CDAC E-SIGN"
    );

    console.log(
        "=================================================="
    );

    ensurePageOpen(
        cdacPage,
        "CDAC"
    );

    const context =
        cdacPage.context();

    trackPage(cdacPage);

    await waitForApplication(
        cdacPage
    );

    const aadhaarValue =
        TEST_DATA?.esign?.aadhaar;

    if (
        aadhaarValue === undefined ||
        aadhaarValue === null
    ) {

        throw new Error(
            "TEST_DATA.esign.aadhaar is not configured."
        );
    }

    const aadhaar =
        String(
            aadhaarValue
        ).trim();

    if (
        !/^\d{12}$/.test(aadhaar)
    ) {

        throw new Error(
            "TEST_DATA.esign.aadhaar must contain exactly 12 digits."
        );
    }

    console.log(
        `[CDAC] Aadhaar field value length: ${aadhaar.length}`
    );

    const aadhaarInput =
        await findAadhaarInput(
            cdacPage
        );

    await fillInput(
        aadhaarInput,
        aadhaar,
        "CDAC Aadhaar"
    );

    console.log(
        "[CDAC] ✓ Aadhaar filled successfully."
    );

    const getOtp =
        cdacPage.locator(
            ModuleSelectors.S0046
        );

    await getOtp.waitFor({
        state: "visible",
        timeout:
            TIMEOUT.element
    });

    await expect(
        getOtp
    ).toBeEnabled({
        timeout:
            TIMEOUT.element
    });

    await safeClick(
        getOtp,
        "CDAC Get OTP"
    );

    console.log(
        "[CDAC] ✓ Get OTP clicked."
    );

    const otp =
        await findOtpInput(
            cdacPage
        );

    if (otp) {

        console.log(
            "[CDAC] ✓ OTP input is visible."
        );

    } else {

        console.log(
            "[CDAC] OTP input selector not detected yet."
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
        "[CDAC] Enter OTP manually in the CDAC page."
    );

    console.log(
        "[CDAC] Resume Playwright after OTP entry."
    );

    console.log(
        "=================================================="
    );

    await cdacPage.pause();

    console.log(
        "[CDAC] ✓ Resumed after manual OTP."
    );

    const submit =
        await findCdacSubmit(
            cdacPage
        );

    await safeClick(
        submit,
        "CDAC Submit"
    );

    console.log(
        "[CDAC] ✓ OTP Submit clicked."
    );

    const sendAnyway =
        await findSendAnyway(
            context
        );

    await clickSendAnywayOnce(
        sendAnyway
    );

    await waitForCallback(
        mainPage,
        context
    );

    console.log(
        "[CDAC] ✓ RNI callback completed."
    );

    console.log(
        "[CDAC] CDAC page intentionally kept OPEN."
    );
}

export async function findEditButton(
    row: Locator
): Promise<Locator | null> {

    const selectors = [

        'i[ptooltip="Edit"]',

        "i.pi.pi-user-edit",

        '[title="Edit"]',

        '[aria-label*="Edit" i]',

        'button:has(i.pi-user-edit)',

        'button:has-text("Edit")',

        'a:has-text("Edit")'
    ];

    for (
        const selector of selectors
    ) {

        const locator =
            row.locator(selector);

        const count =
            await locator.count()
                .catch(() => 0);

        for (
            let i = 0;
            i < count;
            i++
        ) {

            const candidate =
                locator.nth(i);

            if (
                await isVisible(candidate) &&
                await isEnabled(candidate)
            ) {

                return candidate;
            }
        }
    }

    return null;
}

export async function findConfirmButton(
    page: Page
): Promise<Locator> {

    const candidates = [

        page.getByRole(
            "button",
            {
                name: /^Confirm$/i
            }
        ),

        page.locator(
            ModuleSelectors.S0077
        ),

        page.locator(
            ModuleSelectors.S0078
        ),

        page.locator(
            ModuleSelectors.S0079
        )
    ];

    for (
        const candidate of candidates
    ) {

        const count =
            await candidate.count()
                .catch(() => 0);

        for (
            let i = 0;
            i < count;
            i++
        ) {

            const button =
                candidate.nth(i);

            if (
                await isVisible(button) &&
                await isEnabled(button)
            ) {

                const text =
                    (
                        await textOf(button)
                    ) ||
                    (
                        await button
                            .getAttribute("value")
                            .catch(() => "")
                    ) ||
                    "";

                if (
                    /^Confirm$/i.test(
                        text.trim()
                    )
                ) {

                    return button;
                }
            }
        }
    }

    throw new Error(
        'Exact "Confirm" button not found.'
    );
}

export async function reopenAndConfirm(
    page: Page
): Promise<void> {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "STEP 7 - REOPEN / EDIT / CONFIRM"
    );

    console.log(
        "=================================================="
    );

    ensurePageOpen(
        page,
        "Publisher"
    );

    await page.goto(
        REGISTRATION_LIST_URL,
        {
            waitUntil: "domcontentloaded",
            timeout: TIMEOUT.navigation
        }
    );

    await waitForApplication(page);

    await closeBlockingApplicationDialogs(
        page
    );

    const rows =
        await findRegistrationRows(page);

    const count =
        await rows.count();

    let selectedRow:
        Locator | null = null;

    for (
        let i = 0;
        i < count;
        i++
    ) {

        const row =
            rows.nth(i);

        if (!(await isVisible(row))) {
            continue;
        }

        const text =
            await textOf(row);

        if (!text) {
            continue;
        }

        const edit =
            await findEditButton(row);

        if (edit) {

            selectedRow =
                row;

            console.log(
                `[EDIT] Selected row: ${text}`
            );

            break;
        }
    }

    if (!selectedRow) {

        throw new Error(
            "Registration row with Edit action not found."
        );
    }

    const editButton =
        await findEditButton(
            selectedRow
        );

    if (!editButton) {

        throw new Error(
            "Edit button not found."
        );
    }

    await safeClick(
        editButton,
        "Registration Edit"
    );

    await waitForApplication(page);

    const confirmResult =
        await findExactButtonAcrossPages(
            page.context(),
            /^Confirm$/i,
            "Edit Confirm",
            TIMEOUT.navigation
        );

    await safeClick(
        confirmResult.button,
        "Edit Confirm"
    );

    console.log(
        "[EDIT] ✓ Confirm clicked."
    );

    if (
        !confirmResult.page.isClosed()
    ) {

        await waitForApplication(
            confirmResult.page
        );

        console.log(
            "[EDIT] Current URL:",
            confirmResult.page.url()
        );
    }
}

export async function paymentConfirm(
    page: Page
): Promise<void> {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "[PAYMENT] FIND PAYMENT CONFIRM"
    );

    console.log(
        "=================================================="
    );

    const context =
        page.context();

    const result =
        await findExactButtonAcrossPages(
            context,
            /^Confirm$/i,
            "Confirm",
            TIMEOUT.payment
        );

    const confirmPage =
        result.page;

    const confirmButton =
        result.button;

    ensurePageOpen(
        confirmPage,
        "Payment confirmation"
    );

    console.log(
        "[PAYMENT] Confirm page:",
        confirmPage.url()
    );

    await safeClick(
        confirmButton,
        "Payment Confirm"
    );

    console.log(
        "[PAYMENT] ✓ Confirm clicked."
    );

    if (!confirmPage.isClosed()) {

        await confirmPage
            .waitForLoadState(
                "domcontentloaded",
                {
                    timeout:
                        TIMEOUT.navigation
                }
            )
            .catch(() => { });
    }

    console.log(
        "[PAYMENT] Payment confirmation completed."
    );
}

export async function checkTerms(
    page: Page
): Promise<void> {

    console.log(
        "[PAYMENT] Looking for acknowledgement checkbox..."
    );

    const selectors = [

        'input#mycheckbox[type="checkbox"][name="IschkTermAndCondition"]',

        '#mycheckbox',

        'input[type="checkbox"][name="IschkTermAndCondition"]'
    ];

    let checkbox:
        Locator | null = null;

    const start =
        Date.now();

    while (
        Date.now() - start <
        TIMEOUT.navigation
    ) {

        for (
            const selector of selectors
        ) {

            const candidate =
                page
                    .locator(selector)
                    .first();

            if (
                await isVisible(candidate)
            ) {

                checkbox =
                    candidate;

                break;
            }
        }

        if (checkbox) {
            break;
        }

        await sleep(
            page,
            500
        );
    }

    if (!checkbox) {

        throw new Error(
            "Acknowledgement checkbox #mycheckbox was not found."
        );
    }

    if (
        !(await checkbox.isChecked())
    ) {

        await checkbox.check({
            force: true
        });
    }

    await expect(
        checkbox
    ).toBeChecked({
        timeout: 10000
    });

    console.log(
        "[PAYMENT] ✓ Terms checkbox checked."
    );
}

export async function clickPay(
    page: Page
): Promise<void> {

    const selectors = [

        'input#BtnPay[type="submit"][name="Command"][value="Pay"][formaction="ReceiptPaymentInfo"]',

        '#BtnPay',

        'input[name="Command"][value="Pay"]',

        'button[name="Command"][value="Pay"]'
    ];

    const start =
        Date.now();

    while (
        Date.now() - start <
        TIMEOUT.payment
    ) {

        for (
            const selector of selectors
        ) {

            const pay =
                page
                    .locator(selector)
                    .first();

            if (
                await isVisible(pay) &&
                await isEnabled(pay)
            ) {

                await safeClick(
                    pay,
                    "Pay"
                );

                console.log(
                    "[PAYMENT] ✓ Pay clicked."
                );

                if (!page.isClosed()) {

                    await page
                        .waitForLoadState(
                            "domcontentloaded",
                            {
                                timeout:
                                    TIMEOUT.navigation
                            }
                        )
                        .catch(() => { });
                }

                return;
            }
        }

        await sleep(
            page,
            500
        );
    }

    throw new Error(
        "Pay button was not found."
    );
}

export async function findFinalSubmit(
    page: Page
): Promise<Locator> {

    const pattern =
        /^Submit$/i;

    const labels =
        page.locator(
            ModuleSelectors.S0072
        );

    const count =
        await labels.count()
            .catch(() => 0);

    for (
        let i = 0;
        i < count;
        i++
    ) {

        const label =
            labels.nth(i);

        if (!(await isVisible(label))) {
            continue;
        }

        const text =
            await textOf(label);

        if (!pattern.test(text)) {
            continue;
        }

        const button =
            label.locator(
                ModuleSelectors.S0073
            );

        if (
            await isVisible(button) &&
            await isEnabled(button)
        ) {

            return button;
        }
    }

    const buttons =
        page.locator(ModuleSelectors.S0013);

    const buttonCount =
        await buttons.count()
            .catch(() => 0);

    for (
        let i = 0;
        i < buttonCount;
        i++
    ) {

        const button =
            buttons.nth(i);

        if (
            !(await isVisible(button)) ||
            !(await isEnabled(button))
        ) {
            continue;
        }

        const text =
            await textOf(button);

        if (
            pattern.test(text)
        ) {

            return button;
        }
    }

    const input =
        page.locator(
            [
                'input[type="submit"][value="Submit"]',
                'input[type="button"][value="Submit"]'
            ].join(",")
        ).first();

    if (
        await isVisible(input) &&
        await isEnabled(input)
    ) {

        return input;
    }

    throw new Error(
        'Exact "Submit" button not found.'
    );
}

export async function findConfirmAndSubmit(
    page: Page
): Promise<Locator> {

    const pattern =
        /^Confirm\s+and\s+Submit$/i;

    const labels =
        page.locator(
            ModuleSelectors.S0072
        );

    const count =
        await labels.count()
            .catch(() => 0);

    for (
        let i = 0;
        i < count;
        i++
    ) {

        const label =
            labels.nth(i);

        if (!(await isVisible(label))) {
            continue;
        }

        const text =
            await textOf(label);

        if (!pattern.test(text)) {
            continue;
        }

        const button =
            label.locator(
                ModuleSelectors.S0073
            );

        if (
            await isVisible(button) &&
            await isEnabled(button)
        ) {

            return button;
        }
    }

    const roleButton =
        page.getByRole(
            "button",
            {
                name: pattern
            }
        ).first();

    if (
        await isVisible(roleButton) &&
        await isEnabled(roleButton)
    ) {

        return roleButton;
    }

    const buttons =
        page.locator(ModuleSelectors.S0013);

    const buttonCount =
        await buttons.count()
            .catch(() => 0);

    for (
        let i = 0;
        i < buttonCount;
        i++
    ) {

        const button =
            buttons.nth(i);

        if (
            !(await isVisible(button)) ||
            !(await isEnabled(button))
        ) {
            continue;
        }

        const text =
            await textOf(button);

        if (
            pattern.test(text)
        ) {

            return button;
        }
    }

    const input =
        page.locator(
            [
                'input[type="submit"][value="Confirm and Submit"]',
                'input[type="button"][value="Confirm and Submit"]'
            ].join(",")
        ).first();

    if (
        await isVisible(input) &&
        await isEnabled(input)
    ) {

        return input;
    }

    throw new Error(
        'Exact "Confirm and Submit" button not found.'
    );
}

export async function waitForSuccess(
    page: Page,
    message: string
): Promise<void> {

    console.log(
        `[SUCCESS] Waiting for: ${message}`
    );

    const locator =
        page.getByText(
            message,
            {
                exact: false
            }
        ).first();

    await locator.waitFor({
        state: "visible",
        timeout:
            TIMEOUT.success
    });

    console.log(
        `[SUCCESS] ✓ ${message}`
    );
}

export async function findPaymentTermsPage(
    context: BrowserContext,
    timeout: number = TIMEOUT.payment
): Promise<Page> {

    console.log(
        "[PAYMENT] Searching all pages for acknowledgement checkbox..."
    );

    const start =
        Date.now();

    while (
        Date.now() - start <
        timeout
    ) {

        for (
            const candidatePage of context.pages()
        ) {

            if (candidatePage.isClosed()) {
                continue;
            }

            trackPage(candidatePage);

            const checkbox =
                candidatePage
                    .locator(
                        ModuleSelectors.S0080
                    )
                    .first();

            if (
                await isVisible(checkbox)
            ) {

                console.log(
                    "[PAYMENT] ✓ Acknowledgement page found."
                );

                console.log(
                    "[PAYMENT] URL:",
                    candidatePage.url()
                );

                return candidatePage;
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

    throw new Error(
        "Payment acknowledgement checkbox #mycheckbox was not found across open pages."
    );
}

export async function paymentFlow(
    page: Page
): Promise<void> {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "STEP 8 - PAYMENT FLOW"
    );

    console.log(
        "=================================================="
    );

    const context =
        page.context();

    const paymentResult =
        await findExactButtonAcrossPages(
            context,
            /^Payment\s+of\s+Registration\s+Fee$/i,
            "Payment of Registration Fee",
            TIMEOUT.payment
        );

    const paymentPage =
        paymentResult.page;

    const paymentButton =
        paymentResult.button;

    ensurePageOpen(
        paymentPage,
        "Payment"
    );

    console.log(
        "[PAYMENT] Payment page:",
        paymentPage.url()
    );

    await safeClick(
        paymentButton,
        "Payment of Registration Fee"
    );

    console.log(
        "[PAYMENT] ✓ Payment of Registration Fee clicked."
    );

    await new Promise<void>(
        resolve =>
            setTimeout(
                resolve,
                1500
            )
    );

    console.log(
        "[PAYMENT] Open pages after Payment click:"
    );

    for (
        const openPage of context.pages()
    ) {

        if (!openPage.isClosed()) {

            console.log(
                `  - ${openPage.url()}`
            );
        }
    }

    await paymentConfirm(
        paymentPage.isClosed()
            ? page
            : paymentPage
    );

    const termsPage =
        await findPaymentTermsPage(
            context
        );

    await checkTerms(
        termsPage
    );

    await clickPay(
        termsPage
    );

    console.log(
        "[PAYMENT] Looking for exact Submit across all pages..."
    );

    const submitResult =
        await findExactButtonAcrossPages(
            context,
            /^Submit$/i,
            "Submit",
            TIMEOUT.payment
        );

    const submitPage =
        submitResult.page;

    const submitButton =
        submitResult.button;

    await safeClick(
        submitButton,
        "Submit"
    );

    console.log(
        "[PAYMENT] ✓ Exact Submit clicked."
    );

    await waitForSuccess(
        submitPage,
        "Registration application saved successfully."
    );

    console.log(
        "[PAYMENT] Looking for exact Confirm and Submit..."
    );

    const confirmSubmitResult =
        await findExactButtonAcrossPages(
            context,
            /^Confirm\s+and\s+Submit$/i,
            "Confirm and Submit",
            TIMEOUT.payment
        );

    const finalPage =
        confirmSubmitResult.page;

    const confirmAndSubmit =
        confirmSubmitResult.button;

    await safeClick(
        confirmAndSubmit,
        "Confirm and Submit"
    );

    console.log(
        "[PAYMENT] ✓ Confirm and Submit clicked."
    );

    await waitForSuccess(
        finalPage,
        "Your application has been sent to Printer for his acceptance"
    );

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "✓✓✓ PUBLISHER PAYMENT FLOW COMPLETED SUCCESSFULLY ✓✓✓"
    );

    console.log(
        "FINAL URL:",
        finalPage.url()
    );

    console.log(
        "OPEN PAGES:",
        context.pages().length
    );

    console.log(
        "=================================================="
    );
}

export async function completePublisherFlow(
    page: Page
): Promise<void> {

    const context =
        page.context();

    trackAllPages(
        context
    );

    await loginPublisher(
        page
    );

    await openDmApplicationList(page);
    // Title verification ends with page.pause() inside openRegistrationList.
    // Do not continue into publisher e-sign / payment from this path.
}

export { TEST_DATA, sleep, isVisible, isEnabled, textOf, normalizedUrl, Page, Locator, BrowserContext };
