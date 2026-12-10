import { credentialManager } from "../../../../../../core/security/credential-manager";
import { expect } from "@playwright/test";
import { SELECTORS as ModuleSelectors } from "../selectors/index";
import { sleep, isVisible, isEnabled, textOf, normalizedUrl } from "../../../../../automation/components/prgi-primitives";
import type { Page, Locator, BrowserContext } from "@playwright/test";

import { TEST_DATA } from "../../../../../../test-data";

export const BASE_URL =
    process.env.BASE_URL ||
    "http://35.244.3.22/rni-uat";

export const LOGIN_URL =
    `${BASE_URL}/#/auth/login`;

export const REGISTRATION_LIST_URL =
    `${BASE_URL}/#/auth/rni/title-verification/verification-list`;

export const PR_VERIFICATION_LIST_URL =
    `${BASE_URL}/#/auth/rni/title-verification/pr-verification-list`;

export const PUBLISHER_LOGIN_ID = "PRG.prgi@gov.in"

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
        page.locator(ModuleSelectors.S0009);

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
            ModuleSelectors.S0055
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
            ModuleSelectors.S0053
        ),

        page.locator(
            ModuleSelectors.S0056
        ),

        page.locator(
            ModuleSelectors.S0057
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
        "STEP 1 - PRGI LOGIN"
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
            .locator(ModuleSelectors.S0034)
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
    console.log("PR VERIFICATION AUTOMATION");
    console.log("==================================================");

    const TITLE_VERIFICATION_URL = PR_VERIFICATION_LIST_URL;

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
        (await page.locator(ModuleSelectors.S0034).innerText().catch(() => ""))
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

    const isListPage = (url: string): boolean =>
        /verification-list|pr-verification|title-verification|fresh|registration/i.test(url) &&
        !/login/i.test(url);

    const openList = async (): Promise<void> => {
        console.log("");
        console.log("STEP 0 - OPEN LIST VIA DASHBOARD");
        console.log("Path: Dashboard → Registration → Fresh Registration");

        ensurePageOpen(page, "PR verification");

        const dashUrl = `${BASE_URL}/#/auth/dashboard`;
        if (!/dashboard/i.test(page.url())) {
            console.log("[NAV] Going to dashboard first...");
            await page.goto(dashUrl, {
                waitUntil: "domcontentloaded",
                timeout: 45000
            }).catch(() => { });
            await sleep(1500);
            await closeBlockingApplicationDialogs(page).catch(() => { });
            await waitForApplication(page).catch(() => { });
        }

        console.log(`[NAV] Current URL: ${page.url()}`);

        console.log("[NAV] Looking for Registration tile...");

        let registrationClicked = false;

        const regSelectors = [
            ".rni_dashboard-tile:has-text('Registration')",
            ".card-body.rni_dashboard-tile:has-text('Registration')",
            "div.rni_dashboard-tile:has(p:has-text('Registration'))",
            "div.card-body:has-text('Registration')",
            "p.fw-semibold:has-text('Registration')",
            "p:has-text('Registration')",
            "[class*='dashboard-tile']:has-text('Registration')",
            "mat-icon:has-text('verified_user')",
        ];

        for (const sel of regSelectors) {
            const els = page.locator(sel);
            const n = await els.count().catch(() => 0);
            for (let i = 0; i < n; i++) {
                const el = els.nth(i);
                if (!(await el.isVisible().catch(() => false))) continue;

                let clickTarget = el;
                const tile = el.locator(ModuleSelectors.S0058).first();
                if ((await tile.count().catch(() => 0)) > 0 && (await tile.isVisible().catch(() => false))) {
                    clickTarget = tile;
                }

                const t = await textOf(clickTarget);
                if (t.length > 80 && !/registration/i.test(t)) continue;

                console.log(`[NAV] Clicking Registration tile via ${sel}: "${t.substring(0, 60)}"`);
                await clickTarget.scrollIntoViewIfNeeded().catch(() => { });
                await sleep(200);

                try {
                    await clickTarget.click({ timeout: 10000 });
                } catch {
                    await clickTarget.click({ force: true }).catch(async () => {
                        await clickTarget.evaluate((e: HTMLElement) => e.click());
                    });
                }

                registrationClicked = true;
                await sleep(2000);
                console.log(`[NAV] URL after Registration click: ${page.url()}`);
                break;
            }
            if (registrationClicked) break;
        }

        if (!registrationClicked) {
            const byText = page.getByText(/^Registration$/i);
            const tc = await byText.count().catch(() => 0);
            for (let i = 0; i < tc; i++) {
                const el = byText.nth(i);
                if (!(await el.isVisible().catch(() => false))) continue;
                const parent = el.locator(ModuleSelectors.S0059).first();
                const target = (await parent.count().catch(() => 0)) > 0 ? parent : el;
                console.log("[NAV] Clicking Registration (text fallback)");
                await target.click({ force: true }).catch(async () => {
                    await target.evaluate((e: HTMLElement) => e.click());
                });
                registrationClicked = true;
                await sleep(2000);
                break;
            }
        }

        if (!registrationClicked) {
            await dumpPage("REGISTRATION TILE NOT FOUND");
            throw new Error("Registration dashboard tile not found.");
        }

        await closeBlockingApplicationDialogs(page).catch(() => { });
        await sleep(1000);

        console.log("[NAV] Looking for Fresh Registration...");

        let freshClicked = false;

        for (let wait = 0; wait < 15; wait++) {
            const body = await bodyText();
            if (/fresh\s*registration/i.test(body)) break;
            await sleep(400);
        }

        const freshSelectors = [
            ".sub-dash:has-text('Fresh Registration')",
            "div.sub-dash:has(p:has-text('Fresh Registration'))",
            "p.fw-semibold:has-text('Fresh Registration')",
            "p:has-text('Fresh Registration')",
            "[class*='sub-dash']:has-text('Fresh Registration')",
            "div:has-text('Fresh Registration')",
        ];

        for (const sel of freshSelectors) {
            const els = page.locator(sel);
            const n = await els.count().catch(() => 0);
            for (let i = 0; i < n; i++) {
                const el = els.nth(i);
                if (!(await el.isVisible().catch(() => false))) continue;

                let clickTarget = el;
                const sub = el.locator(ModuleSelectors.S0060).first();
                if ((await sub.count().catch(() => 0)) > 0 && (await sub.isVisible().catch(() => false))) {
                    clickTarget = sub;
                }

                const t = (await textOf(clickTarget)).trim();
                if (!/fresh\s*registration/i.test(t) && t.length > 60) continue;

                console.log(`[NAV] Clicking Fresh Registration via ${sel}: "${t.substring(0, 60)}"`);
                await clickTarget.scrollIntoViewIfNeeded().catch(() => { });
                await sleep(200);

                try {
                    await clickTarget.click({ timeout: 10000 });
                } catch {
                    await clickTarget.click({ force: true }).catch(async () => {
                        await clickTarget.evaluate((e: HTMLElement) => e.click());
                    });
                }

                freshClicked = true;
                await sleep(2500);
                console.log(`[NAV] URL after Fresh Registration click: ${page.url()}`);
                break;
            }
            if (freshClicked) break;
        }

        if (!freshClicked) {
            const byText = page.getByText(/Fresh\s*Registration/i);
            const tc = await byText.count().catch(() => 0);
            for (let i = 0; i < tc; i++) {
                const el = byText.nth(i);
                if (!(await el.isVisible().catch(() => false))) continue;
                console.log("[NAV] Clicking Fresh Registration (text fallback)");
                await el.click({ force: true }).catch(async () => {
                    await el.evaluate((e: HTMLElement) => e.click());
                });
                freshClicked = true;
                await sleep(2500);
                break;
            }
        }

        if (!freshClicked) {
            await dumpPage("FRESH REGISTRATION NOT FOUND");
            throw new Error("Fresh Registration sub-dashboard not found.");
        }

        await closeBlockingApplicationDialogs(page).catch(() => { });
        await sleep(1500);

        console.log("[NAV] Waiting for date list to load...");
        for (let i = 0; i < 20; i++) {
            const body = await bodyText();
            const hasDate =
                /\b\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}\b/.test(body) ||
                (await page.locator(ModuleSelectors.S0061).count().catch(() => 0)) > 0;
            if (hasDate) {
                console.log(`[NAV] List appears ready. URL: ${page.url()}`);
                return;
            }
            await sleep(500);
        }

        console.log(`[NAV] List page URL: ${page.url()}`);
        if (!isListPage(page.url()) && !/\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}/.test(await bodyText())) {
            await dumpPage("LIST NOT LOADED AFTER FRESH REGISTRATION");
            throw new Error(`Date list not loaded after Fresh Registration. URL: ${page.url()}`);
        }

        console.log("List page opened via Dashboard → Registration → Fresh Registration");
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
            ModuleSelectors.S0062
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

        const loose = page.locator(ModuleSelectors.S0063);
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

        const anchors = page.locator(ModuleSelectors.S0064);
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
                const parentLink = el.locator(ModuleSelectors.S0065).first();
                if (
                    (await parentLink.count().catch(() => 0)) &&
                    (await parentLink.isVisible().catch(() => false))
                ) {
                    clickable = parentLink;
                } else {
                    const parentBtn = el.locator(ModuleSelectors.S0066).first();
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

        const checkboxSelectors = [
            "#mat-mdc-checkbox-0-input",
            "input[type='checkbox']",
            "mat-checkbox input",
            ".mat-mdc-checkbox input",
            "[type='checkbox']"
        ];

        for (const sel of checkboxSelectors) {
            const checkbox = page.locator(sel).first();
            try {
                await checkbox.waitFor({ state: "visible", timeout: 8000 });
                console.log(`✅ Checkbox found: ${sel}`);
                if (await checkbox.isChecked().catch(() => false)) {
                    console.log("✅ Checkbox is already checked");
                    return true;
                }
                await checkbox.check({ force: true, timeout: 5000 }).catch(async () => {
                    await checkbox.click({ force: true });
                });
                await page.waitForTimeout(300);
                if (await checkbox.isChecked().catch(() => false)) {
                    console.log("✅ Checkbox checked successfully");
                    return true;
                }
            } catch {
                // try next
            }
        }
        console.log("❌ Checkbox not found / not checked");
        return false;
    };

    const openActionDropdownAndVerify = async (): Promise<boolean> => {
        console.log("");
        console.log("STEP - ACTION DROPDOWN → VERIFY");

        const matSelects = page.locator(ModuleSelectors.S0067);
        const msCount = await matSelects.count().catch(() => 0);
        console.log(`mat-select / combobox count: ${msCount}`);

        let opened = false;
        for (let i = 0; i < msCount; i++) {
            const sel = matSelects.nth(i);
            if (!(await sel.isVisible().catch(() => false))) continue;

            const nearby = await sel
                .evaluate((el: HTMLElement) => {
                    return (
                        el.closest("div, mat-form-field, .field, .form-group, td, th, label")?.textContent ||
                        el.textContent ||
                        ""
                    )
                        .replace(/\s+/g, " ")
                        .trim()
                        .slice(0, 120);
                })
                .catch(() => "");

            console.log(`  select[${i}]: "${nearby}"`);

            const looksAction =
                /action|verify|status/i.test(nearby) ||
                nearby.toLowerCase().includes("verify") ||
                i === 0;

            if (!looksAction && i > 0) continue;

            console.log(`Opening Action/Verify select index ${i}`);
            await sel.click({ force: true, timeout: 5000 }).catch(async () => {
                await sel.evaluate((e: HTMLElement) => e.click());
            });
            opened = true;
            await sleep(600);
            break;
        }

        if (!opened) {
            const actionTriggerSelectors = [
                "button:has-text('Action')",
                "button:has-text('Actions')",
                "a:has-text('Action')",
                "[role='button']:has-text('Action')",
                "[aria-label*='Action' i]",
                "mat-select",
                ".mat-mdc-select",
                "[role='combobox']",
                ".p-dropdown"
            ];

            for (const sel of actionTriggerSelectors) {
                const triggers = page.locator(sel);
                const n = await triggers.count().catch(() => 0);
                for (let i = 0; i < n; i++) {
                    const trigger = triggers.nth(i);
                    if (!(await trigger.isVisible().catch(() => false))) continue;
                    console.log(`Trying Action trigger: ${sel} #${i}`);
                    if (await safeClickEl(trigger, `Action trigger ${sel}`)) {
                        opened = true;
                        await sleep(700);
                        break;
                    }
                }
                if (opened) break;
            }
        }

        if (!opened) {
            console.log("⚠️ Action dropdown trigger not found — trying direct Verify");
        } else {
            console.log("✅ Action dropdown opened");
        }

        const verifySelectors = [
            "span.mat-mdc-select-min-line:has-text('Verify')",
            "span.mat-mdc-select-min-line.ng-star-inserted:has-text('Verify')",
            "mat-option:has-text('Verify')",
            ".mat-mdc-option:has-text('Verify')",
            "[role='option']:has-text('Verify')",
            "[role='menuitem']:has-text('Verify')",
            ".p-dropdown-item:has-text('Verify')",
            "li:has-text('Verify')",
            "span:has-text('Verify')",
            "button:has-text('Verify')",
            "a:has-text('Verify')"
        ];

        for (const sel of verifySelectors) {
            const opts = page.locator(sel);
            const n = await opts.count().catch(() => 0);
            for (let i = 0; i < n; i++) {
                const opt = opts.nth(i);
                if (!(await opt.isVisible().catch(() => false))) continue;
                const t = (await textOf(opt)).trim();
                if (!/verify/i.test(t)) continue;
                if (t.toLowerCase() !== "verify" && t.length > 20) continue;
                console.log(`VERIFY option found via ${sel}: "${t}"`);
                if (await safeClickEl(opt, `Verify option "${t}"`)) {
                    await sleep(1000);
                    console.log("✅ VERIFY selected");
                    return true;
                }
            }
        }

        console.log("❌ Verify not found in Action dropdown or page");
        return false;
    };

    const clickApprove = async (): Promise<boolean> => {
        console.log("");
        console.log("STEP - APPROVE");

        await sleep(500);
        await closeBlockingApplicationDialogs(page).catch(() => { });

        const approveSelectors = [
            "button:has(span.mdc-button__label:has-text('Approve'))",
            "span.mdc-button__label:has-text('Approve')",
            "button:has-text('Approve')",
            "button span:has-text('Approve')",
            "[role='button']:has-text('Approve')",
            "input[type='submit'][value*='Approve' i]",
            "input[type='button'][value*='Approve' i]"
        ];

        for (const sel of approveSelectors) {
            const candidates = page.locator(sel);
            const n = await candidates.count().catch(() => 0);
            for (let i = 0; i < n; i++) {
                let el = candidates.nth(i);
                if (sel.includes("span.mdc-button__label")) {
                    const parentBtn = el.locator(ModuleSelectors.S0068).first();
                    if ((await parentBtn.count().catch(() => 0)) > 0) {
                        el = parentBtn;
                    }
                }
                if (!(await el.isVisible().catch(() => false))) continue;
                const t = (await textOf(el)).trim();
                console.log(`Approve candidate: "${t}" via ${sel}`);
                if (!/approve/i.test(t) && !sel.includes("Approve")) continue;
                if (await safeClickEl(el, `Approve "${t}"`)) {
                    await sleep(1500);
                    console.log("✅ APPROVE CLICKED");
                    return true;
                }
            }
        }

        const byRole = page.getByRole("button", { name: /approve/i });
        const rc = await byRole.count().catch(() => 0);
        for (let i = 0; i < rc; i++) {
            const b = byRole.nth(i);
            if (!(await b.isVisible().catch(() => false))) continue;
            if (await safeClickEl(b, "Approve (role)")) {
                await sleep(1500);
                console.log("✅ APPROVE CLICKED (role)");
                return true;
            }
        }

        console.log("❌ APPROVE BUTTON NOT FOUND");
        return false;
    };

    const handleAfterApprove = async (): Promise<"ESIGN" | "DISCARD" | "UNKNOWN"> => {
        console.log("");
        console.log("STEP - AFTER APPROVE (E-Sign or Pending discard)");

        const pendingMsg =
            "You cannot proceed with the application as the action from the DM/Specified Authority is still pending.";

        const context = page.context();
        const start = Date.now();
        const waitMs = TIMEOUT.navigation;

        while (Date.now() - start < waitMs) {
            for (const p of context.pages()) {
                if (p.isClosed()) continue;
                const body = (await p.locator(ModuleSelectors.S0034).innerText().catch(() => "")).replace(/\s+/g, " ");
                if (body.includes(pendingMsg) || body.toLowerCase().includes("action from the dm/specified authority is still pending")) {
                    console.log("[AFTER APPROVE] Pending message detected → DISCARD");
                    console.log(`[AFTER APPROVE] Message: ${pendingMsg}`);
                    return "DISCARD";
                }
            }

            for (const p of context.pages()) {
                if (p.isClosed()) continue;
                trackPage(p);
                const esign = await findExactButton(p, /^E-Sign\s*&\s*Submit$/i);
                if (esign) {
                    console.log("[AFTER APPROVE] E-Sign & Submit detected");
                    return "ESIGN";
                }
            }

            for (const p of context.pages()) {
                if (p.isClosed()) continue;
                if (isCdacUrl(p.url())) {
                    console.log("[AFTER APPROVE] CDAC page already open");
                    return "ESIGN";
                }
            }

            await sleep(500);
        }

        const finalBody = await bodyText();
        if (
            finalBody.includes(pendingMsg) ||
            finalBody.toLowerCase().includes("action from the dm/specified authority is still pending")
        ) {
            console.log("[AFTER APPROVE] Pending message on final check → DISCARD");
            return "DISCARD";
        }

        console.log("[AFTER APPROVE] Neither E-Sign nor pending message clearly detected");
        await dumpPage("AFTER APPROVE UNKNOWN");
        return "UNKNOWN";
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

        const onList =
            /verification-list|title-verification|pr-verification/i.test(page.url()) ||
            /\b\d{1,2}[\/\-]\d{1,2}[\/\-]\d{4}\b/.test(await bodyText());
        if (!onList) {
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
            url.includes("title-verification") ||
            url.includes("pr-verification")
        ) {
            detailsReached = true;
            break;
        }
        const hasControls =
            (await page
                .locator(
                    ModuleSelectors.S0069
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
        ModuleSelectors.S0070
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
        const currentVal = (await titleInput.inputValue().catch(() => "")).trim();
        console.log(`Current title/reference value: "${currentVal}"`);

        if (!currentVal) {
            console.log("TITLE/REFERENCE is empty → typing SEARCH_PREFIX");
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
                    console.log(`FIRST SUGGESTION (or match): ${sText}`);
                    if (await safeClickEl(suggestion, `Suggestion "${sText}"`)) {
                        picked = true;
                        await sleep(900);
                        break;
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
            console.log("TITLE/REFERENCE already has a value — skipping type");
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
    const textareas = page.locator(ModuleSelectors.S0071);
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
        const reasonInputs = page.locator(
            ModuleSelectors.S0072
        );
        const riCount = await reasonInputs.count().catch(() => 0);
        for (let i = 0; i < riCount; i++) {
            const inp = reasonInputs.nth(i);
            if (!(await inp.isVisible().catch(() => false))) continue;
            await inp.fill(REASON);
            reasonFilled = true;
            console.log("REASON FILLED (input)");
            break;
        }
    }

    if (!reasonFilled) {
        console.log("Reason field not found — continuing");
    }

    console.log("");
    console.log("STEP 8 - APPROVE");

    await sleep(800);
    await closeBlockingApplicationDialogs(page).catch(() => { });

    let approved = await clickApprove();
    if (!approved) {
        console.log("Approve not found — waiting 1.5s and retrying...");
        await sleep(1500);
        approved = await clickApprove();
    }

    if (!approved) {
        console.log("❌ APPROVE FAILED");
        await dumpPage("APPROVE DEBUG");
        await page.pause();
        return;
    }
    console.log("APPROVE CLICKED");

    const after = await handleAfterApprove();

    if (after === "DISCARD") {
        console.log("");
        console.log("==================================================");
        console.log("DISCARD — Pending DM/Specified Authority action");
        console.log(`DATE: ${selectedDate}`);
        console.log(`URL: ${page.url()}`);
        console.log("==================================================");
        await dumpPage("DISCARD PAGE");
        await page.pause();
        return;
    }

    if (after === "ESIGN") {
        console.log("[FLOW] Proceeding to E-Sign flow (same as existing e-sign)");
        const context = page.context();
        let cdacPage: Page | null = null;
        for (const p of context.pages()) {
            if (p.isClosed()) continue;
            if (isCdacUrl(p.url())) {
                cdacPage = p;
                break;
            }
        }

        const esignBtn = await findExactButton(page, /^E-Sign\s*&\s*Submit$/i);
        if (esignBtn) {
            await safeClick(esignBtn, "E-Sign & Submit");
            console.log("[ESIGN] ✓ E-Sign & Submit clicked from PR flow");
        } else {
            try {
                const result = await findExactButtonAcrossPages(
                    context,
                    /^E-Sign\s*&\s*Submit$/i,
                    "E-Sign & Submit",
                    TIMEOUT.element
                );
                await safeClick(result.button, "E-Sign & Submit");
            } catch {
                console.log("[ESIGN] E-Sign button not found — may already be on CDAC");
            }
        }

        if (!cdacPage) {
            cdacPage = await findCdacPage(context, page);
        }

        await handleCdacEsign(cdacPage, page);
    }

    console.log("");
    console.log("==================================================");
    console.log("FLOW COMPLETED");
    console.log(`DATE: ${selectedDate}`);
    console.log(`URL: ${page.url()}`);
    console.log(`REASON FILLED: ${reasonFilled}`);
    console.log(`AFTER APPROVE: ${after}`);
    console.log("BROWSER KEPT OPEN");
    console.log("==================================================");

    await dumpPage("FINAL PAGE");
    await page.pause();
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
            ModuleSelectors.S0073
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
                ModuleSelectors.S0068
            );

        if (
            await isVisible(button) &&
            await isEnabled(button)
        ) {

            return button;
        }
    }

    const buttons =
        page.locator(ModuleSelectors.S0010);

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
                    ModuleSelectors.S0035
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
            ModuleSelectors.S0075
        ),

        page.locator(
            ModuleSelectors.S0076
        ),

        page.locator(
            ModuleSelectors.S0077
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
                    ModuleSelectors.S0033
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
            ModuleSelectors.S0036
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
            ModuleSelectors.S0078
        ),

        page.locator(
            ModuleSelectors.S0079
        ),

        page.locator(
            ModuleSelectors.S0080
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
            ModuleSelectors.S0073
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
                ModuleSelectors.S0068
            );

        if (
            await isVisible(button) &&
            await isEnabled(button)
        ) {

            return button;
        }
    }

    const buttons =
        page.locator(ModuleSelectors.S0010);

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
            ModuleSelectors.S0073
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
                ModuleSelectors.S0068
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
        page.locator(ModuleSelectors.S0010);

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
                        ModuleSelectors.S0081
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

    await openRegistrationList(
        page
    );

    // PR verification ends with page.pause() inside openRegistrationList
    // (or after e-sign / discard). E-sign helpers are reused as-is when needed.
}

export { TEST_DATA, sleep, isVisible, isEnabled, textOf, normalizedUrl, Page, Locator, BrowserContext };
