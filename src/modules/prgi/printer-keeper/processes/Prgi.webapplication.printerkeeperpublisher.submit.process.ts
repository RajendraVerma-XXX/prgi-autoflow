import { credentialManager } from "../../../../../core/security/credential-manager";
import { expect } from "@playwright/test";
import * as fs from "fs";
import path from "path";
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
    `${BASE_URL}/#/auth/publisher/registration/registration-list`;

export function getPublisherLoginId(): string {
    const override = process.env.PUBLISHER_LOGIN_ID?.trim();
    if (override) return override;
    const handoffPath = path.resolve(process.cwd(), process.env.PART_A_HANDOFF_PATH?.trim() || "artifacts/invite-publisher-user.json");
    if (!fs.existsSync(handoffPath)) {
        throw new Error(`[AUTH] Publisher handoff file not found: ${handoffPath}. Run Registration Part-A before this workflow.`);
    }
    const handoff = JSON.parse(fs.readFileSync(handoffPath, "utf8")) as { email?: unknown };
    if (typeof handoff.email !== "string" || !/^\\S+@\\S+\\.\\S+$/.test(handoff.email.trim())) {
        throw new Error(`[AUTH] Publisher handoff file has no valid email: ${handoffPath}`);
    }
    return handoff.email.trim();
}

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
        "STEP 1 - PUBLISHER LOGIN"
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

    const storedCredentials = await credentialManager.get(getPublisherLoginId(), "invitedPublisher");

    await fillInput(
        username,
        getPublisherLoginId(),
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

export async function openRegistrationList(
    page: Page
): Promise<void> {

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "STEP 2 - OPEN REGISTRATION LIST"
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

    await closeBlockingApplicationDialogs(page);

    console.log(
        "[LIST] URL:",
        page.url()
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

    await openRegistrationList(
        page
    );

    await openFirstRegistration(
        page
    );

    let action =
        await waitForAction(
            page
        );

    if (
        action === "ESIGN"
    ) {

        console.log("");
        console.log(
            "=================================================="
        );

        console.log(
            "[FLOW] E-SIGN path selected."
        );

        console.log(
            "=================================================="
        );

        await clickEsign(
            page
        );

        const cdacPage =
            await findCdacPage(
                context,
                page
            );

        await handleCdacEsign(
            cdacPage,
            page
        );

        console.log(
            "[FLOW] CDAC page remains OPEN."
        );

        await reopenAndConfirm(
            page
        );

        action =
            await waitForAction(
                page
            );

        if (
            action === "ESIGN"
        ) {

            throw new Error(
                "E-Sign is still available after E-Sign callback. Payment was not reached."
            );
        }

        if (
            action !== "PAYMENT"
        ) {

            throw new Error(
                "Payment of Registration Fee was not available after E-Sign callback."
            );
        }

        console.log(
            "[FLOW] ✓ E-Sign completed. Moving to Payment."
        );
    }

    if (
        action === "PAYMENT"
    ) {

        console.log("");
        console.log(
            "=================================================="
        );

        console.log(
            "[FLOW] PAYMENT path selected."
        );

        console.log(
            "=================================================="
        );

        await paymentFlow(
            page
        );
    }

    console.log("");
    console.log(
        "=================================================="
    );

    console.log(
        "[FLOW] ✓ Complete publisher flow finished."
    );

    console.log(
        "[FLOW] Browser remains OPEN."
    );

    console.log(
        "[FLOW] Playwright pages remain OPEN unless externally closed."
    );

    console.log(
        "[FLOW] CDAC page remains OPEN."
    );

    console.log(
        `[FLOW] Total open pages: ${context.pages().length}`
    );

    console.log(
        "=================================================="
    );
}

export { TEST_DATA, sleep, isVisible, isEnabled, textOf, normalizedUrl, Page, Locator, BrowserContext };
