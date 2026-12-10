import { expect } from "@playwright/test";
import { SELECTORS as ModuleSelectors } from "../selectors/index";
import type { Page, Locator } from "@playwright/test";

import path, { normalize } from "path";
import { TEST_DATA } from "../../../../../test-data";

import {
    completeRegistrationPartA
} from "./registration-flow";

import * as fs from "fs";
import { credentialManager } from "../../../../core/security/credential-manager";

export const BASE_URL =
    process.env.BASE_URL ||
    "http://35.244.3.22/rni-uat";

export const LOGIN_URL =
    `${BASE_URL}/#/auth/login`;

export const TITLE_VERIFICATION_LIST_URL = `${BASE_URL}/#/auth/publisher/title-verification/title-verification-list`;

export const AADHAAR_NUMBER =
    process.env.AADHAAR_NUMBER ||
    "";

export const APPROVAL_COMMENT =
    "APPROVED BY AUTOMATION";

export const CDAC_URL_PATTERN =
    /esignservice\.cdac\.in/i;

export const CHROME_ERROR_PREFIX =
    "chrome-error://chromewebdata";

export const SIGNUP_CREDENTIALS_FILE =
    process.env.SIGNUP_CREDENTIALS_FILE?.trim() ||
    path.resolve(
        process.env.AUTOMATION_DIR?.trim() || process.cwd(),
        process.env.AUTOMATION_DIR?.trim() ? "signup-credentials.json" : path.join("artifacts", "signup-credentials.json")
    );

export const RELIABILITY = {
    defaultActionTimeoutMs: 10_000,
    shortWaitMs: 250,
    uiSettleMs: 150,
    captchaTimeoutMs: 120_000,
    phaseTimeoutMs: 120_000,
    paginationMaxPages: 50,
    pollMs: 250,
};

export interface AuditEvent {
    timestamp: string;
    runId: string;
    testCaseId: string;
    phase: string;
    action: string;
    status: "START" | "PASS" | "FAIL" | "SKIP" | "WARN";
    durationMs?: number;
    url?: string;
    message?: string;
    data?: Record<string, unknown>;
}

export const RUN_ID =
    process.env.QMS_RUN_ID ||
    `${new Date().toISOString().replace(/[-:.TZ]/g, "")}-${process.pid}`;

export const TEST_CASE_ID =
    process.env.QMS_TEST_CASE_ID ||
    "PRGI-NE-REG-A-B-001";

export const QMS_DIR =
    process.env.QMS_ARTIFACT_DIR ||
    path.resolve(process.cwd(), "artifacts", "qms");

export const QMS_AUDIT_FILE = path.join(QMS_DIR, "system-audit.jsonl");
export const QMS_REPORT_FILE = path.join(QMS_DIR, "execution-report.json");
export const QMS_TRACEABILITY_FILE = path.join(QMS_DIR, "qms-traceability.csv");

export function safeAuditValue(value: unknown): unknown {
    if (value === undefined || value === null) return value;
    if (typeof value !== "string") return value;

    return value
        .replace(/password\s*[:=]\s*\S+/gi, "password=[REDACTED]")
        .replace(/aadhaar\s*[:=]\s*\d+/gi, "aadhaar=[REDACTED]")
        .replace(/otp\s*[:=]\s*\d+/gi, "otp=[REDACTED]")
        .replace(/bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]");
}

export function ensureQmsDir(): void {
    fs.mkdirSync(QMS_DIR, { recursive: true });
}

export function audit(event: Omit<AuditEvent, "timestamp" | "runId" | "testCaseId">): void {
    try {
        ensureQmsDir();
        const record: AuditEvent = {
            timestamp: new Date().toISOString(),
            runId: RUN_ID,
            testCaseId: TEST_CASE_ID,
            ...event,
            message: safeAuditValue(event.message) as string | undefined,
            data: event.data
                ? Object.fromEntries(
                    Object.entries(event.data).map(([k, v]) => [k, safeAuditValue(v)])
                )
                : undefined,
        };
        fs.appendFileSync(QMS_AUDIT_FILE, JSON.stringify(record) + "\n", "utf8");
        console.log(`[AUDIT] ${record.status} ${record.phase} :: ${record.action}${record.message ? ` :: ${record.message}` : ""}`);
    } catch (error) {

        console.error(`[AUDIT-WARN] Unable to write QMS audit event: ${error instanceof Error ? error.message : String(error)}`);
    }
}

export async function withAudit<T>(
    page: Page,
    phase: string,
    action: string,
    operation: () => Promise<T>
): Promise<T> {
    const started = Date.now();
    audit({ phase, action, status: "START", url: page.url() });
    try {
        const result = await operation();
        audit({ phase, action, status: "PASS", durationMs: Date.now() - started, url: page.url() });
        return result;
    } catch (error) {
        audit({
            phase,
            action,
            status: "FAIL",
            durationMs: Date.now() - started,
            url: page.url(),
            message: error instanceof Error ? error.message : String(error),
        });
        throw error;
    }
}

export async function waitForUiSettled(page: Page, maxMs = RELIABILITY.uiSettleMs): Promise<void> {
    if (maxMs > 0) await page.waitForTimeout(maxMs);
}

export async function waitUntil(
    condition: () => Promise<boolean>,
    timeoutMs: number,
    description: string,
    pollMs = RELIABILITY.pollMs
): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    let lastError = "";

    while (Date.now() < deadline) {
        try {
            if (await condition()) return;
        } catch (error) {
            lastError = error instanceof Error ? error.message : String(error);
        }
        await new Promise(resolve => setTimeout(resolve, pollMs));
    }

    throw new Error(
        `[TIMEOUT] ${description} after ${timeoutMs}ms${lastError ? ` | lastError=${lastError}` : ""}`
    );
}

export async function safeClickVerified(
    page: Page,
    locator: Locator,
    name: string,
    verify?: () => Promise<boolean>,
    timeout = RELIABILITY.defaultActionTimeoutMs
): Promise<void> {
    const started = Date.now();
    const visible = await locator.isVisible().catch(() => false);
    if (!visible) {
        throw new Error(`[CLICK] ${name} is not visible.`);
    }

    await locator.scrollIntoViewIfNeeded({ timeout }).catch(() => undefined);

    let clicked = false;
    let lastError = "";
    for (const mode of ["normal", "force"] as const) {
        try {
            await locator.click({ timeout, force: mode === "force" });
            clicked = true;
            break;
        } catch (error) {
            lastError = error instanceof Error ? error.message : String(error);
        }
    }
    if (!clicked) {
        try {
            await locator.evaluate((el: HTMLElement) => el.click());
            clicked = true;
        } catch (error) {
            lastError = error instanceof Error ? error.message : String(error);
        }
    }

    if (!clicked) {
        audit({ phase: "ACTION", action: name, status: "FAIL", durationMs: Date.now() - started, url: page.url(), message: lastError });
        throw new Error(`[CLICK] ${name} failed: ${lastError}`);
    }

    if (verify) {
        await waitUntil(verify, timeout, `${name} post-click verification`);
    }

    audit({ phase: "ACTION", action: name, status: "PASS", durationMs: Date.now() - started, url: page.url() });
}

export function qmsCsvEscape(value: unknown): string {
    return `"${String(value ?? "").replace(/"/g, '""')}"`;
}

export function writeQmsSummary(status: "PASSED" | "FAILED", error?: unknown): void {
    try {
        ensureQmsDir();
        const report = {
            runId: RUN_ID,
            testCaseId: TEST_CASE_ID,
            status,
            finishedAt: new Date().toISOString(),
            error: error ? safeAuditValue(error instanceof Error ? error.message : String(error)) : undefined,
            auditFile: QMS_AUDIT_FILE,
        };
        fs.writeFileSync(QMS_REPORT_FILE, JSON.stringify(report, null, 2), "utf8");

        const csvHeader = "Timestamp,RunId,TestCaseId,Phase,Action,Status,DurationMs,URL,Message";
        const lines: string[] = [csvHeader];
        if (fs.existsSync(QMS_AUDIT_FILE)) {
            for (const line of fs.readFileSync(QMS_AUDIT_FILE, "utf8").split(/\r?\n/).filter(Boolean)) {
                try {
                    const e = JSON.parse(line) as AuditEvent;
                    lines.push([
                        e.timestamp, e.runId, e.testCaseId, e.phase, e.action,
                        e.status, e.durationMs ?? "", e.url ?? "", e.message ?? ""
                    ].map(qmsCsvEscape).join(","));
                } catch { }
            }
        }
        fs.writeFileSync(QMS_TRACEABILITY_FILE, lines.join("\n") + "\n", "utf8");
    } catch (reportError) {
        console.error(`[QMS-WARN] Unable to write QMS summary: ${reportError instanceof Error ? reportError.message : String(reportError)}`);
    }
}

export interface SignupCredential {
    email: string;
    password: string;
    createdAt?: string;
    timestamp?: string;
}

export async function getLatestOwnerCredential(): Promise<SignupCredential> {
    if (!fs.existsSync(SIGNUP_CREDENTIALS_FILE)) {
        throw new Error(`[AUTH] Credentials metadata file not found: ${SIGNUP_CREDENTIALS_FILE}`);
    }
    let data: unknown;
    try {
        data = JSON.parse(fs.readFileSync(SIGNUP_CREDENTIALS_FILE, "utf-8"));
    } catch (error) {
        throw new Error(`[AUTH] Unable to read signup metadata: ${error instanceof Error ? error.message : String(error)}`);
    }
    const records: Array<{ email?: string; createdAt?: string; timestamp?: string; success?: boolean; role?: string; environment?: string }> =
        Array.isArray(data) ? data : data && typeof data === "object" && Array.isArray((data as { credentials?: unknown }).credentials)
            ? (data as { credentials: Array<{ email?: string; createdAt?: string; timestamp?: string; success?: boolean; role?: string; environment?: string }> }).credentials
            : data && typeof data === "object" ? [data as { email?: string; createdAt?: string; timestamp?: string; success?: boolean; role?: string; environment?: string }] : [];
    const env = (process.env.TEST_ENV || process.env.NODE_ENV || "development").trim().toLowerCase();
    const candidates = records.filter(record => typeof record.email === "string" && record.email.trim() &&
        (!record.environment || record.environment.trim().toLowerCase() === env) &&
        (record.success !== false) && (!record.role || /owner\s*\/\s*applicant|owner of newspapers and periodicals/i.test(record.role)));
    candidates.sort((a, b) => new Date(b.createdAt || b.timestamp || 0).getTime() - new Date(a.createdAt || a.timestamp || 0).getTime());
    const selected = candidates[0];
    if (!selected?.email) throw new Error(`[AUTH] No Owner/Applicant metadata found for ${env}.`);
    const secure = await credentialManager.get(selected.email, "ownerApplicant");
    if (secure.identity && secure.identity !== "ownerApplicant" && secure.identity !== "legacy") {
        throw new Error(`[AUTH] Credential identity mismatch for ${selected.email}. Expected ownerApplicant.`);
    }
    return { email: secure.email, password: secure.password, createdAt: selected.createdAt, timestamp: selected.timestamp };
}

export const USE_DEFAULT_LOGIN = process.env.USE_DEFAULT_LOGIN === "true";
export const DEFAULT_OWNER_EMAIL = process.env.DEFAULT_OWNER_EMAIL?.trim() || "";
export const OWNER_LOGIN_ID_OVERRIDE = process.env.OWNER_LOGIN_ID?.trim() || "";
export const OWNER_PASSWORD_OVERRIDE = "";

export function isLoginUrl(url: string): boolean {
    return /#\/auth\/login/i.test(url);
}

export function isTitleVerificationListUrl(
    url: string
): boolean {
    return /#\/auth\/publisher\/title-verification\/title-verification-list/i.test(
        url
    );
}

export function isEsignAppUrl(url: string): boolean {
    return (
        /e-sign/i.test(url) ||
        /esign/i.test(url)
    );
}

export async function installBrowserDialogHandler(
    page: Page
): Promise<void> {
    page.on(
        "dialog",
        async dialog => {
            console.log(
                `[DIALOG] ${dialog.type()}: ${dialog.message()}`
            );

            try {
                await dialog.accept();
            } catch {
            }
        }
    );
}

export async function closeRealDialogs(
    page: Page
): Promise<void> {
    const selectors = [
        'button:has-text("Close")',
        'button:has-text("OK")',
        'button:has-text("Ok")',
        'button:has-text("Got it")',
        'button[aria-label="Close"]',
        '.mat-dialog-container button',
        '.modal-dialog button'
    ];

    for (const selector of selectors) {
        const locator = page.locator(selector);

        const count =
            await locator.count().catch(() => 0);

        for (let i = 0; i < count; i++) {
            const item = locator.nth(i);

            if (
                await item
                    .isVisible()
                    .catch(() => false)
            ) {
                try {
                    await item.click({
                        timeout: 1500
                    });

                    await page.waitForTimeout(300);
                } catch {
                }
            }
        }
    }
}

export async function safeClick(
    locator: Locator,
    timeout = 15000
): Promise<boolean> {
    try {
        if (
            !(await locator
                .isVisible()
                .catch(() => false))
        ) {
            return false;
        }

        await locator
            .scrollIntoViewIfNeeded({
                timeout
            })
            .catch(() => { });

        await locator.click({
            timeout
        });

        return true;
    } catch {
        try {
            await locator.evaluate(
                (element: HTMLElement) =>
                    element.click()
            );

            return true;
        } catch {
            return false;
        }
    }
}

export async function waitForPostLoginRouting(
    page: Page,
    timeout = 60000
): Promise<void> {
    await waitUntil(
        async () => {
            const url = page.url();
            if (isLoginUrl(url)) return false;

            const body = (await page.locator(ModuleSelectors.S0002).innerText().catch(() => ""))
                .replace(/\s+/g, " ")
                .toLowerCase();

            const authenticatedUi =
                body.includes("new registration part") ||
                body.includes("dashboard") ||
                body.includes("application status") ||
                body.includes("title verification") ||
                /auth\/publisher/i.test(url);

            return authenticatedUi;
        },
        timeout,
        "authenticated post-login application state"
    );

    console.log(`[LOGIN] Authenticated application state detected: ${page.url()}`);
}

export async function loginOwner(
    page: Page
): Promise<void> {
    const credentials = await getLatestOwnerCredential();
    const ownerLoginId = OWNER_LOGIN_ID_OVERRIDE || (
        USE_DEFAULT_LOGIN
            ? DEFAULT_OWNER_EMAIL
            : credentials.email.trim()
    );
    const resolvedCredentials = await credentialManager.get(ownerLoginId, "ownerApplicant");
    const ownerPassword = resolvedCredentials.password;
    if (!ownerLoginId) throw new Error("[AUTH] Owner login email is empty.");
    if (!ownerPassword) throw new Error("[AUTH] Owner login password is empty.");

    console.log("[LOGIN] Opening Owner login");

    await page.goto(LOGIN_URL, {
        waitUntil: "domcontentloaded",
        timeout: 60000
    });

    await page.waitForTimeout(1000);
    await closeRealDialogs(page);

    const username = page.locator(
        [
            'input[formcontrolname="username"]',
            'input[formcontrolname="email"]',
            'input[type="email"]',
            'input[name="username"]'
        ].join(",")
    ).first();

    const password = page.locator(
        [
            'input[formcontrolname="password"]',
            'input[type="password"]',
            'input[name="password"]'
        ].join(",")
    ).first();

    await expect(username).toBeVisible({
        timeout: 30000
    });

    await expect(password).toBeVisible({
        timeout: 30000
    });

    await username.fill(ownerLoginId);
    await password.fill(ownerPassword);

    const captcha = page.locator(
        [
            '#mat-input-2',
            'input[formcontrolname="captcha"]',
            'input[placeholder*="Captcha" i]',
            'input[name*="captcha" i]',
            'input[id*="captcha" i]'
        ].join(",")
    ).first();

    const captchaVisible =
        await captcha.isVisible().catch(() => false);

    if (captchaVisible) {

        console.log("");
        console.log("================================================");
        console.log("[SECURITY] CAPTCHA REQUIRED");
        console.log("[SECURITY] Enter CAPTCHA manually in browser.");
        console.log("[SECURITY] Browser will remain open.");
        console.log("[SECURITY] After entering CAPTCHA, click Login.");
        console.log("================================================");
        console.log("");

        await captcha.click().catch(() => { });

        await waitUntil(
            async () => {
                if (page.isClosed()) {
                    throw new Error("[LOGIN] Browser/page was closed while waiting for CAPTCHA.");
                }
                return !isLoginUrl(page.url()) || !!(await captcha.inputValue().catch(() => "")).trim();
            },
            RELIABILITY.captchaTimeoutMs,
            "CAPTCHA entry/login completion"
        );

        if (isLoginUrl(page.url())) {

            const loginButton = page.locator(
                [
                    'button[type="submit"]',
                    'button:has-text("Login")',
                    'input[type="submit"]'
                ].join(",")
            ).last();

            await expect(loginButton).toBeVisible({
                timeout: 10000
            });

            console.log("[LOGIN] CAPTCHA detected as entered.");
            console.log("[LOGIN] Waiting for Login button action.");

            await loginButton.scrollIntoViewIfNeeded().catch(() => { });

            await loginButton.click({
                timeout: 10000
            }).catch(async () => {
                await loginButton.click({
                    timeout: 5000,
                    force: true
                }).catch(async () => {
                    await loginButton.evaluate(
                        (el: HTMLElement) => el.click()
                    );
                });
            });
        }

    } else {

        console.log(
            "[SECURITY] CAPTCHA field not detected."
        );

        const loginButton = page.locator(
            [
                'button[type="submit"]',
                'button:has-text("Login")',
                'input[type="submit"]'
            ].join(",")
        ).last();

        await expect(loginButton).toBeVisible({
            timeout: 30000
        });

        await loginButton.click({
            timeout: 10000
        }).catch(async () => {
            await loginButton.click({
                timeout: 5000,
                force: true
            });
        });
    }

    await waitForPostLoginRouting(
        page,
        60000
    );

    await page.waitForTimeout(1500);

    await closeRealDialogs(page);

    console.log(
        `[LOGIN] Owner login successful: ${page.url()}`
    );
}

export async function openTitleVerificationList(
    page: Page
): Promise<void> {

    console.log(
        "[DASHBOARD] Searching for New Registration PART – A"
    );

    const newRegistrationPartA =
        page
            .locator(ModuleSelectors.S0058)
            .filter({
                hasText:
                    "New Registration PART – A (To be filled by Owner)"
            })
            .first();

    await expect(newRegistrationPartA)
        .toBeVisible({
            timeout: 30000
        });

    console.log(
        "[DASHBOARD] New Registration PART – A found"
    );

    await newRegistrationPartA.scrollIntoViewIfNeeded();

    await newRegistrationPartA.click();

    await page.waitForTimeout(2000);

    console.log(
        `[DASHBOARD] New Registration PART – A opened: ${page.url()}`
    );
}

export async function clickNewEdition(page: Page): Promise<Page> {

    console.log("[NEW EDITION] Searching across pagination...");

    const MAX_PAGES = 50;

    for (let pageNo = 1; pageNo <= MAX_PAGES; pageNo++) {

        console.log(
            `[NEW EDITION] Checking pagination page ${pageNo}`
        );

        const button = page
            .locator(ModuleSelectors.S0020)
            .filter({
                hasText: /^New Edition$/
            })
            .last();

        if (await button.count() > 0) {

            try {

                if (await button.isVisible()) {

                    console.log(
                        `[NEW EDITION] Found on pagination page ${pageNo}`
                    );

                    await button.scrollIntoViewIfNeeded();

                    await expect(button).toBeVisible({
                        timeout: 10000
                    });

                    console.log(
                        "[NEW EDITION] Clicking New Edition"
                    );

                    await button.click({
                        timeout: 15000
                    });

                    await page.waitForTimeout(1000);

                    console.log(
                        `[NEW EDITION] Popup opened on same page: ${page.url()}`
                    );

                    return page;
                }

            } catch (error) {

                console.log(
                    `[NEW EDITION] Button found but could not be clicked on page ${pageNo}`
                );

            }
        }

        const nextButton = page.locator(
            'button[aria-label="Next"], ' +
            'button[aria-label="Next Page"], ' +
            'button:has(.pi-angle-right), ' +
            'button:has(.pi-chevron-right), ' +
            '.p-paginator-next'
        ).last();

        if (await nextButton.count() === 0) {

            console.log(
                "[NEW EDITION] Next pagination button not found."
            );

            break;
        }

        const disabled =
            await nextButton.isDisabled().catch(() => false);

        const ariaDisabled =
            await nextButton
                .getAttribute("aria-disabled")
                .catch(() => null);

        const className =
            await nextButton
                .getAttribute("class")
                .catch(() => "");

        if (
            disabled ||
            ariaDisabled === "true" ||
            className?.includes("p-disabled")
        ) {

            console.log(
                "[NEW EDITION] Reached last pagination page."
            );

            break;
        }

        console.log(
            `[NEW EDITION] Moving from page ${pageNo} to page ${pageNo + 1}`
        );

        await nextButton.scrollIntoViewIfNeeded();

        await nextButton.click({
            timeout: 15000
        });

        await page.waitForTimeout(1000);

        await page.waitForLoadState("networkidle")
            .catch(() => { });

    }

    throw new Error(
        "[NEW EDITION] New Edition button was not found in any pagination page."
    );
}

export async function waitForNewEditionForm(
    page: Page
): Promise<void> {

    console.log(
        "[NEW EDITION] Waiting for PrimeNG popup"
    );

    const popup = page.locator(
        ModuleSelectors.S0060
    ).last();

    await expect(popup).toBeVisible({
        timeout: 30000
    });

    console.log(
        "[NEW EDITION] PrimeNG popup detected"
    );

    const text = await popup.innerText().catch(() => "");

    console.log(
        `[NEW EDITION] Popup text:\n${text}`
    );
}

export async function lockNewEditionLocation(
    page: Page
): Promise<void> {

    console.log(
        "[NEW EDITION] Looking for PrimeNG location lock"
    );

    const popup = page.locator(
        ModuleSelectors.S0061
    ).last();

    const lockButton = popup
        .locator(ModuleSelectors.S0020)
        .filter({
            hasText: /lock\s*location|lock/i
        })
        .last();

    if (
        await lockButton.count() > 0 &&
        await lockButton.isVisible().catch(() => false)
    ) {

        console.log(
            "[NEW EDITION] Lock Location found"
        );

        await lockButton.scrollIntoViewIfNeeded();

        await lockButton.click({
            timeout: 10000
        });

        console.log(
            "[NEW EDITION] Location locked"
        );

        await page.waitForTimeout(800);

        return;
    }

    console.log(
        "[NEW EDITION] PrimeNG Lock Location button not found; continuing."
    );
}

export function normalizeKey(
    value: unknown
): string {
    return String(value ?? "")
        .replace(
            /([a-z])([A-Z])/g,
            "$1_$2"
        )
        .replace(
            /[^a-zA-Z0-9]/g,
            ""
        )
        .toLowerCase();
}

export function flattenNewEditionData(
    data: unknown,
    prefix = ""
): Array<{
    key: string;
    value: unknown;
}> {
    const result:
        Array<{
            key: string;
            value: unknown;
        }> = [];

    if (
        !data ||
        typeof data !== "object"
    ) {
        return result;
    }

    for (
        const [key, value] of Object.entries(
            data as Record<string, unknown>
        )
    ) {
        const fullKey =
            prefix
                ? `${prefix}.${key}`
                : key;

        if (
            value !== null &&
            typeof value === "object" &&
            !Array.isArray(value)
        ) {
            result.push(
                ...flattenNewEditionData(
                    value,
                    fullKey
                )
            );
        } else {
            result.push({
                key: fullKey,
                value
            });
        }
    }

    return result;
}

export async function getElementKeys(
    element: Locator
): Promise<string[]> {
    return await element.evaluate(
        (node: HTMLElement) => {
            const attributes = [
                "formcontrolname",
                "name",
                "id",
                "placeholder",
                "aria-label",
                "data-field",
                "ng-reflect-name"
            ];

            return attributes
                .map(
                    attribute =>
                        node.getAttribute(
                            attribute
                        )
                )
                .filter(
                    (
                        value
                    ): value is string =>
                        !!value
                );
        }
    );
}

export function valueToString(
    value: unknown
): string {
    if (
        value === null ||
        value === undefined
    ) {
        return "";
    }

    if (
        typeof value === "boolean"
    ) {
        return value
            ? "true"
            : "false";
    }

    return String(value);
}

export async function fillNativeSelects(
    page: Page,
    data: unknown
): Promise<void> {
    const fields =
        flattenNewEditionData(data);

    const selects =
        page.locator(
            ModuleSelectors.S0023
        );

    const count =
        await selects.count();

    console.log(
        `[NEW EDITION] Native selects found: ${count}`
    );

    for (
        let i = 0;
        i < count;
        i++
    ) {
        const select =
            selects.nth(i);

        const keys =
            await getElementKeys(
                select
            );

        const normalizedKeys =
            keys.map(normalizeKey);

        let matched:
            {
                key: string;
                value: unknown;
            } | undefined;

        for (
            const field of fields
        ) {
            const dataKey =
                normalizeKey(
                    field.key
                        .split(".")
                        .pop()
                );

            if (
                normalizedKeys.includes(
                    dataKey
                )
            ) {
                matched =
                    field;

                break;
            }
        }

        if (matched) {
            const value =
                valueToString(
                    matched.value
                );

            if (value) {
                const options =
                    await select
                        .locator(ModuleSelectors.S0025)
                        .evaluateAll(
                            elements =>
                                elements.map(
                                    option => ({
                                        value:
                                            (
                                                option as HTMLOptionElement
                                            ).value,

                                        text:
                                            (
                                                option.textContent ||
                                                ""
                                            ).trim()
                                    })
                                )
                        );

                const exact =
                    options.find(
                        option =>
                            option.text
                                .toLowerCase() ===
                            value.toLowerCase()
                    ) ||
                    options.find(
                        option =>
                            option.value
                                .toLowerCase() ===
                            value.toLowerCase()
                    );

                if (exact) {
                    await select.selectOption(
                        exact.value
                    );

                    console.log(
                        `[NEW EDITION] Selected ${matched.key}: ${exact.text}`
                    );

                    await page.waitForTimeout(
                        400
                    );

                    continue;
                }
            }
        }

        audit({ phase: "NEW-EDITION", action: `NATIVE_SELECT_${i + 1}`, status: "SKIP", url: page.url(), message: "No matching test-data value was found; no arbitrary option was selected." });
    }
}

export async function selectMaterialDropdowns(
    page: Page
): Promise<void> {
    const selects =
        page.locator(
            ModuleSelectors.S0062
        );

    const count =
        await selects.count();

    console.log(
        `[NEW EDITION] Material dropdowns found: ${count}`
    );

    for (
        let i = 0;
        i < count;
        i++
    ) {
        const select =
            selects.nth(i);

        try {
            await select.click({
                timeout: 5000
            });

            await page.waitForTimeout(
                300
            );

            const options =
                page.locator(
                    [
                        "mat-option:visible",
                        ".mat-mdc-option:visible"
                    ].join(",")
                );

            const optionCount =
                await options.count();

            let selected =
                false;

            for (
                let optionIndex = 0;
                optionIndex < optionCount;
                optionIndex++
            ) {
                const option =
                    options.nth(
                        optionIndex
                    );

                const text =
                    (
                        await option
                            .innerText()
                            .catch(() => "")
                    ).trim();

                if (
                    !text ||
                    /select|choose|please select/i.test(
                        text
                    )
                ) {
                    continue;
                }

                if (
                    await safeClick(
                        option,
                        5000
                    )
                ) {
                    console.log(
                        `[NEW EDITION] Selected dropdown option: ${text}`
                    );

                    selected =
                        true;

                    await page.waitForTimeout(
                        500
                    );

                    break;
                }
            }

            if (!selected) {
                await page.keyboard
                    .press("Escape")
                    .catch(() => { });
            }
        } catch {
            await page.keyboard
                .press("Escape")
                .catch(() => { });
        }
    }
}

export async function fillNewEditionInputs(
    page: Page,
    data: unknown
): Promise<void> {
    const fields =
        flattenNewEditionData(data);

    const controls =
        page.locator(
            [
                "input:visible",
                "textarea:visible"
            ].join(",")
        );

    const count =
        await controls.count();

    console.log(
        `[NEW EDITION] Input controls found: ${count}`
    );

    for (
        let i = 0;
        i < count;
        i++
    ) {
        const control =
            controls.nth(i);

        const type =
            await control.getAttribute(
                "type"
            );

        if (
            type === "hidden" ||
            type === "file" ||
            type === "checkbox" ||
            type === "radio" ||
            type === "submit" ||
            type === "button"
        ) {
            continue;
        }

        const keys =
            await getElementKeys(
                control
            );

        const normalizedKeys =
            keys.map(normalizeKey);

        let matched:
            {
                key: string;
                value: unknown;
            } | undefined;

        for (
            const field of fields
        ) {
            const dataKey =
                normalizeKey(
                    field.key
                        .split(".")
                        .pop()
                );

            if (
                normalizedKeys.includes(
                    dataKey
                )
            ) {
                matched =
                    field;

                break;
            }
        }

        if (!matched) {
            continue;
        }

        const value =
            valueToString(
                matched.value
            );

        if (!value) {
            continue;
        }

        try {
            await control.fill(
                value
            );

            console.log(
                `[NEW EDITION] Filled ${matched.key}`
            );

            await page.waitForTimeout(
                150
            );
        } catch (error) {
            throw new Error(`[NEW-EDITION] Could not fill ${matched.key}: ${error instanceof Error ? error.message : String(error)}`);
        }
    }
}

export async function fillNewEditionFields(page: Page, data: RegistrationViewDetails): Promise<void> {
    const popup = await getNewEditionPopup(page);
    const source = {
        ...((TEST_DATA as any).newEdition || {}),
        state: data.state,
        language: data.language,
        pincode: data.pincode
    };
    const fields = flattenNewEditionData(source);

    const controls = popup.locator(ModuleSelectors.S0021);
    const count = await controls.count();
    const unresolved: string[] = [];

    for (let i = 0; i < count; i++) {
        const control = controls.nth(i);
        const type = (await control.getAttribute("type").catch(() => "") || "").toLowerCase();
        if (["hidden", "file", "checkbox", "radio", "submit", "button", "reset"].includes(type)) continue;

        const keys = (await getElementKeys(control)).map(normalizeKey);
        const matched = fields.find(field => keys.includes(normalizeKey(field.key.split(".").pop())) && valueToString(field.value).trim() !== "");
        if (!matched) continue;

        const expected = valueToString(matched.value).trim();
        if (!expected) continue;

        try {
            if (await control.evaluate((el: HTMLElement) => el.tagName.toLowerCase() === "select")) {
                const options = await control.locator(ModuleSelectors.S0025).evaluateAll(elements => elements.map(option => ({ value: (option as HTMLOptionElement).value, text: (option.textContent || "").trim() })));
                const selected = options.find(option => option.text.toLowerCase() === expected.toLowerCase() || option.value.toLowerCase() === expected.toLowerCase());
                if (!selected) {
                    unresolved.push(matched.key);
                    continue;
                }
                await control.selectOption(selected.value);
                await waitUntil(async () => (await control.inputValue().catch(() => "")).toLowerCase() === selected!.value.toLowerCase(), 3000, `${matched.key} selection verification`);
            } else {
                const current = normalize(await control.inputValue().catch(() => ""));
                if (current !== expected) {
                    await control.fill(expected, { timeout: 7000 });
                    await waitUntil(async () => normalize(await control.inputValue().catch(() => "")) === expected, 3000, `${matched.key} fill verification`);
                }
            }
            audit({ phase: "NEW-EDITION", action: matched.key, status: "PASS", url: page.url(), message: "Existing or supplied value verified." });
        } catch (error) {
            unresolved.push(`${matched.key}: ${error instanceof Error ? error.message : String(error)}`);
        }
    }

    if (unresolved.length) {
        throw new Error(`[NEW-EDITION] Data fields could not be populated or verified: ${unresolved.join(" | ")}`);
    }

    const dataKeys = fields.filter(field => valueToString(field.value).trim() !== "").map(field => normalizeKey(field.key.split(".").pop()));
    const popupKeys = new Set<string>();
    for (let i = 0; i < count; i++) {
        const control = controls.nth(i);
        for (const key of await getElementKeys(control)) popupKeys.add(normalizeKey(key));
    }

    const missingMappedData = dataKeys.filter(key => !popupKeys.has(key));
    for (const key of missingMappedData) {
        audit({ phase: "NEW-EDITION", action: `DATA_${key}`, status: "SKIP", url: page.url(), message: "Data supplied but no matching popup control was located." });
    }

    await fillNativeSelects(page, source);
    await fillNewEditionInputs(page, source);
}

export async function findAndClickButtonByText(
    page: Page,
    buttonText: string,
    timeout = 30000
): Promise<void> {

    console.log(
        `[BUTTON SCAN] Searching for: ${buttonText}`
    );

    const start = Date.now();

    while (Date.now() - start < timeout) {

        const candidates = page.locator(
            [
                "button",
                "[role='button']",
                "input[type='button']",
                "input[type='submit']",
                "span.mdc-button__label",
                "span.mat-mdc-button-persistent-ripple"
            ].join(",")
        );

        const count = await candidates.count();

        for (let i = 0; i < count; i++) {

            const candidate = candidates.nth(i);

            const visible =
                await candidate.isVisible().catch(() => false);

            if (!visible) {
                continue;
            }

            const text =
                (
                    await candidate.innerText().catch(() => "")
                ).replace(/\s+/g, " ")
                    .trim();

            if (
                text.toLowerCase() !==
                buttonText.toLowerCase()
            ) {
                continue;
            }

            console.log(
                `[BUTTON SCAN] Found ${buttonText}: ${text}`
            );

            let clickable = candidate;

            const tagName =
                await candidate.evaluate(
                    element => element.tagName.toLowerCase()
                ).catch(() => "");

            if (tagName === "span") {

                const parentButton =
                    candidate.locator(ModuleSelectors.S0008);

                if (
                    await parentButton.count() > 0 &&
                    await parentButton
                        .first()
                        .isVisible()
                        .catch(() => false)
                ) {
                    clickable =
                        parentButton.first();
                }
            }

            await clickable.scrollIntoViewIfNeeded()
                .catch(() => { });

            try {

                await clickable.click({
                    timeout: 10000,
                    force: false
                });

                console.log(
                    `[BUTTON SCAN] ${buttonText} clicked`
                );

                return;

            } catch (error) {

                console.log(
                    `[BUTTON SCAN] Normal click failed for ${buttonText}, trying force click`
                );

                try {

                    await clickable.click({
                        timeout: 10000,
                        force: true
                    });

                    console.log(
                        `[BUTTON SCAN] ${buttonText} force-clicked`
                    );

                    return;

                } catch {

                    console.log(
                        `[BUTTON SCAN] Force click failed for ${buttonText}, trying DOM click`
                    );

                    await clickable.evaluate(
                        (element: HTMLElement) => {
                            element.scrollIntoView({
                                block: "center",
                                inline: "center"
                            });

                            element.click();
                        }
                    );

                    console.log(
                        `[BUTTON SCAN] ${buttonText} DOM-clicked`
                    );

                    return;
                }
            }
        }

        await page.waitForTimeout(500);
    }

    throw new Error(
        `[BUTTON SCAN] ${buttonText} button not found/clickable. URL: ${page.url()}`
    );
}

export async function getNewEditionPopup(
    page: Page
): Promise<Locator> {

    const popup = page.locator(
        [
            ".p-dialog:visible",
            ".p-dialog-container:visible",
            '[role="dialog"]:visible',
            ".p-overlaypanel:visible"
        ].join(",")
    );

    const count = await popup.count();

    console.log(
        `[NEW EDITION] PrimeNG visible dialogs found: ${count}`
    );

    if (count === 0) {
        throw new Error(
            "[NEW EDITION] PrimeNG popup/dialog not found."
        );
    }

    return popup.last();
}

export async function clickNewEditionConfirm(
    page: Page
): Promise<Page> {

    console.log(
        "[NEW EDITION] Searching Confirm inside PrimeNG popup"
    );

    const popup = page.locator(
        ModuleSelectors.S0061
    ).last();

    await expect(popup).toBeVisible({
        timeout: 30000
    });

    const confirmButton = popup
        .locator(ModuleSelectors.S0020)
        .filter({
            hasText: /^Confirm$/i
        })
        .last();

    await expect(confirmButton).toBeVisible({
        timeout: 30000
    });

    const enabled =
        await confirmButton.isEnabled();

    console.log(
        `[NEW EDITION] Confirm enabled: ${enabled}`
    );

    if (!enabled) {

        console.log(
            "[NEW EDITION] Confirm is disabled. Popup validation is not complete."
        );

        const popupText =
            await popup.innerText()
                .catch(() => "");

        console.log(
            `[NEW EDITION] Popup content:\n${popupText}`
        );

        throw new Error(
            "[NEW EDITION] Confirm button is disabled. A mandatory PrimeNG field is probably not selected."
        );
    }

    await confirmButton.scrollIntoViewIfNeeded();

    try {

        await confirmButton.click({
            timeout: 15000
        });

        console.log(
            "[NEW EDITION] Confirm clicked normally"
        );

    } catch {

        console.log(
            "[NEW EDITION] Normal click failed. Trying force click."
        );

        await confirmButton.click({
            timeout: 10000,
            force: true
        });

        console.log(
            "[NEW EDITION] Confirm force-clicked"
        );
    }

    await page.waitForTimeout(1500);

    return page;
}

export async function clickNewEditionAcknowledge(
    page: Page
): Promise<void> {

    console.log("[NEW EDITION] Searching exact Acknowledge button");

    const acknowledgeButton = page
        .locator(ModuleSelectors.S0020)
        .filter({
            hasText: /^Acknowledge$/
        })
        .last();

    await expect(acknowledgeButton).toBeVisible({
        timeout: 30000
    });

    await acknowledgeButton.scrollIntoViewIfNeeded();

    console.log(
        `[NEW EDITION] Acknowledge visible: ${await acknowledgeButton.isVisible()}`
    );

    console.log(
        `[NEW EDITION] Acknowledge enabled: ${await acknowledgeButton.isEnabled()}`
    );

    try {

        await acknowledgeButton.click({
            timeout: 15000
        });

        console.log(
            "[NEW EDITION] Acknowledge clicked normally"
        );

    } catch {

        console.log(
            "[NEW EDITION] Normal Acknowledge click failed. Using DOM click."
        );

        await acknowledgeButton.evaluate(
            (button: HTMLElement) => {
                button.scrollIntoView({
                    block: "center",
                    inline: "center"
                });

                button.click();
            }
        );

        console.log(
            "[NEW EDITION] Acknowledge DOM-clicked"
        );
    }

    await page.waitForTimeout(1500);

    console.log(
        `[NEW EDITION] Acknowledge completed: ${page.url()}`
    );
}

export interface RegistrationViewDetails {
    state: string;
    language: string;
    pincode: string;
}

export async function clickLastTitleVerificationView(
    page: Page
): Promise<RegistrationViewDetails> {

    console.log(
        "[DASHBOARD] Searching for View icons..."
    );

    const viewIcons =
        page.locator(
            ModuleSelectors.S0063
        );

    const count =
        await viewIcons.count();

    console.log(
        `[DASHBOARD] View icons found: ${count}`
    );

    if (count === 0) {
        throw new Error(
            "No View icons found in New Registration PART-A list."
        );
    }

    const lastViewIcon =
        viewIcons.last();

    await expect(lastViewIcon)
        .toBeVisible({
            timeout: 15000
        });

    await lastViewIcon.scrollIntoViewIfNeeded();

    console.log(
        `[DASHBOARD] Clicking last View icon: ${count}`
    );

    const beforeUrl = page.url();
    await safeClickVerified(
        page,
        lastViewIcon,
        "Title Verification View",
        async () => page.url() !== beforeUrl ||
            await page.getByText(/registration details|printing press details/i).first().isVisible().catch(() => false),
        15000
    );

    await page.waitForLoadState("domcontentloaded", { timeout: 10000 }).catch(() => { });

    console.log(
        `[DASHBOARD] Last View opened: ${page.url()}`
    );

    console.log(
        "[VIEW] Scanning opened registration details..."
    );

    let state = "";
    let pincode = "";

    const pincodeLabel =
        page.getByText(/^Pincode$/i).first();

    if (await pincodeLabel.count() > 0) {

        const pincodeContainer =
            pincodeLabel.locator(ModuleSelectors.S0055);

        const pincodeInput =
            pincodeContainer.locator(ModuleSelectors.S0064).first();

        if (await pincodeInput.count() > 0) {

            pincode =
                (
                    await pincodeInput
                        .inputValue()
                        .catch(() => "")
                )
                    .trim();
        }

        if (!pincode) {

            pincode =
                (
                    await pincodeContainer
                        .innerText()
                        .catch(() => "")
                )
                    .replace(/\s+/g, " ")
                    .replace(/Pincode\s*:?\s*/i, "")
                    .trim();
        }
    }

    const stateField =
        page.locator(ModuleSelectors.S0065)
            .filter({
                hasText: /^State$/i
            })
            .first();

    if (await stateField.count() > 0) {

        const stateText =
            (
                await stateField
                    .innerText()
                    .catch(() => "")
            )
                .replace(/\s+/g, " ")
                .trim();

        console.log(
            "[VIEW] State field:",
            stateText
        );

        const stateInput =
            stateField.locator(
                ModuleSelectors.S0064
            ).first();

        if (await stateInput.count() > 0) {

            state =
                (
                    await stateInput
                        .inputValue()
                        .catch(() => "")
                )
                    .trim();
        }

        if (!state) {

            const stateValue =
                stateField.locator(
                    ".mat-select-value-text, " +
                    ".mat-mdc-select-value-text, " +
                    ".mat-mdc-select-min-line"
                ).first();

            if (await stateValue.count() > 0) {

                state =
                    (
                        await stateValue
                            .innerText()
                            .catch(() => "")
                    )
                        .replace(/\s+/g, " ")
                        .trim();
            }
        }
    }

    if (!state) {

        const stateLabels =
            page.locator(
                ModuleSelectors.S0066
            );

        const stateCount =
            await stateLabels.count();

        for (
            let i = 0;
            i < stateCount;
            i++
        ) {

            const element =
                stateLabels.nth(i);

            const text =
                (
                    await element
                        .innerText()
                        .catch(() => "")
                )
                    .replace(/\s+/g, " ")
                    .trim();

            if (
                /^State$/i.test(text) ||
                /^State\s*:/i.test(text)
            ) {

                const parentText =
                    await element
                        .locator(ModuleSelectors.S0055)
                        .innerText()
                        .catch(() => "");

                const cleaned =
                    parentText
                        .replace(/\s+/g, " ")
                        .trim();

                console.log(
                    "[VIEW] State candidate:",
                    cleaned
                );

                const match =
                    cleaned.match(
                        /State\s*:?\s*(.+)$/i
                    );

                if (match) {

                    state =
                        match[1]
                            .trim();
                }

                if (state) {
                    break;
                }
            }
        }
    }

    let language = "";

    const proposedLanguageLabel =
        page.getByText(
            /Language\s+in\s+which\s+Proposed\s+Periodical\s+is\s+to\s+be\s+printed\s+in\s+each\s+and\s+every\s+issue/i
        ).first();

    if (
        await proposedLanguageLabel.count() > 0
    ) {

        console.log(
            "[VIEW] Proposed Periodical Language field found."
        );

        console.log(
            await page.locator(ModuleSelectors.S0002).innerText()
        );

        const languageContainer =
            proposedLanguageLabel
                .locator(ModuleSelectors.S0055);

        const containerText =
            (
                await languageContainer
                    .innerText()
                    .catch(() => "")
            )
                .replace(/\s+/g, " ")
                .trim();

        console.log(
            "[VIEW] Language field:",
            containerText
        );

        const languageInput =
            languageContainer
                .locator(ModuleSelectors.S0064)
                .first();

        if (
            await languageInput.count() > 0
        ) {

            language =
                (
                    await languageInput
                        .inputValue()
                        .catch(() => "")
                )
                    .trim();
        }

        if (!language) {

            const languageValue =
                languageContainer.locator(
                    ".mat-select-value-text, " +
                    ".mat-mdc-select-value-text, " +
                    ".mat-mdc-select-min-line, " +
                    ".p-autocomplete-token, " +
                    ".p-chip, " +
                    "mat-chip"
                ).first();

            if (
                await languageValue.count() > 0
            ) {

                language =
                    (
                        await languageValue
                            .innerText()
                            .catch(() => "")
                    )
                        .replace(/\s+/g, " ")
                        .trim();
            }
        }

        if (!language) {

            const followingValue =
                proposedLanguageLabel
                    .locator(
                        ModuleSelectors.S0067
                    )
                    .first();

            if (
                await followingValue.count() > 0
            ) {

                language =
                    (
                        await followingValue
                            .innerText()
                            .catch(() => "")
                    )
                        .replace(/\s+/g, " ")
                        .trim();
            }
        }
    }

    if (!language) {

        const pageText =
            await page
                .locator(ModuleSelectors.S0002)
                .innerText();

        const lines =
            pageText
                .split(/\r?\n/)
                .map(line =>
                    line.replace(/\s+/g, " ").trim()
                )
                .filter(Boolean);

        const languageIndex =
            lines.findIndex(line =>
                /Language\s+in\s+which\s+Proposed\s+Periodical\s+is\s+to\s+be\s+printed\s+in\s+each\s+and\s+every\s+issue/i
                    .test(line)
            );

        if (
            languageIndex >= 0 &&
            lines[languageIndex + 1]
        ) {

            language =
                lines[languageIndex + 1]
                    .trim();
        }
    }

    const registrationDetails: RegistrationViewDetails = {
        state: state.trim(),
        language: language.trim(),
        pincode: pincode.trim(),
    };

    fs.mkdirSync(process.cwd(), { recursive: true });

fs.writeFileSync(
    "new-edition-details.json",
    JSON.stringify(registrationDetails, null, 2),
    "utf8"
);

    console.log(
        "============================================================"
    );

    console.log(
        "[VIEW] EXISTING REGISTRATION DETAILS"
    );

    console.log(
        "[VIEW] State:",
        registrationDetails.state || "NOT FOUND"
    );

    console.log(
        "[VIEW] Proposed Periodical Language:",
        registrationDetails.language || "NOT FOUND"
    );

    console.log(
        "============================================================"
    );

    if (!registrationDetails.state) {

        console.warn(
            "[VIEW] WARNING: State could not be detected."
        );
    }

    if (!registrationDetails.language) {

        console.warn(
            "[VIEW] WARNING: Proposed Periodical Language could not be detected."
        );
    }

    console.log(
        "[VIEW] Closing registration details..."
    );

    const closeButton =
        page.getByRole(
            "button",
            {
                name: /^Close$/i
            }
        ).last();

    await expect(closeButton)
        .toBeVisible({
            timeout: 15000
        });

    await closeButton.click();

    await page.waitForTimeout(1500);

    console.log(
        `[VIEW] Registration details closed: ${page.url()}`
    );

    return registrationDetails;
}

export async function completeNewEditionFlow(
    page: Page,
    registrationDetails: RegistrationViewDetails
): Promise<Page> {
    const newEditionPage =
        await clickNewEdition(
            page
        );

    await closeRealDialogs(
        newEditionPage
    );

    await waitForNewEditionForm(
        newEditionPage
    );

    await lockNewEditionLocation(
        newEditionPage
    );

    await fillNewEditionFields(newEditionPage, registrationDetails);

    const acknowledgePage =
        await clickNewEditionConfirm(
            newEditionPage
        );

    await closeRealDialogs(
        acknowledgePage
    );

    await clickNewEditionAcknowledge(
        acknowledgePage
    );

    return acknowledgePage;
}

export async function completeNewEditionApprovalFlow(
    page: Page
): Promise<void> {
    console.log(
        "================================================"
    );

    console.log(
        "OWNER LOGIN → TITLE VERIFICATION → NEW EDITION → PART-A"
    );

    console.log(
        "================================================"
    );

    await loginOwner(page);

    await openTitleVerificationList(
        page
    );

    const registrationDetails = await clickLastTitleVerificationView(page);

    const registrationPage = await completeNewEditionFlow(page, registrationDetails);

    console.log(
        `[NEW EDITION] Completed. Current URL: ${registrationPage.url()}`
    );

    const partAStartedAt = Date.now();

    console.log(
        `[TRACE] PART-A START | ${partAStartedAt} | ${registrationPage.url()}`
    );

    await completeRegistrationPartA(
        registrationPage
    );

    console.log(
        `[TRACE] PART-A END | duration=${Date.now() - partAStartedAt}ms | ${registrationPage.url()}`
    );

    console.log(
        "================================================"
    );

    console.log(
        "OWNER → NEW EDITION → PART-A COMPLETED"
    );

    console.log(
        "================================================"
    );
}

export async function handlePartBConfirmAndSubmit(page: Page): Promise<void> {
    const dialogSelector = [
        ".p-dialog:visible",
        ".mat-mdc-dialog-container:visible",
        ".mat-dialog-container:visible",
        '[role="dialog"]:visible'
    ].join(",");

    const getVisibleDialog = async (
        timeout: number,
        name: string
    ): Promise<Locator> => {
        const dialogs = page.locator(dialogSelector);

        await waitUntil(async () => {
            const count = await dialogs.count().catch(() => 0);

            for (let i = count - 1; i >= 0; i--) {
                if (await dialogs.nth(i).isVisible().catch(() => false)) {
                    return true;
                }
            }

            return false;
        }, timeout, name);

        const count = await dialogs.count();

        for (let i = count - 1; i >= 0; i--) {
            const candidate = dialogs.nth(i);

            if (await candidate.isVisible().catch(() => false)) {
                return candidate;
            }
        }

        throw new Error(`[PART-B] ${name} was not found.`);
    };

    const controlText = async (control: Locator): Promise<string> => {
        const text = await control.innerText().catch(() => "");
        const aria = await control.getAttribute("aria-label").catch(() => "") || "";
        const title = await control.getAttribute("title").catch(() => "") || "";
        const value = await control.getAttribute("value").catch(() => "") || "";

        return `${text} ${aria} ${title} ${value}`.replace(/\s+/g, " ").trim();
    };

    const findButton = async (
        scope: Locator,
        patterns: RegExp[],
        name: string
    ): Promise<Locator> => {
        const controls = scope.locator([
            "button",
            "[role='button']",
            "input[type='button']",
            "input[type='submit']",
            "span.mdc-button__label"
        ].join(","));

        const count = await controls.count();

        for (let i = count - 1; i >= 0; i--) {
            const candidate = controls.nth(i);

            if (!await candidate.isVisible().catch(() => false)) continue;

            const text = await controlText(candidate);

            if (!patterns.some(pattern => {
                pattern.lastIndex = 0;
                return pattern.test(text);
            })) {
                continue;
            }

            const tag = await candidate.evaluate(
                element => element.tagName.toLowerCase()
            ).catch(() => "");

            if (tag === "span") {
                const parent = candidate.locator(ModuleSelectors.S0008).first();

                if (
                    await parent.count().catch(() => 0) > 0 &&
                    await parent.isVisible().catch(() => false)
                ) {
                    return parent;
                }

                continue;
            }

            return candidate;
        }

        throw new Error(`[PART-B] ${name} control was not found.`);
    };

    console.log(`[PART-B][STAGE] 10_CONFIRMATION_POPUP | URL=${page.url()}`);

    const firstPopup = await getVisibleDialog(
        30000,
        "first confirmation popup"
    );

    console.log("[PART-B][STAGE] 11_CONFIRM_AND_SUBMIT");

    const confirmSubmit = await findButton(
        firstPopup,
        [
            /^Confirm\s*&\s*Submit$/i,
            /^Confirm\s+and\s+Submit$/i
        ],
        "Confirm & Submit"
    );

    await safeClickVerified(
        page,
        confirmSubmit,
        "Confirm & Submit",
        undefined,
        10000
    );

    audit({
        phase: "PART-B-SUBMIT",
        action: "CONFIRM_AND_SUBMIT",
        status: "PASS",
        url: page.url()
    });

    console.log("[PART-B] Both submission actions handled. E-Sign is not required.");

    audit({
        phase: "PART-B-SUBMIT",
        action: "ESIGN",
        status: "SKIP",
        url: page.url(),
        message: "E-Sign is not required for this Part-B submission flow."
    });
}

export async function completeRegistrationPartB(page: Page): Promise<void> {
    if (/\/auth\/publisher\/registration\/view-registration/i.test(page.url())) {
        throw new Error(
            `[PART-B] Refusing to fill a read-only Registration View. ` +
            `An editable registration action must open the Part-B form first. URL=${page.url()}`
        );
    }

    const normalize = (value: unknown): string => String(value ?? "").replace(/\s+/g, " ").trim();
    const isEmpty = (value: unknown): boolean => normalize(value) === "";
    const isPlaceholder = (value: string): boolean => !value || /^(select|choose|please select|please choose|none|--|select option)$/i.test(normalize(value));
    const failures: string[] = [];
    let currentPartBStage = "INITIALIZATION";
    const stage = (name: string): void => {
        currentPartBStage = name;
        console.log(`\n[PART-B][STAGE] ${name} | URL=${page.url()}`);
        audit({ phase: "PART-B-STAGE", action: name, status: "START", url: page.url() });
    };
    const stageDone = (name: string): void => {
        audit({ phase: "PART-B-STAGE", action: name, status: "PASS", url: page.url() });
        console.log(`[PART-B][STAGE-DONE] ${name}`);
    };

    const valueOf = (...values: unknown[]): string => {
        for (const value of values) {
            const normalized = normalize(value);
            if (normalized) return normalized;
        }
        return "";
    };

    const recordSkip = (field: string, reason: string): void => {
        audit({ phase: "PART-B-FIELD", action: field, status: "SKIP", url: page.url(), message: reason });
    };

    const recordFailure = (field: string, reason: string): void => {
        const message = `${field}: ${reason}`;
        failures.push(message);
        audit({ phase: "PART-B-FIELD", action: field, status: "FAIL", url: page.url(), message: reason });
    };

    const fail = (field: string, reason: string): never => {
        console.error(`[PART-B][STAGE-FAILED] ${currentPartBStage} | FIELD=${field} | ${reason} | URL=${page.url()}`);
        recordFailure(field, reason);
        throw new Error(`[PART-B][${currentPartBStage}][FIELD-FAIL] ${field}: ${reason}`);
    };

    const readInput = async (control: Locator): Promise<string> => {
        const value = await control.inputValue().catch(() => "");
        if (normalize(value)) return normalize(value);
        return normalize(await control.textContent().catch(() => ""));
    };

    const fill = async (fc: string, value: unknown, required = false): Promise<boolean> => {
        const expected = normalize(value);
        const control = page.locator(`input[formcontrolname="${fc}"], textarea[formcontrolname="${fc}"]`).first();
        const exists = await control.count().catch(() => 0) > 0;

        if (!expected) {
            if (required) fail(fc, "No test data was supplied.");
            recordSkip(fc, "No test data supplied.");
            return false;
        }

        if (!exists) {
            if (required) fail(fc, "Expected control was not found in the active Part-B form.");
            recordSkip(fc, "Control not present in the active form.");
            return false;
        }

        try {
            await control.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => undefined);
            const current = await readInput(control);
            if (current && normalize(current) === expected) {
                audit({ phase: "PART-B-FIELD", action: fc, status: "PASS", url: page.url(), message: "Existing value verified." });
                return true;
            }
            await control.fill(expected, { timeout: 7000 });
            await waitUntil(async () => (await readInput(control)) === expected, 3000, `${fc} value verification`);
            audit({ phase: "PART-B-FIELD", action: fc, status: "PASS", url: page.url(), message: "Value filled and verified." });
            return true;
        } catch (error) {
            return fail(fc, error instanceof Error ? error.message : String(error));
        }
    };

    const select = async (fc: string, value: RegExp | string | number | undefined, required = false): Promise<boolean> => {
        const control = page.locator([`mat-select[formcontrolname="${fc}"]`, `[role="combobox"][formcontrolname="${fc}"]`].join(",")).first();
        const exists = await control.count().catch(() => 0) > 0;
        const hasValue = typeof value === "number" || normalize(value) !== "";

        if (!hasValue) {
            if (required) fail(fc, "No selection data was supplied.");
            recordSkip(fc, "No selection data supplied.");
            return false;
        }

        if (!exists) {
            if (required) fail(fc, "Expected dropdown was not found in the active Part-B form.");
            recordSkip(fc, "Dropdown not present in the active form.");
            return false;
        }

        const getSelected = async (): Promise<string> => {
            const selectors = [".mat-mdc-select-value-text", ".mat-select-value-text", ".mat-mdc-select-min-line", ".mat-select-value"];
            for (const selector of selectors) {
                const item = control.locator(selector).first();
                if (await item.count().catch(() => 0) === 0) continue;
                const text = normalize(await item.innerText().catch(() => ""));
                if (text) return text;
            }
            return normalize(await control.innerText().catch(() => ""));
        };

        const matches = (actual: string): boolean => {
            if (isPlaceholder(actual)) return false;
            if (typeof value === "number") return true;
            if (value instanceof RegExp) {
                value.lastIndex = 0;
                return value.test(actual);
            }
            return actual.toLowerCase() === normalize(value).toLowerCase();
        };

        try {
            await control.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => undefined);
            const current = await getSelected();
            if (matches(current)) {
                audit({ phase: "PART-B-FIELD", action: fc, status: "PASS", url: page.url(), message: `Existing selection verified: ${current}` });
                return true;
            }

            await control.click({ timeout: 5000 }).catch(async () => {
                await control.click({ timeout: 3000, force: true });
            });

            const options = page.locator([".cdk-overlay-pane:visible mat-option", ".cdk-overlay-pane:visible .mat-mdc-option", "mat-option:visible", ".mat-mdc-option:visible", '[role="option"]:visible'].join(","));
            await waitUntil(async () => await options.count().catch(() => 0) > 0, 5000, `${fc} dropdown options`);
            const count = await options.count();
            let target: Locator | null = null;

            if (typeof value === "number") {
                if (value >= 0 && value < count) target = options.nth(value);
            } else {
                for (let i = 0; i < count; i++) {
                    const candidate = options.nth(i);
                    if (!await candidate.isVisible().catch(() => false)) continue;
                    const text = normalize(await candidate.innerText().catch(() => ""));
                    if (!text || isPlaceholder(text)) continue;
                    if (matches(text)) {
                        target = candidate;
                        break;
                    }
                }
            }

            if (!target) {
                await page.keyboard.press("Escape").catch(() => undefined);
                return fail(fc, `Required option was not found: ${String(value)}`);
            }

            const targetText = normalize(await target.innerText().catch(() => ""));
            await target.click({ timeout: 5000 }).catch(async () => await target!.click({ timeout: 3000, force: true }));
            await waitUntil(async () => matches(await getSelected()), 3000, `${fc} selection verification`);
            audit({ phase: "PART-B-FIELD", action: fc, status: "PASS", url: page.url(), message: `Selected: ${targetText}` });
            return true;
        } catch (error) {
            await page.keyboard.press("Escape").catch(() => undefined);
            return fail(fc, error instanceof Error ? error.message : String(error));
        }
    };

    const checkbox = async (fc: string, checked: boolean, required = false): Promise<boolean> => {
        const control = page.locator([`mat-checkbox[formcontrolname="${fc}"]`, `mat-radio-button[formcontrolname="${fc}"]`, `input[type="checkbox"][formcontrolname="${fc}"]`, `input[type="radio"][formcontrolname="${fc}"]`, `[role="checkbox"][formcontrolname="${fc}"]`, `[role="radio"][formcontrolname="${fc}"]`].join(",")).first();
        if (await control.count().catch(() => 0) === 0) {
            if (required) fail(fc, "Expected checkbox/radio was not found.");
            recordSkip(fc, "Checkbox/radio is not present in the active form.");
            return false;
        }

        const getChecked = async (): Promise<boolean> => await control.evaluate((el: any) => {
            if (el instanceof HTMLInputElement) return el.checked === true;
            if (el.getAttribute("aria-checked") === "true") return true;
            if (/checked|selected/.test(el.className || "")) return true;
            const parent = el.parentElement;
            return !!parent && /checked|selected/.test(parent.className || "");
        }).catch(() => false);

        try {
            const current = await getChecked();
            if (current === checked) {
                audit({ phase: "PART-B-FIELD", action: fc, status: "PASS", url: page.url(), message: `Existing state verified: ${checked}` });
                return true;
            }
            await control.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => undefined);
            await control.click({ timeout: 5000 }).catch(async () => await control.click({ timeout: 3000, force: true }));
            await waitUntil(async () => await getChecked() === checked, 3000, `${fc} state verification`);
            audit({ phase: "PART-B-FIELD", action: fc, status: "PASS", url: page.url(), message: `State set to ${checked}` });
            return true;
        } catch (error) {
            return fail(fc, error instanceof Error ? error.message : String(error));
        }
    };

    const upload = async (label: RegExp, filePath: string, required = false): Promise<boolean> => {
        const containers = page.locator(["mat-form-field", ".mat-mdc-form-field", ".form-group", ".upload-container", "[class*='upload']"].join(","));
        let fileInput: Locator | null = null;
        const containerCount = await containers.count().catch(() => 0);

        for (let i = 0; i < containerCount; i++) {
            const container = containers.nth(i);
            const text = normalize(await container.innerText().catch(() => ""));
            label.lastIndex = 0;
            if (!label.test(text)) continue;
            const candidate = container.locator(ModuleSelectors.S0068).first();
            if (await candidate.count().catch(() => 0) > 0) {
                fileInput = candidate;
                break;
            }
        }

        if (!fileInput) {
            const all = page.locator(ModuleSelectors.S0068);
            const count = await all.count().catch(() => 0);
            for (let i = 0; i < count; i++) {
                const candidate = all.nth(i);
                const text = normalize(await candidate.locator(ModuleSelectors.S0024).innerText().catch(() => ""));
                label.lastIndex = 0;
                if (label.test(text)) {
                    fileInput = candidate;
                    break;
                }
            }
        }

        if (!fileInput) {
            if (required) fail(label.source, "Upload control was not found.");
            recordSkip(label.source, "Upload control is not present in the active form.");
            return false;
        }

        const existing = await fileInput.evaluate((el: HTMLInputElement) => !!el.files?.length).catch(() => false);
        if (existing) {
            audit({ phase: "PART-B-FIELD", action: label.source, status: "PASS", url: page.url(), message: "Existing file attachment verified." });
            return true;
        }

        if (!fs.existsSync(filePath)) {
            if (required) fail(label.source, `Required file was not found: ${filePath}`);
            recordSkip(label.source, `File not found: ${filePath}`);
            return false;
        }

        try {
            await fileInput.setInputFiles(filePath, { timeout: 7000 });
            await waitUntil(async () => await fileInput!.evaluate((el: HTMLInputElement) => !!el.files?.length).catch(() => false), 3000, `${label.source} upload verification`);
            audit({ phase: "PART-B-FIELD", action: label.source, status: "PASS", url: page.url(), message: "File uploaded and verified." });
            return true;
        } catch (error) {
            return fail(label.source, error instanceof Error ? error.message : String(error));
        }
    };

    const waitForPartBPrintingControls = async (): Promise<void> => {
        const deadline = Date.now() + 20000;
        let lastState = "";

        while (Date.now() < deadline) {
            const url = page.url();
            const body = normalize(await page.locator(ModuleSelectors.S0002).innerText().catch(() => ""));
            const stateControls = page.locator([
                'mat-select[formcontrolname="printingPressState"]',
                '[role="combobox"][formcontrolname="printingPressState"]'
            ].join(","));
            const districtControls = page.locator([
                'mat-select[formcontrolname="printingPressDistrict"]',
                '[role="combobox"][formcontrolname="printingPressDistrict"]'
            ].join(","));
            const visibleSelects = page.locator(ModuleSelectors.S0062);
            const visibleCount = await visibleSelects.count().catch(() => 0);

            lastState = `url=${url} state=${await stateControls.count().catch(() => 0)} district=${await districtControls.count().catch(() => 0)} visibleSelects=${visibleCount}`;

            if (/\/auth\/publisher\/registration\/view-registration/i.test(url)) {
                throw new Error(
                    `[PART-B] Read-only Registration View detected while waiting for printing controls. ` +
                    `Select an editable registration action first. URL=${url}`
                );
            }

            if (
                /\/auth\/publisher\/registration\/new-registration/i.test(url) &&
                (
                    await stateControls.count().catch(() => 0) > 0 ||
                    await districtControls.count().catch(() => 0) > 0 ||
                    visibleCount > 0
                )
            ) {
                console.log(`[PART-B] Printing controls ready -> ${lastState}`);
                return;
            }

            await page.waitForTimeout(250);
        }

        throw new Error(`[PART-B] Editable printing controls did not become ready. ${lastState}`);
    };

const selectPrintingDependency = async (
    fc: string,
    expected: RegExp
): Promise<void> => {
    const aliases: Record<string, string[]> = {
        printingPressState: [
            'mat-select[formcontrolname="printingPressState"]',
            '[role="combobox"][formcontrolname="printingPressState"]',
            'mat-select[formcontrolname="printingState"]',
            '[role="combobox"][formcontrolname="printingState"]',
            'mat-select[formcontrolname="pressState"]',
            '[role="combobox"][formcontrolname="pressState"]'
        ],
        printingPressDistrict: [
            'mat-select[formcontrolname="printingPressDistrict"]',
            '[role="combobox"][formcontrolname="printingPressDistrict"]',
            'mat-select[formcontrolname="printingDistrict"]',
            '[role="combobox"][formcontrolname="printingDistrict"]',
            'mat-select[formcontrolname="pressDistrict"]',
            '[role="combobox"][formcontrolname="pressDistrict"]'
        ]
    };

    const deadline = Date.now() + 15000;
    let lastCount = 0;

    while (Date.now() < deadline) {
        let control: Locator | null = null;

        for (const selector of aliases[fc] ?? [
            `mat-select[formcontrolname="${fc}"]`,
            `[role="combobox"][formcontrolname="${fc}"]`
        ]) {
            const candidates = page.locator(selector);
            const candidateCount = await candidates.count().catch(() => 0);
            for (let candidateIndex = 0; candidateIndex < candidateCount; candidateIndex++) {
                const candidate = candidates.nth(candidateIndex);
                if (
                    await candidate.isVisible().catch(() => false) &&
                    await candidate.isEnabled().catch(() => false)
                ) {
                    control = candidate;
                    break;
                }
            }
            if (control) break;
        }

        lastCount = await page.locator(
            (aliases[fc] ?? []).join(",") ||
            `mat-select[formcontrolname="${fc}"]`
        ).count().catch(() => 0);

        if (control) {
            console.log(`[PART-B] Resolving ${fc} -> ${expected}`);
            await select(
                await control.getAttribute("formcontrolname") || fc,
                expected,
                true
            );
            return;
        }

        await page.waitForTimeout(250);
    }

    const body = normalize(
        await page.locator(ModuleSelectors.S0002).innerText().catch(() => "")
    );

    const diagnostics = {
        field: fc,
        url: page.url(),
        matchingControls: lastCount,
        printingPressVisible: /printing press/i.test(body),
        pageText: body.slice(0, 1200)
    };

    audit({
        phase: "PART-B-FIELD",
        action: `${fc}_NOT_FOUND`,
        status: "FAIL",
        url: page.url(),
        message: JSON.stringify(diagnostics)
    });

    throw new Error(
        `[PART-B] ${fc} was not found after checking supported selectors. ` +
        `URL=${page.url()} | Page=${body.slice(0, 500)}`
    );
};

    const printingPress = async (): Promise<void> => {
        const configuredName = valueOf(

            "Print pedia"
        );

        const expectedPattern = new RegExp(
            `^${configuredName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`,
            "i"
        );

        const deadline = Date.now() + 20000;
        let target: Locator | null = null;

        while (Date.now() < deadline && !target) {
            const selects = page.locator(ModuleSelectors.S0062);
            const count = await selects.count().catch(() => 0);

            console.log(`[PART-B] Visible Material selects: ${count}`);

            for (let i = 0; i < count; i++) {
                const candidate = selects.nth(i);
                const fieldText = normalize(
                    await candidate
                        .locator(ModuleSelectors.S0069)
                        .first()
                        .innerText()
                        .catch(() => "")
                );

                const aria = normalize(
                    await candidate.getAttribute("aria-label").catch(() => "")
                );

                const placeholder = normalize(
                    await candidate.getAttribute("placeholder").catch(() => "")
                );

                const combined = `${fieldText} ${aria} ${placeholder}`;

                if (
                    /name of the printing press|printing press|press name/i.test(combined)
                ) {
                    target = candidate;
                    break;
                }
            }

            if (!target && count > 0) {
                const candidates = selects;
                for (let i = count - 1; i >= 0; i--) {
                    const candidate = candidates.nth(i);
                    const text = normalize(await candidate.innerText().catch(() => ""));
                    if (!/state|district|nationality|periodicity/i.test(text)) {
                        target = candidate;
                        break;
                    }
                }
            }

            if (!target) {
                const directCandidates = page.locator([
                    'mat-select[formcontrolname="printingPress"]',
                    '[role="combobox"][formcontrolname="printingPress"]',
                    'mat-select[aria-label*="Printing Press" i]',
                    '[role="combobox"][aria-label*="Printing Press" i]'
                ].join(","));
                const directCount = await directCandidates.count().catch(() => 0);
                for (let directIndex = 0; directIndex < directCount; directIndex++) {
                    const direct = directCandidates.nth(directIndex);
                    if (
                        await direct.isVisible().catch(() => false) &&
                        await direct.isEnabled().catch(() => false)
                    ) {
                        target = direct;
                        break;
                    }
                }
            }

            if (!target) {
                await page.waitForTimeout(250);
            }
        }

        if (!target) {
            throw new Error(
                `[PART-B] Printing Press dropdown was not found after Delhi → New Delhi dependency resolution. URL=${page.url()}`
            );
        }

        const getSelected = async (): Promise<string> => {
            for (const selector of [
                ".mat-mdc-select-value-text",
                ".mat-select-value-text",
                ".mat-mdc-select-min-line",
                ".mat-select-value"
            ]) {
                const item = target!.locator(selector).first();
                if (await item.count().catch(() => 0) === 0) continue;
                const text = normalize(await item.innerText().catch(() => ""));
                if (text) return text;
            }
            return normalize(await target!.innerText().catch(() => ""));
        };

        const current = await getSelected();

        if (expectedPattern.test(current)) {
            audit({
                phase: "PART-B-FIELD",
                action: "printingPress",
                status: "PASS",
                url: page.url(),
                message: `Existing selection verified: ${configuredName}`
            });
            return;
        }

        await target.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => undefined);
        await target.click({ timeout: 5000 }).catch(async () => {
            await target!.click({ timeout: 3000, force: true });
        });

        const options = page.locator([
            ".cdk-overlay-pane:visible mat-option",
            ".cdk-overlay-pane:visible .mat-mdc-option",
            "mat-option:visible",
            ".mat-mdc-option:visible",
            '[role="option"]:visible'
        ].join(","));

        await waitUntil(
            async () => await options.count().catch(() => 0) > 0,
            7000,
            "Printing Press options"
        );

        const optionCount = await options.count();
        console.log(`[PART-B] Printing Press options found: ${optionCount}`);

        let selected: Locator | null = null;

        for (let i = 0; i < optionCount; i++) {
            const option = options.nth(i);
            if (!await option.isVisible().catch(() => false)) continue;
            const text = normalize(await option.innerText().catch(() => ""));
            if (!text || isPlaceholder(text)) continue;
            console.log(`[PART-B] Printing Press option ${i + 1}: ${text}`);
            if (expectedPattern.test(text)) {
                selected = option;
                break;
            }
        }

        if (!selected) {
            await page.keyboard.press("Escape").catch(() => undefined);
            throw new Error(
                `[PART-B] Configured Printing Press was not available: ${configuredName}`
            );
        }

        await selected.click({ timeout: 5000 }).catch(async () => {
            await selected!.click({ timeout: 3000, force: true });
        });

        await waitUntil(
            async () => expectedPattern.test(await getSelected()),
            5000,
            "Printing Press selection verification"
        );

        console.log(`[PART-B] Printing Press selected successfully: ${configuredName}`);

        audit({
            phase: "PART-B-FIELD",
            action: "printingPress",
            status: "PASS",
            url: page.url(),
            message: `Selected: ${configuredName}`
        });
    };

    const requiredValue = (label: string, ...values: unknown[]): string => {
        const value = valueOf(...values);
        if (!value) fail(label, "Required test data is null, undefined, or empty.");
        return value;
    };

    const title = requiredValue("titleOfTheNewspaper", TEST_DATA.title?.nameInEnglish);
    const periodicity = requiredValue("periodicity", TEST_DATA.proposedPublication?.periodicity);
    const publisherName = requiredValue("publisherNameInEnglish", TEST_DATA.publisher?.nameInEnglish, TEST_DATA.publisherProfile?.userName);
    const publisherDob = requiredValue("publisherDOB", TEST_DATA.publisherProfile?.dob);
    const nationality = requiredValue("publisherNationality", TEST_DATA.owner?.nationality);
    const pan = requiredValue("publisherPanNo", TEST_DATA.publisherProfile?.panNo);
    const publisherAddress = requiredValue("publisherAddress", TEST_DATA.publisher?.address, TEST_DATA.publisherProfile?.address);
    const publisherState = requiredValue("publisherState", TEST_DATA.publisher?.state);
    const publisherDistrict = requiredValue("publisherDistrict", TEST_DATA.publisher?.district);
    const publisherPincode = requiredValue("publisherPincode", TEST_DATA.publisher?.pincode, TEST_DATA.publisherProfile?.pincode);
    const publisherMobile = requiredValue("publisherMobileNo", TEST_DATA.publisher?.mobile, TEST_DATA.publisherProfile?.mobileNo);
    const editorName = requiredValue("editorName", TEST_DATA.editor?.name);
    const editorDob = requiredValue("editorDob", TEST_DATA.editor?.dob);
    const editorAddress = requiredValue("editorAddress", TEST_DATA.editor?.address);
    const editorState = requiredValue("editorState", TEST_DATA.editor?.state);
    const editorDistrict = requiredValue("editorDistrict", TEST_DATA.editor?.district);
    const editorPincode = requiredValue("editotPincode", TEST_DATA.editor?.pincode);
    const editorEmail = requiredValue("editorEmail", TEST_DATA.editor?.email);
    const editorMobile = requiredValue("editorMobile", TEST_DATA.editor?.mobile);
    const publicationAddress = requiredValue("publicationAddress", TEST_DATA.proposedPublication?.address);
    const publicationPincode = requiredValue("publicationPincode", TEST_DATA.proposedPublication?.pincode);
    const publicationState = requiredValue("publicationState", TEST_DATA.proposedPublication?.state);

    await selectPrintingDependency(
        "printingPressState",
        /Delhi/i
    );

    await selectPrintingDependency(
        "printingPressDistrict",
        /New Delhi/i
    );

    await printingPress();
    const retailPrice = valueOf(TEST_DATA.pricing?.retailPrice);
    const annualSubscription = valueOf(TEST_DATA.pricing?.annualSubscription);
    const freeDistribution = valueOf(TEST_DATA.pricing?.freeDistribution);
    const monthlySubscription = valueOf(TEST_DATA.pricing?.monthlySubscription);
    const otherPrice = valueOf(TEST_DATA.pricing?.otherPrice);

    stage("01_FORM_READY");
    await page.waitForSelector("form, mat-card, .container", { state: "visible", timeout: 15000 });
    console.log(`[PART-B][DATA] periodicity=${periodicity || "<EMPTY>"}`);
    stage("02_PERIODICITY");
    await select("periodicity", new RegExp(String((TEST_DATA as any).proposedPublication?.periodicity ?? "Daily|Weekly|Monthly").replace(/^\/(.*)\/[a-z]*$/i, "$1"), "i"), true);
    stageDone("02_PERIODICITY");

    stage("03_PRICING_AND_PUBLICATION_DATE");
    if (retailPrice) await checkbox("checkboxretailPrice", true, false);
    if (annualSubscription) await checkbox("checkboxannualSubscription", true, false);
    if (freeDistribution) await checkbox("checkboxfreeDistribution", true, false);
    if (monthlySubscription) await checkbox("checkboxmonthlySubscription", true, false);
    if (otherPrice) await checkbox("checkboxotherPrice", true, false);

    const publicationDate = valueOf((TEST_DATA as any).proposedPublication?.date, (TEST_DATA as any).proposedPublication?.publicationDate, (TEST_DATA as any).publicationDate);
    if (publicationDate) {
        const dateInputs = page.locator(ModuleSelectors.S0070).locator(ModuleSelectors.S0069).locator(ModuleSelectors.S0064).first();
        if (await dateInputs.count().catch(() => 0) > 0) {
            await fill(await dateInputs.getAttribute("formcontrolname").catch(() => "") || "publicationDate", publicationDate, false);
        } else {
            recordSkip("publicationDate", "Date value was supplied but no date input was located.");
        }
    } else {
        recordSkip("publicationDate", "No publication date value was supplied; no arbitrary date was selected.");
    }

    await fill("retailPrice", retailPrice, false);
    await fill("annualSubscription", annualSubscription, false);
    await fill("freeDistribution", freeDistribution, false);
    await fill("monthlySubscription", monthlySubscription, false);
    await fill("otherPrice", otherPrice, false);
    await fill("other", otherPrice, false);

const otherSpecifierValue = valueOf(
    (TEST_DATA as any).pricing?.otherSpecifier,
    (TEST_DATA as any).pricing?.other
);

const otherSpecifierInput = page
    .locator(ModuleSelectors.S0065)
    .filter({ hasText: /other\s*specifier/i })
    .locator(ModuleSelectors.S0071)
    .first();

const fallbackOtherSpecifierInput = page.locator([
    'input[formcontrolname*="other" i]',
    'textarea[formcontrolname*="other" i]',
    'input[placeholder*="specifier" i]',
    'textarea[placeholder*="specifier" i]',
    'input[aria-label*="specifier" i]',
    'textarea[aria-label*="specifier" i]'
].join(",")).first();

const target = await otherSpecifierInput.count() > 0
    && await otherSpecifierInput.isVisible().catch(() => false)
    ? otherSpecifierInput
    : fallbackOtherSpecifierInput;

if (otherSpecifierValue) {
    if (
        await target.count() === 0 ||
        !await target.isVisible().catch(() => false)
    ) {
        fail(
            "otherSpecifier",
            "Other Specifier input not found. Inspect its actual HTML selector."
        );
    }

    await target.fill(otherSpecifierValue, { timeout: 7000 });

    await expect(target).toHaveValue(otherSpecifierValue, {
        timeout: 3000
    });

    audit({
        phase: "PART-B-FIELD",
        action: "otherSpecifier",
        status: "PASS",
        url: page.url(),
        message: "Other Specifier filled and verified."
    });
}

    stageDone("03_PRICING_AND_PUBLICATION_DATE");

    stage("04_PUBLISHER_DETAILS");
    await fill("publisherNameInEnglish", publisherName, true);
    const publisherDobControl = page.locator(ModuleSelectors.S0072).first();
    const publisherDobExists = await publisherDobControl.count().catch(() => 0) > 0;
    const publisherDobEnabled = publisherDobExists && await publisherDobControl.isEnabled().catch(() => false);
    const existingPublisherDob = publisherDobExists
        ? normalize(await publisherDobControl.inputValue().catch(() => ""))
        : "";

    if (publisherDobExists && !publisherDobEnabled) {
        if (!existingPublisherDob) {
            fail("publisherDOB", "The DOB control is disabled and has no existing value; cannot safely populate this required field.");
        }
        audit({
            phase: "PART-B-FIELD",
            action: "publisherDOB",
            status: "SKIP",
            url: page.url(),
            message: `DOB control is disabled and application-managed; preserved existing value: ${existingPublisherDob}. Test-data value was not forced into the disabled field.`
        });
        console.log(`[PART-B][FIELD-SKIP] publisherDOB is disabled; preserved application value "${existingPublisherDob}".`);
    } else {
        await fill("publisherDOB", publisherDob, true);
    }
    await upload(/Document in Support of DOB|DOB Proof|Date of Birth/i, path.join(process.cwd() + "/test", "sample-doc.png"), true);
    stageDone("04_PUBLISHER_DETAILS");

    stage("05_EDITOR_DETAILS");
    await checkbox("sameAsOwnerDetailForEditor", true, false);
    stageDone("05_EDITOR_DETAILS");
    stage("06_PUBLICATION_AND_PRINTING_DETAILS");
    await fill("publicationAddress", publicationAddress, true);
    await selectPrintingDependency("printingPressState", /Delhi/i);
    await selectPrintingDependency("printingPressDistrict", /New Delhi/i);
    await printingPress();
    stageDone("06_PUBLICATION_AND_PRINTING_DETAILS");

    stage("07_AFFIDAVIT_UPLOAD");
    await upload(/Eligibility and Content Affidavit Document/i, path.join(process.cwd() + "/test-data", "sample-affidavit.pdf"), true);
    stageDone("07_AFFIDAVIT_UPLOAD");

    stage("08_FINAL_FORM_VALIDATION");
    const invalidControls = await page.locator(ModuleSelectors.S0021).evaluateAll(elements => elements.filter((element: any) => element.validity && !element.validity.valid).map((element: any) => ({ name: element.getAttribute("formcontrolname") || element.getAttribute("name") || element.id || element.getAttribute("placeholder") || "unnamed", validationMessage: element.validationMessage || "invalid" }))).catch(() => [] as Array<{ name: string; validationMessage: string }>);
    const ariaInvalid = await page.locator(ModuleSelectors.S0073).evaluateAll(elements => elements.slice(0, 30).map((element: any) => element.getAttribute("formcontrolname") || element.getAttribute("name") || element.id || element.getAttribute("aria-label") || "unnamed")).catch(() => [] as string[]);

    if (invalidControls.length || ariaInvalid.length || failures.length) {
        const details = [
            ...invalidControls.map(item => `${item.name}: ${item.validationMessage}`),
            ...ariaInvalid.map(name => `${name}: aria-invalid=true`),
            ...failures
        ];
        throw new Error(`[PART-B] Form validation failed before submit. ${details.join(" | ")}`);
    }

    stageDone("08_FINAL_FORM_VALIDATION");
    stage("09_SUBMIT_AND_CONFIRMATION");
    const submitCandidates = page.locator(['button:has-text("Save & Next")', 'button:has-text("Submit")', 'button[type="submit"]'].join(","));
    let submit: Locator | null = null;
    const submitCount = await submitCandidates.count();
    for (let i = submitCount - 1; i >= 0; i--) {
        const candidate = submitCandidates.nth(i);
        if (!await candidate.isVisible().catch(() => false)) continue;
        const text = normalize(await candidate.innerText().catch(() => ""));
        if (/save\s*&\s*next|^submit$/i.test(text)) {
            submit = candidate;
            break;
        }
    }

    if (!submit) throw new Error("[PART-B] Submit / Save & Next control was not found.");
    if (!await submit.isEnabled().catch(() => false)) throw new Error("[PART-B] Submit / Save & Next control is disabled after validation.");

    const beforeSubmitUrl = page.url();
    await safeClickVerified(page, submit, "Part-B Submit / Save & Next", async () => {
        const dialog = page.locator(ModuleSelectors.S0074).last();
        return await dialog.count().catch(() => 0) > 0 || page.url() !== beforeSubmitUrl || /confirm\s*(and|&)\s*submit|submit/i.test(normalize(await page.locator(ModuleSelectors.S0002).innerText().catch(() => "")));
    }, 10000);

    stageDone("09_SUBMIT_AND_CONFIRMATION");
    await handlePartBConfirmAndSubmit(page);
}

export async function waitForStablePage(
    page: Page
): Promise<void> {

    await page
        .waitForLoadState("domcontentloaded")
        .catch(() => { });
    await waitForUiSettled(page, RELIABILITY.uiSettleMs);
}

export async function waitForPartBMenuAfterPartA(
    page: Page,
    timeout = 30000
): Promise<void> {

    const menu = page
        .getByText(
            ModuleSelectors.S0075,
            { exact: true }
        )
        .first();

    const deadline = Date.now() + timeout;

    while (Date.now() < deadline) {
        if (await menu.isVisible().catch(() => false)) {
            console.log("[FLOW] Part-B menu is visible after Part-A completion.");
            return;
        }

        await page.waitForTimeout(500);
    }

    console.log(
        `[FLOW] Part-B menu not visible yet. Returning to application root: ${BASE_URL}`
    );

    await page.goto(BASE_URL, {
        waitUntil: "domcontentloaded",
        timeout: 60000
    });

    await waitForStablePage(page);

    await expect(menu).toBeVisible({
        timeout: 30000
    });

    console.log("[FLOW] Dashboard restored and Part-B menu is visible.");
}

export async function openPartBFromDashboard(
    page: Page
): Promise<void> {

    console.log(
        "============================================================"
    );
    console.log(
        "[PART-B] Opening New Registration PART-B from Dashboard..."
    );
    console.log(
        "============================================================"
    );

    await waitForStablePage(page);

    const menu = page
        .getByText(
            ModuleSelectors.S0075,
            {
                exact: true
            }
        )
        .first();

    await menu.waitFor({
        state: "visible",
        timeout: 15000
    });

    console.log(
        "[PART-B] New Registration PART-B menu found."
    );

    await menu.scrollIntoViewIfNeeded();

    const beforeUrl = page.url();

    try {

        await menu.click({
            force: true,
            timeout: 10000
        });

    } catch {

        console.log(
            "[PART-B] Direct menu click failed. Trying clickable parent..."
        );

        const clickableParent = menu.locator(
            "xpath=ancestor::*[" +
            "self::a or " +
            "self::button or " +
            "@role='button' or " +
            "contains(@class,'menu') or " +
            "contains(@class,'nav') or " +
            "contains(@class,'item')" +
            "][1]"
        ).first();

        if (
            await clickableParent.count() > 0 &&
            await clickableParent.isVisible().catch(() => false)
        ) {

            await clickableParent.click({
                force: true,
                timeout: 10000
            });

        } else {

            console.log(
                "[PART-B] No clickable parent found. Using DOM click..."
            );

            await menu.evaluate(
                (el: HTMLElement) => el.click()
            );
        }
    }

    await page.waitForFunction(
        ({ before }) => {
            const url = location.href;
            const text = document.body?.innerText || "";

            return (
                url !== before ||
                /Registration List Page/i.test(text) ||
                /Registration List/i.test(text)
            );
        },
        {
            before: beforeUrl
        },
        {
            timeout: 15000
        }
    ).catch(() => { });

    await waitForStablePage(page);

    await page.waitForTimeout(300);

    const currentUrl = page.url();

    console.log(
        `[PART-B] PART-B menu clicked -> ${currentUrl}`
    );

    if (
        !/registration\/registration-list/i.test(currentUrl)
    ) {

        const registrationList = page
            .getByText(
                ModuleSelectors.S0076,
                {
                    exact: true
                }
            )
            .first();

        if (
            await registrationList.count() > 0 &&
            await registrationList.isVisible().catch(() => false)
        ) {

            console.log(
                "[PART-B] Registration List page detected."
            );

            return;
        }

        throw new Error(
            [
                "[PART-B] PART-B menu did not open Registration List.",
                `Expected URL: ${BASE_URL}/#/auth/publisher/registration/registration-list`,
                `Current URL: ${currentUrl}`
            ].join("\n")
        );
    }

    console.log(
        "[PART-B] Registration List opened successfully."
    );
}

export async function clickPartBProceed(page: Page): Promise<void> {
    console.log("[PART-B] Checking Part-B entry flow...");

    const getPageText = async (): Promise<string> => {
        return await page.locator(ModuleSelectors.S0002).innerText().catch(() => "");
    };

    const isDirectPartBForm = async (): Promise<boolean> => {
        const url = page.url().toLowerCase();
        const text = (await getPageText()).toLowerCase();

        if (url.includes("/publisher/registration/view-registration")) {
            console.log("[PART-B] Read-only Registration View rejected; editable Part-B form is not ready.");
            return false;
        }

        const isRegistrationFormUrl =
            url.includes("/publisher/registration/new-registration");
        const indicators = [
            "title details",
            "price details",
            "proposed language(s)",
            "publisher details",
            "editor details",
            "printing press details",
            "owner details",
            "address proof details",
            "address proof document",
        ];

        const matched = indicators.filter((indicator) =>
            text.includes(indicator.toLowerCase())
        );

        const controls = page.locator([
            'input:not([type="hidden"]):visible',
            'textarea:visible',
            'select:visible',
            'mat-select:visible',
            '[role="combobox"]:visible'
        ].join(","));

        const controlCount = await controls.count().catch(() => 0);
        let enabledControlCount = 0;
        for (let i = 0; i < controlCount; i++) {
            const control = controls.nth(i);
            if (
                await control.isVisible().catch(() => false) &&
                await control.isEnabled().catch(() => false)
            ) {
                enabledControlCount++;
            }
        }

        console.log(
            `[PART-B] Form detection: URL=${isRegistrationFormUrl}, ` +
            `matched=${matched.length}/${indicators.length}, ` +
            `editableControls=${enabledControlCount}`
        );

        const validForm =
            isRegistrationFormUrl &&
            matched.length >= 5 &&
            enabledControlCount >= 5;

        if (validForm) {
            console.log(
                `[PART-B] Editable Part-B form verified: ${matched.join(", ")}`
            );
            return true;
        }

        return false;
    };

    const getProceedButton = async (): Promise<Locator | null> => {
        const selectors = [
            "button:has-text('Proceed')",
            "[role='button']:has-text('Proceed')",
            "a:has-text('Proceed')",
            "button:has-text('Edit')",
            "[role='button']:has-text('Edit')",
            "a:has-text('Edit')",
            "button[title*='Edit' i]",
            "[aria-label*='Edit' i]",
            "[mattooltip*='Edit' i]",
            "[ptooltip*='Edit' i]",
            "button:has-text('Continue')",
            "[role='button']:has-text('Continue')",
            "a:has-text('Continue')",
            "button:has-text('Resume')",
            "[role='button']:has-text('Resume')",
            "a:has-text('Resume')",
            "input[value*='Proceed' i]",
            "button[title*='Proceed' i]",
            "button[aria-label*='Proceed' i]",
            "[mattooltip*='Proceed' i]",
            "[ptooltip*='Proceed' i]",
            ".mat-button:has-text('Proceed')",
            ".mat-raised-button:has-text('Proceed')",
            ".p-button:has-text('Proceed')",
        ];

        for (const selector of selectors) {
            const locator = page.locator(selector);

            const count = await locator.count().catch(() => 0);

            if (!count) {
                continue;
            }

            for (let i = 0; i < count; i++) {
                const candidate = locator.nth(i);

                if (
                    await candidate.isVisible().catch(() => false) &&
                    await candidate.isEnabled().catch(() => false)
                ) {
                    return candidate;
                }
            }
        }

        return null;
    };

    const clickProceedButton = async (
        proceed: Locator
    ): Promise<boolean> => {
        console.log("[PART-B] Proceed button found.");

        try {
            await proceed.scrollIntoViewIfNeeded().catch(() => { });
            await proceed.click({ timeout: 5000 });

            console.log("[PART-B] Proceed clicked normally.");

            return true;
        } catch (normalError) {
            console.log(
                `[PART-B] Normal Proceed click failed: ${normalError instanceof Error
                    ? normalError.message
                    : String(normalError)
                }`
            );
        }

        try {
            await proceed.click({
                timeout: 5000,
                force: true,
            });

            console.log("[PART-B] Proceed clicked using force.");

            return true;
        } catch (forceError) {
            console.log(
                `[PART-B] Force Proceed click failed: ${forceError instanceof Error
                    ? forceError.message
                    : String(forceError)
                }`
            );
        }

        try {
            await proceed.evaluate((element: HTMLElement) => {
                element.click();
            });

            console.log("[PART-B] Proceed clicked using DOM click.");

            return true;
        } catch (domError) {
            console.log(
                `[PART-B] DOM Proceed click failed: ${domError instanceof Error
                    ? domError.message
                    : String(domError)
                }`
            );
        }

        return false;
    };

    try {
        console.log(`[PART-B] Current URL: ${page.url()}`);

        if (await isDirectPartBForm()) {
            console.log(
                "[PART-B] Direct Part-B flow detected. No Proceed required."
            );

            await page.waitForLoadState("domcontentloaded", {
                timeout: 5000,
            }).catch(() => { });

            await page.waitForTimeout(500);

            console.log(
                `[PART-B] Part-B form ready: ${page.url()}`
            );

            return;
        }

        console.log("[PART-B] Direct Part-B form not detected.");
        console.log("[PART-B] Checking for Proceed...");

        let proceed = await getProceedButton();

        if (!proceed) {
            console.log(
                "[PART-B] Proceed not immediately visible. Waiting for page stabilization..."
            );

            await page.waitForLoadState("domcontentloaded", {
                timeout: 5000,
            }).catch(() => { });

            await page.waitForTimeout(1000);
            if (await isDirectPartBForm()) {
                console.log(
                    "[PART-B] Part-B form detected after stabilization. No Proceed required."
                );

                return;
            }

            proceed = await getProceedButton();
        }

        if (!proceed) {

            await page.waitForTimeout(1000);

            if (await isDirectPartBForm()) {
                console.log(
                    "[PART-B] Direct Part-B form confirmed on final check."
                );

                return;
            }

            const currentUrl = page.url();
            const pageText = await getPageText();

            throw new Error(
                [
                    "[PART-B] Unable to determine Part-B entry flow.",
                    "",
                    "Expected one of:",
                    "1. Direct Part-B form after Edit",
                    "2. Proceed button before Part-B form",
                    "",
                    `Current URL: ${currentUrl}`,
                    "",
                    `Page text: ${pageText.substring(0, 4000)}`,
                ].join("\n")
            );
        }

        const clicked = await clickProceedButton(proceed);

        if (!clicked) {
            throw new Error(
                "[PART-B] Proceed button was found but could not be clicked."
            );
        }

        console.log("[PART-B] Waiting for Part-B form after Proceed...");

        const startTime = Date.now();
        const timeout = 15000;

        while (Date.now() - startTime < timeout) {
            if (await isDirectPartBForm()) {
                console.log(
                    "[PART-B] Part-B form detected successfully after Proceed."
                );

                console.log(
                    `[PART-B] Final URL: ${page.url()}`
                );

                return;
            }
            await page.waitForTimeout(500);
        }

        if (await isDirectPartBForm()) {
            console.log(
                "[PART-B] Part-B form confirmed during final verification."
            );

            return;
        }

        throw new Error(
            [
                "[PART-B] Proceed was clicked, but Part-B form was not detected.",
                "",
                `Current URL: ${page.url()}`,
                "",
                `Page text: ${(await getPageText()).substring(0, 4000)}`,
            ].join("\n")
        );
    } catch (error) {
        console.error(
            `[PART-B] Entry flow failed: ${error instanceof Error ? error.message : String(error)
            }`
        );

        throw error;
    }
}

export async function openPartBRegistration(page: Page): Promise<void> {

    console.log("[PART-B] Registration List detected");

    const listUrl = page.url();

    if (!/registration\/registration-list/i.test(listUrl)) {
        throw new Error(
            `[PART-B] Expected Registration List but found: ${listUrl}`
        );
    }

    const MAX_PAGES = RELIABILITY.paginationMaxPages;

    const rowsSelector = [
        "table tbody tr",
        "mat-row",
        "[role='row']",
        ".p-datatable-tbody > tr",
        ".p-datatable-tbody tr",
        ".mat-mdc-row",
        ".mat-row"
    ].join(",");

    const getRows = (): Locator => {
        return page.locator(rowsSelector);
    };

    const paginatorSelector = [
        ".p-paginator",
        "mat-paginator",
        ".mat-mdc-paginator",
        "[class*='paginator']",
        "[class*='pagination']",
        "nav[aria-label*='pagination' i]",
        "nav[aria-label*='pager' i]"
    ].join(",");

    const getPaginator = (): Locator => {
        return page.locator(paginatorSelector).first();
    };

    const getNextButton = (): Locator => {

        return page.locator(
            [
                ".p-paginator-next",
                ".p-paginator-next-page",
                "button[aria-label='Next Page']",
                "button[aria-label='Next']",
                "button[aria-label*='next page' i]",
                "button[aria-label*='next' i]",
                "button[title='Next Page']",
                "button[title='Next']",
                "button[title*='next' i]",
                "button:has(.pi-angle-right)",
                "button:has(.pi-chevron-right)",
                "button:has(mat-icon:text-is('chevron_right'))",
                "button:has(mat-icon:text-is('arrow_forward'))",
                "button:has(mat-icon:text-is('navigate_next'))",
                "a[aria-label='Next Page']",
                "a[aria-label='Next']",
                "a[aria-label*='next page' i]",
                "a[aria-label*='next' i]",
                "[role='button'][aria-label*='next' i]",
                "[role='button'][title*='next' i]"
            ].join(",")
        ).last();
    };

    const getPaginatorButtons = (): Locator => {
        return page.locator(
            [
                ".p-paginator button",
                ".p-paginator a",
                "mat-paginator button",
                ".mat-mdc-paginator button",
                "[class*='paginator'] button",
                "[class*='pagination'] button",
                "[class*='pagination'] a"
            ].join(",")
        );
    };

    const getPageSignature = async (): Promise<string> => {

        const rows = getRows();

        const count = await rows.count().catch(() => 0);

        if (count === 0) {

            const bodyText = (
                await page.locator(ModuleSelectors.S0002)
                    .innerText()
                    .catch(() => "")
            )
                .replace(/\s+/g, " ")
                .trim()
                .slice(0, 1500);

            return `EMPTY-${bodyText}`;
        }

        const texts: string[] = [];

        for (
            let i = 0;
            i < Math.min(count, 10);
            i++
        ) {

            const text = (
                await rows
                    .nth(i)
                    .innerText()
                    .catch(() => "")
            )
                .replace(/\s+/g, " ")
                .trim();

            texts.push(text);
        }

        return texts.join(" || ");
    };

    const waitForListContent = async (): Promise<void> => {

        await page.waitForLoadState("domcontentloaded", {
            timeout: 10000
        }).catch(() => { });

        await page.waitForTimeout(300);

        const start = Date.now();

        while (Date.now() - start < 7000) {

            const rowCount = await getRows()
                .count()
                .catch(() => 0);

            const paginatorCount = await page
                .locator(paginatorSelector)
                .count()
                .catch(() => 0);

            if (rowCount > 0 || paginatorCount > 0) {
                return;
            }

            await page.waitForTimeout(250);
        }
    };

    const waitForPageChange = async (
        previousSignature: string
    ): Promise<boolean> => {

        const start = Date.now();

        while (Date.now() - start < 8000) {

            await page.waitForTimeout(300);

            const currentSignature =
                await getPageSignature();

            if (
                currentSignature &&
                currentSignature !== previousSignature
            ) {
                return true;
            }

            const nextUrl = page.url();

            if (nextUrl !== listUrl) {
                return true;
            }
        }

        return false;
    };

    const isNextDisabled = async (
        nextButton: Locator
    ): Promise<boolean> => {

        if (
            !await nextButton
                .isVisible()
                .catch(() => false)
        ) {
            return true;
        }

        if (
            await nextButton
                .isDisabled()
                .catch(() => false)
        ) {
            return true;
        }

        const ariaDisabled =
            await nextButton
                .getAttribute("aria-disabled")
                .catch(() => null);

        if (ariaDisabled === "true") {
            return true;
        }

        const className =
            (
                await nextButton
                    .getAttribute("class")
                    .catch(() => "")
            ) || "";

        if (
            /\bp-disabled\b/i.test(className) ||
            /\bdisabled\b/i.test(className) ||
            /\bis-disabled\b/i.test(className)
        ) {
            return true;
        }

        return false;
    };

    const getActionElements = (row: Locator): Locator => {

        return row.locator(
            [
                "mat-icon",
                "mat-icon-button",
                "button",
                "a",
                "i",
                "[role='button']",
                "[mattooltip]",
                "[matTooltip]",
                "[ptooltip]",
                "[title]",
                "[aria-label]",
                "[data-testid]",
                "[class*='edit']",
                "[class*='register']",
                "[class*='view']",
                "[class*='eye']"
            ].join(",")
        );
    };

    const isRegistrationAction = async (
        action: Locator
    ): Promise<boolean> => {
        const text = (await action.innerText().catch(() => ""))
            .replace(/\\s+/g, " ")
            .trim()
            .toLowerCase();

        const attributes = [
            await action.getAttribute("class").catch(() => ""),
            await action.getAttribute("title").catch(() => ""),
            await action.getAttribute("aria-label").catch(() => ""),
            await action.getAttribute("mattooltip").catch(() => ""),
            await action.getAttribute("matTooltip").catch(() => ""),
            await action.getAttribute("ptooltip").catch(() => ""),
            await action.getAttribute("data-testid").catch(() => ""),
            await action.getAttribute("ng-reflect-message").catch(() => "")
        ].filter(Boolean).join(" ").toLowerCase();

        const combined = `${text} ${attributes}`.replace(/\\s+/g, " ").trim();

        if (/\\b(view|preview|download|print|delete|remove)\\b|pi-eye|fa-eye|visibility/i.test(combined)) {
            return false;
        }

        return (
            /\\b(edit|edit application|resume|continue|proceed|initiate|new registration)\\b/i.test(combined) ||
            /pi-pencil|pi-file-edit|fa-edit|fa-pencil|edit_note|edit_application/i.test(combined)
        );
    };

    const tryOpenRegistrationFromCurrentPage =
        async (): Promise<boolean> => {

            const rows = getRows();

            const rowCount =
                await rows.count().catch(() => 0);

            console.log(
                `[PART-B] Registration rows found: ${rowCount}`
            );

            if (rowCount === 0) {

                console.log(
                    "[PART-B] No rows currently rendered. Checking list/paginator..."
                );

                await waitForListContent();

                const retryCount =
                    await rows.count().catch(() => 0);

                if (retryCount === 0) {

                    console.log(
                        "[PART-B] No registration rows found on this page."
                    );

                    return false;
                }
            }

            const finalRowCount =
                await rows.count().catch(() => 0);

            for (
                let i = 0;
                i < finalRowCount;
                i++
            ) {

                const row = rows.nth(i);

                if (
                    !await row
                        .isVisible()
                        .catch(() => false)
                ) {
                    continue;
                }

                const rowText = (
                    await row
                        .innerText()
                        .catch(() => "")
                )
                    .replace(/\s+/g, " ")
                    .trim();

                const normalized =
                    rowText.toLowerCase();

                console.log(
                    `[PART-B] Inspecting row ${i + 1}: ${rowText}`
                );

                const rowLooksLikeRegistration = (

                    normalized.includes("new registration") ||
                    normalized.includes("initiate to register") ||
                    normalized.includes("draft") ||
                    normalized.includes("edit application") ||
                    normalized.includes("registration") ||
                    normalized.includes("continue") ||
                    normalized.includes("resume")
                );

                if (!rowLooksLikeRegistration) {

                    console.log(
                        `[PART-B] Row ${i + 1} does not look like a registration row.`
                    );

                    continue;
                }

                const actions =
                    getActionElements(row);

                const actionCount =
                    await actions.count().catch(() => 0);

                console.log(
                    `[PART-B] Row ${i + 1} action/icon count: ${actionCount}`
                );

                if (actionCount === 0) {
                    continue;
                }

                for (
                    let j = 0;
                    j < actionCount;
                    j++
                ) {

                    const action =
                        actions.nth(j);

                    if (
                        !await action
                            .isVisible()
                            .catch(() => false)
                    ) {
                        continue;
                    }

                    const isTarget =
                        await isRegistrationAction(action);

                    if (!isTarget) {
                        continue;
                    }

                    const actionInfo = [

                        await action
                            .getAttribute("class")
                            .catch(() => ""),

                        await action
                            .getAttribute("title")
                            .catch(() => ""),

                        await action
                            .getAttribute("aria-label")
                            .catch(() => ""),

                        await action
                            .getAttribute("mattooltip")
                            .catch(() => ""),

                        await action
                            .getAttribute("ptooltip")
                            .catch(() => "")

                    ]
                        .filter(Boolean)
                        .join(" | ");

                    console.log(
                        `[PART-B] Registration action found: row=${i + 1}, action=${j + 1}, ${actionInfo}`
                    );

                    const beforeUrl =
                        page.url();

                    await action
                        .scrollIntoViewIfNeeded()
                        .catch(() => { });

                    let clicked = false;

                    try {

                        await action.click({
                            timeout: 5000
                        });

                        clicked = true;

                    } catch { }

                    if (!clicked) {

                        try {

                            await action.click({
                                timeout: 3000,
                                force: true
                            });

                            clicked = true;

                        } catch { }
                    }

                    if (!clicked) {

                        try {

                            await action.evaluate(
                                (el: HTMLElement) => {

                                    el.scrollIntoView({
                                        block: "center",
                                        inline: "center"
                                    });

                                    el.click();
                                }
                            );

                            clicked = true;

                        } catch { }
                    }

                    if (!clicked) {

                        console.log(
                            `[PART-B] Could not click action ${j + 1} in row ${i + 1}`
                        );

                        continue;
                    }

                    await page.waitForLoadState(
                        "domcontentloaded",
                        {
                            timeout: 10000
                        }
                    ).catch(() => { });

                    await page.waitForFunction(
                        ({ before }) => {

                            const currentUrl =
                                location.href;

                            const body =
                                document.body?.innerText || "";

                            return (

                                currentUrl !== before ||

                                /proceed/i.test(body) ||

                                /registration details/i.test(body) ||

                                /new registration/i.test(body) ||

                                /part[- ]?b/i.test(body)
                            );
                        },
                        {
                            before: beforeUrl
                        },
                        {
                            timeout: 12000
                        }
                    ).catch(() => { });

                    await page.waitForTimeout(500);

                    const afterUrl =
                        page.url();

                    if (/registration\/view-registration/i.test(afterUrl)) {
                        console.warn(
                            `[PART-B] Rejected read-only View Registration action: ${afterUrl}`
                        );
                        await page.goBack({
                            waitUntil: "domcontentloaded",
                            timeout: 10000
                        }).catch(async () => {
                            await page.goto(listUrl, {
                                waitUntil: "domcontentloaded",
                                timeout: 15000
                            }).catch(() => { });
                        });
                        await waitForStablePage(page);
                        await waitForListContent();
                        continue;
                    }

                    if (
                        afterUrl !== listUrl &&
                        !/registration\/registration-list/i.test(afterUrl)
                    ) {
                        console.log(
                            `[PART-B] Registration action opened: ${afterUrl}`
                        );
                        return true;
                    }

                    const proceedCandidates = page.locator(
                        [
                            "button:has-text('Proceed')",
                            "input[value*='Proceed' i]",
                            "[role='button']:has-text('Proceed')",
                            "a:has-text('Proceed')",
                            "button:has-text('Continue')",
                            "[role='button']:has-text('Continue')",
                            "button:has-text('Edit')",
                            "[role='button']:has-text('Edit')",
                            "a:has-text('Edit')",
                            "button:has-text('Resume')",
                            "[role='button']:has-text('Resume')"
                        ].join(",")
                    );
                    const proceedCount = await proceedCandidates.count().catch(() => 0);
                    let proceedVisible = false;
                    for (let proceedIndex = 0; proceedIndex < proceedCount; proceedIndex++) {
                        const candidate = proceedCandidates.nth(proceedIndex);
                        if (
                            await candidate.isVisible().catch(() => false) &&
                            await candidate.isEnabled().catch(() => false)
                        ) {
                            proceedVisible = true;
                            break;
                        }
                    }

                    if (proceedVisible) {

                        console.log(
                            "[PART-B] Registration page opened with Proceed/Continue available."
                        );

                        return true;
                    }

                    console.log(
                        "[PART-B] Action did not open registration. Trying next action."
                    );
                }
            }

            return false;
        };

    const getPaginatorState = async () => {

        const paginator =
            getPaginator();

        const visible =
            await paginator
                .isVisible()
                .catch(() => false);

        if (!visible) {

            return {
                visible: false,
                currentPage: null as number | null,
                totalPages: null as number | null
            };
        }

        const text =
            (
                await paginator
                    .innerText()
                    .catch(() => "")
            )
                .replace(/\s+/g, " ")
                .trim();
        const pageNumbers =
            text.match(/\b\d+\b/g) || [];

        let currentPage: number | null = null;

        const activePage =
            paginator.locator(
                [
                    ".p-paginator-page.p-highlight",
                    ".p-paginator-page[aria-current='page']",
                    ".p-paginator-page[aria-current='true']",
                    "[aria-current='page']",
                    ".mat-mdc-paginator-page"
                ].join(",")
            ).first();

        const activeText =
            await activePage
                .innerText()
                .catch(() => "");

        if (/^\d+$/.test(activeText.trim())) {
            currentPage =
                Number(activeText.trim());
        }

        return {
            visible: true,
            currentPage,
            totalPages: pageNumbers.length
                ? Math.max(...pageNumbers.map(Number))
                : null
        };
    };

    const visitedSignatures =
        new Set<string>();

    for (
        let pageNo = 1;
        pageNo <= MAX_PAGES;
        pageNo++
    ) {

        console.log(
            "============================================================"
        );

        console.log(
            `[PART-B] SEARCHING REGISTRATION LIST PAGE ${pageNo}`
        );

        console.log(
            "============================================================"
        );

        await waitForStablePage(page);

        await waitForListContent();

        const currentUrl =
            page.url();

        if (/auth\/login/i.test(currentUrl)) {

            throw new Error(
                "[PART-B] Session expired while searching Registration List."
            );
        }

        if (
            !/registration\/registration-list/i.test(
                currentUrl
            )
        ) {

            console.log(
                `[PART-B] Current page is no longer Registration List: ${currentUrl}`
            );

            return;
        }

        const pageSignature =
            await getPageSignature();
        if (
            visitedSignatures.has(pageSignature)
        ) {

            console.log(
                `[PART-B] Duplicate pagination page detected. Stopping to avoid infinite loop.`
            );

            break;
        }

        visitedSignatures.add(
            pageSignature
        );

        const paginatorState =
            await getPaginatorState();

        console.log(
            `[PART-B] Paginator: visible=${paginatorState.visible}, current=${paginatorState.currentPage ?? "unknown"}`
        );

        const opened =
            await tryOpenRegistrationFromCurrentPage();

        if (opened) {
            return;
        }

        console.log(
            `[PART-B] Registration not found on pagination page ${pageNo}.`
        );

        let nextButton =
            getNextButton();

        const nextVisible =
            await nextButton
                .isVisible()
                .catch(() => false);

        if (!nextVisible) {

            console.log(
                "[PART-B] Next pagination button not visible."
            );

            const paginatorButtons =
                getPaginatorButtons();

            const buttonCount =
                await paginatorButtons
                    .count()
                    .catch(() => 0);

            let nextPageButton: Locator | null =
                null;

            for (
                let i = 0;
                i < buttonCount;
                i++
            ) {

                const button =
                    paginatorButtons.nth(i);

                if (
                    !await button
                        .isVisible()
                        .catch(() => false)
                ) {
                    continue;
                }

                const label =
                    (
                        await button
                            .innerText()
                            .catch(() => "")
                    )
                        .trim();

                const aria =
                    (
                        await button
                            .getAttribute("aria-label")
                            .catch(() => "")
                    ) || "";

                const title =
                    (
                        await button
                            .getAttribute("title")
                            .catch(() => "")
                    ) || "";

                const combined =
                    `${label} ${aria} ${title}`
                        .toLowerCase();

                if (
                    combined.includes("next") ||
                    combined.includes("next page")
                ) {

                    nextPageButton =
                        button;

                    break;
                }
            }

            if (!nextPageButton) {
                console.log("[PART-B] No paginator Next/Page button found.");
                break;
            }

            nextButton = nextPageButton;
        }

        if (await isNextDisabled(nextButton)) {

            console.log(
                "[PART-B] Reached last pagination page."
            );

            break;
        }

        console.log(
            `[PART-B] Moving from pagination page ${pageNo} to ${pageNo + 1}`
        );

        await nextButton
            .scrollIntoViewIfNeeded()
            .catch(() => { });

        let nextClicked = false;
        try {

            await nextButton.click({
                timeout: 7000
            });

            nextClicked = true;

        } catch { }
        if (!nextClicked) {

            try {

                await nextButton.click({
                    timeout: 5000,
                    force: true
                });

                nextClicked = true;

            } catch { }
        }
        if (!nextClicked) {

            try {

                await nextButton.evaluate(
                    (el: HTMLElement) => {

                        el.scrollIntoView({
                            block: "center",
                            inline: "center"
                        });

                        el.click();
                    }
                );

                nextClicked = true;

            } catch { }
        }

        if (!nextClicked) {

            console.log(
                "[PART-B] Could not click Next pagination button."
            );

            break;
        }

        const changed =
            await waitForPageChange(
                pageSignature
            );

        if (!changed) {

            console.log(
                `[PART-B] Pagination did not change after page ${pageNo}.`
            );

            break;
        }

        await waitForStablePage(page);

        await waitForListContent();

        await page.waitForTimeout(300);
    }

    const finalUrl =
        page.url();

    const finalBody =
        (
            await page.locator(ModuleSelectors.S0002)
                .innerText()
                .catch(() => "")
        )
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, 1000);

    throw new Error(
        [
            "[PART-B] Could not open a registration from the Registration List.",
            `Pages searched: ${Math.min(MAX_PAGES, visitedSignatures.size)}`,
            `Current URL: ${finalUrl}`,
            `Last page content: ${finalBody}`
        ].join("\n")
    );
}

export { path, normalize, TEST_DATA, completeRegistrationPartA, fs, Page, Locator };
