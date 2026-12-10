import { credentialManager } from "../../../../core/security/credential-manager";
import { expect } from "@playwright/test";
import { SELECTORS as ModuleSelectors } from "../selectors/index";
import { clickUnique } from "../../../../automation/components/prgi-primitives";
import { normalize } from "../../../../automation/components/prgi-primitives";
import type { Page, Locator, TestInfo, Download } from "@playwright/test";


import fs from "node:fs";
import path from "node:path";

export type WorkflowMode = "routine" | "first-copy" | "report" | "view-ecopy" | "all" | "navigation-only";

export const CONFIG: {
    baseUrl: string;
    username: string;
    password: string;
    titleMatch: string;
    publicationDate: string;
    copiesPublished: string;
    paperType: string;
    scannedCopyPath: string;
    firstPublishCopyPath: string;
    mode: WorkflowMode;
    allowSubmit: boolean;
    captchaTimeoutMs: number;
} = {
    baseUrl: (process.env.PRGI_URL || process.env.BASE_URL || "http://35.244.3.22/rni-uat").trim(),
    username: (process.env.PRGI_USERNAME || process.env.OWNER_LOGIN_ID || "").trim(),
    password: "",
    titleMatch: (process.env.PRGI_TITLE_MATCH || process.env.PRGI_TITLE || "").trim(),
    publicationDate: (process.env.PRGI_PUBLICATION_DATE || new Date().toLocaleDateString("en-GB")).trim(),
    copiesPublished: (process.env.PRGI_COPIES || "1000").trim(),
    paperType: (process.env.PRGI_PAPER_TYPE || "Black & White").trim(),
    scannedCopyPath: path.resolve(process.cwd(), "test", "sample-doc.png"),
    firstPublishCopyPath: path.resolve(process.cwd(), "test", "sample-doc.png"),
    mode: "routine",
    allowSubmit: process.env.PRGI_SUBMIT !== "false",
    captchaTimeoutMs: Number(process.env.PRGI_CAPTCHA_TIMEOUT_MS || 120000)
};

export const BASE_URL = CONFIG.baseUrl.replace(/\/+$/, "");
export const LOGIN_URL = `${BASE_URL}/#/auth/login`;
export const MAX_PAGES = 50;
export const TIMEOUT = 30000;
export const ARTIFACT_DIR = path.resolve(process.cwd(), "artifacts", "regularity");
export const RUN_ID = `${new Date().toISOString().replace(/[-:.TZ]/g, "")}-${process.pid}`;
export const AUDIT_FILE = path.join(ARTIFACT_DIR, `regularity-${RUN_ID}.jsonl`);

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
    console.log(`[REGULARITY] START ${name}`);

    try {
        const result = await action();

        audit({
            step: name,
            status: "PASS",
            durationMs: Date.now() - started,
            url: page.url()
        });

        console.log(`[REGULARITY] PASS ${name} (${Date.now() - started}ms)`);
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

    const screenshot = info.outputPath(`regularity-failure-${Date.now()}.png`);

    await page.screenshot({
        path: screenshot,
        fullPage: true
    }).catch(() => undefined);

    if (fs.existsSync(screenshot)) {
        await info.attach("regularity-failure-screenshot", {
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

    const diagnostic = info.outputPath(`regularity-diagnostics-${Date.now()}.txt`);

    fs.writeFileSync(
        diagnostic,
        `URL: ${page.url()}\nTimestamp: ${new Date().toISOString()}\nVisible text:\n${body}\nVisible navigation/control census:\n${JSON.stringify(domEvidence, null, 2)}`,
        "utf8"
    );

    await info.attach("regularity-diagnostics", {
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

    await closeRealDialogs(page);

    const storedCredentials = await credentialManager.get(CONFIG.username.trim(), "ownerApplicant");
    await username.fill(CONFIG.username.trim());
    await password.fill(storedCredentials.password);

    const captcha = page.locator(
        ModuleSelectors.S0006
    ).first();

    if (await captcha.isVisible().catch(() => false)) {
        console.log("[SECURITY] CAPTCHA detected. Enter the CAPTCHA in the opened browser window.");

        await expect.poll(
            async () => (await captcha.inputValue().catch(() => "")).trim().length > 0,
            {
                timeout: CONFIG.captchaTimeoutMs,
                intervals: [250]
            }
        ).toBe(true);
    }

    await closeRealDialogs(page);

    const loginButtons = page.locator(
        ModuleSelectors.S0007
    ).filter({
        hasText: /^\s*login\s*$/i
    });

    let clicked = false;

    for (let i = 0; i < await loginButtons.count().catch(() => 0); i++) {
        const button = loginButtons.nth(i);

        if (await button.isEnabled().catch(() => false)) {
            await button.click();
            clicked = true;
            break;
        }
    }

    if (!clicked) {
        const submits = page.locator(
            ModuleSelectors.S0008
        );

        const enabled: Locator[] = [];

        for (let i = 0; i < await submits.count().catch(() => 0); i++) {
            const item = submits.nth(i);

            if (
                await item.isVisible().catch(() => false)
                && await item.isEnabled().catch(() => false)
            ) {
                enabled.push(item);
            }
        }

        if (enabled.length !== 1) {
            throw new Error(
                `Could not identify one enabled login submit button. Found ${enabled.length}.`
            );
        }

        await enabled[0].click();
    }

    await expect.poll(async () => {
        if (/#\/auth\/login/i.test(page.url())) return false;

        const body = await page.locator(ModuleSelectors.S0001).innerText().catch(() => "");

        if (!normalize(body)) return false;

        const dashboardRoute = /#\/auth\/dashboard(?:[/?]|$)/i.test(page.url());
        const regularityLabels = page.getByText(/^\s*regularity\s*$/i);

        for (let i = 0; i < await regularityLabels.count().catch(() => 0); i++) {
            if (await regularityLabels.nth(i).isVisible().catch(() => false)) {
                return true;
            }
        }

        return dashboardRoute && /dashboard/i.test(body);
    }, {
        timeout: 60000,
        intervals: [500]
    }).toBe(true).catch(async error => {
        const body = normalize(
            await page.locator(ModuleSelectors.S0001).innerText().catch(() => "")
        ).slice(0, 5000);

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
}



export async function clickText(page: Page, text: string, exact = true): Promise<void> {
    const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pattern = exact
        ? new RegExp(`^\\s*${escaped}\\s*$`, "i")
        : new RegExp(escaped, "i");

    const actionable = page.locator(
        ModuleSelectors.S0009
    ).filter({ hasText: pattern });

    if (await actionable.count().catch(() => 0) > 0) {
        await clickUnique(actionable, text);
        return;
    }

    await clickUnique(page.getByText(pattern), text);
}

export async function clickWorkflowCard(
    page: Page,
    labelPattern: RegExp,
    label: string
): Promise<void> {
    await closeRealDialogs(page);

    const controls = page.locator(
        ModuleSelectors.S0010
    );

    let target: Locator | null = null;

    for (let i = 0; i < await controls.count().catch(() => 0); i++) {
        const control = controls.nth(i);

        const text = [
            await control.innerText().catch(() => ""),
            await control.getAttribute("aria-label").catch(() => ""),
            await control.getAttribute("title").catch(() => "")
        ].join(" ").replace(/\s+/g, " ").trim();

        labelPattern.lastIndex = 0;

        if (
            labelPattern.test(text)
            && await control.isEnabled().catch(() => false)
        ) {
            target = control;
            break;
        }
    }

    if (!target) {
        const labels = page.getByText(labelPattern);
        const count = await labels.count().catch(() => 0);

        for (let i = 0; i < count; i++) {
            const text = labels.nth(i);

            if (!(await text.isVisible().catch(() => false))) continue;

            const parent = text.locator(
                ModuleSelectors.S0011
            );

            if (await parent.count().catch(() => 0)) {
                target = parent.first();
            } else {
                target = text;
            }

            break;
        }
    }

    if (!target) {
        throw new Error(
            `${label}: no visible clickable control found. URL=${page.url()}`
        );
    }

    await target.scrollIntoViewIfNeeded();
    await target.click({ timeout: 15000 });

    await page.waitForTimeout(500);
    await acknowledgeTitleDialogs(page);
    await waitForUi(page);

    const firstCopyButton = page.getByRole("button", {
        name: /^\s*Upload First Print Copy\s*$/i
    });

    const firstCopyVisible = await firstCopyButton.first()
        .isVisible()
        .catch(() => false);

    const body = normalize(
        await page.locator(ModuleSelectors.S0001).innerText().catch(() => "")
    );

    const tableVisible = await page.locator(
        ModuleSelectors.S0012
    ).count().catch(() => 0) > 0;

    const formVisible = await page.locator(ModuleSelectors.S0013).count()
        .catch(() => 0) > 0;

    const workflowOpened =
        firstCopyVisible
        || tableVisible
        || formVisible
        || !labelPattern.test(body);

    if (!workflowOpened) {
        const controlsFound = await page.locator(
            ModuleSelectors.S0014
        ).evaluateAll(nodes =>
            nodes.map(node => ({
                tag: node.tagName.toLowerCase(),
                text: (node.textContent || "").replace(/\s+/g, " ").trim(),
                className: String((node as HTMLElement).className || "")
            })).slice(0, 60)
        ).catch(() => []);

        throw new Error(
            `${label}: click did not open the workflow. URL=${page.url()}. Visible controls=${JSON.stringify(controlsFound)}`
        );
    }

    audit({
        step: "WORKFLOW_CARD_OPENED",
        status: "PASS",
        label,
        url: page.url()
    });

    console.log(`[REGULARITY] Opened workflow: ${label}`);
}

export async function openDashboard(page: Page): Promise<void> {
    await waitForUi(page);
    await closeRealDialogs(page);

    if (/#\/auth\/login/i.test(page.url())) {
        throw new Error(
            `Cannot open Dashboard while the login route is active. URL=${page.url()}`
        );
    }

    const dashboardRoute = /#\/auth\/dashboard(?:[/?]|$)/i.test(page.url());
    const body = normalize(await page.locator(ModuleSelectors.S0001).innerText().catch(() => ""));
    const regularityTileVisible = await page.getByText(
        /^\s*regularity\s*$/i
    ).first().isVisible().catch(() => false);

    if (dashboardRoute && /dashboard/.test(body)) {
        audit({
            step: "DASHBOARD_READY",
            status: "PASS",
            method: "authenticated-dashboard-route",
            url: page.url()
        });
        return;
    }

    if (/dashboard/.test(body) && regularityTileVisible) {
        audit({
            step: "DASHBOARD_READY",
            status: "PASS",
            method: "dashboard-content",
            url: page.url()
        });
        return;
    }

    await clickText(page, "Dashboard", true);
    await waitForUi(page);
    await closeRealDialogs(page);

    await expect.poll(async () => {
        const currentBody = normalize(
            await page.locator(ModuleSelectors.S0001).innerText().catch(() => "")
        );

        const currentRoute = /#\/auth\/dashboard(?:[/?]|$)/i.test(page.url());

        const regularityVisible = await page.getByText(
            /^\s*regularity\s*$/i
        ).first().isVisible().catch(() => false);

        return (currentRoute && /dashboard/.test(currentBody))
            || (/dashboard/.test(currentBody) && regularityVisible);
    }, {
        timeout: TIMEOUT,
        intervals: [250]
    }).toBe(true).catch(async error => {
        const currentBody = normalize(
            await page.locator(ModuleSelectors.S0001).innerText().catch(() => "")
        ).slice(0, 5000);

        throw new Error(
            `Dashboard navigation did not reach a verified dashboard state. URL=${page.url()}. Visible text=${currentBody}. ${error instanceof Error ? error.message : String(error)}`
        );
    });

    audit({
        step: "DASHBOARD_READY",
        status: "PASS",
        method: "dashboard-navigation-click",
        url: page.url()
    });
}

export async function openRegularity(page: Page): Promise<void> {
    await waitForUi(page);
    await closeRealDialogs(page);

    if (/#\/auth\/login/i.test(page.url())) {
        throw new Error("Regularity requires an authenticated session.");
    }

    const actionPatterns = [
        /upload\s+first\s+published\s+copy|file\s+first\s+publish\s+copy/i,
        /upload\s+(?:(?:every|each)\s+)?copy\s+within\s+48\s+hours\s+of\s+publication/i,
        /view\s+e-?copy\s+uploaded\s+periodicals|view\s+e-?copies\s+of\s+uploaded\s+previously/i,
        /download\s+regularity\s+report/i
    ];

    const isReady = async (): Promise<boolean> => {
        const text = normalize(await page.locator(ModuleSelectors.S0001).innerText().catch(() => ""));
        return actionPatterns.every(pattern => pattern.test(text));
    };

    const clickRegularityEntry = async (): Promise<boolean> => {
        const controls = page.locator(
            ModuleSelectors.S0015
        );
        const controlCount = await controls.count().catch(() => 0);

        for (let i = 0; i < controlCount; i++) {
            const control = controls.nth(i);
            const evidence = [
                await control.innerText().catch(() => ""),
                await control.getAttribute("aria-label").catch(() => ""),
                await control.getAttribute("title").catch(() => ""),
                await control.getAttribute("mattooltip").catch(() => ""),
                await control.getAttribute("routerlink").catch(() => ""),
                await control.getAttribute("ng-reflect-router-link").catch(() => "")
            ].join(" ").replace(/\s+/g, " ").trim();

            if (!/\bregularity\b/i.test(evidence)) continue;
            if (!(await control.isVisible().catch(() => false))) continue;
            if (!(await control.isEnabled().catch(() => false))) continue;

            await control.scrollIntoViewIfNeeded().catch(() => undefined);
            await control.click({ timeout: 8000 }).catch(async () => {
                await control.click({ timeout: 5000, force: true });
            });
            return true;
        }

        const labels = page.getByText(/\bregularity\b/i);
        const labelCount = await labels.count().catch(() => 0);

        for (let i = 0; i < labelCount; i++) {
            const label = labels.nth(i);
            if (!(await label.isVisible().catch(() => false))) continue;

            const clickableAncestor = label.locator(
                ModuleSelectors.S0016
            );
            const target = await clickableAncestor.count().catch(() => 0) > 0
                ? clickableAncestor.first()
                : label;

            await target.scrollIntoViewIfNeeded().catch(() => undefined);
            await target.click({ timeout: 8000 }).catch(async () => {
                await target.click({ timeout: 5000, force: true });
            });
            return true;
        }

        return false;
    };

    if (!(await isReady())) {
        let clicked = false;
        let lastBody = "";

        for (let attempt = 1; attempt <= 3; attempt++) {
            await waitForUi(page);
            await closeRealDialogs(page);

            if (await isReady()) break;

            lastBody = normalize(await page.locator(ModuleSelectors.S0001).innerText().catch(() => "")).slice(0, 4000);
            clicked = await clickRegularityEntry();

            if (!clicked) {
                await page.waitForTimeout(1000 * attempt);
                continue;
            }

            try {
                await expect.poll(isReady, {
                    timeout: 10000,
                    intervals: [250, 500, 1000]
                }).toBe(true);
                break;
            } catch {
                await waitForUi(page);
                await page.waitForTimeout(500 * attempt);
            }
        }

        if (!(await isReady())) {
            const body = normalize(await page.locator(ModuleSelectors.S0001).innerText().catch(() => "")).slice(0, 5000);
            const census = await page.locator(
                ModuleSelectors.S0015
            ).evaluateAll(nodes => nodes.map(node => {
                const element = node as HTMLElement;
                return {
                    tag: element.tagName.toLowerCase(),
                    text: (element.innerText || element.textContent || "").replace(/\s+/g, " ").trim().slice(0, 140),
                    ariaLabel: element.getAttribute("aria-label"),
                    title: element.getAttribute("title"),
                    routerLink: element.getAttribute("routerlink") || element.getAttribute("ng-reflect-router-link"),
                    className: String(element.className || "").slice(0, 120)
                };
            }).filter(item => /regularity|upload|periodical/i.test([item.text, item.ariaLabel, item.title, item.routerLink].join(" "))).slice(0, 60)).catch(() => []);

            throw new Error(
                `Could not open the Regularity module after 3 attempts. URL=${page.url()}. Previous dashboard text=${lastBody}. Current text=${body}. Matching controls=${JSON.stringify(census)}`
            );
        }
    }

    await waitForUi(page);
    await expect.poll(isReady, {
        timeout: TIMEOUT,
        intervals: [300, 500, 1000]
    }).toBe(true).catch(async () => {
        const body = normalize(await page.locator(ModuleSelectors.S0001).innerText().catch(() => "")).slice(0, 5000);
        throw new Error(`Regularity dashboard actions not loaded. URL=${page.url()}. Text=${body}`);
    });

    audit({ step: "REGULARITY_MODULE_OPENED", status: "PASS", url: page.url() });
}

export async function acknowledgeTitleDialogs(page: Page): Promise<number> {
    let acknowledged = 0;

    const acknowledgementPattern =
        /^\s*(?:acknowledge|acknowledged|ok|got it|continue|understood|yes|proceed)\s*$/i;

    for (let round = 0; round < 30; round++) {
        const dialogs = page.locator(DIALOG_SELECTOR);

        const scopedButtons = dialogs.locator(
            ModuleSelectors.S0017
        );

        const pageButtons = page.locator(
            ModuleSelectors.S0017
        );

        const candidates = await dialogs.count().catch(() => 0) > 0
            ? scopedButtons
            : pageButtons;

        let clicked = false;

        for (let i = 0; i < await candidates.count().catch(() => 0); i++) {
            const button = candidates.nth(i);

            if (!(await button.isVisible().catch(() => false))) continue;
            if (!(await button.isEnabled().catch(() => false))) continue;

            const label = [
                await button.innerText().catch(() => ""),
                await button.getAttribute("aria-label").catch(() => ""),
                await button.getAttribute("title").catch(() => ""),
                await button.getAttribute("value").catch(() => "")
            ].join(" ").replace(/\s+/g, " ").trim();

            if (!acknowledgementPattern.test(label)) continue;

            await button.scrollIntoViewIfNeeded().catch(() => undefined);
            await button.click({ timeout: 5000 });

            acknowledged++;
            clicked = true;

            console.log(`[REGULARITY] Acknowledgement button clicked: ${label}`);

            audit({
                step: "ACKNOWLEDGEMENT_BUTTON_CLICKED",
                status: "PASS",
                label,
                url: page.url()
            });

            await page.waitForTimeout(300);
            await waitForUi(page);
            break;
        }

        if (clicked) continue;

        if (await dialogs.count().catch(() => 0) === 0) {
            return acknowledged;
        }

        const dialogText = normalize(
            await dialogs.first().innerText().catch(() => "")
        );

        throw new Error(
            `A dialog is visible but no enabled acknowledgement button was found. Dialog text: ${dialogText.slice(0, 500)}`
        );
    }

    throw new Error("Acknowledgement handling exceeded 30 rounds.");
}



export async function rowStatus(row: Locator): Promise<string> {
    const cells = row.locator(ModuleSelectors.S0018);
    const values: string[] = [];

    for (let i = 0; i < await cells.count().catch(() => 0); i++) {
        values.push(normalize(await cells.nth(i).innerText().catch(() => "")));
    }

    const statusCell = values.find(value =>
        /^(not submitted|submitted|pending|approved|rejected|draft)$/.test(value)
    );

    return statusCell || normalize(await row.innerText().catch(() => ""));
}

export async function selectTargetRow(
    page: Page,
    actionText: RegExp,
    requireNotSubmitted: boolean
): Promise<Locator> {
    const rowSelector =
        "table tbody tr:visible, .p-datatable-tbody > tr:visible, mat-row:visible, [role='row']:not([role='columnheader']):visible";

    const seenPages = new Set<string>();

    for (let pageNo = 1; pageNo <= MAX_PAGES; pageNo++) {
        await waitForUi(page);

        const rows = page.locator(rowSelector);
        const rowCount = await rows.count().catch(() => 0);

        for (let i = 0; i < rowCount; i++) {
            const row = rows.nth(i);

            const rowText = (await row.innerText().catch(() => ""))
                .replace(/\s+/g, " ")
                .trim();

            if (
                CONFIG.titleMatch.trim()
                && !normalize(rowText).includes(normalize(CONFIG.titleMatch))
            ) {
                continue;
            }

            if (requireNotSubmitted) {
                const cells = row.locator(ModuleSelectors.S0018);
                const cellValues: string[] = [];

                for (let c = 0; c < await cells.count().catch(() => 0); c++) {
                    cellValues.push(
                        normalize(await cells.nth(c).innerText().catch(() => ""))
                    );
                }

                if (!cellValues.some(value => value === "not submitted")) continue;
            }

            const actions = row.locator(
                ModuleSelectors.S0019
            );

            const matches: Locator[] = [];

            for (let j = 0; j < await actions.count().catch(() => 0); j++) {
                const action = actions.nth(j);

                const label = [
                    await action.innerText().catch(() => ""),
                    await action.getAttribute("aria-label").catch(() => ""),
                    await action.getAttribute("title").catch(() => ""),
                    await action.getAttribute("mattooltip").catch(() => ""),
                    await action.getAttribute("data-original-title").catch(() => ""),
                    await action.getAttribute("value").catch(() => ""),
                    await action.getAttribute("aria-description").catch(() => "")
                ].join(" ").replace(/\s+/g, " ").trim();

                actionText.lastIndex = 0;

                if (
                    actionText.test(label)
                    && await action.isVisible().catch(() => false)
                    && await action.isEnabled().catch(() => false)
                ) {
                    matches.push(action);
                }
            }

            if (matches.length === 1) {
                audit({
                    step: "TARGET_ROW_SELECTED",
                    status: "PASS",
                    pageNo,
                    rowText,
                    rowStatus: await rowStatus(row)
                });

                return matches[0];
            }

            if (matches.length > 1) {
                throw new Error(
                    `Row matched but has ${matches.length} matching actions. Row=${rowText.slice(0, 300)}`
                );
            }
        }

        const nextControls = page.locator(
            ModuleSelectors.S0020
        );

        let next: Locator | undefined;

        for (let i = 0; i < await nextControls.count().catch(() => 0); i++) {
            const candidate = nextControls.nth(i);

            if (
                await candidate.isVisible().catch(() => false)
                && await candidate.isEnabled().catch(() => false)
            ) {
                const disabled = await candidate.getAttribute("disabled").catch(() => "disabled");
                const ariaDisabled = await candidate.getAttribute("aria-disabled").catch(() => "true");

                if (disabled === null && ariaDisabled !== "true") {
                    next = candidate;
                    break;
                }
            }
        }

        if (!next) break;

        const signature = (await rows.allInnerTexts().catch(() => [])).join("|");

        if (seenPages.has(signature)) {
            throw new Error("Pagination returned to a previously scanned page.");
        }

        seenPages.add(signature);

        await next.click();

        await expect.poll(
            async () => (await rows.allInnerTexts().catch(() => [])).join("|") !== signature,
            {
                timeout: TIMEOUT,
                intervals: [250]
            }
        ).toBe(true);
    }

    throw new Error(
        `No matching row/action found after scanning up to ${MAX_PAGES} pages. Check CONFIG.titleMatch and the visible action labels.`
    );
}

export async function uploadIntoForm(
    page: Page,
    filePath: string,
    label: string,
    maxBytes?: number
): Promise<void> {
    if (!filePath.trim()) {
        throw new Error(`${label} path is required in CONFIG.`);
    }

    const absolute = path.resolve(filePath);

    if (!fs.existsSync(absolute)) {
        throw new Error(`${label} file does not exist: ${absolute}`);
    }

    const stat = fs.statSync(absolute);

    if (!stat.isFile() || stat.size <= 0) {
        throw new Error(`${label} must be a non-empty file.`);
    }

    if (maxBytes && stat.size > maxBytes) {
        throw new Error(`${label} exceeds the ${maxBytes} byte limit.`);
    }

    if (![".jpg", ".jpeg", ".png", ".pdf"].includes(path.extname(absolute).toLowerCase())) {
        throw new Error(`${label} must be JPG, JPEG, PNG, or PDF.`);
    }

    const form = page.locator(ModuleSelectors.S0013).last();
    const inputs = form.locator(ModuleSelectors.S0021);
    const count = await inputs.count().catch(() => 0);

    if (count !== 1) {
        throw new Error(
            `${label}: expected one enabled file input in the active form, found ${count}.`
        );
    }

    await inputs.setInputFiles(absolute);

    const names = await inputs.evaluate(node =>
        Array.from((node as HTMLInputElement).files || []).map(file => file.name)
    );

    if (names.length !== 1 || names[0] !== path.basename(absolute)) {
        throw new Error(`${label}: browser did not confirm the expected file was attached.`);
    }
}

export async function fillLabeledField(
    page: Page,
    labelPattern: RegExp,
    value: string,
    description: string
): Promise<void> {
    const candidates = page.locator(
        ModuleSelectors.S0022
    );
    const matches: Locator[] = [];

    for (let i = 0; i < await candidates.count().catch(() => 0); i++) {
        const field = candidates.nth(i);
        const evidence = await field.evaluate(node => {
            const element = node as HTMLInputElement;
            const associated = element.id
                ? Array.from(document.querySelectorAll(`label[for="${CSS.escape(element.id)}"]`)).map(item => item.textContent || "").join(" ")
                : "";
            const materialField = element.closest("mat-form-field, .mat-mdc-form-field, .form-group, .form-field, .field, .form-item");
            const ancestors = [element.parentElement, element.parentElement?.parentElement, element.parentElement?.parentElement?.parentElement]
                .filter(Boolean).map(item => item?.textContent || "").join(" ");
            return [element.getAttribute("placeholder"), element.getAttribute("aria-label"), element.getAttribute("name"), element.getAttribute("formcontrolname"), element.id, element.getAttribute("matlabel"), associated, materialField?.textContent || "", ancestors].join(" ");
        }).catch(() => "");
        labelPattern.lastIndex = 0;
        if (labelPattern.test(evidence)) matches.push(field);
    }

    if (matches.length !== 1) {
        const evidence = await candidates.evaluateAll(nodes => nodes.map(node => {
            const element = node as HTMLInputElement;
            const parent = element.closest("mat-form-field, .mat-mdc-form-field, .form-group, .form-field") || element.parentElement;
            return { tag: element.tagName.toLowerCase(), type: element.type, name: element.name, formControlName: element.getAttribute("formcontrolname"), placeholder: element.placeholder, value: element.value, parentText: (parent?.textContent || "").replace(/\s+/g, " ").trim().slice(0, 140) };
        }));
        throw new Error(`${description}: expected one matching visible input, found ${matches.length}. Fields=${JSON.stringify(evidence)}`);
    }

    const field = matches[0];
    const type = (await field.getAttribute("type").catch(() => "") || "").toLowerCase();
    const normalizedValue = value.trim();
    const readonly = await field.getAttribute("readonly").catch(() => null);
    if (readonly !== null) {
        const parsed = /^\d{4}-\d{2}-\d{2}$/.test(normalizedValue)
            ? new Date(`${normalizedValue}T12:00:00`)
            : /^\d{2}\/\d{2}\/\d{4}$/.test(normalizedValue)
                ? new Date(`${normalizedValue.split("/")[2]}-${normalizedValue.split("/")[1]}-${normalizedValue.split("/")[0]}T12:00:00`)
                : new Date(normalizedValue);
        if (Number.isNaN(parsed.getTime())) throw new Error(`${description}: invalid date value '${value}'.`);
        await field.click();
        const calendar = page.locator(ModuleSelectors.S0023).last();
        await expect(calendar).toBeVisible({ timeout: 5000 });
        const targetMonth = parsed.getMonth();
        const targetYear = parsed.getFullYear();
        const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
        const monthYear = `${monthNames[targetMonth]} ${targetYear}`;
        const header = calendar.locator(ModuleSelectors.S0024).first();
        let reachedMonth = false;
        for (let i = 0; i < 24; i++) {
            const headerText = (await header.innerText().catch(() => "")).replace(/\s+/g, " ").trim();
            const match = headerText.match(/([A-Za-z]+)\s+(\d{4})/);
            if (match) {
                const currentMonth = monthNames.findIndex(name => name.toLowerCase().startsWith(match[1].toLowerCase()));
                const currentYear = Number(match[2]);
                if (currentMonth === targetMonth && currentYear === targetYear) {
                    reachedMonth = true;
                    break;
                }
                const direction = targetYear * 12 + targetMonth - (currentYear * 12 + currentMonth);
                const selector = direction < 0
                    ? "button[aria-label*='previous month' i]"
                    : "button[aria-label*='next month' i]";
                const navigation = calendar.locator(selector).first();
                if (!(await navigation.isVisible().catch(() => false)) || !(await navigation.isEnabled().catch(() => false))) {
                    throw new Error(`${description}: calendar cannot navigate from '${headerText}' to '${monthYear}'. The requested date may be outside the allowed range.`);
                }
                await navigation.click();
                await page.waitForTimeout(100);
            } else {
                const currentLabel = await calendar.locator(ModuleSelectors.S0025).first().innerText().catch(() => "");
                if (normalize(currentLabel).includes(normalize(monthYear))) {
                    reachedMonth = true;
                    break;
                }
                throw new Error(`${description}: could not read the calendar month header. Header='${headerText}', live='${currentLabel}'.`);
            }
        }
        if (!reachedMonth) throw new Error(`${description}: calendar did not reach ${monthYear}.`);
        const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const monthPattern = escapeRegex(monthNames[targetMonth]);
        const dayPattern = String(parsed.getDate());
        const yearPattern = String(targetYear);
        const dayButtons = calendar.locator(ModuleSelectors.S0026);
        let dayButton: Locator | null = null;
        let matchingDisabledDate = false;
        for (let i = 0; i < await dayButtons.count(); i++) {
            const candidate = dayButtons.nth(i);
            const aria = (await candidate.getAttribute("aria-label").catch(() => "") || "").replace(/\s+/g, " ").trim();
            const text = (await candidate.innerText().catch(() => "")).trim();
            const exactAccessibleDate = new RegExp(`(?:^|\\b)${monthPattern}\\s+${dayPattern}(?:st|nd|rd|th)?(?:,?\\s+)${yearPattern}(?:\\b|$)`, "i");
            const weekdayFirstDate = new RegExp(`(?:^|\\b)${monthPattern}\\s+${dayPattern}(?:st|nd|rd|th)?,?\\s+${yearPattern}(?:\\b|$)`, "i");
            const matchesDate = exactAccessibleDate.test(aria) || weekdayFirstDate.test(aria);
            if (!matchesDate && text !== dayPattern) continue;
            if (matchesDate || (text === dayPattern && await candidate.getAttribute("aria-label").catch(() => ""))) {
                if (!(await candidate.isEnabled().catch(() => false)) || await candidate.getAttribute("aria-disabled").catch(() => "false") === "true") {
                    matchingDisabledDate = true;
                    continue;
                }
                if (matchesDate) {
                    dayButton = candidate;
                    break;
                }
                const cellText = await candidate.evaluate(node => {
                    const cell = node as HTMLElement;
                    return `${cell.getAttribute("class") || ""} ${cell.getAttribute("aria-label") || ""}`;
                }).catch(() => "");
                if (!/outside|disabled/i.test(cellText)) {
                    const sameDayCells = dayButtons.filter({ hasText: new RegExp(`^\\s*${dayPattern}\\s*$`) });
                    if (await sameDayCells.count().catch(() => 0) === 1) dayButton = candidate;
                }
            }
        }
        if (!dayButton) {
            const calendarState = await dayButtons.evaluateAll(nodes => nodes.map(node => ({
                text: (node.textContent || "").trim(),
                aria: node.getAttribute("aria-label"),
                disabled: (node as HTMLButtonElement).disabled,
                ariaDisabled: node.getAttribute("aria-disabled"),
                className: node.getAttribute("class")
            })).filter(item => item.text === String(parsed.getDate()) || (item.aria || "").toLowerCase().includes(monthNames[targetMonth].toLowerCase())).slice(0, 12));
            throw new Error(`${description}: could not select ${monthYear} ${parsed.getDate()}. ${matchingDisabledDate ? "The matching date is disabled by the portal." : "Calendar date labels differ from the expected format."} Calendar evidence=${JSON.stringify(calendarState)}`);
        }
        await dayButton.click();
        await expect.poll(async () => {
            const entered = (await field.inputValue().catch(() => "")).trim();
            return entered.length > 0 && entered !== "Invalid Date";
        }, { timeout: 5000 }).toBe(true);
    } else {
        const fillValue = type === "date" && /^\d{2}\/\d{2}\/\d{4}$/.test(value)
            ? value.split("/").reverse().join("-")
            : value;
        await field.fill(fillValue);
        await field.dispatchEvent("change").catch(() => undefined);
    }
    const current = await field.inputValue().catch(() => "");
    if (!current.trim()) throw new Error(`${description}: field remained empty after filling.`);
}

export async function findVisibleAction(
    page: Page,
    pattern: RegExp,
    label: string
): Promise<Locator> {
    const controls = page.locator(
        ModuleSelectors.S0027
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
        ModuleSelectors.S0028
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

export async function openRegularityAct(page: Page): Promise<void> {
    const actPattern =
        /press\s*&?\s*registration of periodicals rules,?\s*2024 on regularity|regularity act/i;

    const headers = page.locator(
        ModuleSelectors.S0029
    ).filter({ hasText: actPattern });

    if (await headers.count().catch(() => 0)) {
        const header = headers.first();

        if (await header.getAttribute("aria-expanded").catch(() => null) !== "true") {
            await header.click();
        }
    } else {
        const text = page.getByText(actPattern).first();

        if (await text.count().catch(() => 0)) {
            const parent = text.locator(
                ModuleSelectors.S0030
            );

            if (await parent.count().catch(() => 0)) {
                if (await parent.getAttribute("aria-expanded").catch(() => null) !== "true") {
                    await parent.click();
                }
            } else {
                await text.click();
            }
        }
    }

    await waitForUi(page);

    const acknowledgement = page.getByRole("checkbox", {
        name: /regularity act|read.*act|agree|acknowledge/i
    }).first();

    if (await acknowledgement.count().catch(() => 0)) {
        if (
            await acknowledgement.isVisible().catch(() => false)
            && !(await acknowledgement.isChecked().catch(() => false))
        ) {
            await acknowledgement.check();
            await expect(acknowledgement).toBeChecked();
        }
    }
}

export async function handleSubmissionFollowUp(page: Page): Promise<void> {
    await waitForUi(page);

    const dialogs = page.locator(DIALOG_SELECTOR);

    if (await dialogs.count().catch(() => 0)) {
        const dialog = dialogs.first();
        const text = normalize(await dialog.innerText().catch(() => ""));

        if (/confirm|submit|are you sure|proceed/.test(text)) {
            const buttons = dialog.locator(ModuleSelectors.S0031);
            const matches: Locator[] = [];

            for (let i = 0; i < await buttons.count().catch(() => 0); i++) {
                const button = buttons.nth(i);

                const label = normalize([
                    await button.innerText().catch(() => ""),
                    await button.getAttribute("aria-label").catch(() => "")
                ].join(" "));

                if (
                    /^(confirm\s*&?\s*submit|confirm|yes\s*,?\s*submit|submit\s*now|yes|submit)$/.test(label)
                    && await button.isVisible().catch(() => false)
                    && await button.isEnabled().catch(() => false)
                ) {
                    matches.push(button);
                }
            }

            if (matches.length !== 1) {
                throw new Error(
                    `Submission confirmation dialog detected, but expected one confirm/submit button; found ${matches.length}. Dialog=${text.slice(0, 500)}`
                );
            }

            await matches[0].click();

            await expect(dialog).toBeHidden({ timeout: 15000 }).catch(() => undefined);
        }
    }

    await waitForUi(page);

    const body = normalize(await page.locator(ModuleSelectors.S0001).innerText().catch(() => ""));

    if (/e-sign\s*&?\s*submit|esign\s*&?\s*submit/.test(body)) {
        const esign = await findVisibleAction(
            page,
            /e-sign\s*&?\s*submit|esign\s*&?\s*submit/i,
            "E-sign & Submit follow-up"
        );

        await esign.click();
        await waitForUi(page);
    }

    await expect.poll(async () => {
        const text = normalize(await page.locator(ModuleSelectors.S0001).innerText().catch(() => ""));

        if (
            /successfully submitted|submission successful|submitted successfully|record saved successfully|successfully uploaded|application submitted|submission completed/.test(text)
        ) {
            return true;
        }

        if (CONFIG.titleMatch.trim()) {
            const rows = page.locator(
                ModuleSelectors.S0032
            );

            for (let i = 0; i < await rows.count().catch(() => 0); i++) {
                const rowText = normalize(await rows.nth(i).innerText().catch(() => ""));

                if (
                    rowText.includes(normalize(CONFIG.titleMatch))
                    && /(^|\s)submitted(\s|$)/i.test(rowText)
                ) {
                    return true;
                }
            }
        }

        return false;
    }, {
        timeout: 60000,
        intervals: [500]
    }).toBe(true);
}

export async function submitWithGuard(page: Page, info: TestInfo): Promise<void> {
    if (!CONFIG.allowSubmit) {
        throw new Error(
            "Submission is disabled because PRGI_SUBMIT=false. Remove that setting or set PRGI_SUBMIT=true to submit."
        );
    }

    await openRegularityAct(page);
    await validateRequiredFields(page);

    const submit = await findVisibleAction(
        page,
        /^\s*submit\s*$/i,
        "Regularity final Submit"
    );

    await submit.scrollIntoViewIfNeeded();
    await submit.click();

    await handleSubmissionFollowUp(page);

    const screenshot = info.outputPath("regularity-submitted.png");

    await page.screenshot({
        path: screenshot,
        fullPage: true
    }).catch(() => undefined);

    if (fs.existsSync(screenshot)) {
        await info.attach("regularity-submitted", {
            path: screenshot,
            contentType: "image/png"
        }).catch(() => undefined);
    }
}

export async function routineFiling(page: Page, info: TestInfo): Promise<void> {
    await clickWorkflowCard(
        page,
        /upload\s+(?:(?:every|each)\s+)?copy\s+within\s+48\s+hours\s+of\s+publication/i,
        "Upload Copy Within 48 Hours of Publication"
    );
    await acknowledgeTitleDialogs(page);
    await expect(page.locator(ModuleSelectors.S0033).first()).toBeVisible({ timeout: TIMEOUT });

    const action = await selectTargetRow(page, /file\s*e-?copy|upload\s*e-?copy|file\s*copy/i, true);
    await action.scrollIntoViewIfNeeded();
    await action.click({ timeout: 15000 });
    await waitForUi(page);
    await acknowledgeTitleDialogs(page);

    await expect.poll(async () => {
        const body = normalize(await page.locator(ModuleSelectors.S0001).innerText().catch(() => ""));
        const copies = /no\.?\s*of\s*copies\s*published/i.test(body);
        const publishingDate = /date\s*of\s*publishing/i.test(body);
        const upload = await page.locator(ModuleSelectors.S0034).count().catch(() => 0) > 0;
        return copies && publishingDate && upload;
    }, { timeout: TIMEOUT, intervals: [250, 500, 1000] }).toBe(true).catch(async () => {
        const body = normalize(await page.locator(ModuleSelectors.S0001).innerText().catch(() => "")).slice(0, 3000);
        throw new Error(`File E-Copy form did not load all expected fields. URL=${page.url()}. Visible text=${body}`);
    });

    await fillLabeledField(page, /date\s*of\s*publishing|publication\s*date|date\s*of\s*publication/i, CONFIG.publicationDate, "Date of Publishing");
    await fillLabeledField(page, /no\.?\s*of\s*copies\s*published|number\s*of\s*copies|copies\s*published/i, CONFIG.copiesPublished, "No. of Copies Published");

    const paperPattern = CONFIG.paperType.toLowerCase() === "colour" ? /colour/i : /black\s*&\s*white|black\s+and\s+white/i;
    const radioLabels = page.locator(ModuleSelectors.S0035);
    const radioMatches: Locator[] = [];
    for (let i = 0; i < await radioLabels.count(); i++) {
        const label = radioLabels.nth(i);
        const text = normalize(await label.innerText().catch(() => ""));
        paperPattern.lastIndex = 0;
        if (paperPattern.test(text)) radioMatches.push(label);
    }
    if (radioMatches.length === 1) {
        const radio = radioMatches[0].locator(ModuleSelectors.S0036);
        if (await radio.count().catch(() => 0)) await radio.check({ force: true });
        else await radioMatches[0].click();
    } else {
        const radio = page.getByRole("radio", { name: paperPattern });
        if (await radio.count().catch(() => 0) === 1) await radio.check({ force: true });
        else throw new Error(`Paper type '${CONFIG.paperType}' could not be uniquely selected. Found ${radioMatches.length} matching labels.`);
    }

    const selectedRadio = page.locator(ModuleSelectors.S0037);
    await expect(selectedRadio).toHaveCount(1, { timeout: 5000 });
    await uploadIntoForm(page, CONFIG.scannedCopyPath, "Scanned e-copy", 500 * 1024);
    await validateRequiredFields(page);
    await submitWithGuard(page, info);

    audit({ step: "ROUTINE_FILING_COMPLETE", status: "PASS", url: page.url() });
}

export async function selectFirstPrintCopyButton(page: Page): Promise<Locator> {
    if (!CONFIG.titleMatch.trim()) {
        throw new Error(
            "Set PRGI_TITLE_MATCH to a unique publication title or registration identifier before selecting Upload First Print Copy."
        );
    }

    const rows = page.locator(
        ModuleSelectors.S0032
    );

    const matches: Locator[] = [];

    for (let i = 0; i < await rows.count().catch(() => 0); i++) {
        const row = rows.nth(i);
        const rowText = normalize(await row.innerText().catch(() => ""));

        if (!rowText.includes(normalize(CONFIG.titleMatch))) continue;

        const buttons = row.locator(
            ModuleSelectors.S0038
        ).filter({
            hasText: /^\s*Upload First Print Copy\s*$/i
        });

        for (let j = 0; j < await buttons.count().catch(() => 0); j++) {
            const button = buttons.nth(j);

            if (
                await button.isVisible().catch(() => false)
                && await button.isEnabled().catch(() => false)
            ) {
                matches.push(button);
            }
        }
    }

    if (matches.length !== 1) {
        throw new Error(
            `Expected one enabled 'Upload First Print Copy' button in the publication row matching '${CONFIG.titleMatch}', found ${matches.length}. Check PRGI_TITLE_MATCH and the rendered row.`
        );
    }

    return matches[0];
}

export async function fillKnownFirstCopyFields(page: Page): Promise<void> {
    const dateFields = page.locator(
        ModuleSelectors.S0039
    );

    const dateMatches: Locator[] = [];
    const copyMatches: Locator[] = [];

    for (let i = 0; i < await dateFields.count().catch(() => 0); i++) {
        const field = dateFields.nth(i);

        const type = (
            await field.getAttribute("type").catch(() => "") || ""
        ).toLowerCase();

        const attrs = [
            await field.getAttribute("placeholder").catch(() => ""),
            await field.getAttribute("aria-label").catch(() => ""),
            await field.getAttribute("name").catch(() => ""),
            await field.getAttribute("formcontrolname").catch(() => ""),
            await field.getAttribute("id").catch(() => "")
        ].join(" ");

        const labels = await field.evaluate(node => {
            const element = node as HTMLInputElement;

            const linked = element.id
                ? Array.from(
                    document.querySelectorAll(`label[for="${CSS.escape(element.id)}"]`)
                ).map(label => label.textContent || "").join(" ")
                : "";

            const parent = element.closest("label")?.textContent || "";

            const container = element.closest(
                ".form-group, .form-field, mat-form-field, .field, .form-item"
            )?.textContent || "";

            return `${linked} ${parent} ${container}`;
        }).catch(() => "");

        const evidence = `${attrs} ${labels}`;

        if (
            type === "date"
            || /publication\s*date|date\s*of\s*publication/i.test(evidence)
        ) {
            dateMatches.push(field);
        }

        if (
            /number\s*of\s*copies|copies\s*published|print\s*order|circulation/i.test(evidence)
        ) {
            copyMatches.push(field);
        }
    }

    if (dateMatches.length === 1) {
        await dateMatches[0].fill(CONFIG.publicationDate);
        await expect(dateMatches[0]).toHaveValue(CONFIG.publicationDate);
    } else if (dateMatches.length > 1) {
        throw new Error(
            `First-copy form has ${dateMatches.length} possible publication-date fields; refusing to guess.`
        );
    }

    if (copyMatches.length === 1) {
        await copyMatches[0].fill(CONFIG.copiesPublished);
        await expect(copyMatches[0]).toHaveValue(CONFIG.copiesPublished);
    } else if (copyMatches.length > 1) {
        throw new Error(
            `First-copy form has ${copyMatches.length} possible copies-published fields; refusing to guess.`
        );
    }

    audit({
        step: "FIRST_COPY_KNOWN_FIELDS_FILLED",
        status: "PASS",
        publicationDateField: dateMatches.length === 1,
        copiesField: copyMatches.length === 1
    });
}

export async function firstPublishCopy(page: Page, info: TestInfo): Promise<void> {
    await clickWorkflowCard(
        page,
        /upload first published copy|file first publish copy/i,
        "Upload First Published Copy"
    );

    await acknowledgeTitleDialogs(page);

    const action = await selectFirstPrintCopyButton(page);

    await action.scrollIntoViewIfNeeded();
    await action.click({ timeout: 15000 });

    await waitForUi(page);
    await acknowledgeTitleDialogs(page);

    await fillKnownFirstCopyFields(page);

    await uploadIntoForm(
        page,
        CONFIG.firstPublishCopyPath,
        "First published copy",
        500 * 1024
    );

    await validateRequiredFields(page);
    await submitWithGuard(page, info);

    audit({
        step: "FIRST_COPY_COMPLETE",
        status: "PASS",
        titleMatch: CONFIG.titleMatch
    });
}

export async function saveAndVerifyPdf(
    browserDownload: Download | null,
    suggestedName: string
): Promise<string> {
    if (!browserDownload) {
        throw new Error("No browser download was captured for the Regularity report.");
    }

    const name = browserDownload.suggestedFilename() || suggestedName;
    const destination = path.join(
        ARTIFACT_DIR,
        `${Date.now()}-${path.basename(name)}`
    );

    fs.mkdirSync(ARTIFACT_DIR, { recursive: true });

    await browserDownload.saveAs(destination);

    const stat = fs.statSync(destination);

    if (!stat.isFile() || stat.size < 8) {
        throw new Error(`Downloaded report is empty or too small: ${destination}`);
    }

    const header = fs.readFileSync(destination).subarray(0, 5).toString("ascii");

    if (header !== "%PDF-") {
        throw new Error(`Downloaded report is not a PDF file: ${destination}`);
    }

    audit({
        step: "REGULARITY_REPORT_DOWNLOADED",
        status: "PASS",
        file: destination,
        sizeBytes: stat.size
    });

    return destination;
}

export async function openRegularityReport(page: Page): Promise<void> {
    if (!CONFIG.titleMatch.trim()) {
        throw new Error(
            "Set CONFIG.titleMatch to a unique title or registration identifier before downloading a report."
        );
    }

    await clickText(page, "Download Regularity Report", false);
    await waitForUi(page);

    const tables = page.locator(
        ModuleSelectors.S0012
    );

    const hasTable = await tables.count().catch(() => 0) > 0;

    let action: Locator | null = null;

    if (hasTable) {
        action = await selectTargetRow(
            page,
            /download|view|preview|certificate|report/i,
            false
        );
    } else {
        action = await findVisibleAction(
            page,
            /download|export|generate report|view report|preview/i,
            "Regularity report action"
        );
    }

    const downloadPromise = page.waitForEvent("download", {
        timeout: 20000
    }).catch(() => null);

    await action.click();

    const download = await downloadPromise;

    if (download) {
        await saveAndVerifyPdf(download, "regularity-report.pdf");
        return;
    }

    await waitForUi(page);

    const previewDownload = await findVisibleAction(
        page,
        /download|save pdf|download pdf/i,
        "PDF preview download action"
    ).catch(() => null);

    if (previewDownload) {
        const secondDownloadPromise = page.waitForEvent("download", {
            timeout: 20000
        }).catch(() => null);

        await previewDownload.click();

        const secondDownload = await secondDownloadPromise;

        if (secondDownload) {
            await saveAndVerifyPdf(secondDownload, "regularity-report.pdf");
            return;
        }
    }

    const pdfEvidence = await page.locator(ModuleSelectors.S0040).evaluateAll(nodes =>
        nodes.map(node => ({
            tag: node.tagName.toLowerCase(),
            type: node.getAttribute("type"),
            src: node.getAttribute("src"),
            data: node.getAttribute("data")
        })).filter(item =>
            /pdf/i.test(`${item.type || ""} ${item.src || ""} ${item.data || ""}`)
        )
    ).catch(() => []);

    throw new Error(
        `The selected Regularity report did not produce a verified PDF download. A preview alone is not accepted as success. PDF preview evidence=${JSON.stringify(pdfEvidence)}. Inspect the current page and download control.`
    );
}

export async function viewUploadedPeriodicals(page: Page): Promise<void> {
    if (!CONFIG.titleMatch.trim()) {
        throw new Error(
            "Set CONFIG.titleMatch to a unique title or registration identifier before viewing previous e-copies."
        );
    }

    await clickText(
        page,
        "View E-Copies of Uploaded Previously",
        false
    ).catch(async () => {
        await clickText(page, "View E-Copy Uploaded Periodicals", false);
    });

    await waitForUi(page);

    const table = page.locator(
        ModuleSelectors.S0012
    ).first();

    if (await table.count().catch(() => 0)) {
        const view = await selectTargetRow(page, /^view$/i, false);

        await view.click();
        await waitForUi(page);

        const body = normalize(await page.locator(ModuleSelectors.S0001).innerText().catch(() => ""));

        if (!body.includes(normalize(CONFIG.titleMatch))) {
            throw new Error(
                `The opened e-copy details do not visibly identify the requested title: ${CONFIG.titleMatch}`
            );
        }

        audit({
            step: "VIEW_UPLOADED_PERIODICALS",
            status: "PASS",
            titleMatch: CONFIG.titleMatch,
            url: page.url()
        });

        return;
    }

    const body = normalize(await page.locator(ModuleSelectors.S0001).innerText().catch(() => ""));

    if (/no record|no data|not found/.test(body)) {
        audit({
            step: "VIEW_UPLOADED_PERIODICALS",
            status: "PASS",
            note: "Portal explicitly reports no matching e-copy records.",
            titleMatch: CONFIG.titleMatch
        });

        return;
    }

    throw new Error(
        `Could not verify the previous e-copies table or an explicit empty result for title ${CONFIG.titleMatch}. Visible text=${body.slice(0, 3000)}`
    );
}

export async function uploadFirstPublishedCopyWorkflow(
    page: Page,
    info: TestInfo
): Promise<void> {
    await step(
        page,
        "First Copy - Login",
        () => login(page)
    );

    await step(
        page,
        "First Copy - Open Dashboard",
        () => openDashboard(page)
    );

    await step(
        page,
        "First Copy - Open Regularity",
        () => openRegularity(page)
    );

    await step(
        page,
        "First Copy - Select Publication and Upload",
        () => firstPublishCopy(page, info)
    );

    audit({
        step: "FIRST_PUBLISHED_COPY_WORKFLOW_COMPLETE",
        status: "PASS",
        url: page.url()
    });
}








export { fs, path, clickUnique, normalize, Page, Locator, TestInfo, Download };
