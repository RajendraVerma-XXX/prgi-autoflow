import { credentialManager, resolveConfiguredCredentialIdentity } from "../../../../core/security/credential-manager";
import { expect } from "@playwright/test";
import { SELECTORS as ModuleSelectors } from "../../selectors/index";
import { clickUnique, fillLabeledField } from "../../../../../automation/components/prgi-primitives";
import { normalize } from "../../../../../automation/components/prgi-primitives";
import type { Page, Locator, TestInfo } from "@playwright/test";


import fs from "node:fs";
import path from "node:path";
import { TEST_DATA } from "../../../../../../test-data";

export const APPOINTMENT_TEST_DATA = (TEST_DATA as unknown as {
    helpDeskAppointment?: Record<string, unknown>;
}).helpDeskAppointment ?? {};

export function configString(environmentValue: string | undefined, testDataValue: unknown): string {
    const value = environmentValue || testDataValue || "";
    return String(value).trim();
}

export const CONFIG = {
    baseUrl: (process.env.PRGI_URL || process.env.BASE_URL || "http://35.244.3.22/rni-uat").trim().replace(/\/+$/, ""),
    username: (process.env.PRGI_USERNAME || process.env.OWNER_LOGIN_ID || "").trim(),
    password: "",
    captchaTimeoutMs: Number.isFinite(Number(process.env.PRGI_CAPTCHA_TIMEOUT_MS)) && Number(process.env.PRGI_CAPTCHA_TIMEOUT_MS) > 0
        ? Number(process.env.PRGI_CAPTCHA_TIMEOUT_MS)
        : 120000
};


export const HELP_DESK_CONFIG = {
    meetingType: configString(
        process.env.PRGI_APPOINTMENT_MEETING_TYPE,
        APPOINTMENT_TEST_DATA.meetingType || "online"
    ).toLowerCase(),

    purpose: configString(
        process.env.PRGI_APPOINTMENT_PURPOSE,
        APPOINTMENT_TEST_DATA.purpose || "Other"
    ),

    purposeOther: configString(
        process.env.PRGI_APPOINTMENT_PURPOSE_OTHER,
        APPOINTMENT_TEST_DATA.purposeOther
    ),

    searchBy: configString(
        process.env.PRGI_APPOINTMENT_SEARCH_BY,
        APPOINTMENT_TEST_DATA.searchBy
    ).toLowerCase(),

    identifier: configString(
        process.env.PRGI_APPOINTMENT_IDENTIFIER,
        APPOINTMENT_TEST_DATA.identifier
    ),

    title: configString(
        process.env.PRGI_APPOINTMENT_TITLE,
        APPOINTMENT_TEST_DATA.title
    ),

    issueDescription: configString(
        process.env.PRGI_APPOINTMENT_ISSUE,
        APPOINTMENT_TEST_DATA.issueDescription
    ),

    appointmentDate: configString(
        process.env.PRGI_APPOINTMENT_DATE,
        APPOINTMENT_TEST_DATA.appointmentDate
    ),

    referenceNumber: configString(
        process.env.PRGI_APPOINTMENT_REFERENCE,
        APPOINTMENT_TEST_DATA.referenceNumber
    ),

    tokenNumber: configString(
        process.env.PRGI_APPOINTMENT_TOKEN,
        APPOINTMENT_TEST_DATA.tokenNumber
    ),

    visitorType: configString(
        process.env.PRGI_APPOINTMENT_VISITOR_TYPE,
        APPOINTMENT_TEST_DATA.visitorType || "self"
    ).toLowerCase()
};

export const BASE_URL = CONFIG.baseUrl.replace(/\/+$/, "");
export const LOGIN_URL = `${BASE_URL}/#/auth/login`;
export const TIMEOUT = 30000;

if (!/^https?:\/\//i.test(BASE_URL)) {
    throw new Error("PRGI_URL or BASE_URL must be a valid HTTP(S) base URL.");
}

if (!Number.isFinite(CONFIG.captchaTimeoutMs) || CONFIG.captchaTimeoutMs <= 0) {
    throw new Error("PRGI_CAPTCHA_TIMEOUT_MS must be a positive number.");
}
export const ARTIFACT_DIR = path.resolve(process.cwd(), "artifacts", "helpdesk-appointment");
export const RUN_ID = `${new Date().toISOString().replace(/[-:.TZ]/g, "")}-${process.pid}`;
export const AUDIT_FILE = path.join(ARTIFACT_DIR, `helpdesk-appointment-${RUN_ID}.jsonl`);

export const DIALOG_SELECTOR = [
    '.p-dialog:visible',
    '[role="dialog"]:visible',
    '.mat-mdc-dialog-container:visible',
    '.mat-dialog-container:visible',
    '.cdk-overlay-pane:has(.mat-mdc-dialog-container):visible',
    '.cdk-overlay-pane:has(mat-dialog-container):visible',
    '.cdk-overlay-pane:has([role="dialog"]):visible',
    '.modal-dialog:visible',
    '.modal.show:visible',
    '.modal:visible',
    '.ui-dialog:visible',
    '.ant-modal:visible',
    '.swal2-popup:visible',
    '.swal2-container:visible .swal2-popup:visible'
].join(", ");

export function audit(event: Record<string, unknown>): void {
    fs.mkdirSync(ARTIFACT_DIR, { recursive: true });

    const redact = (value: unknown, key = ""): unknown => {
        if (/password|captcha|otp|aadhaar|aadhar|pan|mobile|phone|email|token|secret|authorization/i.test(key)) {
            return "[REDACTED]";
        }

        if (typeof value === "string") {
            return value
                .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[EMAIL REDACTED]")
                .replace(/\b\d{12}\b/g, "[12-DIGIT ID REDACTED]")
                .replace(/\b[6-9]\d{9}\b/g, "[PHONE REDACTED]")
                .replace(/([?&#][^=&#\s]+)=([^&#\s]*)/g, "$1=[REDACTED]");
        }

        if (Array.isArray(value)) {
            return value.map(item => redact(item));
        }

        if (value && typeof value === "object") {
            return Object.fromEntries(
                Object.entries(value as Record<string, unknown>)
                    .map(([keyName, item]) => [keyName, redact(item, keyName)])
            );
        }

        return value;
    };

    fs.appendFileSync(
        AUDIT_FILE,
        `${JSON.stringify({
            ...redact(event) as Record<string, unknown>,
            timestamp: new Date().toISOString(),
            runId: RUN_ID
        })}\n`,
        "utf8"
    );
}

export async function step<T>(
    page: Page,
    name: string,
    action: () => Promise<T>
): Promise<T> {
    const started = Date.now();

    audit({ step: name, status: "START", url: page.url() });
    console.log(`[HELPDESK] START ${name}`);

    try {
        const result = await action();

        audit({
            step: name,
            status: "PASS",
            durationMs: Date.now() - started,
            url: page.url()
        });

        console.log(`[HELPDESK] PASS ${name} (${Date.now() - started}ms)`);
        return result;
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error);

        audit({
            step: name,
            status: "FAIL",
            durationMs: Date.now() - started,
            url: page.isClosed() ? "[CLOSED]" : page.url(),
            message
        });

        throw error;
    }
}

export async function captureFailure(page: Page, info: TestInfo): Promise<void> {
    fs.mkdirSync(ARTIFACT_DIR, { recursive: true });

    if (page.isClosed()) return;

    const screenshot = info.outputPath(`helpdesk-failure-${Date.now()}.png`);

    await page.screenshot({
        path: screenshot,
        fullPage: true
    }).catch(() => undefined);

    if (fs.existsSync(screenshot)) {
        await info.attach("helpdesk-failure-screenshot", {
            path: screenshot,
            contentType: "image/png"
        }).catch(() => undefined);
    }

    const body = (await page.locator(ModuleSelectors.S0001).innerText().catch(() => ""))
        .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[EMAIL REDACTED]")
        .replace(/\b\d{12}\b/g, "[12-DIGIT ID REDACTED]")
        .replace(/\b[6-9]\d{9}\b/g, "[PHONE REDACTED]")
        .slice(0, 15000);

    const domEvidence = await page.locator(ModuleSelectors.S0001).evaluate(bodyNode => {
        const visible = (element: Element) => {
            const node = element as HTMLElement;
            const style = window.getComputedStyle(node);
            const rect = node.getBoundingClientRect();

            return style.display !== "none"
                && style.visibility !== "hidden"
                && Number(style.opacity) !== 0
                && rect.width > 0
                && rect.height > 0;
        };

        const all = Array.from(
            bodyNode.querySelectorAll(
                "a,button,[role],[tabindex],[routerlink],[ng-reflect-router-link],mat-card,[class*='tile'],[class*='card'],[class*='menu'],[class*='nav']"
            )
        );

        return all.filter(visible).map(element => {
            const node = element as HTMLElement;

            return {
                tag: node.tagName.toLowerCase(),
                text: (node.innerText || node.textContent || "")
                    .replace(/\s+/g, " ")
                    .trim()
                    .slice(0, 180),
                role: node.getAttribute("role"),
                ariaLabel: node.getAttribute("aria-label"),
                title: node.getAttribute("title"),
                href: node.getAttribute("href"),
                routerLink: node.getAttribute("routerlink")
                    || node.getAttribute("ng-reflect-router-link"),
                tabIndex: node.getAttribute("tabindex"),
                className: String(node.className || "").slice(0, 160)
            };
        }).slice(0, 100);
    }).catch(() => []);

    const diagnostic = info.outputPath(`helpdesk-diagnostics-${Date.now()}.txt`);

    fs.writeFileSync(
        diagnostic,
        `URL: ${page.url()}\nTimestamp: ${new Date().toISOString()}\nVisible text:\n${body}\nVisible navigation/control census:\n${JSON.stringify(domEvidence, null, 2)}`,
        "utf8"
    );

    await info.attach("helpdesk-diagnostics", {
        path: diagnostic,
        contentType: "text/plain"
    }).catch(() => undefined);
}

export async function waitForUi(page: Page): Promise<void> {
    await expect(page.locator(ModuleSelectors.S0001)).toBeVisible({ timeout: TIMEOUT });

    await page.locator(
        ModuleSelectors.S0002
    ).first().waitFor({
        state: "hidden",
        timeout: 30000
    }).catch(() => undefined);
}

export async function closeRealDialogs(page: Page): Promise<void> {
    const safePattern = /^\s*(?:close|dismiss|ok|got it|acknowledge|acknowledged|cancel|continue|understood|no thanks|not now|later|skip|×|x)\s*$/i;

    for (let round = 0; round < 10; round++) {
        const dialogs = page.locator(DIALOG_SELECTOR);

        if (await dialogs.count().catch(() => 0) === 0) return;

        const dialog = dialogs.first();

        const candidates = dialog.locator(
            ModuleSelectors.S0003
        );

        let clicked = false;

        for (let i = 0; i < await candidates.count().catch(() => 0); i++) {
            const button = candidates.nth(i);

            if (!(await button.isVisible().catch(() => false))) continue;
            if (!(await button.isEnabled().catch(() => false))) continue;

            const label = [
                await button.getAttribute("aria-label").catch(() => ""),
                await button.getAttribute("title").catch(() => ""),
                await button.innerText().catch(() => "")
            ].join(" ").replace(/\s+/g, " ").trim();

            const closeAttribute = await button.evaluate(node =>
                node.hasAttribute("mat-dialog-close")
                || node.hasAttribute("data-dismiss")
            ).catch(() => false);

            const closeClass = await button.evaluate(node =>
                node.classList.contains("p-dialog-header-close")
                || node.classList.contains("mat-mdc-dialog-close")
                || node.classList.contains("close")
                || node.classList.contains("btn-close")
            ).catch(() => false);

            if (!safePattern.test(label) && !closeAttribute && !closeClass) continue;

            await button.click({ timeout: 5000 });
            await expect(dialog).toBeHidden({ timeout: 10000 });

            audit({
                step: "CLOSE_SAFE_DIALOG",
                status: "PASS",
                label,
                url: page.url()
            });

            clicked = true;
            break;
        }

        if (!clicked) {
            const text = (await dialog.innerText().catch(() => ""))
                .replace(/\s+/g, " ")
                .slice(0, 500);

            throw new Error(
                `A dialog is visible but has no recognized safe close action. Dialog text: ${text}`
            );
        }
    }

    if (await page.locator(DIALOG_SELECTOR).count().catch(() => 0)) {
        throw new Error("Dialog handling exceeded the safety limit.");
    }
}

export async function installBrowserDialogHandler(page: Page): Promise<void> {
    page.on("dialog", async dialog => {
        const message = dialog.message()
            .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[EMAIL REDACTED]");

        audit({
            step: "BROWSER_DIALOG",
            type: dialog.type(),
            message,
            url: page.url()
        });

        if (dialog.type() === "alert") {
            await dialog.accept().catch(() => undefined);
        } else {
            await dialog.dismiss().catch(() => undefined);
        }
    });
}

export async function login(page: Page): Promise<void> {
    if (!CONFIG.username.trim()) {
        throw new Error(
            "Set PRGI_USERNAME and enroll its password in Windows Credential Manager before running the test."
        );
    }

    await installBrowserDialogHandler(page);

    await page.goto(LOGIN_URL, {
        waitUntil: "domcontentloaded",
        timeout: 60000
    });

    await expect(page.locator(ModuleSelectors.S0001)).toBeVisible({ timeout: TIMEOUT });

    await page.waitForTimeout(700);
    await closeRealDialogs(page);

    await page.waitForTimeout(300);
    await closeRealDialogs(page);

    const username = page.locator(
        ModuleSelectors.S0004
    ).first();

    const password = page.locator(
        ModuleSelectors.S0005
    ).first();

    await expect(username).toBeVisible({ timeout: TIMEOUT });
    await expect(password).toBeVisible({ timeout: TIMEOUT });

    const storedCredentials = await credentialManager.get(CONFIG.username.trim(), resolveConfiguredCredentialIdentity("admin"));
    await username.fill(CONFIG.username.trim());
    await password.fill(storedCredentials.password);

    const captcha = page.locator(
        ModuleSelectors.S0006
    ).first();

    if (await captcha.isVisible().catch(() => false)) {
        console.log("[SECURITY] Waiting for CAPTCHA input.");

        const captchaTimeout = CONFIG.captchaTimeoutMs;

        await expect.poll(
            async () => {
                if (!(await captcha.isVisible().catch(() => false))) {
                    return "not-visible";
                }

                const value = (await captcha.inputValue().catch(() => "")).trim();
                return value.length > 0 ? "entered" : "empty";
            },
            {
                timeout: captchaTimeout,
                intervals: [250, 500, 1000],
                message: "CAPTCHA input was not detected before timeout."
            }
        ).toBe("entered");

        console.log("[SECURITY] CAPTCHA input detected.");
    }

    await closeRealDialogs(page);

    const loginButtons = page.locator(
        ModuleSelectors.S0007
    ).filter({
        hasText: /^\s*login\s*$/i
    });

    let clicked = false;

    for (
        let i = 0;
        i < await loginButtons.count().catch(() => 0);
        i++
    ) {
        const button = loginButtons.nth(i);

        if (await button.isEnabled().catch(() => false)) {
            await button.click({ timeout: 10000 });
            clicked = true;
            break;
        }
    }

    if (!clicked) {
        const submits = page.locator(
            ModuleSelectors.S0008
        );

        const enabled: Locator[] = [];

        for (
            let i = 0;
            i < await submits.count().catch(() => 0);
            i++
        ) {
            const item = submits.nth(i);

            if (
                await item.isVisible().catch(() => false) &&
                await item.isEnabled().catch(() => false)
            ) {
                enabled.push(item);
            }
        }

        if (enabled.length !== 1) {
            const visibleText = normalize(
                await page.locator(ModuleSelectors.S0001).innerText().catch(() => "")
            ).slice(0, 2000);

            throw new Error(
                `Could not identify one enabled login submit button. Found ${enabled.length}. Visible text=${visibleText}`
            );
        }

        await enabled[0].click({ timeout: 10000 });
    }

    console.log("[HELPDESK] Login submit clicked.");

    await expect.poll(
        async () => {
            if (/#\/auth\/login/i.test(page.url())) {
                return false;
            }

            const body = await page.locator(ModuleSelectors.S0001).innerText().catch(() => "");

            const dashboardRoute = /#\/auth\/dashboard(?:[/?]|$)/i.test(
                page.url()
            );

            return dashboardRoute && /dashboard/i.test(body);
        },
        {
            timeout: 60000,
            intervals: [500, 1000],
            message: "Login did not reach the authenticated dashboard."
        }
    ).toBe(true).catch(async error => {
        const body = normalize(
            await page.locator(ModuleSelectors.S0001).innerText().catch(() => "")
        ).slice(0, 5000);

        const screenshot = path.join(
            ARTIFACT_DIR,
            `login-failure-${Date.now()}.png`
        );

        fs.mkdirSync(ARTIFACT_DIR, { recursive: true });

        await page.screenshot({
            path: screenshot,
            fullPage: true
        }).catch(() => undefined);

        throw new Error(
            `Login did not reach a verifiable authenticated dashboard. URL=${page.url()}. Visible text=${body}. Original error=${error instanceof Error ? error.message : String(error)}`
        );
    });

    await waitForUi(page);
    await closeRealDialogs(page);

    audit({
        step: "LOGIN_VERIFIED",
        status: "PASS",
        url: page.url()
    });

    console.log("[HELPDESK] Login verified successfully.");
}



export async function clickText(page: Page, text: string, exact = true): Promise<void> {
    const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = exact
        ? new RegExp(`^\\s*${escaped}\\s*$`, "i")
        : new RegExp(escaped, "i");

    const actionable = page.locator(
        ModuleSelectors.S0009
    ).filter({ hasText: pattern });
    const matches: Locator[] = [];
    for (let i = 0; i < await actionable.count().catch(() => 0); i++) {
        const item = actionable.nth(i);
        const actual = normalize(await item.innerText().catch(() => ""));
        if ((exact ? actual === normalize(text) : pattern.test(actual)) && await item.isEnabled().catch(() => true)) matches.push(item);
    }
    if (matches.length === 1) {
        await clickUnique(matches[0], text);
        return;
    }
    if (matches.length > 1) throw new Error(`${text}: multiple actionable controls matched exact navigation text.`);
    const textLocator = page.getByText(pattern);
    const textMatches: Locator[] = [];
    for (let i = 0; i < await textLocator.count().catch(() => 0); i++) {
        const item = textLocator.nth(i);
        if (await item.isVisible().catch(() => false) && normalize(await item.innerText().catch(() => "")) === normalize(text)) textMatches.push(item);
    }
    if (textMatches.length !== 1) throw new Error(`${text}: expected one visible text target, found ${textMatches.length}.`);
    await clickUnique(textMatches[0], text);
}

export async function openDashboard(page: Page): Promise<void> {
    await waitForUi(page);
    await closeRealDialogs(page);

    if (/#\/auth\/login/i.test(page.url())) {
        throw new Error(`Cannot open Dashboard while the login route is active. URL=${page.url()}`);
    }

    const body = normalize(await page.locator(ModuleSelectors.S0001).innerText().catch(() => ""));
    if (/#\/auth\/dashboard(?:[/?]|$)/i.test(page.url()) && /dashboard/i.test(body)) {
        audit({ step: "DASHBOARD_READY", status: "PASS", method: "authenticated-dashboard-route", url: page.url() });
        return;
    }

    console.log("Dashboards - open");
    await clickText(page, "Dashboard", true);
    await waitForUi(page);
    await closeRealDialogs(page);

    await expect.poll(async () => {
        const currentBody = normalize(await page.locator(ModuleSelectors.S0001).innerText().catch(() => ""));
        return /#\/auth\/dashboard(?:[/?]|$)/i.test(page.url()) || /dashboard/i.test(currentBody);
    }, { timeout: TIMEOUT, intervals: [250, 500] }).toBe(true);

    audit({ step: "DASHBOARD_READY", status: "PASS", method: "dashboard-navigation-click", url: page.url() });
}



export async function selectPrimeNgDate(page: Page, field: Locator, parsed: Date, description: string): Promise<boolean> {
    const calendarType = await field.evaluate(node => {
        const element = node as HTMLInputElement;

        if (
            element.closest("p-calendar, p-datepicker, .p-calendar, .p-datepicker") ||
            element.getAttribute("data-pc-name") === "datepicker"
        ) {
            return "primeng";
        }

        if (
            element.hasAttribute("data-mat-calendar") ||
            element.classList.contains("mat-datepicker-input") ||
            element.classList.contains("mat-mdc-datepicker-input") ||
            element.closest("mat-form-field, .mat-mdc-form-field")?.querySelector("mat-datepicker-toggle")
        ) {
            return "material";
        }

        return "unknown";
    }).catch(() => "unknown");

    if (calendarType === "unknown") return false;

    const monthNames = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"
    ];

    const targetMonth = parsed.getMonth();
    const targetYear = parsed.getFullYear();
    const targetDay = parsed.getDate();
    const targetLabel = `${monthNames[targetMonth]} ${targetYear}`;

    let calendar: Locator;

    if (calendarType === "primeng") {
        const toggle = field.locator(
            ModuleSelectors.S0011
        ).locator(
            ModuleSelectors.S0010
        ).first();

        if (await toggle.isVisible().catch(() => false)) {
            await toggle.click({ timeout: 10000 });
        } else {
            await field.click({ timeout: 10000, force: true });
        }

        calendar = page.locator(
            ModuleSelectors.S0012
        ).last();

        await expect(calendar).toBeVisible({ timeout: 5000 });

        let reached = false;

        for (let attempt = 0; attempt < 36; attempt++) {
            const headerText = (
                await calendar.locator(ModuleSelectors.S0013).innerText().catch(() => "")
            ).replace(/\s+/g, " ").trim();

            const monthText = await calendar.locator(ModuleSelectors.S0014).innerText().catch(() => "");
            const yearText = await calendar.locator(ModuleSelectors.S0015).innerText().catch(() => "");
            const combined = `${monthText} ${yearText}`.trim() || headerText;
            const match = combined.match(/([A-Za-z]+)\s+(\d{4})/);

            if (!match) {
                if (normalize(combined).includes(normalize(targetLabel))) {
                    reached = true;
                    break;
                }

                throw new Error(`${description}: could not read PrimeNG calendar header. Header='${combined}'.`);
            }

            const currentMonth = monthNames.findIndex(name =>
                name.toLowerCase().startsWith(match[1].toLowerCase())
            );
            const currentYear = Number(match[2]);

            if (currentMonth < 0) {
                throw new Error(`${description}: unrecognized PrimeNG calendar month '${combined}'.`);
            }

            if (currentMonth === targetMonth && currentYear === targetYear) {
                reached = true;
                break;
            }

            const delta = targetYear * 12 + targetMonth - (currentYear * 12 + currentMonth);
            const navigation = calendar.locator(
                delta < 0
                    ? "button.p-datepicker-prev, .p-datepicker-prev"
                    : "button.p-datepicker-next, .p-datepicker-next"
            ).first();

            if (
                !(await navigation.isVisible().catch(() => false)) ||
                !(await navigation.isEnabled().catch(() => false))
            ) {
                throw new Error(`${description}: PrimeNG calendar cannot navigate from '${combined}' to '${targetLabel}'.`);
            }

            await navigation.click();
            await page.waitForTimeout(100);
        }

        if (!reached) {
            throw new Error(`${description}: PrimeNG calendar did not reach ${targetLabel}.`);
        }

        const dayCells = calendar.locator(
            ModuleSelectors.S0016
        );

        const matches: Locator[] = [];

        for (let i = 0; i < await dayCells.count().catch(() => 0); i++) {
            const cell = dayCells.nth(i);

            if ((await cell.innerText().catch(() => "")).trim() !== String(targetDay)) continue;
            if (!(await cell.isVisible().catch(() => false))) continue;
            if (!(await cell.isEnabled().catch(() => true))) continue;

            matches.push(cell);
        }

        if (matches.length !== 1) {
            throw new Error(`${description}: expected one selectable PrimeNG date for ${targetLabel} ${targetDay}, found ${matches.length}.`);
        }

        await matches[0].click({ timeout: 10000 });
    } else {
        const calendarId = await field.getAttribute("data-mat-calendar");

        let toggle: Locator;

        if (calendarId) {
            toggle = page.locator(
                `mat-datepicker-toggle[for="${calendarId}"] button, mat-datepicker-toggle[for="${calendarId}"] .mat-datepicker-toggle`
            ).first();
        } else {
            toggle = field.locator(
                ModuleSelectors.S0018
            ).locator(ModuleSelectors.S0017).first();
        }

        if (await toggle.isVisible().catch(() => false)) {
            await toggle.click({ timeout: 10000 });
        } else {
            const fallbackToggle = field.locator(
                ModuleSelectors.S0018
            ).locator(ModuleSelectors.S0019).first();

            if (!(await fallbackToggle.isVisible().catch(() => false))) {
                throw new Error(`${description}: Angular Material date-picker toggle was not found.`);
            }

            await fallbackToggle.click({ timeout: 10000 });
        }

        calendar = page.locator(
            ModuleSelectors.S0020
        ).last();

        await expect(calendar).toBeVisible({ timeout: 5000 });

        let reached = false;

        for (let attempt = 0; attempt < 36; attempt++) {
            const header = calendar.locator(ModuleSelectors.S0021).first();
            const headerText = (await header.innerText().catch(() => ""))
                .replace(/\s+/g, " ")
                .trim();

            const match = headerText.match(/([A-Za-z]+)\s+(\d{4})/);

            if (!match) {
                throw new Error(`${description}: could not read Angular Material calendar header. Header='${headerText}'.`);
            }

            const currentMonth = monthNames.findIndex(name =>
                name.toLowerCase().startsWith(match[1].toLowerCase())
            );
            const currentYear = Number(match[2]);

            if (currentMonth < 0) {
                throw new Error(`${description}: unrecognized Angular Material calendar month '${headerText}'.`);
            }

            if (currentMonth === targetMonth && currentYear === targetYear) {
                reached = true;
                break;
            }

            const delta = targetYear * 12 + targetMonth - (currentYear * 12 + currentMonth);
            const navigation = calendar.locator(
                delta < 0
                    ? "button[aria-label*='previous month' i]"
                    : "button[aria-label*='next month' i]"
            ).first();

            if (
                !(await navigation.isVisible().catch(() => false)) ||
                !(await navigation.isEnabled().catch(() => false))
            ) {
                throw new Error(`${description}: Angular Material calendar cannot navigate from '${headerText}' to '${targetLabel}'. The date may be outside the allowed range.`);
            }

            await navigation.click();
            await page.waitForTimeout(100);
        }

        if (!reached) {
            throw new Error(`${description}: Angular Material calendar did not reach ${targetLabel}.`);
        }

        const dayButtons = calendar.locator(ModuleSelectors.S0022);
        const targetDate = new Date(targetYear, targetMonth, targetDay);
        const availableDates: Array<{ locator: Locator; date: Date; label: string }> = [];
        let exactDate: Locator | null = null;
        let exactDateDisabled = false;

        for (let i = 0; i < await dayButtons.count().catch(() => 0); i++) {
            const candidate = dayButtons.nth(i);
            const ariaLabel = (await candidate.getAttribute("aria-label").catch(() => "") || "")
                .replace(/\s+/g, " ")
                .trim();
            const dateMatch = ariaLabel.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
            const alternateMatch = ariaLabel.match(/^([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?[,]?\s+(\d{4})$/i);
            const day = dateMatch ? Number(dateMatch[1]) : alternateMatch ? Number(alternateMatch[2]) : NaN;
            const monthName = dateMatch ? dateMatch[2] : alternateMatch ? alternateMatch[1] : "";
            const year = dateMatch ? Number(dateMatch[3]) : alternateMatch ? Number(alternateMatch[3]) : NaN;
            const month = monthNames.findIndex(name => name.toLowerCase() === monthName.toLowerCase());

            if (month < 0 || !Number.isFinite(day) || !Number.isFinite(year)) continue;

            const candidateDate = new Date(year, month, day);
            if (candidateDate.getMonth() !== month || candidateDate.getFullYear() !== year) continue;

            const isEnabled = await candidate.isVisible().catch(() => false)
                && await candidate.isEnabled().catch(() => false)
                && (await candidate.getAttribute("aria-disabled").catch(() => "false")) !== "true";

            if (candidateDate.getTime() === targetDate.getTime()) {
                if (isEnabled) exactDate = candidate;
                else exactDateDisabled = true;
            }

            if (isEnabled && candidateDate.getTime() >= targetDate.getTime()) {
                availableDates.push({ locator: candidate, date: candidateDate, label: ariaLabel });
            }
        }

        let selectedDay: Locator | null = exactDate;

        if (!selectedDay) {
            availableDates.sort((a, b) => a.date.getTime() - b.date.getTime());
            selectedDay = availableDates[0]?.locator ?? null;

            if (selectedDay) {
                const selectedLabel = availableDates[0].label;
                console.warn(
                    `[HELPDESK] Requested appointment date ${targetDay} ${monthNames[targetMonth]} ${targetYear} ` +
                    `${exactDateDisabled ? "is disabled" : "was not available"}; selecting the earliest enabled date on or after it: ${selectedLabel}.`
                );
                audit({
                    step: "APPOINTMENT_DATE_FALLBACK",
                    status: "WARN",
                    requestedDate: `${targetYear}-${String(targetMonth + 1).padStart(2, "0")}-${String(targetDay).padStart(2, "0")}`,
                    selectedDate: selectedLabel
                });
            }
        }

        if (!selectedDay) {
            const evidence = await dayButtons.evaluateAll(nodes => nodes.map(node => ({
                text: (node.textContent || "").trim(),
                ariaLabel: node.getAttribute("aria-label"),
                disabled: (node as HTMLButtonElement).disabled,
                ariaDisabled: node.getAttribute("aria-disabled")
            })).slice(0, 42));

            throw new Error(
                `${description}: no enabled date was found on or after ${targetLabel} ${targetDay}. ` +
                `Calendar evidence=${JSON.stringify(evidence)}`
            );
        }

        await selectedDay.click({ timeout: 10000 });
    }

    const requestedDisplayDate = `${String(parsed.getDate()).padStart(2, "0")}/${String(parsed.getMonth() + 1).padStart(2, "0")}/${parsed.getFullYear()}`;

    await expect.poll(async () => {
        const selectedValue = (await field.inputValue().catch(() => "")).trim();
        return selectedValue.length > 0 && selectedValue !== "Invalid Date";
    }, {
        timeout: 5000,
        message: `${description}: calendar closed without populating the date field.`
    }).toBe(true);

    const selectedValue = (await field.inputValue().catch(() => "")).trim();
    const displayDateMatch = selectedValue.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);

    if (displayDateMatch) {
        const normalizedDisplayDate = `${displayDateMatch[1].padStart(2, "0")}/${displayDateMatch[2].padStart(2, "0")}/${displayDateMatch[3]}`;
        console.log(`[HELPDESK] ${description} selected: ${normalizedDisplayDate}`);
    } else {
        console.log(`[HELPDESK] ${description} selected; portal input value: ${selectedValue}`);
    }

    audit({
        step: "APPOINTMENT_DATE_SELECTED",
        status: "PASS",
        requestedDate: requestedDisplayDate,
        displayedDate: selectedValue
    });

    return true;
}



export async function findVisibleAction(
    page: Page,
    pattern: RegExp,
    label: string
): Promise<Locator> {
    const controls = page.locator(
        ModuleSelectors.S0023
    );

    const matches: Locator[] = [];

    for (let i = 0; i < await controls.count().catch(() => 0); i++) {
        const item = controls.nth(i);

        const text = [
            await item.innerText().catch(() => ""),
            await item.getAttribute("aria-label").catch(() => ""),
            await item.getAttribute("title").catch(() => ""),
            await item.getAttribute("value").catch(() => "")
        ].join(" ").replace(/\s+/g, " ").trim();

        pattern.lastIndex = 0;

        if (
            pattern.test(text)
            && await item.isEnabled().catch(() => false)
        ) {
            matches.push(item);
        }
    }

    if (matches.length !== 1) {
        throw new Error(
            `${label}: expected exactly one visible enabled control, found ${matches.length}.`
        );
    }

    return matches[0];
}

export async function validateRequiredFields(page: Page): Promise<void> {
    const required = page.locator(
        ModuleSelectors.S0024
    );

    const missing: string[] = [];

    for (let i = 0; i < await required.count().catch(() => 0); i++) {
        const field = required.nth(i);

        const tag = await field.evaluate(node => node.tagName.toLowerCase()).catch(() => "");

        const label = [
            await field.getAttribute("aria-label").catch(() => ""),
            await field.getAttribute("placeholder").catch(() => ""),
            await field.getAttribute("formcontrolname").catch(() => ""),
            await field.getAttribute("name").catch(() => ""),
            await field.getAttribute("id").catch(() => "")
        ].filter(Boolean).join("/") || `${tag}#${i + 1}`;

        let value = "";

        if (
            tag === "mat-select"
            || await field.getAttribute("role").catch(() => "") === "combobox"
        ) {
            value = (await field.innerText().catch(() => "")).trim();

            if (/^(select|choose|--|please select)/i.test(value)) {
                value = "";
            }
        } else {
            value = await field.inputValue().catch(() => "");
        }

        if (!value.trim()) {
            missing.push(label);
        }
    }

    if (missing.length) {
        throw new Error(
            `Required fields are empty. Complete them manually or add an exact field mapping before submission: ${missing.join(", ")}`
        );
    }
}

export async function clickHelpDeskNavigation(
    page: Page,
    label: string
): Promise<void> {
    await waitForUi(page);
    await closeRealDialogs(page);

    const cleanText = (value: string): string =>
        value
            .replace(/\b(home|live_help|verified_user|view_headline|person_add|format_list_numbered|dashboard|menu|event|calendar_today|add|speaker_notes|format_list_bulleted)\b/gi, " ")
            .replace(/\s+/g, " ")
            .trim()
            .toLowerCase();

    const expected = cleanText(label);
    const isHelpdesk = expected === "helpdesk";

    const waitForNavigationResult = async (
        startingUrl: string
    ): Promise<void> => {
        await expect.poll(
            async () => {
                await waitForUi(page);
                await closeRealDialogs(page);

                const body = cleanText(
                    await page.locator(ModuleSelectors.S0001).innerText().catch(() => "")
                );
                const currentUrl = page.url();

                if (isHelpdesk) {
                    const appointmentVisible = body.includes("appointment");
                    const routeChanged = currentUrl !== startingUrl
                        && /helpdesk|appointment/i.test(currentUrl + " " + body);

                    return appointmentVisible || routeChanged;
                }

                if (expected === "appointment") {
                    const formReady = await isAppointmentFormReady(page)
                        .catch(() => false);

                    const appointmentRoute = /appointment/i.test(currentUrl);
                    const appointmentContent = /book appointment|appointment details|appointment date|purpose of visit/i.test(body);

                    return formReady || appointmentRoute || appointmentContent;
                }

                return body.includes(expected);
            },
            {
                timeout: 30000,
                intervals: [250, 500, 1000],
                message: `${label} was clicked, but the expected view did not become ready. URL=${page.url()}`
            }
        ).toBe(true);
    };

    const findExactVisibleText = async (
        targetText: string
    ): Promise<Locator[]> => {
        const allElements = page.locator(ModuleSelectors.S0025);
        const matches: Locator[] = [];
        const count = await allElements.count().catch(() => 0);

        for (let i = 0; i < count; i++) {
            const element = allElements.nth(i);

            if (!(await element.isVisible().catch(() => false))) {
                continue;
            }

            const text = cleanText(
                await element.innerText().catch(() => "")
            );

            if (text !== targetText) {
                continue;
            }

            const hasMatchingChild = await element.evaluate(
                (node, expectedText) =>
                    Array.from(node.children).some(child => {
                        const childText = (child as HTMLElement).innerText
                            || child.textContent
                            || "";

                        return childText
                            .replace(/\b(home|live_help|verified_user|view_headline|person_add|format_list_numbered|dashboard|menu|event|calendar_today|add|speaker_notes|format_list_bulleted)\b/gi, " ")
                            .replace(/\s+/g, " ")
                            .trim()
                            .toLowerCase() === expectedText;
                    }),
                targetText
            ).catch(() => false);

            if (!hasMatchingChild) {
                matches.push(element);
            }
        }

        return matches;
    };

    const findClickableParent = async (
        element: Locator
    ): Promise<Locator> => {
        const clickable = element.locator(
            ModuleSelectors.S0026
        );

        if (
            await clickable.count().catch(() => 0) > 0
            && await clickable.isVisible().catch(() => false)
        ) {
            return clickable;
        }

        const parent = element.locator(ModuleSelectors.S0027);

        if (
            await parent.count().catch(() => 0) > 0
            && await parent.isVisible().catch(() => false)
        ) {
            return parent;
        }

        return element;
    };

    const clickAndVerify = async (
        target: Locator
    ): Promise<void> => {
        const startingUrl = page.url();

        await target.scrollIntoViewIfNeeded();
        await target.click({ timeout: 15000 });
        await waitForNavigationResult(startingUrl);

        audit({
            step: `HELPDESK_NAV_${label.toUpperCase()}`,
            status: "PASS",
            url: page.url()
        });
    };

    let visibleTextMatches = await findExactVisibleText(expected);

    if (visibleTextMatches.length === 0) {
        const textCandidates = page.getByText(/help\s*desk/i);
        const fallbackMatches: Array<{ element: Locator; textLength: number; clickable: boolean }> = [];

        for (let i = 0; i < await textCandidates.count().catch(() => 0); i++) {
            const element = textCandidates.nth(i);
            if (!(await element.isVisible().catch(() => false))) continue;

            const rawText = await element.innerText().catch(() => "");
            const cleaned = cleanText(rawText);
            if (cleaned !== expected && !new RegExp(`\\b${expected}\\b`, "i").test(cleaned)) continue;
            if (cleaned.length > 100) continue;

            const clickable = element.locator(
                ModuleSelectors.S0028
            );

            fallbackMatches.push({
                element,
                textLength: cleaned.length,
                clickable: await clickable.count().catch(() => 0) > 0 && await clickable.isVisible().catch(() => false)
            });
        }

        fallbackMatches.sort((a, b) => Number(b.clickable) - Number(a.clickable) || a.textLength - b.textLength);
        visibleTextMatches = fallbackMatches.slice(0, 1).map(item => item.element);
    }

    if (visibleTextMatches.length === 0) {
        const navigationEvidence = await page.locator(
            ModuleSelectors.S0029
        ).evaluateAll(nodes => nodes.map(node => {
            const item = node as HTMLElement;
            return {
                tag: item.tagName.toLowerCase(),
                text: (item.innerText || item.textContent || "").replace(/\s+/g, " ").trim(),
                ariaLabel: item.getAttribute("aria-label"),
                routerLink: item.getAttribute("routerlink") || item.getAttribute("ng-reflect-router-link"),
                href: item.getAttribute("href"),
                className: String(item.className || "")
            };
        }));

        throw new Error(
            `Helpdesk navigation failed: no visible Helpdesk menu item was identified. ` +
            `URL=${page.url()}, navigation=${JSON.stringify(navigationEvidence)}, visibleText=${normalize(
                await page.locator(ModuleSelectors.S0001).innerText().catch(() => "")
            ).slice(0, 2500)}`
        );
    }

    if (visibleTextMatches.length > 1) {
        const ranked = await Promise.all(visibleTextMatches.map(async element => ({
            element,
            text: cleanText(await element.innerText().catch(() => ""))
        })));
        ranked.sort((a, b) => a.text.length - b.text.length);
        visibleTextMatches = [ranked[0].element];
    }

    const textElement = visibleTextMatches[0];
    const target = await findClickableParent(textElement);

    await clickAndVerify(target);
}

export async function selectAppointmentDropdown(
    page: Page,
    labelPattern: RegExp,
    configuredValue: string,
    description: string
): Promise<void> {
    const desired = String(configuredValue ?? "").trim();
    if (!desired) throw new Error(`${description} is empty. Configure the corresponding PRGI_APPOINTMENT_* value.`);

    const candidateSelector = [
        'select:visible',
        'mat-select:visible',
        'p-dropdown:visible',
        'p-select:visible',
        'p-multiselect:visible',
        '.p-dropdown:visible',
        '.p-select:visible',
        '.p-multiselect:visible',
        '[role="combobox"]:visible'
    ].join(', ');
    const candidates = page.locator(candidateSelector);
    const matched = new Map<string, { locator: Locator; score: number; evidence: string }>();

    for (let i = 0; i < await candidates.count().catch(() => 0); i++) {
        const candidate = candidates.nth(i);
        if (!(await candidate.isVisible().catch(() => false))) continue;

        const info = await candidate.evaluate(node => {
            const element = node as HTMLElement;
            const id = element.id || element.getAttribute("id") || "";
            const explicitLabels = id
                ? Array.from(document.querySelectorAll("label[for]")).filter(label => label.getAttribute("for") === id).map(label => (label.textContent || "").trim())
                : [];
            const componentHost = element.closest("p-dropdown, p-select, p-multiselect");
            const component = componentHost || element.closest(".p-dropdown, .p-select, .p-multiselect");
            const material = element.closest("mat-form-field, .mat-mdc-form-field");
            const group = element.closest(".form-group, .form-field, .p-field, .p-float-label, .field, [class*='form-row']");
            const root = componentHost || component || material || group || element;
            const labels = Array.from(root.querySelectorAll("label, .p-label, [data-label]"))
                .map(label => (label.textContent || label.getAttribute("data-label") || "").replace(/\s+/g, " ").trim())
                .filter(Boolean);
            const own = [
                element.getAttribute("aria-label"),
                element.getAttribute("placeholder"),
                element.getAttribute("formcontrolname"),
                element.getAttribute("name"),
                element.getAttribute("id"),
                ...explicitLabels
            ].filter(Boolean) as string[];
            const labelText = [...new Set([...own, ...labels])].join(" ");
            const rootText = (root.textContent || "").replace(/\s+/g, " ").trim();
            const tag = element.tagName.toLowerCase();
            const role = element.getAttribute("role") || "";
            const componentTag = component?.tagName.toLowerCase() || "";
            const rootId = root.getAttribute("id") || root.getAttribute("formcontrolname") || root.getAttribute("name") || "";
            const rootTextKey = (root.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
            const identity = `${root.tagName.toLowerCase()}|${rootId}|${root.className || ""}|${rootTextKey}`;
            const score = own.some(value => value.trim()) ? 3 : labels.length ? 2 : 1;
            return { id, labelText, rootText, tag, role, componentTag, identity, score };
        }).catch(() => null);

        if (!info) continue;
        labelPattern.lastIndex = 0;
        const explicitMatch = labelPattern.test(info.labelText);
        labelPattern.lastIndex = 0;
        const fallbackMatch = !explicitMatch && labelPattern.test(info.rootText);
        if (!explicitMatch && !fallbackMatch) continue;

        const normalizedIdentity = info.identity;
        const rootLocator = info.componentTag
            ? candidate.locator(ModuleSelectors.S0030)
            : candidate;
        const locator = await rootLocator.count().catch(() => 0) > 0 ? rootLocator.first() : candidate;
        const score = info.score + (explicitMatch ? 10 : 0) + (info.tag === "select" || info.tag === "mat-select" || info.componentTag ? 2 : 0);
        const existing = matched.get(normalizedIdentity);
        if (!existing || score > existing.score) matched.set(normalizedIdentity, { locator, score, evidence: `${info.labelText} | ${info.rootText}` });
    }

    const ranked = [...matched.values()].sort((a, b) => b.score - a.score);
    if (ranked.length === 0) {
        const visibleControls = await candidates.evaluateAll(nodes => nodes.map(node => {
            const element = node as HTMLElement;
            const root = element.closest("p-dropdown, p-select, p-multiselect, .p-dropdown, .p-select, .p-multiselect, mat-form-field, .mat-mdc-form-field, .form-group, .p-field, .p-float-label") || element;
            return {
                tag: element.tagName.toLowerCase(),
                id: element.id,
                name: element.getAttribute("name"),
                formControlName: element.getAttribute("formcontrolname"),
                ariaLabel: element.getAttribute("aria-label"),
                text: (root.textContent || "").replace(/\s+/g, " ").trim().slice(0, 160)
            };
        }));
        throw new Error(`${description}: no visible dropdown matched ${String(labelPattern)}. Controls=${JSON.stringify(visibleControls)}`);
    }

    const bestScore = ranked[0].score;
    const best = ranked.filter(item => item.score === bestScore);
    if (best.length !== 1) {
        throw new Error(`${description}: dropdown label is ambiguous; ${best.length} controls matched. Matches=${JSON.stringify(best.map(item => item.evidence))}`);
    }

    const dropdown = best[0].locator;
    const tag = await dropdown.evaluate(node => node.tagName.toLowerCase());
    const normalizedDesired = normalize(desired);

    if (tag === "select") {
        const options = await dropdown.locator(ModuleSelectors.S0031).evaluateAll(nodes => nodes.map(node => {
            const option = node as HTMLOptionElement;
            return { value: option.value, text: (option.textContent || "").trim(), disabled: option.disabled };
        }));
        const option = options.find(item => !item.disabled && (normalize(item.text) === normalizedDesired || normalize(item.value) === normalizedDesired));
        if (!option) throw new Error(`${description}: '${desired}' is not an available option. Available=${options.map(item => item.text).join(" | ")}`);
        await dropdown.selectOption(option.value);
        await expect(dropdown).toHaveValue(option.value, { timeout: 7000 });
        return;
    }

    const selectedText = async (): Promise<string> => {
        const selected = dropdown.locator(ModuleSelectors.S0032).first();
        const selectedCount = await selected.count().catch(() => 0);
        if (selectedCount && await selected.isVisible().catch(() => false)) return normalize(await selected.innerText().catch(() => ""));
        return normalize(await dropdown.getAttribute("aria-label").catch(() => "") || await dropdown.innerText().catch(() => ""));
    };

    const current = await selectedText();
    if (current === normalizedDesired) return;

    await dropdown.scrollIntoViewIfNeeded();
    await dropdown.click({ timeout: 10000 });

    const overlaySelector = [
        ".p-select-overlay:visible",
        ".p-dropdown-panel:visible",
        ".p-multiselect-panel:visible",
        ".cdk-overlay-pane:visible",
        "[role='listbox']:visible"
    ].join(", ");
    await expect.poll(async () => await page.locator(overlaySelector).count().catch(() => 0), {
        timeout: 10000,
        intervals: [200, 400],
        message: `${description}: dropdown overlay did not open.`
    }).toBeGreaterThan(0);

    const overlays = page.locator(overlaySelector);
    let overlay: Locator | null = null;
    for (let i = await overlays.count() - 1; i >= 0; i--) {
        const item = overlays.nth(i);
        if (await item.isVisible().catch(() => false)) {
            overlay = item;
            break;
        }
    }
    if (!overlay) throw new Error(`${description}: no visible option panel was found after opening the dropdown.`);

    const optionSelector = [
        ".p-select-option",
        ".p-dropdown-item",
        ".p-multiselect-item",
        "mat-option",
        "[role='option']"
    ].join(", ");
    const options = overlay.locator(optionSelector);
    const optionMatches: Locator[] = [];
    const optionKeys = new Set<string>();

    await expect.poll(async () => await options.count().catch(() => 0), {
        timeout: 10000,
        intervals: [200, 400],
        message: `${description}: no dropdown options were rendered.`
    }).toBeGreaterThan(0);

    for (let i = 0; i < await options.count().catch(() => 0); i++) {
        const option = options.nth(i);
        if (!(await option.isVisible().catch(() => false)) || !(await option.isEnabled().catch(() => true))) continue;
        const text = normalize(await option.innerText().catch(() => ""));
        if (text !== normalizedDesired) continue;
        const key = await option.evaluate(node => {
            const element = node as HTMLElement;
            return `${element.tagName}|${element.id}|${element.getAttribute("role") || ""}|${(element.textContent || "").replace(/\s+/g, " ").trim()}`;
        }).catch(() => `index:${i}`);
        if (!optionKeys.has(key)) {
            optionKeys.add(key);
            optionMatches.push(option);
        }
    }

    if (optionMatches.length !== 1) {
        const available = await options.evaluateAll(nodes => nodes.map(node => (node.textContent || "").replace(/\s+/g, " ").trim()).filter(Boolean));
        await page.keyboard.press("Escape").catch(() => undefined);
        throw new Error(`${description}: expected one exact option '${desired}', found ${optionMatches.length}. Available options=${JSON.stringify([...new Set(available)])}`);
    }

    await optionMatches[0].click({ timeout: 10000 });
    await expect.poll(async () => (await selectedText()) === normalizedDesired, {
        timeout: 7000,
        intervals: [200, 400],
        message: `${description}: selected value did not update to '${desired}'.`
    }).toBe(true);
}

export async function chooseAppointmentRadio(
    page: Page,
    valuePattern: RegExp,
    description: string
): Promise<void> {
    const formRegions = page.locator(ModuleSelectors.S0033);
    let radioScope: Locator = page.locator(ModuleSelectors.S0001);
    for (let i = 0; i < await formRegions.count().catch(() => 0); i++) {
        const region = formRegions.nth(i);
        if (!(await region.isVisible().catch(() => false))) continue;
        const text = normalize(await region.innerText().catch(() => ""));
        if (/purpose of visit/.test(text) && /appointment date/.test(text) && /issue description/.test(text)) {
            radioScope = region;
            break;
        }
    }
    const candidates = radioScope.locator(ModuleSelectors.S0034);
    const matches: Array<{ locator: Locator; text: string; score: number }> = [];
    const seen = new Set<string>();

    for (let i = 0; i < await candidates.count().catch(() => 0); i++) {
        const candidate = candidates.nth(i);
        const text = normalize(await candidate.innerText().catch(() => ""));
        valuePattern.lastIndex = 0;
        if (!text || !valuePattern.test(text)) continue;

        const details = await candidate.evaluate(node => {
            const element = node as HTMLElement;
            const ownText = (element.innerText || element.textContent || "").replace(/\s+/g, " ").trim();
            const parent = element.parentElement;
            const parentText = (parent?.innerText || parent?.textContent || "").replace(/\s+/g, " ").trim();
            const label = element.matches('label') ? element as HTMLLabelElement : element.closest('label') as HTMLLabelElement | null;
            const linkedRadio = label?.htmlFor ? document.getElementById(label.htmlFor) as HTMLInputElement | null : null;
            const radio = element.matches('input[type="radio"]')
                ? element as HTMLInputElement
                : element.querySelector('input[type="radio"]') as HTMLInputElement | null
                || parent?.querySelector('input[type="radio"]') as HTMLInputElement | null
                || linkedRadio;
            const roleRadio = element.matches('[role="radio"]')
                ? element
                : element.closest('[role="radio"]');
            const radioHost = element.closest('mat-radio-button, p-radiobutton, .p-radiobutton, .mat-radio-button, .mat-mdc-radio-button, .form-check, label');
            const stateHost = radioHost || roleRadio || element;
            const checked = !!radio?.checked
                || roleRadio?.getAttribute('aria-checked') === 'true'
                || stateHost.getAttribute('aria-checked') === 'true'
                || /(?:p-highlight|mat-radio-checked|mat-mdc-radio-checked|radio-checked|selected|active)/i.test(String(stateHost.className || ""));
            const disabled = !!radio?.disabled
                || stateHost.getAttribute('aria-disabled') === 'true'
                || stateHost.getAttribute('disabled') !== null;
            const rect = element.getBoundingClientRect();
            const style = window.getComputedStyle(element);
            const visible = style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) !== 0 && rect.width > 0 && rect.height > 0;
            return {
                ownText,
                parentText,
                checked,
                disabled,
                visible,
                tag: element.tagName.toLowerCase(),
                id: element.id,
                className: String(element.className || ""),
                hostTag: stateHost.tagName.toLowerCase(),
                hostClass: String(stateHost.className || "")
            };
        }).catch(() => null);

        if (!details || !details.visible || details.disabled) continue;
        valuePattern.lastIndex = 0;
        if (!valuePattern.test(details.ownText)) continue;
        const key = `${details.ownText.toLowerCase()}|${details.tag}|${details.id}|${details.className}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const score = details.ownText.length + (details.tag === "label" ? -1000 : 0)
            + (/radio/i.test(details.tag + " " + details.className) ? -500 : 0);
        matches.push({ locator: candidate, text: details.ownText, score });
    }

    if (!matches.length) {
        const evidence = await radioScope.locator(ModuleSelectors.S0035).evaluateAll(nodes => nodes.map(node => {
            const element = node as HTMLElement;
            const rect = element.getBoundingClientRect();
            const style = window.getComputedStyle(element);
            const radio = element.matches('input[type="radio"]') ? element as HTMLInputElement : element.querySelector('input[type="radio"]') as HTMLInputElement | null;
            return {
                tag: element.tagName.toLowerCase(),
                text: (element.innerText || element.textContent || "").replace(/\s+/g, " ").trim().slice(0, 100),
                id: element.id,
                name: radio?.name || "",
                value: radio?.value || "",
                checked: radio?.checked ?? element.getAttribute("aria-checked") === "true",
                visible: style.display !== "none" && style.visibility !== "hidden" && rect.width > 0 && rect.height > 0,
                className: String(element.className || "").slice(0, 120)
            };
        }).filter(item => item.text || item.name));
        throw new Error(`${description}: no visible text/control matched ${String(valuePattern)}. Radio evidence=${JSON.stringify(evidence)}`);
    }

    matches.sort((a, b) => a.score - b.score || a.text.length - b.text.length);
    const best = matches[0];
    const state = async (): Promise<{ checked: boolean; disabled: boolean; evidence: string }> => best.locator.evaluate(node => {
        const element = node as HTMLElement;
        const label = element.matches('label') ? element as HTMLLabelElement : element.closest('label') as HTMLLabelElement | null;
        const linkedRadio = label?.htmlFor ? document.getElementById(label.htmlFor) as HTMLInputElement | null : null;
        const radio = element.matches('input[type="radio"]')
            ? element as HTMLInputElement
            : element.querySelector('input[type="radio"]') as HTMLInputElement | null
            || element.parentElement?.querySelector('input[type="radio"]') as HTMLInputElement | null
            || linkedRadio;
        const roleRadio = element.matches('[role="radio"]') ? element : element.closest('[role="radio"]');
        const host = element.closest('mat-radio-button, p-radiobutton, .p-radiobutton, .mat-radio-button, .mat-mdc-radio-button, .form-check, label') || roleRadio || element;
        const checked = !!radio?.checked
            || roleRadio?.getAttribute('aria-checked') === 'true'
            || host.getAttribute('aria-checked') === 'true'
            || /(?:p-highlight|mat-radio-checked|mat-mdc-radio-checked|radio-checked|selected|active)/i.test(String(host.className || ""));
        return {
            checked,
            disabled: !!radio?.disabled || host.getAttribute('aria-disabled') === 'true' || host.hasAttribute('disabled'),
            evidence: `${host.tagName.toLowerCase()}.${String(host.className || "")} ${((host as HTMLElement).innerText || host.textContent || "").replace(/\s+/g, " ").trim()}`
        };
    }).catch(() => ({ checked: false, disabled: false, evidence: "" }));

    const before = await state();
    if (before.checked) {
        console.log(`[HELPDESK] ${description} is already selected: ${best.text}`);
        return;
    }
    if (before.disabled) throw new Error(`${description}: matched option is disabled. ${before.evidence}`);

    await best.locator.scrollIntoViewIfNeeded();
    await best.locator.click({ timeout: 10000 });

    await expect.poll(async () => (await state()).checked, {
        timeout: 7000,
        intervals: [200, 500],
        message: `${description}: clicked '${best.text}' but the selected state did not change.`
    }).toBe(true);

    console.log(`[HELPDESK] ${description} selected: ${best.text}`);
}

export async function isAppointmentFormReady(page: Page): Promise<boolean> {
    const controls = page.locator(
        ModuleSelectors.S0036
    );
    const evidence: Array<{ kind: string; text: string }> = [];

    for (let i = 0; i < await controls.count().catch(() => 0); i++) {
        const control = controls.nth(i);
        const details = await control.evaluate(node => {
            const element = node as HTMLElement;
            const texts: string[] = [];
            const explicitLabel = element.id
                ? Array.from(document.querySelectorAll("label[for]"))
                    .filter(label => label.getAttribute("for") === element.id)
                    .map(label => label.textContent || "")
                : [];
            texts.push(...explicitLabel);
            texts.push(
                element.getAttribute("aria-label") || "",
                element.getAttribute("placeholder") || "",
                element.getAttribute("name") || "",
                element.getAttribute("formcontrolname") || "",
                element.id || ""
            );

            let ancestor: HTMLElement | null = element;
            for (let depth = 0; depth < 5 && ancestor; depth++, ancestor = ancestor.parentElement) {
                const text = (ancestor.innerText || ancestor.textContent || "").replace(/\s+/g, " ").trim();
                if (text && text.length <= 700) texts.push(text);
                if (ancestor.matches("form, [role='dialog'], .p-dialog, .modal.show, .mat-mdc-dialog-container")) break;
            }

            return {
                tag: element.tagName.toLowerCase(),
                type: (element as HTMLInputElement).type || "",
                text: texts.join(" | ")
            };
        }).catch(() => null);

        if (details) evidence.push({ kind: `${details.tag}:${details.type}`, text: normalize(details.text) });
    }

    const purposeReady = evidence.some(item =>
        /^(p-dropdown|p-select|mat-select|select|div:combobox|input:)/i.test(item.kind)
        && /purpose of visit/.test(item.text)
    );
    const dateReady = evidence.some(item =>
        /^(input|select|mat-select|p-dropdown|p-select|textarea):/i.test(item.kind)
        && /appointment date/.test(item.text)
    );
    const issueReady = evidence.some(item =>
        /^(textarea|input):/i.test(item.kind)
        && /issue description/.test(item.text)
    );

    if (!purposeReady || !dateReady || !issueReady) return false;

    const visibleRadios = page.locator(
        ModuleSelectors.S0037
    );
    if (await visibleRadios.count().catch(() => 0) === 0) return false;

    return true;
}

export async function fillAppointmentTextField(page: Page, labelPattern: RegExp, value: string, description: string, required: boolean): Promise<void> {
    if (!value.trim()) {
        if (required) throw new Error(`${description} is required. Set its PRGI_APPOINTMENT_* environment variable.`);
        return;
    }
    await fillLabeledField(page, labelPattern, value, description);
}

export async function fillAppointmentForm(
    page: Page,
    testInfo: TestInfo
): Promise<void> {
    const config = HELP_DESK_CONFIG as typeof HELP_DESK_CONFIG & {
        purposeOther?: string;
    };

    const purposeOther = (
        process.env.PRGI_APPOINTMENT_PURPOSE_OTHER ||
        config.purposeOther ||
        ""
    ).trim();

    if (!["online", "physical"].includes(config.meetingType)) {
        throw new Error(
            `Invalid meeting type "${config.meetingType}". Use online or physical.`
        );
    }

    if (!["self", "representative"].includes(config.visitorType)) {
        throw new Error(
            `Invalid visitor type "${config.visitorType}". Use self or representative.`
        );
    }

    if (!config.purpose) {
        throw new Error("Purpose of Visit is required.");
    }

    if (/^other$/i.test(config.purpose) && !purposeOther) {
        throw new Error(
            "Set PRGI_APPOINTMENT_PURPOSE_OTHER to the actual purpose description."
        );
    }

    if (!config.title) {
        throw new Error("Appointment Title is required.");
    }

    if (!config.issueDescription) {
        throw new Error("Issue Description is required.");
    }

    if (!config.appointmentDate) {
        throw new Error(
            "Appointment Date is required. Use DD/MM/YYYY or YYYY-MM-DD."
        );
    }

    await expect.poll(
        async () => isAppointmentFormReady(page),
        {
            timeout: TIMEOUT,
            intervals: [250, 500, 1000],
            message: "Helpdesk Appointment form did not become ready."
        }
    ).toBe(true).catch(async error => {
        const visibleText = normalize(
            await page.locator(ModuleSelectors.S0001).innerText().catch(() => "")
        ).slice(0, 4000);

        throw new Error(
            `Appointment form is not ready. URL=${page.url()}. ` +
            `Visible text=${visibleText}. ` +
            `Cause=${error instanceof Error ? error.message : String(error)}`
        );
    });

    await chooseAppointmentRadio(
        page,
        config.meetingType === "physical"
            ? /token for physical meeting/i
            : /token for online meeting/i,
        "Meeting Type"
    );

    await selectAppointmentDropdown(
        page,
        /purpose of visit/i,
        config.purpose,
        "Purpose of Visit"
    );

    if (/^other$/i.test(config.purpose)) {
        const otherPurposeField = page.locator(
            ModuleSelectors.S0038
        );

        await expect(otherPurposeField).toBeVisible({
            timeout: TIMEOUT
        });

        await expect(otherPurposeField).toBeEnabled({
            timeout: TIMEOUT
        });

        const maxLength = await otherPurposeField.getAttribute("maxlength");
        const limit = maxLength ? Number(maxLength) : Infinity;

        if (purposeOther.length > limit) {
            throw new Error(
                `Other Purpose exceeds the ${limit}-character limit. ` +
                `Configured length: ${purposeOther.length}. ` +
                `Update purposeOther in TEST_DATA.`
            );
        }

        const currentValue = (
            await otherPurposeField.inputValue().catch(() => "")
        ).trim();

        if (currentValue !== purposeOther) {
            await otherPurposeField.fill(purposeOther);
        }

        await expect(otherPurposeField).toHaveValue(purposeOther, {
            timeout: 5000
        });

        console.log(
            `[HELPDESK] Other purpose filled successfully (${purposeOther.length}/${limit} characters).`
        );
    }

    await fillAppointmentTextField(
        page,
        /\btitle\b/i,
        config.title,
        "Title",
        true
    );

    console.log("[HELPDESK] Title filled successfully.");

    await fillAppointmentTextField(
        page,
        /issue description/i,
        config.issueDescription,
        "Issue Description",
        true
    );

    console.log("[HELPDESK] Issue Description filled successfully.");

    await fillLabeledField(
        page,
        /appointment date/i,
        config.appointmentDate,
        "Appointment Date"
    );

    console.log("[HELPDESK] Appointment Date filled successfully.");

    if (config.referenceNumber) {
        await selectAppointmentDropdown(
            page,
            /any reference no\.?\s*\(\s*prgi\s*\)/i,
            config.referenceNumber,
            "Any reference No. (PRGI)"
        );

        console.log("[HELPDESK] Reference number selected successfully.");
    }

    await chooseAppointmentRadio(
        page,
        config.visitorType === "representative"
            ? /^representative$/i
            : /^self$/i,
        "Visitor Type"
    );

    console.log("[HELPDESK] Visitor Type selected successfully.");

    const tokenFields = page.locator(
        ModuleSelectors.S0039
    );

    const tokenMatches: Locator[] = [];

    for (
        let i = 0;
        i < await tokenFields.count().catch(() => 0);
        i++
    ) {
        const field = tokenFields.nth(i);

        const evidence = await field.evaluate(node => {
            const element = node as HTMLInputElement;

            const parent = element.closest(
                "mat-form-field, .mat-mdc-form-field, .form-group, " +
                ".form-field, .p-field, .p-float-label, .p-inputwrapper"
            )?.textContent || "";

            return [
                element.getAttribute("placeholder") || "",
                element.getAttribute("aria-label") || "",
                element.getAttribute("formcontrolname") || "",
                element.name || "",
                parent
            ].join(" ");
        }).catch(() => "");

        if (/token no\.?/i.test(evidence)) {
            tokenMatches.push(field);
        }
    }

    if (tokenMatches.length > 1) {
        throw new Error(
            `Expected at most one Token No. field; found ${tokenMatches.length}.`
        );
    }

    if (tokenMatches.length === 1) {
        const tokenField = tokenMatches[0];

        const readOnly =
            await tokenField.getAttribute("readonly").catch(() => null) !== null;

        const disabled =
            !(await tokenField.isEnabled().catch(() => false));

        const currentValue = (
            await tokenField.inputValue().catch(() => "")
        ).trim();

        if (config.tokenNumber) {
            if (readOnly || disabled) {
                if (
                    currentValue &&
                    currentValue !== config.tokenNumber
                ) {
                    throw new Error(
                        "The portal Token No. does not match the configured token."
                    );
                }

                if (!currentValue) {
                    throw new Error(
                        "The Token No. field is read-only or disabled, " +
                        "but the portal has not populated a value."
                    );
                }
            } else {
                await tokenField.fill(config.tokenNumber);

                await expect(tokenField).toHaveValue(
                    config.tokenNumber,
                    { timeout: 5000 }
                );
            }
        } else if (!currentValue && !readOnly && !disabled) {
            throw new Error(
                "Token No. is editable and required but empty. " +
                "Configure PRGI_APPOINTMENT_TOKEN only if you have a valid token."
            );
        } else if (!currentValue) {
            console.log(
                "[HELPDESK] Token No. is not populated yet; checking required-field validation."
            );
        } else {
            console.log("[HELPDESK] Token No. is already populated.");
        }
    } else {
        console.log(
            "[HELPDESK] No separate Token No. input was identified."
        );
    }

    const availableTokenCandidates = page.locator(
        ModuleSelectors.S0040
    );
    const availableTokens: Array<{ locator: Locator; label: string }> = [];

    for (let i = 0; i < await availableTokenCandidates.count().catch(() => 0); i++) {
        const candidate = availableTokenCandidates.nth(i);
        const badge = candidate.locator(ModuleSelectors.S0041).first();
        const label = String(
            (await badge.innerText().catch(() => "")) ||
            (await candidate.innerText().catch(() => "")) ||
            (await badge.getAttribute("aria-label").catch(() => "")) ||
            (await badge.getAttribute("title").catch(() => "")) ||
            ""
        ).replace(/\s+/g, " ").trim().toUpperCase();

        if (!/^S\d{1,2}$/.test(label)) continue;
        if (!(await candidate.isVisible().catch(() => false))) continue;

        const badgeClass = await badge.getAttribute("class").catch(() => "") || "";
        const candidateClass = await candidate.getAttribute("class").catch(() => "") || "";
        const disabled = await candidate.getAttribute("aria-disabled").catch(() => null) === "true"
            || await badge.getAttribute("aria-disabled").catch(() => null) === "true"
            || /disabled|p-badge-danger/i.test(`${badgeClass} ${candidateClass}`);

        if (disabled || !/p-badge-success/i.test(badgeClass)) continue;

        availableTokens.push({ locator: candidate, label });
    }

    if (availableTokens.length === 0) {
        const tokenEvidence = await page.locator(
            ModuleSelectors.S0040
        ).evaluateAll(nodes => nodes.map(node => {
            const wrapper = node as HTMLElement;
            const badge = wrapper.querySelector("p-badge, .p-badge") as HTMLElement | null;
            return {
                label: (badge?.innerText || wrapper.innerText || "").replace(/\s+/g, " ").trim(),
                badgeClass: badge?.className || "",
                wrapperClass: wrapper.className || ""
            };
        }));

        throw new Error(
            "No available token slot was found. Expected a green p-badge-success token. " +
            `Token evidence=${JSON.stringify(tokenEvidence)}`
        );
    }

    const requestedToken = /^S\d{1,2}$/i.test(config.tokenNumber)
        ? config.tokenNumber.toUpperCase()
        : "";

    const tokenToSelect = requestedToken
        ? availableTokens.find(token => token.label === requestedToken)
        : availableTokens[0];

    if (!tokenToSelect) {
        throw new Error(
            `Configured token '${requestedToken}' is not available. ` +
            `Available slots: ${availableTokens.map(token => token.label).join(", ")}`
        );
    }

    await tokenToSelect.locator.scrollIntoViewIfNeeded();
    await tokenToSelect.locator.click({ timeout: 10000 });

    await expect.poll(async () => {
        const badge = tokenToSelect.locator.locator(ModuleSelectors.S0041).first();
        const badgeClass = await badge.getAttribute("class").catch(() => "") || "";
        const wrapperClass = await tokenToSelect.locator.getAttribute("class").catch(() => "") || "";
        const ariaPressed = await tokenToSelect.locator.getAttribute("aria-pressed").catch(() => null);
        const ariaSelected = await tokenToSelect.locator.getAttribute("aria-selected").catch(() => null);
        const tokenFieldValue = tokenMatches.length === 1
            ? (await tokenMatches[0].inputValue().catch(() => "")).trim()
            : "";

        return ariaPressed === "true"
            || ariaSelected === "true"
            || /p-badge-warning|p-badge-info|selected|active|checked/i.test(`${badgeClass} ${wrapperClass}`)
            || tokenFieldValue === tokenToSelect.label;
    }, {
        timeout: 5000,
        intervals: [200, 400, 800],
        message: `Token slot ${tokenToSelect.label} was clicked but the portal did not confirm its selection.`
    }).toBe(true);

    console.log(`[HELPDESK] Available token slot selected: ${tokenToSelect.label}.`);

    audit({
        step: "AVAILABLE_TOKEN_SELECTED",
        status: "PASS",
        selectedToken: tokenToSelect.label
    });

    await validateRequiredFields(page);

    const readyScreenshot = testInfo.outputPath(
        "helpdesk-appointment-ready-to-submit.png"
    );

    await page.screenshot({
        path: readyScreenshot,
        fullPage: true,
        animations: "disabled"
    });

    await testInfo.attach(
        "helpdesk-appointment-ready-to-submit",
        {
            path: readyScreenshot,
            contentType: "image/png"
        }
    );

    const submit = await findVisibleAction(
        page,
        /^\s*submit\s*$/i,
        "Helpdesk Appointment Submit"
    );

    await submit.scrollIntoViewIfNeeded();
    await expect(submit).toBeEnabled({ timeout: 10000 });
    await submit.click({ timeout: 15000 });

    console.log("[HELPDESK] Submit clicked.");

    await waitForUi(page);

    const confirmationDialogs = page.locator(DIALOG_SELECTOR);

    if (await confirmationDialogs.count().catch(() => 0) > 0) {
        const dialog = confirmationDialogs.last();

        const dialogText = normalize(
            await dialog.innerText().catch(() => "")
        );

        if (/confirm|are you sure|submit|proceed/i.test(dialogText)) {
            const buttons = dialog.locator(
                ModuleSelectors.S0042
            );

            const matches: Locator[] = [];

            for (
                let i = 0;
                i < await buttons.count().catch(() => 0);
                i++
            ) {
                const button = buttons.nth(i);

                const label = normalize(
                    `${await button.innerText().catch(() => "")} ` +
                    `${await button.getAttribute("aria-label").catch(() => "")}`
                );

                if (
                    /^(confirm|confirm submit|confirm & submit|yes|yes submit|submit|proceed)$/i.test(label) &&
                    await button.isEnabled().catch(() => false)
                ) {
                    matches.push(button);
                }
            }

            if (matches.length !== 1) {
                throw new Error(
                    `Cannot safely identify the confirmation button. ` +
                    `Matches=${matches.length}. Dialog=${dialogText.slice(0, 500)}`
                );
            }

            await matches[0].click({ timeout: 10000 });
            await waitForUi(page);
        }
    }

    try {
        await expect.poll(
            async () => {
                const body = normalize(
                    await page.locator(ModuleSelectors.S0001).innerText().catch(() => "")
                );

                const dialogs = page.locator(DIALOG_SELECTOR);

                const dialogText =
                    await dialogs.count().catch(() => 0) > 0
                        ? normalize(
                            await dialogs.last().innerText().catch(() => "")
                        )
                        : "";

                const combined = `${body} ${dialogText}`;

                if (
                    /validation error|please correct|this field is required|submission failed|appointment booking failed/i.test(combined)
                ) {
                    return "failed";
                }

                if (
                    /appointment (?:booked|submitted|saved|created)(?: successfully)?|successfully (?:booked|submitted|saved|created)|record saved successfully|submission successful|appointment request (?:submitted|created)|token generated|data saved successfully/i.test(combined)
                ) {
                    return "success";
                }

                return "pending";
            },
            {
                timeout: 30000,
                intervals: [500, 1000],
                message: "Appointment submission result was not confirmed."
            }
        ).toBe("success");
    } catch (error) {
        const body = normalize(
            await page.locator(ModuleSelectors.S0001).innerText().catch(() => "")
        ).slice(0, 5000);

        const screenshot = testInfo.outputPath(
            "helpdesk-appointment-submit-failure.png"
        );

        await page.screenshot({
            path: screenshot,
            fullPage: true
        }).catch(() => undefined);

        if (fs.existsSync(screenshot)) {
            await testInfo.attach(
                "helpdesk-appointment-submit-failure",
                {
                    path: screenshot,
                    contentType: "image/png"
                }
            ).catch(() => undefined);
        }

        throw new Error(
            `Appointment submission could not be verified. ` +
            `URL=${page.url()}. Visible text=${body}. ` +
            `Cause=${error instanceof Error ? error.message : String(error)}`
        );
    }

    audit({
        step: "HELPDESK_APPOINTMENT_SUBMITTED",
        status: "PASS",
        meetingType: config.meetingType,
        visitorType: config.visitorType,
        url: page.url()
    });

    console.log("[HELPDESK] Appointment submitted successfully.");
}

export async function helpDeskAppointmentWorkflow(page: Page, testInfo: TestInfo): Promise<void> {
    await step(page, "Helpdesk Appointment - Login", async () => {
        await login(page);
    });

    await step(page, "Helpdesk Appointment - Open Dashboard", async () => {
        await openDashboard(page);
    });

    await step(page, "Helpdesk Appointment - Open Helpdesk", async () => {
        await clickHelpDeskNavigation(page, "Helpdesk");
    });

    await step(page, "Helpdesk Appointment - Open Appointment", async () => {
        await clickHelpDeskNavigation(page, "Appointment");
    });

    await step(page, "Helpdesk Appointment - Add New", async () => {
        await waitForUi(page);
        await closeRealDialogs(page);

        const formReady = async (): Promise<boolean> => isAppointmentFormReady(page);

        if (await formReady()) {
            console.log("[HELPDESK] Appointment form is already open.");
            return;
        }

        const plusIcons = page.locator(ModuleSelectors.S0043);
        const candidates: Locator[] = [];
        const seen = new Set<string>();

        for (let i = 0; i < await plusIcons.count().catch(() => 0); i++) {
            const icon = plusIcons.nth(i);

            if (!(await icon.isVisible().catch(() => false))) {
                continue;
            }

            const clickable = icon.locator(
                ModuleSelectors.S0044
            );

            let target: Locator;

            if (await clickable.count().catch(() => 0) > 0) {
                target = clickable.first();
            } else {
                target = icon.locator(ModuleSelectors.S0045);
            }

            if (
                !(await target.isVisible().catch(() => false)) ||
                !(await target.isEnabled().catch(() => false))
            ) {
                continue;
            }

            const evidence = await target.evaluate(node => {
                const element = node as HTMLElement;

                return {
                    tag: element.tagName.toLowerCase(),
                    text: (element.innerText || element.textContent || "")
                        .replace(/\s+/g, " ")
                        .trim(),
                    title: element.getAttribute("title") || "",
                    ariaLabel: element.getAttribute("aria-label") || "",
                    className: String(element.className || ""),
                    html: element.outerHTML.slice(0, 500)
                };
            }).catch(() => null);

            if (!evidence) {
                continue;
            }

            const key = [
                evidence.tag,
                evidence.text,
                evidence.title,
                evidence.ariaLabel,
                evidence.className
            ].join("|");

            if (seen.has(key)) {
                continue;
            }

            seen.add(key);
            candidates.push(target);
        }

        if (candidates.length === 0) {
            const visibleText = normalize(
                await page.locator(ModuleSelectors.S0001).innerText().catch(() => "")
            ).slice(0, 4000);

            const iconEvidence = await plusIcons.evaluateAll(nodes =>
                nodes.map(node => {
                    const icon = node as HTMLElement;
                    const parent = icon.parentElement;

                    return {
                        iconClass: icon.className,
                        parentTag: parent?.tagName.toLowerCase() || "",
                        parentClass: String(parent?.className || ""),
                        parentHtml: parent?.outerHTML.slice(0, 500) || ""
                    };
                })
            ).catch(() => []);

            throw new Error(
                `Add New: no visible, enabled clickable parent was found for the plus icon. URL=${page.url()}. Icons=${JSON.stringify(iconEvidence)}. Visible text=${visibleText}`
            );
        }

        if (candidates.length !== 1) {
            const evidence = await Promise.all(
                candidates.map(async (candidate, index) => ({
                    index,
                    details: await candidate.evaluate(node => {
                        const element = node as HTMLElement;

                        return {
                            tag: element.tagName.toLowerCase(),
                            text: (element.innerText || element.textContent || "")
                                .replace(/\s+/g, " ")
                                .trim(),
                            title: element.getAttribute("title"),
                            ariaLabel: element.getAttribute("aria-label"),
                            className: String(element.className || ""),
                            html: element.outerHTML.slice(0, 500)
                        };
                    }).catch(() => null)
                }))
            );

            throw new Error(
                `Add New: found ${candidates.length} clickable plus-icon candidates, so the target cannot be selected safely. Candidates=${JSON.stringify(evidence)}`
            );
        }

        const addNew = candidates[0];

        await addNew.scrollIntoViewIfNeeded();
        await addNew.click({ timeout: 15000 });

        await expect.poll(
            formReady,
            {
                timeout: TIMEOUT,
                intervals: [250, 500, 1000],
                message: "The Add New control was clicked, but the appointment form did not open."
            }
        ).toBe(true);

        await waitForUi(page);

        console.log("[HELPDESK] Add New appointment form opened.");
    });

    await step(
        page,
        "Helpdesk Appointment - Fill and Submit Form",
        async () => {
            await fillAppointmentForm(page, testInfo);
        }
    );
}

export type GrievanceTestData = Record<string, unknown>;

export const GRIEVANCE_TEST_DATA = (
    TEST_DATA as unknown as {
        grievance?: GrievanceTestData;
        helpDeskGrievance?: GrievanceTestData;
    }
).helpDeskGrievance ?? (TEST_DATA as unknown as { grievance?: GrievanceTestData }).grievance ?? {};

export const GRIEVANCE_CONFIG = {
    applicationSearchBy: String(GRIEVANCE_TEST_DATA.searchBy ?? "Application Number").trim(),
    applicationIdentifier: String(GRIEVANCE_TEST_DATA.identifier ?? "").trim(),
    title: String(GRIEVANCE_TEST_DATA.title ?? "").trim(),
    subject: String(GRIEVANCE_TEST_DATA.subject ?? "").trim(),
    reference: String(GRIEVANCE_TEST_DATA.referenceNumber ?? GRIEVANCE_TEST_DATA.reference ?? "").trim(),
    module: String(GRIEVANCE_TEST_DATA.module ?? "").trim(),
    details: String(GRIEVANCE_TEST_DATA.details ?? GRIEVANCE_TEST_DATA.description ?? "").trim(),
    uploadFile: String(GRIEVANCE_TEST_DATA.uploadFile ?? GRIEVANCE_TEST_DATA.documentPath ?? "").trim()
};

export const GRIEVANCE_ARTIFACT_DIR = path.resolve(process.cwd(), "artifacts", "helpdesk-grievance");

export async function selectGrievanceDropdown(
    page: Page,
    labelPattern: RegExp,
    value: string,
    description: string,
    optional = false
): Promise<void> {
    if (!value.trim() && optional) return;
    await selectAppointmentDropdown(page, labelPattern, value, description);
}

export async function fillGrievanceField(
    page: Page,
    labelPattern: RegExp,
    value: string,
    description: string
): Promise<void> {
    if (!value.trim()) throw new Error(`${description} is not configured. Set the matching PRGI_GRIEVANCE_* environment variable or TEST-DATA value.`);
    await fillLabeledField(page, labelPattern, value, description);
}

export async function fillGrievanceForm(
    page: Page,
    testInfo: TestInfo
): Promise<void> {
    const step = async <T>(
        name: string,
        action: () => Promise<T>
    ): Promise<T> => {
        console.log(`[GRIEVANCE] START: ${name}`);

        try {
            const result = await action();
            console.log(`[GRIEVANCE] PASS: ${name}`);
            return result;
        } catch (error: unknown) {
            const message =
                error instanceof Error ? error.message : String(error);
            console.error(`[GRIEVANCE] FAIL: ${name}: ${message}`);
            throw new Error(`${name} failed: ${message}`);
        }
    };

    const clean = (value: string): string =>
        value.replace(/\s+/g, " ").trim();

    const bodyText = async (): Promise<string> =>
        normalize(
            await page.locator(ModuleSelectors.S0001).innerText().catch(() => "")
        );

    const requiredConfig: Array<[string, unknown]> = [
        ["application identifier", GRIEVANCE_CONFIG.applicationIdentifier],
        ["title", GRIEVANCE_CONFIG.title],
        ["subject", GRIEVANCE_CONFIG.subject],
        ["module", GRIEVANCE_CONFIG.module],
        ["details", GRIEVANCE_CONFIG.details],
        ["upload file path", GRIEVANCE_CONFIG.uploadFile]
    ];

    const missing = requiredConfig
        .filter(
            ([, value]) =>
                typeof value !== "string" || !value.trim()
        )
        .map(([label]) => label);

    if (missing.length > 0) {
        throw new Error(
            `Grievance configuration is incomplete: ${missing.join(", ")}`
        );
    }

    const fillAndVerify = async (
        field: Locator,
        value: string,
        description: string
    ): Promise<void> => {
        const expected = value.trim();

        if (!expected) {
            throw new Error(`${description} is empty in test data.`);
        }

        await expect(field).toHaveCount(1, { timeout: 10000 });
        await expect(field).toBeVisible({ timeout: 15000 });
        await expect(field).toBeEditable({ timeout: 10000 });

        const currentValue = await field.inputValue().catch(() => "");

        if (currentValue.trim() !== expected) {
            await field.fill(expected);
        }

        await expect(field).toHaveValue(expected, {
            timeout: 10000
        });

        console.log(`[GRIEVANCE] ${description} filled and verified.`);
    };

    const optionLocator = page.locator(
        ModuleSelectors.S0046
    );

    const getEnabledOptions = async (): Promise<
        Array<{ locator: Locator; text: string }>
    > => {
        const results: Array<{ locator: Locator; text: string }> = [];
        const count = await optionLocator.count();

        for (let i = 0; i < count; i++) {
            const option = optionLocator.nth(i);

            if (!(await option.isVisible().catch(() => false))) {
                continue;
            }

            if (!(await option.isEnabled().catch(() => false))) {
                continue;
            }

            const ariaDisabled =
                await option.getAttribute("aria-disabled").catch(() => null);

            if (ariaDisabled === "true") {
                continue;
            }

            const text = clean(
                await option.innerText().catch(() => "")
            );

            if (text) {
                results.push({ locator: option, text });
            }
        }

        return results;
    };

    const waitForOptions = async (
        description: string,
        timeout = 15000
    ): Promise<Array<{ locator: Locator; text: string }>> => {
        await expect
            .poll(
                async () => (await getEnabledOptions()).length,
                {
                    timeout,
                    intervals: [250, 500, 1000],
                    message: `${description}: options did not load.`
                }
            )
            .toBeGreaterThan(0);

        const options = await getEnabledOptions();

        if (!options.length) {
            throw new Error(
                `${description}: no enabled options were found.`
            );
        }

        return options;
    };

    const selectFirstMatOption = async (
        dropdown: Locator,
        description: string
    ): Promise<string> => {
        await expect(dropdown).toBeVisible({ timeout: 15000 });
        await dropdown.scrollIntoViewIfNeeded();
        await dropdown.click({ timeout: 10000 });

        const options = await waitForOptions(description);
        const first = options[0];

        if (!first) {
            throw new Error(
                `${description}: no enabled option was found.`
            );
        }

        await first.locator.click({ timeout: 10000 });

        await expect
            .poll(
                async () =>
                    clean(
                        await dropdown.innerText().catch(() => "")
                    ),
                {
                    timeout: 10000,
                    intervals: [250, 500],
                    message: `${description}: selection was not confirmed.`
                }
            )
            .toBe(first.text);

        console.log(`[GRIEVANCE] ${description}: ${first.text}`);

        return first.text;
    };

    const captureDiagnostics = async (
        filename: string,
        content: string
    ): Promise<void> => {
        const outputPath = testInfo.outputPath(filename);

        await fs.promises.writeFile(outputPath, content, "utf8");

        await testInfo.attach(filename, {
            path: outputPath,
            contentType: "text/plain"
        });
    };

    await step("Wait for grievance form", async () => {
        await expect
            .poll(
                async () => {
                    const text = await bodyText();

                    return (
                        /upload document/i.test(text) &&
                        /details/i.test(text) &&
                        /submit/i.test(text)
                    );
                },
                {
                    timeout: TIMEOUT,
                    intervals: [250, 500, 1000],
                    message: "Grievance form did not become ready."
                }
            )
            .toBe(true);
    });

    await step("Select application search type", async () => {
        const searchType = page.locator(
            ModuleSelectors.S0047
        );

        await expect(searchType).toHaveCount(1, {
            timeout: 10000
        });

        await selectFirstMatOption(
            searchType,
            "Application search type"
        );
    });

    await step("Enter application number", async () => {
        const applicationInput = page.locator(ModuleSelectors.S0048);

        await fillAndVerify(
            applicationInput,
            GRIEVANCE_CONFIG.applicationIdentifier,
            "Application Number"
        );

        let dropdown: Locator | null = null;

        const directSelectors = [
            "xpath=following-sibling::button[1]",
            "xpath=following-sibling::*[@role='combobox'][1]",
            "xpath=following-sibling::mat-select[1]"
        ];

        for (const selector of directSelectors) {
            const candidates = applicationInput.locator(selector);
            const count = await candidates.count().catch(() => 0);

            for (let i = 0; i < count; i++) {
                const candidate = candidates.nth(i);

                if (
                    await candidate.isVisible().catch(() => false) &&
                    await candidate.isEnabled().catch(() => false)
                ) {
                    dropdown = candidate;
                    break;
                }
            }

            if (dropdown) {
                break;
            }
        }

        if (!dropdown) {
            const container = applicationInput.locator(
                ModuleSelectors.S0049
            );

            const containerCount = await container.count().catch(() => 0);

            if (containerCount > 0) {
                const candidates = container.locator(
                    ModuleSelectors.S0050
                );

                const count = await candidates.count().catch(() => 0);

                for (let i = 0; i < count; i++) {
                    const candidate = candidates.nth(i);

                    if (
                        await candidate.isVisible().catch(() => false) &&
                        await candidate.isEnabled().catch(() => false)
                    ) {
                        dropdown = candidate;
                        break;
                    }
                }
            }
        }

        if (!dropdown) {
            const diagnostics = await applicationInput
                .evaluate((node) => {
                    const input = node as HTMLInputElement;

                    const describe = (
                        element: Element | null
                    ): string => {
                        if (!element) {
                            return "(not available)";
                        }

                        return Array.from(
                            element.querySelectorAll(
                                "input, button, mat-select, [role='combobox'], [aria-haspopup]"
                            )
                        )
                            .map((item) => {
                                const html = item as HTMLElement;

                                return [
                                    html.tagName.toLowerCase(),
                                    html.id,
                                    html.getAttribute("role") ?? "",
                                    html.getAttribute("aria-label") ?? "",
                                    html.getAttribute("aria-haspopup") ?? "",
                                    html.getAttribute("class") ?? "",
                                    html.innerText?.trim() ?? ""
                                ].join("|");
                            })
                            .join("\n");
                    };

                    return [
                        `Input ID: ${input.id}`,
                        `Input value: ${input.value}`,
                        `Parent controls:\n${describe(input.parentElement)}`,
                        `Grandparent controls:\n${describe(input.parentElement?.parentElement ?? null)}`
                    ].join("\n");
                })
                .catch((error: unknown) =>
                    error instanceof Error
                        ? error.message
                        : String(error)
                );

            await captureDiagnostics(
                "helpdesk-grievance-application-number-diagnostics.txt",
                [
                    `URL: ${page.url()}`,
                    `Configured application identifier: ${GRIEVANCE_CONFIG.applicationIdentifier}`,
                    `DOM diagnostics:\n${diagnostics}`,
                    `Visible page text:\n${await bodyText()}`
                ].join("\n\n")
            );

            throw new Error(
                "Application number was entered, but its associated dropdown could not be identified. Inspect the attached diagnostics."
            );
        }

        await dropdown.scrollIntoViewIfNeeded();
        await dropdown.click({ timeout: 10000 });

        const options = await waitForOptions(
            "Application Number dropdown"
        );

        const configuredIdentifier = clean(
            GRIEVANCE_CONFIG.applicationIdentifier
        ).toLowerCase();

        const matchingOption = options.find((option) => {
            const optionText = clean(option.text).toLowerCase();

            return (
                optionText === configuredIdentifier ||
                optionText.includes(configuredIdentifier)
            );
        });

        const selectedOption = matchingOption ?? options[0];

        if (!selectedOption) {
            throw new Error(
                "Application Number dropdown has no available options."
            );
        }

        await selectedOption.locator.click({ timeout: 10000 });

        console.log(
            `[GRIEVANCE] Application Number option selected: ${selectedOption.text}`
        );
    });

    await step("Select title from autocomplete", async () => {
        const titleInput = page.locator(ModuleSelectors.S0051);
        const expectedTitle = clean(GRIEVANCE_CONFIG.title);

        await expect(titleInput).toHaveCount(1, {
            timeout: 10000
        });
        await expect(titleInput).toBeVisible({ timeout: 10000 });
        await expect(titleInput).toBeEditable({ timeout: 10000 });

        await titleInput.fill(expectedTitle);

        await expect(titleInput).toHaveValue(expectedTitle, {
            timeout: 10000
        });

        await titleInput.press("ArrowDown").catch(() => undefined);

        let options: Array<{ locator: Locator; text: string }> = [];

        try {
            options = await waitForOptions("Title autocomplete", 5000);
        } catch {
            const titleContainer = titleInput.locator(
                ModuleSelectors.S0049
            );

            const controls = titleContainer.locator(
                ModuleSelectors.S0052
            );

            const titleDropdown = page.locator(
                [
                    "#titleNameField + button",
                    "#titleNameField ~ button",
                    "#titleNameField + [role='combobox']",
                    "#titleNameField ~ [role='combobox']",
                    "#titleNameField + mat-select",
                    "#titleNameField ~ mat-select"
                ].join(", ")
            );

            let dropdown: Locator | null = null;

            if (await titleDropdown.count()) {
                const candidate = titleDropdown.first();

                if (await candidate.isVisible().catch(() => false)) {
                    dropdown = candidate;
                }
            }

            if (!dropdown) {
                const count = await controls.count();

                for (let i = 0; i < count; i++) {
                    const candidate = controls.nth(i);

                    const tag = await candidate
                        .evaluate(node => node.tagName.toLowerCase())
                        .catch(() => "");

                    const role = (
                        await candidate.getAttribute("role").catch(() => null) ?? ""
                    ).toLowerCase();

                    const popup = (
                        await candidate.getAttribute("aria-haspopup").catch(() => null) ?? ""
                    ).toLowerCase();

                    const ariaLabel = (
                        await candidate.getAttribute("aria-label").catch(() => null) ?? ""
                    ).toLowerCase();

                    const className = (
                        await candidate.getAttribute("class").catch(() => null) ?? ""
                    ).toLowerCase();

                    if (
                        tag === "mat-select" ||
                        role === "combobox" ||
                        (popup !== "" && popup !== "false") ||
                        /dropdown|select|title|arrow/i.test(
                            `${ariaLabel} ${className}`
                        )
                    ) {
                        dropdown = candidate;
                        break;
                    }
                }
            }

            if (dropdown) {
                await dropdown.click({ timeout: 5000 });
                await page.waitForTimeout(300);
                options = await getEnabledOptions();
            }
        }

        if (!options.length) {
            let diagnostics = "";

            try {
                diagnostics = await titleInput.evaluate((node) => {
                    const input = node as HTMLInputElement;

                    const describe = (
                        element: Element | null
                    ): string => {
                        if (!element) {
                            return "(not available)";
                        }

                        return Array.from(
                            element.querySelectorAll(
                                "input, button, mat-select, [role='combobox'], [aria-haspopup], [role='option']"
                            )
                        )
                            .map((child) => {
                                const item = child as HTMLElement;

                                return [
                                    item.tagName.toLowerCase(),
                                    item.id || "",
                                    item.getAttribute("role") || "",
                                    item.getAttribute("aria-label") || "",
                                    item.getAttribute("aria-haspopup") || "",
                                    item.className?.toString() || "",
                                    item instanceof HTMLInputElement ? item.value : "",
                                    (item.innerText || item.textContent || "").trim()
                                ].join("|");
                            })
                            .join(" ; ");
                    };

                    return [
                        `Input value=${input.value || ""}`,
                        `Parent=${describe(input.parentElement)}`,
                        `Grandparent=${describe(input.parentElement?.parentElement ?? null)}`
                    ].join("\n");
                });
            } catch (error: unknown) {
                diagnostics =
                    "Unable to inspect title field: " +
                    (error instanceof Error ? error.message : String(error));
            }

            await captureDiagnostics(
                "helpdesk-grievance-title-diagnostics.txt",
                [
                    `Configured title: ${expectedTitle}`,
                    `Current URL: ${page.url()}`,
                    "DOM diagnostics:",
                    diagnostics,
                    "Visible page text:",
                    await bodyText()
                ].join("\n\n")
            );

            throw new Error(
                `Title "${expectedTitle}" was typed, but no selectable title option appeared. Check the attached DOM diagnostics.`
            );
        }

        const expectedLower = expectedTitle.toLowerCase();

        const exactMatches = options.filter(
            option => clean(option.text).toLowerCase() === expectedLower
        );

        const partialMatches = options.filter(
            option => clean(option.text).toLowerCase().includes(expectedLower)
        );

        const matchingTitle =
            exactMatches.length === 1
                ? exactMatches[0]
                : exactMatches.length > 1
                    ? undefined
                    : partialMatches.length === 1
                        ? partialMatches[0]
                        : undefined;

        if (!matchingTitle) {
            throw new Error(
                `Could not uniquely identify title "${expectedTitle}". Available options: ${options.map(option => option.text).join(" | ")}`
            );
        }

        await matchingTitle.locator.scrollIntoViewIfNeeded();
        await matchingTitle.locator.click({ timeout: 10000 });

        await expect(titleInput).toHaveValue(expectedTitle, {
            timeout: 10000
        });

        await page.waitForTimeout(300);

        const titleError = page.getByText(
            ModuleSelectors.S0053,
            { exact: true }
        );

        if (await titleError.isVisible().catch(() => false)) {
            throw new Error(
                `The application still reports "Please select title name" after choosing "${expectedTitle}".`
            );
        }

        console.log(`[GRIEVANCE] Title selected: ${matchingTitle.text}`);
    });

    await step("Fill subject", async () => {
        const subjectInput = page.locator(
            ModuleSelectors.S0054
        );

        await fillAndVerify(
            subjectInput,
            GRIEVANCE_CONFIG.subject,
            "Subject"
        );
    });

    await step("Select reference", async () => {
        await selectGrievanceDropdown(
            page,
            /any\s*reference\s*\(\s*if\s*any\s*\)/i,
            GRIEVANCE_CONFIG.reference,
            "Any Reference (if any)",
            true
        );
    });

    await step("Select grievance module", async () => {
        const moduleDropdown = page.locator(
            ModuleSelectors.S0055
        );

        await expect(moduleDropdown).toHaveCount(1, {
            timeout: 10000
        });

        const expectedModule = clean(GRIEVANCE_CONFIG.module);

        const currentModule = clean(
            await moduleDropdown.innerText().catch(() => "")
        );

        if (currentModule.toLowerCase() !== expectedModule.toLowerCase()) {
            await selectGrievanceDropdown(
                page,
                /module/i,
                expectedModule,
                "Grievance Module",
                false
            );
        }

        await expect
            .poll(
                async () =>
                    clean(
                        await moduleDropdown.innerText().catch(() => "")
                    ).toLowerCase(),
                {
                    timeout: 10000,
                    intervals: [250, 500],
                    message: "Grievance module selection was not confirmed."
                }
            )
            .toBe(expectedModule.toLowerCase());
    });

    await step("Fill grievance details", async () => {
        const textareas = page.locator(ModuleSelectors.S0056);
        const matches: Locator[] = [];
        const count = await textareas.count();

        for (let i = 0; i < count; i++) {
            const field = textareas.nth(i);

            const evidence = await field
                .evaluate((node: Element) => {
                    const element = node as HTMLTextAreaElement;

                    const labels = element.id
                        ? Array.from(document.querySelectorAll("label"))
                            .filter(label => label.htmlFor === element.id)
                            .map(label => label.textContent || "")
                            .join(" ")
                        : "";

                    const container = element.closest(
                        "mat-form-field, .mat-mdc-form-field, .form-group, .form-field, .field, .form-row, .p-field, .p-float-label"
                    );

                    return [
                        element.placeholder,
                        element.getAttribute("aria-label") || "",
                        element.name,
                        element.getAttribute("formcontrolname") || "",
                        labels,
                        container?.textContent || ""
                    ].join(" ").replace(/\s+/g, " ").trim();
                })
                .catch(() => "");

            if (/details/i.test(evidence) && !/subject/i.test(evidence)) {
                matches.push(field);
            }
        }

        if (matches.length !== 1 || !matches[0]) {
            throw new Error(
                `Details textarea: expected exactly one matching field, found ${matches.length}.`
            );
        }

        await fillAndVerify(
            matches[0],
            GRIEVANCE_CONFIG.details,
            "Grievance Details"
        );
    });

    await step("Validate and attach grievance document", async () => {
        const filePath = path.resolve(
            process.cwd(),
            GRIEVANCE_CONFIG.uploadFile
        );

        if (
            !fs.existsSync(filePath) ||
            !fs.statSync(filePath).isFile()
        ) {
            throw new Error(
                `Grievance upload file does not exist: ${filePath}`
            );
        }

        const extension = path.extname(filePath).toLowerCase();
        const fileSize = fs.statSync(filePath).size;

        if (![".jpg", ".jpeg", ".pdf", ".png"].includes(extension)) {
            throw new Error(`Unsupported grievance file type: ${extension}`);
        }

        if (fileSize <= 0 || fileSize > 500 * 1024) {
            throw new Error(
                `Grievance document must be non-empty and no larger than 500 KB. Actual size: ${fileSize} bytes.`
            );
        }

        const fileInputs = page.locator(ModuleSelectors.S0057);
        const compatibleInputs: Locator[] = [];
        const inputCount = await fileInputs.count();

        for (let i = 0; i < inputCount; i++) {
            const input = fileInputs.nth(i);

            const acceptValue = await input
                .getAttribute("accept")
                .catch(() => null);

            const accept = (acceptValue ?? "")
                .toLowerCase()
                .replace(/\s+/g, "");

            const compatible =
                !accept ||
                accept.split(",").some(type => {
                    const normalizedType = type.trim();

                    return (
                        normalizedType === extension ||
                        normalizedType === `.${extension.replace(/^\./, "")}` ||
                        (normalizedType === "image/*" && extension !== ".pdf") ||
                        (normalizedType === "application/pdf" && extension === ".pdf") ||
                        (normalizedType === "image/jpeg" &&
                            [".jpg", ".jpeg"].includes(extension))
                    );
                });

            if (compatible) {
                compatibleInputs.push(input);
            }
        }

        if (compatibleInputs.length !== 1 || !compatibleInputs[0]) {
            throw new Error(
                `Expected exactly one compatible upload input, found ${compatibleInputs.length}.`
            );
        }

        const uploadInput = compatibleInputs[0];

        await uploadInput.setInputFiles(filePath);

        await expect
            .poll(
                async () =>
                    uploadInput.evaluate(
                        node => Boolean((node as HTMLInputElement).files?.length)
                    ).catch(() => false),
                {
                    timeout: 10000,
                    intervals: [250, 500],
                    message: "Grievance document was not attached."
                }
            )
            .toBe(true);

        const attachedFiles = await uploadInput.evaluate(node =>
            Array.from((node as HTMLInputElement).files ?? []).map(file => ({
                name: file.name,
                size: file.size
            }))
        );

        console.log(
            `[GRIEVANCE] Document attached: ${JSON.stringify(attachedFiles)}`
        );
    });

    await step("Confirm declaration", async () => {
        const candidates = page.locator(
            ModuleSelectors.S0058
        );

        const matches: Locator[] = [];
        const count = await candidates.count();

        for (let i = 0; i < count; i++) {
            const checkbox = candidates.nth(i);

            const contextText = await checkbox
                .evaluate((node: Element) => {
                    let current: Element | null = node;

                    for (let level = 0; level < 5 && current; level++) {
                        const text = (current.textContent || "")
                            .replace(/\s+/g, " ")
                            .trim();

                        if (
                            /details mentioned above|best of my knowledge|declaration/i.test(text)
                        ) {
                            return text;
                        }

                        current = current.parentElement;
                    }

                    return "";
                })
                .catch(() => "");

            if (
                /details mentioned above|best of my knowledge|declaration/i.test(contextText)
            ) {
                matches.push(checkbox);
            }
        }

        if (matches.length !== 1 || !matches[0]) {
            throw new Error(
                `Declaration checkbox: expected exactly one match, found ${matches.length}.`
            );
        }

        const consent = matches[0];

        const isChecked = async (): Promise<boolean> => {
            const tag = await consent.evaluate(
                node => node.tagName.toLowerCase()
            );

            if (tag === "input") {
                return consent.isChecked().catch(() => false);
            }

            return (
                await consent.getAttribute("aria-checked").catch(() => null)
            ) === "true";
        };

        if (!(await isChecked())) {
            await consent.click({ timeout: 10000 });
        }

        await expect.poll(isChecked, {
            timeout: 5000,
            message: "Grievance declaration was not checked."
        }).toBe(true);
    });

    await step("Capture pre-submission evidence", async () => {
        const screenshotPath = testInfo.outputPath(
            "helpdesk-grievance-ready-to-submit.png"
        );

        await page.screenshot({
            path: screenshotPath,
            fullPage: true,
            animations: "disabled"
        });

        await testInfo.attach(
            "helpdesk-grievance-ready-to-submit",
            {
                path: screenshotPath,
                contentType: "image/png"
            }
        );
    });

    const submit = await step(
        "Locate grievance Submit button",
        async () =>
            findVisibleAction(
                page,
                /^\s*submit\s*$/i,
                "Helpdesk Grievance Submit"
            )
    );

    await step("Submit grievance", async () => {
        await submit.scrollIntoViewIfNeeded();
        await expect(submit).toBeVisible({ timeout: 10000 });
        await expect(submit).toBeEnabled({ timeout: 10000 });

        console.log("[GRIEVANCE] Submitting grievance.");

        await submit.click({ timeout: 15000 });

        await waitForUi(page).catch(error => {
            console.log(
                `[GRIEVANCE] UI settling returned: ${String(error)}`
            );
        });
    });

    const successPattern =
        /grievance\s+(?:submitted|saved|created|registered)(?:\s+successfully)?|successfully\s+(?:submitted|saved|created|registered)|complaint\s+(?:registered|submitted)|reference number generated|record saved successfully|submission successful|grievance request (?:created|submitted)/i;

    const failurePattern =
        /submission failed|grievance submission failed|unable to submit|failed to submit|please correct the following|validation error|server error|internal server error|something went wrong|please try again|submission unsuccessful/i;

    const validationPattern =
        /this field is required|is required|required field|invalid application|invalid title|please select|please enter|cannot be empty|must be provided/i;

    const getSubmissionState = async (): Promise<{
        state: "success" | "failed" | "pending";
        details: string;
    }> => {
        const text = await bodyText();

        const dialogs = page.locator(
            ModuleSelectors.S0059
        );

        const dialogTexts: string[] = [];
        const dialogCount = await dialogs.count();

        for (let i = 0; i < dialogCount; i++) {
            const value = clean(
                await dialogs.nth(i).innerText().catch(() => "")
            );

            if (value) {
                dialogTexts.push(value);
            }
        }

        const alerts = page.locator(
            ModuleSelectors.S0060
        );

        const alertTexts: string[] = [];
        const alertCount = await alerts.count();

        for (let i = 0; i < alertCount; i++) {
            const value = clean(
                await alerts.nth(i).innerText().catch(() => "")
            );

            if (value) {
                alertTexts.push(value);
            }
        }

        const combined = clean(
            `${text} ${dialogTexts.join(" ")} ${alertTexts.join(" ")}`
        );

        if (
            failurePattern.test(combined) ||
            validationPattern.test(combined)
        ) {
            return {
                state: "failed",
                details: combined.slice(-2500)
            };
        }

        if (successPattern.test(combined)) {
            return {
                state: "success",
                details: combined.slice(-2000)
            };
        }

        return {
            state: "pending",
            details: clean(
                `URL=${page.url()}; dialogs=${dialogTexts.join(" | ")}; alerts=${alertTexts.join(" | ")}; page=${text.slice(-1800)}`
            )
        };
    };

    let finalState: "success" | "failed" | "pending" = "pending";
    let finalDetails = "";
    const deadline = Date.now() + 30000;

    while (Date.now() < deadline) {
        const result = await getSubmissionState();

        finalState = result.state;
        finalDetails = result.details;

        console.log(
            `[GRIEVANCE] Submission status=${finalState}; ${finalDetails.slice(-700)}`
        );

        if (finalState !== "pending") {
            break;
        }

        await page.waitForTimeout(500);
    }

    if (finalState !== "success") {
        const diagnostics = [
            `Result: ${finalState}`,
            `URL: ${page.url()}`,
            `Time: ${new Date().toISOString()}`,
            "Observed page/dialog/alert content:",
            finalDetails || "(No content captured)",
            "",
            "Full page text:",
            await bodyText()
        ].join("\n");

        await captureDiagnostics(
            "helpdesk-grievance-submission-diagnostics.txt",
            diagnostics
        );

        const screenshotPath = testInfo.outputPath(
            "helpdesk-grievance-submission-failure.png"
        );

        await page.screenshot({
            path: screenshotPath,
            fullPage: true,
            animations: "disabled"
        }).catch(() => undefined);

        await testInfo.attach(
            "helpdesk-grievance-submission-failure",
            {
                path: screenshotPath,
                contentType: "image/png"
            }
        ).catch(() => undefined);

        throw new Error(
            finalState === "failed"
                ? `Grievance submission was rejected or validation failed. Details: ${finalDetails}`
                : `Submit was clicked, but explicit confirmation was not recognized. Inspect submission diagnostics. Details: ${finalDetails}`
        );
    }

    audit({
        step: "HELPDESK_GRIEVANCE_SUBMITTED",
        status: "PASS",
        url: page.url()
    });

    console.log(
        `[GRIEVANCE] Submission confirmed. ${finalDetails.slice(-500)}`
    );
}

export async function helpDeskGrievanceWorkflow(page: Page, testInfo: TestInfo): Promise<void> {
    await step(page, "Grievance - Login", async () => login(page));

    await step(page, "Grievance - Dashboard", async () => {
        await openDashboard(page);
    });

    await step(page, "Grievance - Open Helpdesk", async () => {
        await clickHelpDeskNavigation(page, "Helpdesk");
        await expect.poll(async () => {
            const body = normalize(await page.locator(ModuleSelectors.S0001).innerText().catch(() => ""));
            return body.includes("appointment") && body.includes("grievance");
        }, {
            timeout: TIMEOUT,
            intervals: [250, 500, 1000],
            message: "Helpdesk landing page did not show Appointment and Grievance tiles."
        }).toBe(true);
    });

    await step(page, "Grievance - Open Grievance Listing", async () => {
        await clickHelpDeskNavigation(page, "Grievance");
        await expect.poll(async () => {
            const body = normalize(await page.locator(ModuleSelectors.S0001).innerText().catch(() => ""));
            return body.includes("registration no./application no.") && body.includes("search") && body.includes("add new");
        }, {
            timeout: TIMEOUT,
            intervals: [250, 500, 1000],
            message: "Grievance listing page did not become ready."
        }).toBe(true);
    });

    await step(page, "Grievance - Click Add New", async () => {
        const addNew = page.locator(
            ModuleSelectors.S0061
        );
        const matches: Locator[] = [];
        for (let i = 0; i < await addNew.count().catch(() => 0); i++) {
            const item = addNew.nth(i);
            const label = normalize([
                await item.innerText().catch(() => ""),
                await item.getAttribute("aria-label").catch(() => ""),
                await item.getAttribute("title").catch(() => ""),
                await item.getAttribute("value").catch(() => "")
            ].join(" "));
            if (label === "add new" || label.includes("add new grievance")) matches.push(item);
        }
        if (matches.length !== 1) {
            throw new Error(`Grievance listing: expected one Add New control, found ${matches.length}.`);
        }
        await matches[0].click({ timeout: 15000 });
        await expect.poll(async () => {
            const body = normalize(await page.locator(ModuleSelectors.S0001).innerText().catch(() => ""));
            return body.includes("applicant name")
                && body.includes("application number")
                && body.includes("upload document")
                && body.includes("details")
                && body.includes("submit");
        }, {
            timeout: TIMEOUT,
            intervals: [250, 500, 1000],
            message: "Add New did not open the grievance form."
        }).toBe(true);
    });

    await step(page, "Grievance - Fill and Submit Form", async () => {
        await fillGrievanceForm(page, testInfo);
    });
}




export { fs, path, TEST_DATA, clickUnique, normalize, fillLabeledField, Page, Locator, TestInfo };
