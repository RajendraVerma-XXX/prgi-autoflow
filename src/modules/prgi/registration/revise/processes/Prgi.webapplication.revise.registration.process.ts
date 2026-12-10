import { expect } from "@playwright/test";
import { SELECTORS as ModuleSelectors } from "../selectors/index";
import type { Page, Locator, TestInfo } from "@playwright/test";

import { createHash, randomBytes } from "crypto";
import path from "path";
import * as fs from "fs";
import { completeEsignFlow } from "../../../../../automation/esign/prgi-esign-flow";
import { credentialManager } from "../../../../../core/security/credential-manager";

export const SIGNUP_CREDENTIALS_FILE =
    process.env.SIGNUP_CREDENTIALS_FILE?.trim() ||
    path.resolve(
        process.env.AUTOMATION_DIR?.trim() || process.cwd(),
        process.env.AUTOMATION_DIR?.trim() ? "signup-credentials.json" : path.join("artifacts", "signup-credentials.json")
    );
export const BASE_URL = process.env.BASE_URL || "http://35.244.3.22/rni-uat";
export const LOGIN_URL = `${BASE_URL}/#/auth/login`;
export const OWNER_LOGIN_ID_OVERRIDE = process.env.OWNER_LOGIN_ID_OVERRIDE?.trim() || process.env.OWNER_LOGIN_ID?.trim() || "";
export const ESTABLISHED_OWNER_EMAIL = process.env.DEFAULT_OWNER_EMAIL?.trim() || "";

export const OWNER_PASSWORD_OVERRIDE = "";
export const USE_DEFAULT_LOGIN = process.env.USE_DEFAULT_LOGIN === "true";
export const DEFAULT_OWNER_EMAIL = process.env.DEFAULT_OWNER_EMAIL?.trim() || ESTABLISHED_OWNER_EMAIL;
export const MAX_PAGES = 50;
export const ARTIFACT_DIR = path.resolve(process.cwd(), "artifacts", "revise-registration");
export const RUN_ID = (process.env.REVISE_REGISTRATION_RUN_ID || `${new Date().toISOString().replace(/[-:.TZ]/g, "")}-${process.pid}`)
    .replace(/[^a-zA-Z0-9_-]/g, "_");
export const ROW_FINGERPRINT_SALT = randomBytes(32).toString("hex");
export const AUDIT_FILE = path.join(ARTIFACT_DIR, `revise-registration-${RUN_ID}.jsonl`);
export let artifactDirReady = false;

export interface SignupCredential {
    email: string;
    password: string;
    createdAt?: string;
    timestamp?: string;
}

export function ensureArtifactDir(): void {
    if (artifactDirReady) return;
    fs.mkdirSync(ARTIFACT_DIR, { recursive: true });
    artifactDirReady = true;
}

export function auditEvent(event: Record<string, unknown>): void {
    ensureArtifactDir();
    const safeEvent = sanitizeAuditValue(event) as Record<string, unknown>;
    const line = {
        ...safeEvent,
        timestamp: new Date().toISOString(),
        runId: RUN_ID
    };
    fs.appendFileSync(AUDIT_FILE, `${JSON.stringify(line)}\n`, "utf8");
}

export function redact(value: string): string {
    return value
        .replace(/([?&#][^=&#\s]+)=([^&#\s]*)/g, "$1=[REDACTED]")
        .replace(/(password|otp|aadhaar|aadhar|vid|pan|gst|mobile|phone|email|authorization|token|secret)\s*[:=]\s*[^\s,;|]+/gi, "$1=[REDACTED]")
        .replace(/bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [REDACTED]")
        .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[EMAIL REDACTED]")
        .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/gi, "[PAN REDACTED]")
        .replace(/\b\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]\b/gi, "[GST REDACTED]")
        .replace(/\b\d{12}\b/g, "[12-DIGIT ID REDACTED]")
        .replace(/\b[6-9]\d{9}\b/g, "[PHONE REDACTED]");
}

export function rowFingerprint(rowText: string): string {
    return createHash("sha256").update(`${ROW_FINGERPRINT_SALT}:${rowText}`).digest("hex").slice(0, 16);
}

export async function registrationIdentityFingerprint(row: Locator, requiredStatus: string): Promise<string | undefined> {
    const explicitId = await row.evaluate(element => {
        const item = element as HTMLElement;
        return item.dataset.id || item.dataset.key || item.getAttribute("data-application-id") || "";
    }).catch(() => "");
    if (explicitId) return rowFingerprint(`id:${explicitId}`);

    const cellTexts = await row.locator(ModuleSelectors.S0001).allInnerTexts().catch(() => []);
    const headerRoot = row.locator(ModuleSelectors.S0002);
    const headers = await headerRoot.locator(ModuleSelectors.S0003).allInnerTexts().catch(() => []);
    const volatileColumn = /status|action|price|subscription|distribution|retail|annual|monthly|other|amount|quantity|\bqty\b/i;
    const stableCells = cellTexts
        .map((text, index) => ({ text: text.replace(/\s+/g, " ").trim(), header: (headers[index] || "").replace(/\s+/g, " ").trim() }))
        .filter(({ text, header }) => !!text && text.toLowerCase() !== requiredStatus.toLowerCase() &&
            !volatileColumn.test(header) && !/^(?:action|view|edit|view revise application|edit revise application|download|print|e-?sign)$/i.test(text))
        .map(({ text }) => text);
    if (!stableCells.length) return undefined;
    return rowFingerprint(stableCells.join(" | ").toLowerCase());
}

export function sanitizeAuditValue(value: unknown, key = ""): unknown {
    if (/password|otp|aadhaar|aadhar|vid|pan|gst|mobile|phone|email|authorization|token|secret/i.test(key)) {
        return "[REDACTED]";
    }
    if (typeof value === "string") return redact(value);
    if (Array.isArray(value)) return value.map(item => sanitizeAuditValue(item));
    if (value && typeof value === "object") {
        return Object.fromEntries(Object.entries(value as Record<string, unknown>)
            .map(([childKey, childValue]) => [childKey, sanitizeAuditValue(childValue, childKey)]));
    }
    return value;
}

export async function recordStep(
    page: Page,
    testInfo: TestInfo,
    name: string,
    action: () => Promise<void>,
    options: { allowBlankStart?: boolean } = {}
): Promise<void> {
    const started = Date.now();
    auditEvent({ phase: name, action: "START", status: "START", url: page.isClosed() ? "[CLOSED]" : page.url(), title: testInfo.title });
    console.log(`[REVISE] START ${name}`);
    try {
        if (page.isClosed()) throw new Error(`[PAGE] Cannot start "${name}": the Playwright page is already closed.`);
        const startsOnBlankPage = /^about:blank(?:$|[?#])/i.test(page.url());
        if (startsOnBlankPage && !options.allowBlankStart) {
            throw new Error(`[PAGE] Cannot start "${name}": the page is still about:blank.`);
        }
        await action();
        if (page.isClosed()) throw new Error(`[PAGE] Step "${name}" completed after the browser page was closed.`);
        if (/^about:blank(?:$|[?#])/i.test(page.url())) {
            throw new Error(`[PAGE] Step "${name}" completed without navigating away from about:blank.`);
        }
        const durationMs = Date.now() - started;
        auditEvent({ phase: name, action: "COMPLETE", status: "PASS", durationMs, url: page.url() });
        console.log(`[REVISE] PASS ${name} (${durationMs}ms)`);
    } catch (error) {
        const message = redact(error instanceof Error ? error.message : String(error));
        auditEvent({ phase: name, action: "COMPLETE", status: "FAIL", durationMs: Date.now() - started, url: page.isClosed() ? "[CLOSED]" : page.url(), message });
        console.error(`[REVISE] FAIL ${name}: ${message}`);
        const safeError = new Error(`[${name}] ${message}`);
        if (error instanceof Error && error.stack) safeError.stack = redact(error.stack);
        throw safeError;
    }
}

export async function captureDiagnostics(page: Page, testInfo: TestInfo, label: string): Promise<void> {
    ensureArtifactDir();
    const safeLabel = label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const screenshotPath = testInfo.outputPath(`${safeLabel || "failure"}-${Date.now()}.png`);
    await page.screenshot({ path: screenshotPath, fullPage: true, animations: "disabled" }).catch(() => undefined);
    if (fs.existsSync(screenshotPath)) {
        await testInfo.attach(`${safeLabel || "failure"}-screenshot`, { path: screenshotPath, contentType: "image/png" }).catch(() => undefined);
    }
    const diagnosticPath = testInfo.outputPath(`${safeLabel || "failure"}-diagnostics.txt`);
    const diagnostic = [
        `Label: ${label}`,
        `URL: ${page.url()}`,
        `Timestamp: ${new Date().toISOString()}`,
        `Page text: ${(await page.locator(ModuleSelectors.S0004).innerText().catch(() => "")).slice(0, 12000)}`
    ].join("\n");
    fs.writeFileSync(diagnosticPath, redact(diagnostic), "utf8");
    await testInfo.attach(`${safeLabel || "failure"}-diagnostics`, { path: diagnosticPath, contentType: "text/plain" }).catch(() => undefined);
}

export const RELIABILITY = { captchaTimeoutMs: 120_000, pollMs: 250 };

export function isLoginUrl(url: string): boolean {
    return /#\/auth\/login/i.test(url);
}

export async function isAuthenticatedPostLoginState(page: Page): Promise<boolean> {
    const url = page.url();
    if (isLoginUrl(url)) return false;

    const body = (await page.locator(ModuleSelectors.S0004).innerText().catch(() => ""))
        .replace(/\s+/g, " ")
        .toLowerCase();

    return body.includes("new registration part") ||
        body.includes("dashboard") ||
        body.includes("application status") ||
        body.includes("title verification") ||
        /auth\/publisher/i.test(url);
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

export async function waitForPostLoginRouting(
    page: Page,
    timeout = 60000
): Promise<void> {
    await waitUntil(
        async () => isAuthenticatedPostLoginState(page),
        timeout,
        "authenticated post-login application state"
    );

    console.log(`[LOGIN] Authenticated application state detected: ${page.url()}`);
}

export async function installBrowserDialogHandler(
    page: Page,
    onAudit?: (event: Record<string, unknown>) => void
): Promise<void> {
    page.on(
        "dialog",
        async dialog => {
            const message = redact(dialog.message());
            const accepted = dialog.type() === "alert";
            console.log(
                `[DIALOG] ${dialog.type()}: ${message}${accepted ? " (accepted alert)" : " (dismissed for safety)"}`
            );
            onAudit?.({ phase: "DIALOG", action: "BROWSER_DIALOG", status: accepted ? "INFO" : "WARNING", data: { type: dialog.type(), message, decision: accepted ? "accept" : "dismiss" }, url: page.url() });

            try {
                if (accepted) await dialog.accept();
                else await dialog.dismiss();
            } catch {
            }
        }
    );
}

export async function closeRealDialogs(
    page: Page
): Promise<void> {
    const dialogs = page.locator(ModuleSelectors.S0005);
    const safeButtonPattern = /^\s*(?:close|ok|got it|acknowledge)\s*$/i;

    for (let dialogIndex = 0; dialogIndex < await dialogs.count().catch(() => 0); dialogIndex++) {
        const dialog = dialogs.nth(dialogIndex);
        const exactTextButtons = dialog.getByRole("button", { name: safeButtonPattern });
        const closeIconButtons = dialog.locator(ModuleSelectors.S0006);
        const candidates = [exactTextButtons, closeIconButtons];

        for (const buttons of candidates) {
            for (let index = 0; index < await buttons.count().catch(() => 0); index++) {
                const button = buttons.nth(index);
                if (!(await button.isVisible().catch(() => false))) continue;
                if (!(await button.isEnabled().catch(() => false))) continue;

                const label = (await button.getAttribute("aria-label").catch(() => "") || await button.innerText().catch(() => ""))
                    .replace(/\s+/g, " ").trim();
                auditEvent({ phase: "DIALOG", action: "SAFE_DIALOG_ACTION", status: "START", data: { label }, url: page.url() });
                await button.click({ timeout: 3000 });
                try {
                    await expect(dialog).toBeHidden({ timeout: 3000 });
                    auditEvent({ phase: "DIALOG", action: "SAFE_DIALOG_ACTION", status: "PASS", data: { label }, url: page.url() });
                } catch {
                    auditEvent({ phase: "DIALOG", action: "SAFE_DIALOG_ACTION", status: "FAIL", data: { label }, url: page.url() });
                    throw new Error(`The dialog remained visible after clicking its exact safe button label "${label}".`);
                }
                break;
            }
        }
    }
}

export async function loginOwner(
    page: Page
): Promise<void> {
    const credentials = await getLatestOwnerCredential();
    const ownerLoginId = OWNER_LOGIN_ID_OVERRIDE || (USE_DEFAULT_LOGIN && DEFAULT_OWNER_EMAIL ? DEFAULT_OWNER_EMAIL : credentials.email.trim());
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

        auditEvent({ phase: "LOGIN", action: "CAPTCHA_MANUAL_ENTRY", status: "START", url: page.url() });
        console.log("");
        console.log("================================================");
        console.log("[SECURITY] CAPTCHA REQUIRED");
        console.log("[SECURITY] Enter CAPTCHA manually in browser.");
        console.log("[SECURITY] Browser will remain open.");
        console.log("[SECURITY] Enter CAPTCHA; automation will submit the login form once.");
        console.log("================================================");
        console.log("");

        await captcha.click().catch(() => { });

        const loginButton = page.locator(
            [
                'button[type="submit"]',
                'button:has-text("Login")',
                'input[type="submit"]'
            ].join(",")
        ).last();

        await waitUntil(
            async () => {
                if (page.isClosed()) {
                    throw new Error("[LOGIN] Browser/page was closed while waiting for CAPTCHA.");
                }
                if (await isAuthenticatedPostLoginState(page)) return true;

                const loginFormVisible =
                    await username.isVisible().catch(() => false) &&
                    await password.isVisible().catch(() => false) &&
                    await loginButton.isVisible().catch(() => false);
                if (!loginFormVisible) return false;

                return !!(await captcha.inputValue().catch(() => "")).trim();
            },
            RELIABILITY.captchaTimeoutMs,
            "manual CAPTCHA entry or authenticated application state"
        );

        const alreadyAuthenticated = await isAuthenticatedPostLoginState(page);
        const captchaEntered = !!(await captcha.inputValue().catch(() => "")).trim();
        auditEvent({ phase: "LOGIN", action: "CAPTCHA_MANUAL_ENTRY", status: alreadyAuthenticated ? "SKIP" : "PASS", data: { captchaEntered, alreadyAuthenticated }, url: page.url() });

        if (!alreadyAuthenticated) {
            await expect(loginButton, "Login button after manual CAPTCHA entry").toBeVisible({ timeout: 10000 });
            await expect(loginButton).toBeEnabled();
            console.log("[LOGIN] CAPTCHA detected as entered; submitting login once.");
            await loginButton.scrollIntoViewIfNeeded().catch(() => { });

            auditEvent({ phase: "LOGIN", action: "SUBMIT", status: "START", url: page.url() });
            await loginButton.click({ timeout: 10000 });
            auditEvent({ phase: "LOGIN", action: "SUBMIT", status: "PASS", url: page.url() });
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

        auditEvent({ phase: "LOGIN", action: "SUBMIT", status: "START", url: page.url() });
        await loginButton.click({ timeout: 10000 });
        auditEvent({ phase: "LOGIN", action: "SUBMIT", status: "PASS", url: page.url() });
    }

    await waitForPostLoginRouting(
        page,
        60000
    );
    auditEvent({ phase: "LOGIN", action: "AUTHENTICATED_STATE", status: "PASS", url: page.url() });

    await page.waitForTimeout(1500);

    await closeRealDialogs(page);

    console.log(
        `[LOGIN] Owner login successful: ${page.url()}`
    );
}

export async function waitForUi(page: Page): Promise<void> {
    await expect(page.locator(ModuleSelectors.S0004)).toBeVisible({ timeout: 30000 });
    await page.waitForLoadState("domcontentloaded").catch(() => undefined);
    await page.locator(ModuleSelectors.S0007)
        .first()
        .waitFor({ state: "hidden", timeout: 30000 });
}

export const LIST_ROW_SELECTOR = "table tbody tr:visible, .p-datatable-tbody > tr:visible, mat-row:visible, [role='row']:not([role='columnheader']):visible";

export async function waitForRevisedRegistrationList(page: Page): Promise<void> {
    await waitUntil(async () => {
        if (!/revise-registration\/list/i.test(page.url())) return false;

        const headingVisible = await page.getByRole("heading", { name: /^Revise Registration$/i })
            .isVisible().catch(() => false);
        const statusColumnVisible = await page.getByRole("columnheader", { name: /^Status$/i })
            .isVisible().catch(() => false);
        const actionColumnVisible = await page.getByRole("columnheader", { name: /^Action$/i })
            .isVisible().catch(() => false);
        const rowCount = await page.locator(LIST_ROW_SELECTOR).count().catch(() => 0);
        const bodyText = (await page.locator(ModuleSelectors.S0004).innerText().catch(() => "")).replace(/\s+/g, " ");
        const emptyListMessage = /no (?:records|data|applications|results) found/i.test(bodyText);

        return headingVisible && statusColumnVisible && actionColumnVisible && (rowCount > 0 || emptyListMessage);
    }, 30000, "Revised Registration heading, Status/Action columns, and loaded rows");
}

export async function openRevisedRegistration(page: Page): Promise<void> {
    if (/^about:blank(?:$|[?#])/i.test(page.url())) {
        throw new Error("[NAV] Browser is on about:blank; refusing to continue the revised-registration flow without an authenticated application page.");
    }
    await waitForUi(page);

    if (/revise-registration\/list/i.test(page.url()) && /revise registration/i.test(await page.locator(ModuleSelectors.S0004).innerText().catch(() => ""))) {
        await waitForRevisedRegistrationList(page);
        return;
    }

    const registrationCardText = page.getByText(ModuleSelectors.S0008, { exact: true }).first();
    await expect(registrationCardText, "Registration dashboard card")
        .toBeVisible({ timeout: 30000 });
    const registrationCard = registrationCardText.locator(
        ModuleSelectors.S0009
    );
    auditEvent({ phase: "NAVIGATION", action: "REGISTRATION_CARD_CLICK", status: "START", url: page.url() });
    if (await registrationCard.count().catch(() => 0) > 0) {
        await registrationCard.click({ timeout: 15000 });
    } else {
        await registrationCardText.click({ timeout: 15000 });
    }
    await waitForUi(page);

    const revisedCardText = page.getByText(ModuleSelectors.S0010, { exact: true }).first();
    await expect(revisedCardText, "Revised Registration dashboard card")
        .toBeVisible({ timeout: 30000 });
    auditEvent({ phase: "NAVIGATION", action: "REGISTRATION_CARD_CLICK", status: "PASS", url: page.url() });

    const revisedCard = revisedCardText.locator(
        ModuleSelectors.S0009
    );
    if (await revisedCard.count().catch(() => 0) > 0) {
        await revisedCard.click({ timeout: 15000 });
    } else {
        await revisedCardText.click({ timeout: 15000 });
    }
    await waitForUi(page);

    await waitForRevisedRegistrationList(page);
    auditEvent({ phase: "NAVIGATION", action: "REVISED_REGISTRATION_LIST_READY", status: "PASS", url: page.url() });
}

export async function openPartBRevisedRegistration(page: Page): Promise<void> {
    await openRevisedRegistration(page);
    const body = await page.locator(ModuleSelectors.S0004).innerText().catch(() => "");
    if (!/revise registration/i.test(body)) {
        throw new Error(`Revised Registration list did not open. URL=${page.url()}`);
    }
    await returnToFirstListPage(page);
}

export async function getListPaginationScope(page: Page, rows?: Locator): Promise<Locator> {
    const visibleRows = rows || page.locator(LIST_ROW_SELECTOR);
    if (await visibleRows.count().catch(() => 0) === 0) return page.locator(ModuleSelectors.S0004);

    const listRoot = visibleRows.first().locator(
        ModuleSelectors.S0011
    );
    if (await listRoot.count().catch(() => 0) > 0) return listRoot;
    return page.locator(ModuleSelectors.S0004);
}

export async function scrollCrawlList(page: Page): Promise<void> {
    const scope = await getListPaginationScope(page);

    let stablePasses = 0;
    for (let pass = 0; pass < 12; pass++) {
        const beforeWait = await scope.evaluate(root => {
            const rootElement = root as HTMLElement;
            const documentScroller = document.scrollingElement as HTMLElement | null;
            const elements = Array.from(new Set([
                ...(documentScroller ? [documentScroller] : []),
                document.documentElement,
                document.body,
                rootElement,
                ...Array.from(rootElement.querySelectorAll<HTMLElement>("*"))
            ].filter((element): element is HTMLElement => !!element)));
            let moved = false;

            for (const element of elements) {
                const style = window.getComputedStyle(element);
                const isDocumentScroller = element === documentScroller;
                const overflowY = isDocumentScroller || /auto|scroll|overlay/.test(style.overflowY);
                const overflowX = /auto|scroll|overlay/.test(style.overflowX);
                if (overflowY && element.scrollHeight > element.clientHeight + 2 && element.scrollTop + element.clientHeight < element.scrollHeight - 2) {
                    element.scrollTop = element.scrollHeight;
                    moved = true;
                }
                if (overflowX && element.scrollWidth > element.clientWidth + 2 && element.scrollLeft + element.clientWidth < element.scrollWidth - 2) {
                    element.scrollLeft = element.scrollWidth;
                    moved = true;
                }
            }
            window.scrollTo({ top: document.documentElement.scrollHeight, left: document.documentElement.scrollWidth, behavior: "instant" as ScrollBehavior });
            const extent = elements.reduce((total, element) => total + element.scrollHeight + element.scrollWidth, 0);
            const hasMore = elements.some(element => {
                const style = window.getComputedStyle(element);
                const isDocumentScroller = element === documentScroller;
                const canScrollY = (isDocumentScroller || /auto|scroll|overlay/.test(style.overflowY)) && element.scrollHeight > element.clientHeight + 2 && element.scrollTop + element.clientHeight < element.scrollHeight - 2;
                const canScrollX = /auto|scroll|overlay/.test(style.overflowX) && element.scrollWidth > element.clientWidth + 2 && element.scrollLeft + element.clientWidth < element.scrollWidth - 2;
                return canScrollY || canScrollX;
            });
            return { moved, extent, hasMore };
        }).catch((): { moved: boolean; extent: number; hasMore: boolean } | null => null);
        await page.waitForTimeout(250);
        const afterWait = await scope.evaluate(root => {
            const rootElement = root as HTMLElement;
            const documentScroller = document.scrollingElement as HTMLElement | null;
            const elements = Array.from(new Set([
                ...(documentScroller ? [documentScroller] : []),
                document.documentElement,
                document.body,
                rootElement,
                ...Array.from(rootElement.querySelectorAll<HTMLElement>("*"))
            ].filter((element): element is HTMLElement => !!element)));
            const extent = elements.reduce((total, element) => total + element.scrollHeight + element.scrollWidth, 0);
            const hasMore = elements.some(element => {
                const style = window.getComputedStyle(element);
                const isDocumentScroller = element === documentScroller;
                const canScrollY = (isDocumentScroller || /auto|scroll|overlay/.test(style.overflowY)) && element.scrollHeight > element.clientHeight + 2 && element.scrollTop + element.clientHeight < element.scrollHeight - 2;
                const canScrollX = /auto|scroll|overlay/.test(style.overflowX) && element.scrollWidth > element.clientWidth + 2 && element.scrollLeft + element.clientWidth < element.scrollWidth - 2;
                return canScrollY || canScrollX;
            });
            return { extent, hasMore };
        }).catch(() => ({ extent: beforeWait?.extent ?? 0, hasMore: false }));

        if (beforeWait && (beforeWait.moved || beforeWait.hasMore || afterWait.hasMore || afterWait.extent > beforeWait.extent)) {
            stablePasses = 0;
        } else {
            stablePasses++;
            if (stablePasses >= 2) break;
        }
    }

    await waitForUi(page);
}

export async function getVisibleRows(page: Page): Promise<Locator> {
    const candidates = page.locator(LIST_ROW_SELECTOR);
    await candidates.first().waitFor({ state: "visible", timeout: 30000 }).catch(() => undefined);
    const scope = await getListPaginationScope(page, candidates);
    return scope.locator(LIST_ROW_SELECTOR);
}

export interface CrawledRowsResult {
    rowsVisited: number;
    stopped: boolean;
}

export async function crawlCurrentListRows(
    page: Page,
    visitRow: (row: Locator, rowIndex: number, rowText: string) => Promise<boolean>
): Promise<CrawledRowsResult> {
    const rows = await getVisibleRows(page);
    const scope = await getListPaginationScope(page, rows);
    const visited = new Set<string>();

    const visitCurrentRows = async (): Promise<boolean> => {
        const count = await rows.count().catch(() => 0);
        for (let index = 0; index < count; index++) {
            const row = rows.nth(index);
            if (!(await row.isVisible().catch(() => false))) continue;

            const rowText = (await row.innerText().catch(() => "")).replace(/\s+/g, " ").trim();
            if (!rowText) continue;

            const identity = await row.evaluate(element => {
                const item = element as HTMLElement;
                const explicitKey = [item.id, item.dataset.id, item.dataset.key, item.getAttribute("aria-rowindex")]
                    .filter(Boolean)
                    .join(":");
                const text = (item.innerText || item.textContent || "").replace(/\s+/g, " ").trim();
                return explicitKey ? `key:${explicitKey}:${text}` : `text:${text}`;
            }).catch(() => `text:${rowText}`);

            if (visited.has(identity)) continue;
            visited.add(identity);
            if (await visitRow(row, visited.size, rowText)) {
                return true;
            }
        }
        return false;
    };

    await scope.evaluate(root => {
        const rootElement = root as HTMLElement;
        const documentScroller = document.scrollingElement as HTMLElement | null;
        const elements = Array.from(new Set([
            ...(documentScroller ? [documentScroller] : []),
            document.documentElement,
            document.body,
            rootElement,
            ...Array.from(rootElement.querySelectorAll<HTMLElement>("*"))
        ].filter((element): element is HTMLElement => !!element)));

        for (const element of elements) {
            const style = window.getComputedStyle(element);
            const isDocumentScroller = element === documentScroller;
            const canScrollY = isDocumentScroller || /auto|scroll|overlay/.test(style.overflowY);
            const canScrollX = /auto|scroll|overlay/.test(style.overflowX);
            if (canScrollY) element.scrollTop = 0;
            if (canScrollX && element.scrollWidth > element.clientWidth + 2) {
                element.scrollLeft = element.scrollWidth;
            }
        }
        window.scrollTo({ top: 0, left: document.documentElement.scrollWidth, behavior: "instant" as ScrollBehavior });
    }).catch(() => undefined);

    await page.waitForTimeout(100);
    const maxScrollSteps = 250;
    let stablePasses = 0;

    for (let step = 0; step < maxScrollSteps; step++) {
        if (await visitCurrentRows()) return { rowsVisited: visited.size, stopped: true };

        const movement = await scope.evaluate(root => {
            const rootElement = root as HTMLElement;
            const documentScroller = document.scrollingElement as HTMLElement | null;
            const elements = Array.from(new Set([
                ...(documentScroller ? [documentScroller] : []),
                document.documentElement,
                document.body,
                rootElement,
                ...Array.from(rootElement.querySelectorAll<HTMLElement>("*"))
            ].filter((element): element is HTMLElement => !!element)));
            let moved = false;

            for (const element of elements) {
                const style = window.getComputedStyle(element);
                const isDocumentScroller = element === documentScroller;
                const canScrollY = isDocumentScroller || /auto|scroll|overlay/.test(style.overflowY);
                if (!canScrollY || element.scrollHeight <= element.clientHeight + 2) continue;

                const before = element.scrollTop;
                const increment = Math.max(100, Math.floor(element.clientHeight * 0.6));
                element.scrollTop = Math.min(element.scrollHeight, before + increment);
                if (element.scrollTop > before + 1) moved = true;
            }

            const extent = elements.reduce((total, element) => total + element.scrollHeight + element.scrollWidth, 0);
            return { moved, extent };
        }).catch(() => ({ moved: false, extent: 0 }));

        await page.waitForTimeout(movement.moved ? 150 : 250);
        if (movement.moved) {
            stablePasses = 0;
            continue;
        }

        const countBeforeSettle = visited.size;
        if (await visitCurrentRows()) return { rowsVisited: visited.size, stopped: true };
        const settledExtent = await scope.evaluate(root => {
            const rootElement = root as HTMLElement;
            const documentScroller = document.scrollingElement as HTMLElement | null;
            const elements = Array.from(new Set([
                ...(documentScroller ? [documentScroller] : []),
                document.documentElement,
                document.body,
                rootElement,
                ...Array.from(rootElement.querySelectorAll<HTMLElement>("*"))
            ].filter((element): element is HTMLElement => !!element)));
            return elements.reduce((total, element) => total + element.scrollHeight + element.scrollWidth, 0);
        }).catch(() => movement.extent);

        if (visited.size > countBeforeSettle || settledExtent > movement.extent) {
            stablePasses = 0;
            continue;
        }

        stablePasses++;
        if (stablePasses >= 2) {
            return { rowsVisited: visited.size, stopped: false };
        }
    }

    throw new Error(`List row crawl exceeded ${maxScrollSteps} scroll steps without reaching a stable end.`);
}

export async function getPaginationMarker(page: Page, scope?: Locator): Promise<string> {
    const root = scope || await getListPaginationScope(page);
    const selectors = [
        ".p-paginator-current",
        ".p-paginator-page.p-highlight",
        ".p-paginator-page[aria-current='page']",
        ".mat-mdc-paginator-range-label",
        "[aria-current='page']"
    ];
    const markers: string[] = [];

    for (const selector of selectors) {
        const items = root.locator(selector);
        const count = await items.count().catch(() => 0);
        for (let index = 0; index < count; index++) {
            const item = items.nth(index);
            if (!(await item.isVisible().catch(() => false))) continue;
            const text = (await item.innerText().catch(() => "")).replace(/\s+/g, " ").trim();
            const aria = (await item.getAttribute("aria-label").catch(() => "")) || "";
            const current = (await item.getAttribute("aria-current").catch(() => "")) || "";
            const classes = (await item.getAttribute("class").catch(() => "")) || "";
            markers.push(`${selector}:${text}:${aria}:${current}:${classes}`);
        }
    }
    return markers.join("|");
}

export async function getListDataSignature(page: Page, scope?: Locator): Promise<string> {
    const root = scope || await getListPaginationScope(page);
    const rows = root.locator(LIST_ROW_SELECTOR);
    const rowText = (await rows.allInnerTexts().catch(() => [])).join("|").replace(/\s+/g, " ").trim();
    const rowKeys = await rows.evaluateAll(elements => elements.map(element => {
        const row = element as HTMLElement;
        return [row.id, row.dataset.id, row.dataset.key, row.getAttribute("aria-rowindex")]
            .filter(Boolean)
            .join(":");
    })).catch(() => [] as string[]);
    return `${rowKeys.join("|")}\n${rowText}`;
}

export const NEXT_PAGE_SELECTORS = [
    ".p-paginator-next",
    '[aria-label*="Next" i]',
    '[title*="Next" i]',
    ".mat-mdc-paginator-navigation-next"
];

export const PREVIOUS_PAGE_SELECTORS = [
    ".p-paginator-prev",
    '[aria-label*="Previous" i]',
    '[title*="Previous" i]',
    ".mat-mdc-paginator-navigation-previous"
];

export const FIRST_PAGE_SELECTORS = [
    ".p-paginator-first",
    '[aria-label*="First" i]'
];

export async function getEnabledPaginatorControl(page: Page, selectors: string[], scope?: Locator): Promise<Locator | undefined> {
    const root = scope || await getListPaginationScope(page);
    for (const selector of selectors) {
        const controls = root.locator(selector);
        const count = await controls.count().catch(() => 0);
        for (let index = 0; index < count; index++) {
            const control = controls.nth(index);
            if (!(await control.isVisible().catch(() => false))) continue;
            const disabled = await control.isDisabled().catch(() => false);
            const ariaDisabled = await control.getAttribute("aria-disabled").catch(() => null);
            const disabledAttribute = await control.getAttribute("disabled").catch(() => null);
            const classes = (await control.getAttribute("class").catch(() => "")) || "";
            if (disabled || disabledAttribute !== null || ariaDisabled === "true" || /p-disabled|mat-mdc-button-disabled/.test(classes)) continue;
            return control;
        }
    }
    return undefined;
}

export async function hasEnabledNextPage(page: Page): Promise<boolean> {
    await scrollCrawlList(page);
    const scope = await getListPaginationScope(page);
    return !!(await getEnabledPaginatorControl(page, NEXT_PAGE_SELECTORS, scope));
}

export async function nextPage(page: Page): Promise<boolean> {
    await scrollCrawlList(page);
    const scope = await getListPaginationScope(page);
    const button = await getEnabledPaginatorControl(page, NEXT_PAGE_SELECTORS, scope);
    if (!button) return false;

    const beforeMarker = await getPaginationMarker(page, scope);
    const beforeData = await getListDataSignature(page, scope);
    auditEvent({ phase: "LIST_PAGINATION", action: "NEXT_PAGE", status: "START", data: { beforeMarker }, url: page.url() });
    await button.click({ timeout: 10000 });
    try {
        await waitUntil(async () => {
            const markerChanged = (await getPaginationMarker(page)) !== beforeMarker;
            const rowsChanged = (await getListDataSignature(page, scope)) !== beforeData;
            return rowsChanged && (markerChanged || !beforeMarker);
        }, 30000, "the next registration-list page marker and rows to load");
    } catch {
        auditEvent({ phase: "LIST_PAGINATION", action: "NEXT_PAGE", status: "FAIL", data: { beforeMarker }, url: page.url() });
        throw new Error("The Next control was enabled and clicked, but both the page marker and registration rows did not confirm a new page. The control will not be clicked again automatically.");
    }
    await page.waitForTimeout(250);
    await waitForUi(page);
    const rows = await getVisibleRows(page);
    if (!(await rows.count().catch(() => 0))) {
        throw new Error("The paginator changed pages, but no visible registration rows loaded on the new page.");
    }
    console.log(`[LIST] Advanced to the next page. Current pagination marker: ${await getPaginationMarker(page) || "not exposed by the list"}.`);
    auditEvent({ phase: "LIST_PAGINATION", action: "NEXT_PAGE", status: "PASS", data: { afterMarker: await getPaginationMarker(page) }, url: page.url() });
    return true;
}

export interface StatusScanResult {
    handledMatch: boolean;
    pagesVisited: number;
    rowsScanned: number;
    matchingRows: number;
}

export async function scanStatusAcrossPages(
    page: Page,
    requiredStatus: string,
    scanName: string,
    onMatch: (row: Locator, pageNo: number, rowIndex: number, rowText: string) => Promise<boolean>
): Promise<StatusScanResult> {
    let pagesVisited = 0;
    let rowsScanned = 0;
    let matchingRows = 0;

    for (let pageNo = 1; pageNo <= MAX_PAGES; pageNo++) {
        pagesVisited = pageNo;
        await waitForUi(page);
        let pageMatches = 0;

        const crawled = await crawlCurrentListRows(page, async (row, rowIndex, rowText) => {
            const cells = row.locator(ModuleSelectors.S0012);
            let statusMatches = false;
            for (let cellIndex = 0; cellIndex < await cells.count().catch(() => 0); cellIndex++) {
                const cellText = (await cells.nth(cellIndex).innerText().catch(() => "")).replace(/\s+/g, " ").trim();
                if (cellText.toLowerCase() === requiredStatus.toLowerCase()) {
                    statusMatches = true;
                    break;
                }
            }
            if (!statusMatches) return false;

            pageMatches++;
            matchingRows++;
            auditEvent({
                phase: scanName,
                action: "STATUS_MATCH",
                status: "FOUND",
                data: { pageNo, rowIndex, requiredStatus, rowFingerprint: rowFingerprint(rowText) },
                url: page.url()
            });
            return onMatch(row, pageNo, rowIndex, rowText);
        });

        rowsScanned += crawled.rowsVisited;
        auditEvent({
            phase: scanName,
            action: "PAGE_SCANNED",
            status: "PASS",
            data: {
                pageNo,
                rowCount: crawled.rowsVisited,
                statusMatches: pageMatches,
                paginationMarker: await getPaginationMarker(page)
            },
            url: page.url()
        });
        console.log(`[LIST] ${scanName}: page=${pageNo}; rows=${crawled.rowsVisited}; exact status matches=${pageMatches}.`);

        if (crawled.stopped) {
            return { handledMatch: true, pagesVisited, rowsScanned, matchingRows };
        }

        if (pageNo === MAX_PAGES && await hasEnabledNextPage(page)) {
            throw new Error(`${scanName} reached the ${MAX_PAGES}-page safety limit while additional pages remain.`);
        }
        if (!(await nextPage(page))) break;
    }

    return { handledMatch: false, pagesVisited, rowsScanned, matchingRows };
}

export async function returnToFirstListPage(page: Page): Promise<void> {
    await scrollCrawlList(page);
    let scope = await getListPaginationScope(page);
    const first = await getEnabledPaginatorControl(page, FIRST_PAGE_SELECTORS, scope);
    if (first) {
        const beforeMarker = await getPaginationMarker(page, scope);
        const beforeData = await getListDataSignature(page, scope);
        auditEvent({ phase: "LIST_PAGINATION", action: "FIRST_PAGE", status: "START", data: { beforeMarker }, url: page.url() });
        await first.click({ timeout: 10000 });
        await waitUntil(async () => {
            const markerChanged = (await getPaginationMarker(page)) !== beforeMarker;
            const rowsChanged = (await getListDataSignature(page, scope)) !== beforeData;
            return rowsChanged && (markerChanged || !beforeMarker);
        }, 30000, "the first registration-list page marker and rows to load");
        await page.waitForTimeout(250);
        await waitForUi(page);
        if (!(await (await getVisibleRows(page)).count().catch(() => 0))) {
            throw new Error("The First control changed pages, but no visible registration rows loaded.");
        }
        auditEvent({ phase: "LIST_PAGINATION", action: "FIRST_PAGE", status: "PASS", data: { afterMarker: await getPaginationMarker(page) }, url: page.url() });
        return;
    }

    let hasFirstControl = false;
    for (const selector of FIRST_PAGE_SELECTORS) {
        const controls = scope.locator(selector);
        for (let index = 0; index < await controls.count().catch(() => 0); index++) {
            if (await controls.nth(index).isVisible().catch(() => false)) hasFirstControl = true;
        }
    }
    if (hasFirstControl) return;

    for (let step = 0; step < MAX_PAGES; step++) {
        scope = await getListPaginationScope(page);
        const previous = await getEnabledPaginatorControl(page, PREVIOUS_PAGE_SELECTORS, scope);
        if (!previous) return;
        const beforeMarker = await getPaginationMarker(page, scope);
        const beforeData = await getListDataSignature(page, scope);
        auditEvent({ phase: "LIST_PAGINATION", action: "PREVIOUS_PAGE", status: "START", data: { beforeMarker }, url: page.url() });
        await previous.click({ timeout: 10000 });
        await waitUntil(async () => {
            const markerChanged = (await getPaginationMarker(page)) !== beforeMarker;
            const rowsChanged = (await getListDataSignature(page, scope)) !== beforeData;
            return rowsChanged && (markerChanged || !beforeMarker);
        }, 30000, "the previous registration-list page marker and rows to load");
        await page.waitForTimeout(250);
        await waitForUi(page);
        if (!(await (await getVisibleRows(page)).count().catch(() => 0))) {
            throw new Error("The Previous control changed pages, but no visible registration rows loaded.");
        }
        auditEvent({ phase: "LIST_PAGINATION", action: "PREVIOUS_PAGE", status: "PASS", data: { afterMarker: await getPaginationMarker(page) }, url: page.url() });
        scope = await getListPaginationScope(page);
        if (!(await getEnabledPaginatorControl(page, PREVIOUS_PAGE_SELECTORS, scope))) return;
    }
    throw new Error(`Could not return to the first registration-list page within ${MAX_PAGES} previous-page clicks.`);
}

export async function openTargetEdit(page: Page): Promise<{ eligible: boolean; fingerprint?: string }> {
    const requiredStatus = "Registered with PRGI";
    const targetText = process.env.REVISE_REGISTRATION_MATCH?.trim() || "";
    let selectedFingerprint: string | undefined;
    const scan = await scanStatusAcrossPages(page, requiredStatus, "RECORD_SCAN", async (row, pageNo, rowIndex, rowText) => {
        if (targetText && !rowText.toLowerCase().includes(targetText.toLowerCase())) {
            console.log(`[REVISE] Skipping status match at page=${pageNo}, row=${rowIndex}; it does not match REVISE_REGISTRATION_MATCH.`);
            return false;
        }

        const identityFingerprint = await registrationIdentityFingerprint(row, requiredStatus);
        if (!identityFingerprint) {
            auditEvent({ phase: "RECORD_SCAN", action: "ROW_WITHOUT_STABLE_IDENTITY", status: "SKIP", data: { pageNo, rowIndex, requiredStatus, rowFingerprint: rowFingerprint(rowText) }, url: page.url() });
            return false;
        }

        const editButtons = row.locator(
            ModuleSelectors.S0013
        );
        let selectedEdit: Locator | undefined;
        for (let index = 0; index < await editButtons.count().catch(() => 0); index++) {
            const candidate = editButtons.nth(index);
            if (await candidate.isVisible().catch(() => false) && await candidate.isEnabled().catch(() => false)) {
                selectedEdit = candidate;
                break;
            }
        }

        if (!selectedEdit) {
            auditEvent({
                phase: "RECORD_SCAN",
                action: "MATCH_WITHOUT_EDIT_ICON",
                status: "SKIP",
                data: { pageNo, rowIndex, requiredStatus },
                url: page.url()
            });
            return false;
        }

        await selectedEdit.scrollIntoViewIfNeeded();
        await expect(selectedEdit, `Edit icon for row with status "${requiredStatus}"`).toBeVisible({ timeout: 10000 });
        await expect(selectedEdit).toBeEnabled();

        auditEvent({
            phase: "RECORD",
            action: "TARGET_RECORD_OPENED",
            status: "START",
            data: { pageNo, rowIndex, requiredStatus, rowFingerprint: rowFingerprint(rowText), registrationFingerprint: identityFingerprint, targetConfigured: !!targetText },
            url: page.url()
        });
        await selectedEdit.click({ timeout: 15000 });
        await waitForUi(page);
        await waitUntil(async () => {
            const heading = page.getByText(/^Select the Option to Change$/i);
            let visibleHeadingCount = 0;
            for (let index = 0; index < await heading.count().catch(() => 0); index++) {
                if (await heading.nth(index).isVisible().catch(() => false)) visibleHeadingCount++;
            }

            const priceOptions = page.getByRole("checkbox", { name: /^Price Details$/i });
            let visiblePriceOptionCount = 0;
            for (let index = 0; index < await priceOptions.count().catch(() => 0); index++) {
                if (await priceOptions.nth(index).isVisible().catch(() => false)) visiblePriceOptionCount++;
            }

            const submitButtons = page.getByRole("button", { name: /^Submit$/i });
            let enabledSubmitCount = 0;
            for (let index = 0; index < await submitButtons.count().catch(() => 0); index++) {
                const button = submitButtons.nth(index);
                if (await button.isVisible().catch(() => false) && await button.isEnabled().catch(() => false)) {
                    enabledSubmitCount++;
                }
            }

            return visibleHeadingCount === 1 && visiblePriceOptionCount === 1 && enabledSubmitCount === 1;
        }, 30000, "the selected registration's revision options with one Price Details checkbox and Submit button");
        auditEvent({
            phase: "RECORD",
            action: "TARGET_RECORD_OPENED",
            status: "PASS",
            data: { pageNo, rowIndex, requiredStatus, entryState: "revision-options-dialog", rowFingerprint: rowFingerprint(rowText), registrationFingerprint: identityFingerprint },
            url: page.url()
        });
        selectedFingerprint = identityFingerprint;
        console.log(`[REVISE] Opened verified registration with status "${requiredStatus}" and confirmed the revision-options dialog.`);
        return true;
    });

    if (scan.handledMatch) return { eligible: true, fingerprint: selectedFingerprint };

    auditEvent({
        phase: "RECORD_SCAN",
        action: "SCAN_COMPLETE",
        status: "SKIP",
        data: {
            requiredStatus,
            targetConfigured: !!targetText,
            scannedRows: scan.rowsScanned,
            matchingStatusRows: scan.matchingRows,
            pagesVisited: scan.pagesVisited
        },
        url: page.url()
    });

    console.log(
        `[REVISE] No eligible row found for status "${requiredStatus}". Rows scanned=${scan.rowsScanned}; matching rows=${scan.matchingRows}; pages visited=${scan.pagesVisited}. The Price Details flow will be skipped.`
    );
    return { eligible: false };
}

export async function chooseRevisionOption(page: Page): Promise<void> {
    const optionName = process.env.REVISE_OPTION?.trim() || "Price Details";
    if (!optionName) {
        throw new Error("REVISE_OPTION is required. Set it to the exact revision option displayed by the form.");
    }

    const escaped = optionName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const exactPattern = new RegExp(`^\\s*${escaped}\\s*$`, "i");
    auditEvent({ phase: "REVISION_OPTION", action: "SELECT", status: "START", data: { optionName }, url: page.url() });

    const selectOptions = page.locator(ModuleSelectors.S0014);
    const matchingSelects: Locator[] = [];
    for (let i = 0; i < await selectOptions.count(); i++) {
        const control = selectOptions.nth(i);
        const label = [
            await control.getAttribute("aria-label").catch(() => ""),
            await control.getAttribute("formcontrolname").catch(() => ""),
            await control.getAttribute("name").catch(() => "")
        ].join(" ");
        if (/revision|change|option|type/i.test(label)) matchingSelects.push(control);
    }

    if (matchingSelects.length > 1) {
        throw new Error(`Revision option selection is ambiguous: found ${matchingSelects.length} visible change/type controls.`);
    }
    if (matchingSelects.length === 1) {
        const control = matchingSelects[0];
        await expect(control, "Revision type control").toBeEnabled();
        if (await control.evaluate(el => el.tagName.toLowerCase() === "select").catch(() => false)) {
            await control.selectOption({ label: optionName });
            const selectedLabel = (await control.locator(ModuleSelectors.S0015).innerText().catch(() => "")).trim();
            if (selectedLabel.toLowerCase() !== optionName.toLowerCase()) {
                throw new Error(`Native revision selector did not retain the exact option "${optionName}".`);
            }
            auditEvent({ phase: "REVISION_OPTION", action: "SELECT", status: "PASS", data: { optionName, method: "native-select" }, url: page.url() });
            return;
        }

        await control.click();
        const options = page.getByRole("option", { name: exactPattern });
        const visibleOptions: Locator[] = [];
        for (let i = 0; i < await options.count(); i++) {
            const option = options.nth(i);
            if (await option.isVisible().catch(() => false) && await option.isEnabled().catch(() => false)) visibleOptions.push(option);
        }
        if (visibleOptions.length !== 1) throw new Error(`Expected one enabled visible revision option named "${optionName}", found ${visibleOptions.length}.`);
        const option = visibleOptions[0];
        await option.click();
        await expect(control).toContainText(exactPattern);
        auditEvent({ phase: "REVISION_OPTION", action: "SELECT", status: "PASS", data: { optionName, method: "material-select" }, url: page.url() });
        return;
    }

    const radioCandidates = page.getByRole("radio", { name: exactPattern });
    const visibleRadios: Locator[] = [];
    for (let i = 0; i < await radioCandidates.count(); i++) {
        const radio = radioCandidates.nth(i);
        if (await radio.isVisible().catch(() => false)) visibleRadios.push(radio);
    }
    if (visibleRadios.length > 1) throw new Error(`Revision option "${optionName}" matches multiple visible radio controls.`);
    if (visibleRadios.length === 1) {
        const radio = visibleRadios[0];
        await expect(radio).toBeEnabled();
        await radio.check();
        await expect(radio).toBeChecked();
        auditEvent({ phase: "REVISION_OPTION", action: "SELECT", status: "PASS", data: { optionName, method: "radio" }, url: page.url() });
        return;
    }

    const checkboxCandidates = page.getByRole("checkbox", { name: exactPattern });
    const visibleCheckboxes: Locator[] = [];
    for (let i = 0; i < await checkboxCandidates.count(); i++) {
        const checkbox = checkboxCandidates.nth(i);
        if (await checkbox.isVisible().catch(() => false)) visibleCheckboxes.push(checkbox);
    }
    if (visibleCheckboxes.length > 1) throw new Error(`Revision option "${optionName}" matches multiple visible checkbox controls.`);
    if (visibleCheckboxes.length === 1) {
        const checkbox = visibleCheckboxes[0];
        await expect(checkbox).toBeEnabled();
        await checkbox.check();
        await expect(checkbox).toBeChecked();
        auditEvent({ phase: "REVISION_OPTION", action: "SELECT", status: "PASS", data: { optionName, method: "checkbox" }, url: page.url() });
        return;
    }

    const textMatches = page.getByText(exactPattern);
    const visibleTexts: Locator[] = [];
    for (let i = 0; i < await textMatches.count(); i++) {
        const text = textMatches.nth(i);
        if (await text.isVisible().catch(() => false)) visibleTexts.push(text);
    }
    if (visibleTexts.length > 1) throw new Error(`Revision option text "${optionName}" is ambiguous across ${visibleTexts.length} visible matches.`);
    if (visibleTexts.length === 1) {
        const text = visibleTexts[0];
        const clickable = text.locator(ModuleSelectors.S0016);
        if (await clickable.count() === 1 && await clickable.isVisible().catch(() => false)) {
            await clickable.click();
            const checked = await clickable.getAttribute("aria-checked").catch(() => null);
            if (checked === "false") throw new Error(`Revision option "${optionName}" remained unchecked after click.`);
            auditEvent({ phase: "REVISION_OPTION", action: "SELECT", status: "PASS", data: { optionName, method: "label" }, url: page.url() });
            return;
        }
    }

    throw new Error(`Revision option "${optionName}" could not be matched to a visible select, radio, checkbox, or labeled control. No guessed option was selected.`);
}

export async function checkPriceDetails(page: Page): Promise<void> {
    const checkboxCandidates = page.getByRole("checkbox", { name: /^Price Details$/i });
    const visibleCheckboxes: Locator[] = [];
    for (let index = 0; index < await checkboxCandidates.count().catch(() => 0); index++) {
        const checkbox = checkboxCandidates.nth(index);
        if (await checkbox.isVisible().catch(() => false)) visibleCheckboxes.push(checkbox);
    }
    if (visibleCheckboxes.length !== 1) {
        throw new Error(`Expected exactly one visible Price Details checkbox, found ${visibleCheckboxes.length}. No revision values were changed.`);
    }
    const checkbox = visibleCheckboxes[0];

    await expect(
        checkbox,
        "Price Details checkbox must be visible"
    ).toBeVisible({ timeout: 20000 });
    await expect(checkbox, "Price Details checkbox must be enabled").toBeEnabled();

    const isChecked = async (): Promise<boolean> => checkbox.isChecked().catch(async () => {
        const ariaChecked = await checkbox.getAttribute("aria-checked").catch(() => null);
        if (ariaChecked !== null) return ariaChecked === "true";
        const className = await checkbox.getAttribute("class").catch(() => "") || "";
        return /(?:^|\s)(?:checked|mat-mdc-checkbox-checked)(?:\s|$)/i.test(className);
    });

    const checkedBefore = await isChecked();
    auditEvent({ phase: "PRICE_DETAILS_OPTION", action: "CHECKBOX", status: "START", data: { alreadyChecked: checkedBefore }, url: page.url() });
    if (!checkedBefore) {
        await checkbox.check();
    }

    await expect.poll(isChecked, { timeout: 5000 }).toBe(true);
    auditEvent({ phase: "PRICE_DETAILS_OPTION", action: "CHECKBOX", status: "PASS", url: page.url() });
}

export async function fillRequiredOtherSpecifier(page: Page, registrationFingerprint?: string): Promise<void> {
    const field = page.locator(ModuleSelectors.S0017);
    const replacementValue = process.env.OTHER_SPECIFIER_VALUE || "Other";
    const count = await field.count();

    if (count === 0) {
        console.log("[REVISE] Other Specifier is not shown for this registration; skipping it.");
        auditEvent({ phase: "OTHER_SPECIFIER", action: "FIELD_NOT_RENDERED", status: "SKIP", data: { registrationFingerprint }, url: page.url() });
        return;
    }

    if (count > 1) {
        const diagnostics = await page.locator(ModuleSelectors.S0018).evaluateAll(inputs => inputs.map(input => ({
            id: input.id,
            visible: !!(input as HTMLElement).getClientRects().length,
            disabled: (input as HTMLInputElement).disabled,
            readOnly: (input as HTMLInputElement).readOnly
        })));
        console.log("[REVISE] Other Specifier diagnostics:", JSON.stringify(diagnostics));
        throw new Error(`Expected at most one visible input[formcontrolname="otherSpecifier"], found ${count}. Final submission blocked.`);
    }

    await expect(field, "Other Specifier input").toBeVisible({ timeout: 10000 });
    await expect(field, "Other Specifier input must be editable").toBeEditable();

    const previousValue = await field.inputValue();
    auditEvent({ phase: "OTHER_SPECIFIER", action: "FIELD_UPDATE", status: "START", data: { wasAlreadyCorrect: previousValue.trim() === replacementValue, registrationFingerprint }, url: page.url() });
    if (previousValue.trim() !== replacementValue) {
        await field.fill(replacementValue);
        await field.press("Tab");
    }

    await expect.poll(async () => (await field.inputValue()).trim(), { timeout: 5000 }).toBe(replacementValue);

    const actualValue = (await field.inputValue()).trim();
    const errorMessages = await field.locator(ModuleSelectors.S0020)
        .locator(ModuleSelectors.S0019)
        .allInnerTexts()
        .catch(() => []);

    if (actualValue !== replacementValue) {
        throw new Error(`Other Specifier expected "${replacementValue}", but contains "${actualValue}". Final submission blocked.`);
    }

    if (errorMessages.length > 0) {
        throw new Error(`Other Specifier validation failed: ${errorMessages.join(" | ")}. Final submission blocked.`);
    }

    console.log(`[REVISE] PASS Other Specifier updated and validated (${actualValue.length} characters).`);
    auditEvent({
        phase: "OTHER_SPECIFIER",
        action: "FIELD_UPDATE",
        status: "PASS",
        data: { wasAlreadyCorrect: previousValue.trim() === actualValue, valueLength: actualValue.length, registrationFingerprint },
        url: page.url()
    });
}

export async function submitFirstStep(page: Page): Promise<void> {
    const submitButtons = page.getByRole("button", {
        name: /^\s*Submit\s*$/i
    });

    const visibleSubmitButtons: Locator[] = [];
    const submitCount = await submitButtons.count();

    for (let i = 0; i < submitCount; i++) {
        const button = submitButtons.nth(i);

        if (
            await button.isVisible().catch(() => false) &&
            await button.isEnabled().catch(() => false)
        ) {
            visibleSubmitButtons.push(button);
        }
    }

    if (visibleSubmitButtons.length !== 1) {
        throw new Error(`Expected exactly one visible, enabled Submit button for the first step, found ${visibleSubmitButtons.length}. No Submit button was clicked.`);
    }

    const firstSubmit = visibleSubmitButtons[0];
    await firstSubmit.scrollIntoViewIfNeeded();

    const beforeUrl = page.url();
    const beforeBody = (await page.locator(ModuleSelectors.S0004).innerText().catch(() => ""))
        .replace(/\s+/g, " ")
        .slice(-4000);
    const priceFields = page.locator(
        ModuleSelectors.S0021
    );
    const beforePriceFieldCount = await priceFields.count().catch(() => 0);
    let beforeEditablePriceFieldCount = 0;
    for (let index = 0; index < beforePriceFieldCount; index++) {
        if (await priceFields.nth(index).isEnabled().catch(() => false)) beforeEditablePriceFieldCount++;
    }

    auditEvent({ phase: "INITIAL_SUBMIT", action: "CLICK", status: "START", url: beforeUrl });
    await firstSubmit.click();

    const deadline = Date.now() + 45000;
    let acknowledged = false;
    let transitions = 0;

    const visibleDialogs = page.locator(
        ModuleSelectors.S0022
    );

    const getVisibleText = async (locator: Locator): Promise<string> =>
        (await locator.innerText().catch(() => ""))
            .replace(/\s+/g, " ")
            .trim();

    const clickDialogButton = async (
        dialog: Locator,
        selectors: string[],
        description: string
    ): Promise<boolean> => {
        for (const selector of selectors) {
            const buttons = dialog.locator(selector);

            for (let i = await buttons.count() - 1; i >= 0; i--) {
                const button = buttons.nth(i);

                if (
                    await button.isVisible().catch(() => false) &&
                    await button.isEnabled().catch(() => false)
                ) {
                    await button.click({ timeout: 5000 });
                    console.log(`[REVISE] Handled dialog action: ${description}`);
                    auditEvent({ phase: "INITIAL_SUBMIT", action: "DIALOG_ACTION", status: "PASS", data: { description, button: (await button.innerText().catch(() => "")).replace(/\s+/g, " ").trim() }, url: page.url() });
                    await page.waitForTimeout(300);
                    return true;
                }
            }
        }

        return false;
    };

    while (Date.now() < deadline) {
        const errors = page.locator(
            ModuleSelectors.S0023
        );

        const errorTexts = (await errors.allInnerTexts().catch(() => []))
            .map(text => text.replace(/\s+/g, " ").trim())
            .filter(Boolean);

        const dialogsCount = await visibleDialogs.count().catch(() => 0);

        if (dialogsCount > 0) {
            const dialog = visibleDialogs.last();
            const dialogText = await getVisibleText(dialog);

            if (
                /required field|validation failed|invalid input|please correct|mandatory field/i.test(dialogText)
            ) {
                throw new Error(
                    `Submit was blocked by form validation: ${dialogText}`
                );
            }

            const acceptButton = dialog.locator(
                ModuleSelectors.S0024
            ).last();

            if (
                await acceptButton.isVisible().catch(() => false) &&
                await acceptButton.isEnabled().catch(() => false)
            ) {
                const acceptText = await getVisibleText(acceptButton);

                if (/^(yes|ok|submit|continue|confirm)$/i.test(acceptText)) {
                    auditEvent({ phase: "INITIAL_SUBMIT", action: "CONFIRMATION_ACCEPT", status: "START", data: { label: acceptText }, url: page.url() });
                    await acceptButton.click({ timeout: 5000 });
                    auditEvent({ phase: "INITIAL_SUBMIT", action: "CONFIRMATION_ACCEPT", status: "PASS", data: { label: acceptText }, url: page.url() });
                    transitions++;
                    await page.waitForTimeout(300);
                    continue;
                }
            }

            const acknowledgedInDialog = await clickDialogButton(
                dialog,
                [
                    'button:has-text("Acknowledge")',
                    'button:has-text("OK")',
                    'button:has-text("Got it")',
                    'button:has-text("Continue")'
                ],
                "dialog acknowledgement"
            );

            if (acknowledgedInDialog) {
                acknowledged = true;
                transitions++;
                continue;
            }

            const rejectButton = dialog.locator(
                ModuleSelectors.S0025
            );

            if (
                await rejectButton.isVisible().catch(() => false) &&
                /confirm|submit|proceed|continue/i.test(dialogText)
            ) {
                throw new Error(
                    `Confirmation dialog requires investigation; refusing to click Reject. Dialog: ${dialogText}`
                );
            }

            const closeButton = dialog.locator(
                ModuleSelectors.S0026
            ).last();

            if (
                await closeButton.isVisible().catch(() => false) &&
                !/confirm|submit|proceed|continue/i.test(dialogText)
            ) {
                await closeButton.click({ timeout: 5000 });
                transitions++;
                await page.waitForTimeout(300);
                continue;
            }

            throw new Error(
                `An unhandled dialog appeared after Submit. Dialog text: ${dialogText || "(empty)"}. No blind action was taken.`
            );
        }

        const acknowledgeButton = page.getByRole("button", {
            name: /^\s*Acknowledge\s*$/i
        }).last();

        if (
            await acknowledgeButton.isVisible().catch(() => false) &&
            await acknowledgeButton.isEnabled().catch(() => false)
        ) {
            auditEvent({ phase: "INITIAL_SUBMIT", action: "ACKNOWLEDGE", status: "START", url: page.url() });
            await acknowledgeButton.click({ timeout: 5000 });
            auditEvent({ phase: "INITIAL_SUBMIT", action: "ACKNOWLEDGE", status: "PASS", url: page.url() });
            acknowledged = true;
            transitions++;
            await page.waitForTimeout(300);
            continue;
        }

        if (errorTexts.length) {
            throw new Error(
                `Submit produced visible validation errors: ${errorTexts.join(" | ")}`
            );
        }

        const priceFieldCount = await priceFields.count().catch(() => 0);
        let editablePriceFieldCount = 0;
        for (let index = 0; index < priceFieldCount; index++) {
            const field = priceFields.nth(index);
            if (await field.isEnabled().catch(() => false) && await field.getAttribute("readonly").catch(() => null) === null) {
                editablePriceFieldCount++;
            }
        }
        const otherSpecifier = page.locator(
            ModuleSelectors.S0017
        );

        const otherSpecifierVisible =
            await otherSpecifier.first().isVisible().catch(() => false);

        const body = (await page.locator(ModuleSelectors.S0004).innerText().catch(() => ""))
            .replace(/\s+/g, " ")
            .slice(-4000);

        const bodyChanged = body !== beforeBody;
        const routeChanged = page.url() !== beforeUrl;

        const requiredPriceFieldsPresent = priceFieldCount >= PRICE_DETAILS_VALUES.length;
        const requiredPriceFieldsEditable = editablePriceFieldCount >= PRICE_DETAILS_VALUES.length;
        const priceStepAdvanced = requiredPriceFieldsPresent && requiredPriceFieldsEditable &&
            (priceFieldCount > beforePriceFieldCount || editablePriceFieldCount > beforeEditablePriceFieldCount || acknowledged || routeChanged || bodyChanged);

        if (priceStepAdvanced) {
            await waitForUi(page);

            auditEvent({
                phase: "INITIAL_SUBMIT",
                action: "NEXT_STATE_DETECTED",
                status: "PASS",
                data: {
                    transitions,
                    acknowledged,
                    priceFieldCount,
                    editablePriceFieldCount,
                    otherSpecifierVisible,
                    routeChanged
                },
                url: page.url()
            });
            auditEvent({ phase: "INITIAL_SUBMIT", action: "CLICK", status: "PASS", data: { transitions, beforePriceFieldCount, beforeEditablePriceFieldCount, priceFieldCount, editablePriceFieldCount }, url: page.url() });

            console.log(
                `[REVISE] Initial Submit state detected. Transitions=${transitions}; Price fields=${priceFieldCount}; Other Specifier visible=${otherSpecifierVisible}.`
            );

            return;
        }

        await page.waitForTimeout(250);
    }

    const finalBody = (await page.locator(ModuleSelectors.S0004).innerText().catch(() => ""))
        .replace(/\s+/g, " ")
        .slice(-5000);

    throw new Error(
        `Submit did not reach a recognized next state within 45 seconds. URL before=${beforeUrl}; URL after=${page.url()}; transitions=${transitions}; page text=${finalBody}`
    );
}

export const DEFAULT_NUMERIC_VALUE = process.env.PRICE_NUMERIC_VALUE || "100";

export const PRICE_DETAILS_VALUES: Array<{ controlName: string; value: string; name: string }> = [
    { controlName: "retailPrice", value: process.env.PRICE_RETAIL_VALUE || "125", name: "Retail price (INR)" },
    { controlName: "annualSubscription", value: process.env.PRICE_ANNUAL_SUBSCRIPTION_VALUE || "500", name: "Annual subscription (INR)" },
    { controlName: "freeDistribution", value: process.env.PRICE_FREE_DISTRIBUTION_VALUE || DEFAULT_NUMERIC_VALUE, name: "Free Distribution (Qty.)" },
    { controlName: "monthlySubscription", value: process.env.PRICE_MONTHLY_SUBSCRIPTION_VALUE || "500", name: "Monthly subscription (INR)" },
];

export const OPTIONAL_OTHER_PRICE = {
    controlName: "otherPrice",
    value: process.env.PRICE_OTHER_VALUE || DEFAULT_NUMERIC_VALUE,
    name: "Other specifier (INR)"
};

export async function locatePriceField(page: Page, controlName: string, fieldName: string): Promise<Locator> {
    const selector = `input[formcontrolname="${controlName}"]:visible, textarea[formcontrolname="${controlName}"]:visible`;
    const fields = page.locator(selector);
    const count = await fields.count();
    const editable: Locator[] = [];

    for (let i = 0; i < count; i++) {
        const field = fields.nth(i);
        const visible = await field.isVisible().catch(() => false);
        const enabled = await field.isEnabled().catch(() => false);
        const readOnly = await field.getAttribute("readonly").catch(() => null);
        if (visible && enabled && readOnly === null) editable.push(field);
    }

    if (editable.length !== 1) {
        const diagnostics = await page.locator(`input[formcontrolname="${controlName}"], textarea[formcontrolname="${controlName}"]`).evaluateAll(elements => elements.map((element, index) => {
            const field = element as HTMLInputElement | HTMLTextAreaElement;
            const style = window.getComputedStyle(field);
            return {
                index,
                tag: field.tagName,
                id: field.id,
                formcontrolname: field.getAttribute("formcontrolname"),
                visible: style.display !== "none" && style.visibility !== "hidden" && field.getClientRects().length > 0,
                disabled: field.disabled,
                readOnly: field.readOnly
            };
        }));
        console.log(`[REVISE] Field diagnostics for "${fieldName}" (${controlName}):`, JSON.stringify(diagnostics));
        throw new Error(`Expected exactly one visible editable field with formcontrolname="${controlName}" for "${fieldName}", found ${editable.length}. No final Submit was clicked.`);
    }

    return editable[0];
}

export async function locateOptionalPriceField(page: Page, controlName: string, fieldName: string, registrationFingerprint?: string): Promise<Locator | undefined> {
    const allFields = page.locator(`input[formcontrolname="${controlName}"], textarea[formcontrolname="${controlName}"]`);
    const count = await allFields.count().catch(() => 0);
    const visibleEditable: Locator[] = [];

    for (let index = 0; index < count; index++) {
        const field = allFields.nth(index);
        if (!(await field.isVisible().catch(() => false))) continue;
        if (!(await field.isEnabled().catch(() => false))) {
            throw new Error(`Optional Price Details field "${fieldName}" is visible but disabled.`);
        }
        if (await field.getAttribute("readonly").catch(() => null) !== null) {
            throw new Error(`Optional Price Details field "${fieldName}" is visible but read-only.`);
        }
        visibleEditable.push(field);
    }

    if (visibleEditable.length > 1) {
        throw new Error(`Expected at most one visible optional field for "${fieldName}", found ${visibleEditable.length}. Final submission blocked.`);
    }
    if (visibleEditable.length === 0) {
        console.log(`[REVISE] Optional Price Details field "${fieldName}" is not rendered; skipping it.`);
        auditEvent({ phase: "PRICE_DETAILS", action: "OPTIONAL_FIELD_NOT_RENDERED", status: "SKIP", data: { field: fieldName, controlName, registrationFingerprint }, url: page.url() });
        return undefined;
    }

    return visibleEditable[0];
}

export async function fillPriceDetails(page: Page, registrationFingerprint?: string): Promise<number> {
    const targets: Array<{ item: { controlName: string; value: string; name: string }; field: Locator }> = [];

    for (const item of PRICE_DETAILS_VALUES) {
        const field = await locatePriceField(page, item.controlName, item.name);
        const currentHandle = await field.elementHandle();
        if (!currentHandle) {
            throw new Error(`Price Details field "${item.name}" became unavailable before any values were changed.`);
        }

        for (const existing of targets) {
            const existingHandle = await existing.field.elementHandle();
            if (existingHandle) {
                const sameElement = await currentHandle.evaluate((element, other) => element === other, existingHandle).catch(() => false);
                await existingHandle.dispose().catch(() => undefined);
                if (sameElement) {
                    await currentHandle.dispose().catch(() => undefined);
                    throw new Error(`Price Details fields "${existing.item.name}" and "${item.name}" resolve to the same input. No Price Details values were changed.`);
                }
            }
        }

        await currentHandle.dispose().catch(() => undefined);
        targets.push({ item, field });
    }

    const otherPriceField = await locateOptionalPriceField(page, OPTIONAL_OTHER_PRICE.controlName, OPTIONAL_OTHER_PRICE.name, registrationFingerprint);
    if (otherPriceField) targets.push({ item: OPTIONAL_OTHER_PRICE, field: otherPriceField });

    let updatedCount = 0;

    for (const { item, field } of targets) {
        await expect(field, `Price Details field "${item.name}"`).toBeVisible({ timeout: 10000 });
        await expect(field, `Price Details field "${item.name}" must be editable`).toBeEditable();

        const previous = (await field.inputValue()).trim();
        if (previous !== item.value) {
            await field.fill(item.value);
            await field.press("Tab");
        }

        await expect.poll(async () => (await field.inputValue()).trim(), {
            timeout: 5000,
            message: `Price Details field "${item.name}" should retain value "${item.value}"`
        }).toBe(item.value);

        const actual = (await field.inputValue()).trim();
        const numericActual = Number(actual.replace(/[^0-9.-]/g, ""));
        const numericExpected = Number(item.value.replace(/[^0-9.-]/g, ""));

        if (!Number.isFinite(numericActual) || numericActual !== numericExpected) {
            throw new Error(`Price Details field "${item.name}" expected numeric value "${item.value}", but contains "${actual}". Final submission blocked.`);
        }

        console.log(`[REVISE] Price Details verified "${item.name}" (${item.controlName}): "${previous}" -> "${actual}"`);
        auditEvent({
            phase: "PRICE_DETAILS",
            action: "FIELD_UPDATED",
            status: "PASS",
            data: { field: item.name, controlName: item.controlName, previous, actual, registrationFingerprint },
            url: page.url()
        });
        updatedCount++;
    }

    if (updatedCount !== targets.length) {
        throw new Error(`Price Details verification incomplete: ${updatedCount}/${targets.length}. Final submission blocked.`);
    }

    console.log(`[REVISE] PASS Price Details fields updated and verified: ${updatedCount}/${targets.length}`);
    return updatedCount;
}

export async function validateForm(page: Page, registrationFingerprint?: string): Promise<void> {
    auditEvent({ phase: "FORM_VALIDATION", action: "VALIDATE", status: "START", data: { registrationFingerprint }, url: page.url() });
    const invalid = page.locator(
        ModuleSelectors.S0027
    );
    const invalidCount = await invalid.count().catch(() => 0);
    const invalidVisible: string[] = [];

    for (let i = 0; i < invalidCount; i++) {
        const item = invalid.nth(i);
        if (!(await item.isVisible().catch(() => false))) continue;
        const description = [
            await item.getAttribute("aria-label").catch(() => ""),
            await item.getAttribute("formcontrolname").catch(() => ""),
            await item.getAttribute("name").catch(() => ""),
            await item.getAttribute("placeholder").catch(() => ""),
            await item.getAttribute("class").catch(() => "")
        ].filter(Boolean).join(" | ");
        invalidVisible.push(description || `invalid control ${i + 1}`);
    }

    const errorMessages = page.locator(
        ModuleSelectors.S0028
    );
    const errorCount = await errorMessages.count().catch(() => 0);
    const errors: string[] = [];
    for (let i = 0; i < errorCount; i++) {
        const text = (await errorMessages.nth(i).innerText().catch(() => "")).trim();
        if (text) errors.push(text);
    }

    if (invalidVisible.length || errors.length) {
        const message = redact(`Form validation failed. Invalid controls: ${invalidVisible.join("; ")}. Messages: ${errors.join("; ")}`);
        auditEvent({ phase: "FORM_VALIDATION", action: "VALIDATE", status: "FAIL", data: { invalidControls: invalidVisible.length, errorCount: errors.length, registrationFingerprint, message }, url: page.url() });
        throw new Error(message);
    }
    auditEvent({ phase: "FORM_VALIDATION", action: "VALIDATE", status: "PASS", data: { registrationFingerprint }, url: page.url() });
}

export async function finalSubmitAndVerify(page: Page, registrationFingerprint?: string): Promise<void> {
    await validateForm(page, registrationFingerprint);

    const buttons = page.getByRole("button", {
        name: /^\s*Submit\s*$/i
    });

    const count = await buttons.count();

    if (count === 0) {
        throw new Error("Final Submit button was not found.");
    }

    const enabledButtons: Locator[] = [];

    for (let i = 0; i < count; i++) {
        const candidate = buttons.nth(i);

        if (
            await candidate.isVisible().catch(() => false) &&
            await candidate.isEnabled().catch(() => false)
        ) {
            enabledButtons.push(candidate);
        }
    }

    if (enabledButtons.length !== 1) {
        throw new Error(`Expected exactly one visible enabled Submit button for final submission, found ${enabledButtons.length}. No Submit button was clicked.`);
    }

    const finalButton = enabledButtons[0];

    await page.evaluate(() => {
        window.scrollTo({
            top: document.body.scrollHeight,
            behavior: "auto"
        });
    });

    await finalButton.scrollIntoViewIfNeeded();

    const beforeUrl = page.url();
    const beforeBody = (
        await page.locator(ModuleSelectors.S0004).innerText().catch(() => "")
    ).replace(/\s+/g, " ").slice(-3000);

    for (const candidatePage of page.context().pages()) {
        if (candidatePage.isClosed()) continue;
        const existingConfirmation = candidatePage.locator(ModuleSelectors.S0029);
        if (await existingConfirmation.count().catch(() => 0) > 0) {
            throw new Error("A confirmation dialog was already open before final Submit. No button was clicked; close or investigate the existing dialog first.");
        }
    }

    auditEvent({
        phase: "FINAL_SUBMIT",
        action: "CLICK",
        status: "START",
        url: beforeUrl,
        data: { registrationFingerprint }
    });
    await finalButton.click();
    auditEvent({ phase: "FINAL_SUBMIT", action: "CLICK", status: "PASS", url: page.url(), data: { registrationFingerprint } });

    let confirmationPage: Page | undefined;

    await waitUntil(
        async () => {
            for (const candidatePage of page.context().pages()) {
                if (candidatePage.isClosed()) {
                    continue;
                }

                const acceptButton = candidatePage.locator(
                    ModuleSelectors.S0029
                );

                if (
                    await acceptButton.count().catch(() => 0) > 0 &&
                    await acceptButton.last().isEnabled().catch(() => false)
                ) {
                    confirmationPage = candidatePage;
                    return true;
                }
            }

            return false;
        },
        20000,
        "Visible enabled PrimeNG confirmation Yes button"
    );

    if (!confirmationPage || confirmationPage.isClosed()) {
        throw new Error(
            "The confirmation popup was not found after clicking final Submit."
        );
    }

    const confirmationDialog = confirmationPage
        .locator(ModuleSelectors.S0030)
        .filter({
            has: confirmationPage.locator(
                ModuleSelectors.S0029
            )
        })
        .last();

    const yesButton = confirmationPage.locator(
        ModuleSelectors.S0029
    ).last();

    const visibleAcceptCount = await confirmationPage.locator(ModuleSelectors.S0029).count();
    if (visibleAcceptCount !== 1) {
        throw new Error(`Expected exactly one visible confirmation accept button, found ${visibleAcceptCount}. No confirmation button was clicked.`);
    }

    await expect(yesButton).toBeVisible({
        timeout: 10000
    });

    await expect(yesButton).toBeEnabled();

    const yesLabel = (
        await yesButton.locator(
            ModuleSelectors.S0031
        ).innerText()
    ).trim();

    if (yesLabel.toLowerCase() !== "yes") {
        throw new Error(
            `Confirmation accept button label was "${yesLabel}", not "Yes".`
        );
    }

    auditEvent({
        phase: "FINAL_SUBMIT",
        action: "CONFIRM_YES",
        status: "START",
        url: confirmationPage.url(),
        data: { registrationFingerprint }
    });

    await yesButton.scrollIntoViewIfNeeded();
    await yesButton.click();

    await expect(yesButton).toBeHidden({
        timeout: 15000
    });

    if (await confirmationDialog.count().catch(() => 0) > 0) {
        await expect(confirmationDialog).toBeHidden({
            timeout: 15000
        }).catch(() => undefined);
    }

    await waitForUi(confirmationPage).catch(() => undefined);

    auditEvent({
        phase: "FINAL_SUBMIT",
        action: "CONFIRM_YES",
        status: "PASS",
        url: confirmationPage.url(),
        data: { registrationFingerprint }
    });

    console.log(
        "[REVISE] Clicked the PrimeNG Yes/Accept button successfully."
    );

    const successPattern = /success|submitted|updated|saved|completed/i;
    let explicitSuccess = false;
    let listReturned = false;

    try {
        await expect.poll(
            async () => {
                for (const candidatePage of page.context().pages()) {
                    if (candidatePage.isClosed()) {
                        continue;
                    }

                    const success = candidatePage.locator(
                        ModuleSelectors.S0032
                    );

                    const successCount = await success.count().catch(() => 0);

                    for (let i = 0; i < successCount; i++) {
                        const message = (
                            await success.nth(i).innerText().catch(() => "")
                        ).trim();

                        if (successPattern.test(message)) {
                            explicitSuccess = true;
                            return true;
                        }
                    }

                    if (candidatePage.url() === beforeUrl || !/revise-registration\/list/i.test(candidatePage.url())) {
                        continue;
                    }

                    const headingVisible = await candidatePage
                        .getByRole("heading", { name: /^Revise Registration$/i })
                        .isVisible().catch(() => false);
                    const statusColumnVisible = await candidatePage
                        .getByRole("columnheader", { name: /^Status$/i })
                        .isVisible().catch(() => false);
                    const actionColumnVisible = await candidatePage
                        .getByRole("columnheader", { name: /^Action$/i })
                        .isVisible().catch(() => false);
                    const rowCount = await candidatePage.locator(LIST_ROW_SELECTOR).count().catch(() => 0);
                    const body = (await candidatePage.locator(ModuleSelectors.S0004).innerText().catch(() => ""))
                        .replace(/\s+/g, " ");
                    const emptyListMessage = /no (?:records|data|applications|results) found/i.test(body);

                    if (headingVisible && statusColumnVisible && actionColumnVisible && (rowCount > 0 || emptyListMessage)) {
                        listReturned = true;
                        return true;
                    }
                }

                return false;
            },
            {
                timeout: 30000,
                intervals: [250, 500, 1000]
            }
        ).toBe(true);
    } catch {
        explicitSuccess = false;
        listReturned = false;
    }

    const finalPage = confirmationPage.isClosed()
        ? page
        : confirmationPage;

    const afterUrl = finalPage.url();
    const afterBody = (
        await finalPage.locator(ModuleSelectors.S0004).innerText().catch(() => "")
    ).replace(/\s+/g, " ").slice(-5000);

    if (!explicitSuccess && !listReturned) {
        auditEvent({
            phase: "FINAL_SUBMIT",
            action: "VERIFY",
            status: "FAIL",
            url: afterUrl,
            data: {
                beforeUrl,
                beforeBody,
                afterBody,
                registrationFingerprint
            }
        });

        throw new Error(
            `The Yes button was clicked, but the final submission could not be confirmed. URL before=${beforeUrl}; URL after=${afterUrl}. Inspect the screenshot, trace, and diagnostics. Submit will not be clicked again automatically.`
        );
    }

    auditEvent({
        phase: "FINAL_SUBMIT",
        action: "VERIFY",
        status: "PASS",
        url: afterUrl,
        data: {
            explicitSuccess,
            listReturned,
            registrationFingerprint
        }
    });

    console.log(
        `[REVISE] Final submission verified. Explicit success=${explicitSuccess}; registration list returned=${listReturned}.`
    );
}

export async function completePartBEsignPendingApplication(page: Page, targetFingerprint?: string): Promise<void> {
    const requiredStatus = "Esign Pending";
    let matchingTargetRows = 0;
    const scan = await scanStatusAcrossPages(page, requiredStatus, "ESIGN_PENDING_SCAN", async (row, pageNo, rowIndex, rowText) => {
        const fingerprint = rowFingerprint(rowText);
        const identityFingerprint = await registrationIdentityFingerprint(row, requiredStatus);
        if (targetFingerprint && identityFingerprint !== targetFingerprint) {
            auditEvent({ phase: "ESIGN_PENDING_SCAN", action: "STATUS_MATCH_OTHER_RECORD", status: "SKIP", data: { pageNo, rowIndex, requiredStatus }, url: page.url() });
            return false;
        }
        if (targetFingerprint) matchingTargetRows++;

        const viewIcons = row.locator(ModuleSelectors.S0033);
        let viewIcon: Locator | undefined;
        for (let iconIndex = 0; iconIndex < await viewIcons.count().catch(() => 0); iconIndex++) {
            const candidate = viewIcons.nth(iconIndex);
            if (await candidate.isVisible().catch(() => false) && await candidate.isEnabled().catch(() => true)) {
                viewIcon = candidate;
                break;
            }
        }

        if (!viewIcon) {
            auditEvent({
                phase: "ESIGN_PENDING_SCAN",
                action: "MATCH_WITHOUT_VIEW_ACTION",
                status: "SKIP",
                data: { pageNo, rowIndex, requiredStatus, rowFingerprint: fingerprint },
                url: page.url()
            });
            return false;
        }

        await viewIcon.scrollIntoViewIfNeeded();
        auditEvent({ phase: "ESIGN_PENDING", action: "VIEW_APPLICATION", status: "START", data: { pageNo, rowIndex, rowFingerprint: fingerprint }, url: page.url() });
        await viewIcon.click({ timeout: 15000 });
        await waitForUi(page);
        auditEvent({ phase: "ESIGN_PENDING", action: "VIEW_APPLICATION", status: "PASS", data: { pageNo, rowIndex, rowFingerprint: fingerprint }, url: page.url() });
        const esignSubmit = await findEsignAndSubmitButton(page);
        await expect(esignSubmit, "E-Sign & Submit button").toBeVisible({ timeout: 20000 });
        await expect(esignSubmit).toBeEnabled();
        await esignSubmit.scrollIntoViewIfNeeded();
        auditEvent({ phase: "ESIGN_PENDING", action: "ESIGN_AND_SUBMIT", status: "START", data: { pageNo, rowIndex, rowFingerprint: fingerprint }, url: page.url() });
        await esignSubmit.click({ timeout: 20000 });
        auditEvent({ phase: "ESIGN_PENDING", action: "ESIGN_AND_SUBMIT", status: "PASS", data: { pageNo, rowIndex, rowFingerprint: fingerprint }, url: page.url() });
        await completeEsignFlow(page, event => auditEvent(event));
        return true;
    });

    auditEvent({
        phase: "ESIGN_PENDING_SCAN",
        action: "SCAN_COMPLETE",
        status: scan.handledMatch ? "PASS" : "NOT_FOUND",
        data: {
            requiredStatus,
            pagesVisited: scan.pagesVisited,
            scannedRows: scan.rowsScanned,
            matchingRows: scan.matchingRows,
            matchingTargetRows,
            targetBound: !!targetFingerprint,
            handledMatch: scan.handledMatch
        },
        url: page.url()
    });
    if (scan.handledMatch) return;
    if (targetFingerprint && matchingTargetRows === 0) {
        throw new Error(`The revised registration selected earlier was not found with exact status "${requiredStatus}". No other Esign Pending application was opened.`);
    }
    if (targetFingerprint && matchingTargetRows > 0) {
        throw new Error(`The selected registration is Esign Pending, but its View action or eSign completion failed. Other applications were not used as a fallback.`);
    }
    if (scan.matchingRows > 0) {
        throw new Error(`Found ${scan.matchingRows} row(s) with exact status "${requiredStatus}" across ${scan.pagesVisited} Part-B page(s), but none had a visible View action.`);
    }
    throw new Error(`No application with exact status "${requiredStatus}" was found after scanning ${scan.pagesVisited} Part-B page(s) and ${scan.rowsScanned} rows.`);
}

export async function findEsignAndSubmitButton(page: Page): Promise<Locator> {
    const buttonPattern = /e\s*-?\s*sign\s*(?:&|and)\s*submit|e\s*sign\s*submit/i;
    const buttons = page.locator(ModuleSelectors.S0034);
    const scrollSteps = 24;

    for (let step = 0; step <= scrollSteps; step++) {
        const count = await buttons.count().catch(() => 0);
        for (let i = 0; i < count; i++) {
            const button = buttons.nth(i);
            const label = [
                await button.innerText().catch(() => ""),
                await button.getAttribute("aria-label").catch(() => ""),
                await button.getAttribute("title").catch(() => "")
            ].join(" ").replace(/\s+/g, " ").trim();

            if (!buttonPattern.test(label)) continue;
            if (!(await button.isVisible().catch(() => false))) continue;
            await button.scrollIntoViewIfNeeded().catch(() => undefined);
            if (await button.isEnabled().catch(() => false)) return button;
        }

        if (step === scrollSteps) break;
        await page.evaluate(() => {
            const stepSize = Math.max(window.innerHeight * 0.75, 400);
            window.scrollBy({ top: stepSize, behavior: "instant" as ScrollBehavior });
        }).catch(() => undefined);
        await page.waitForTimeout(200);
    }

    const labels = page.locator(ModuleSelectors.S0035);
    for (let i = 0; i < await labels.count().catch(() => 0); i++) {
        const label = labels.nth(i);
        const text = (await label.innerText().catch(() => "")).replace(/\s+/g, " ").trim();
        if (!buttonPattern.test(text)) continue;
        const ancestor = label.locator(ModuleSelectors.S0036);
        if (await ancestor.isVisible().catch(() => false) && await ancestor.isEnabled().catch(() => false)) {
            await ancestor.scrollIntoViewIfNeeded();
            return ancestor;
        }
    }

    const visibleButtonLabels = await buttons.evaluateAll(elements => elements
        .map(element => {
            const button = element as HTMLButtonElement;
            return (button.innerText || button.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim();
        })
        .filter(Boolean));
    throw new Error(`Could not find an enabled E-Sign & Submit button after scrolling through the application. Visible button labels: ${visibleButtonLabels.join(" | ")}`);
}

export { createHash, randomBytes, path, fs, completeEsignFlow, Page, Locator, TestInfo };
