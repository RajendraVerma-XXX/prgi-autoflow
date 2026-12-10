import { expect, Locator, Page } from "@playwright/test";
import { TEST_DATA } from "../../../test-data";

const CDAC_ESIGN_URL = /esignservice\.cdac\.in/i;
type EsignAudit = (event: Record<string, unknown>) => void;

async function waitForCondition(
    condition: () => Promise<boolean>,
    timeoutMs: number,
    description: string
): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    let lastError = "";
    while (Date.now() < deadline) {
        try {
            if (await condition()) return;
        } catch (error) {
            lastError = error instanceof Error ? error.message : String(error);
            if (/target page, context or browser has been closed/i.test(lastError)) {
                throw new Error(`[ESIGN] Page closed while waiting for ${description}: ${lastError}`);
            }
        }
        await new Promise(resolve => setTimeout(resolve, 300));
    }
    throw new Error(`[ESIGN] Timed out waiting for ${description}.${lastError ? ` Last error: ${lastError}` : ""}`);
}

function isChromeSecurityInterstitial(page: Page): boolean {
    return /^chrome-error:\/\//i.test(page.url()) || /^chrome:\/\/interstitial/i.test(page.url());
}

async function clickSendAnywayIfPresent(
    page: Page,
    timeoutMs = 120000,
    signal: { stop: boolean } = { stop: false },
    audit?: EsignAudit
): Promise<boolean> {
    const context = page.context();
    const pagesAtStart = new Set(context.pages());
    const deadline = Date.now() + timeoutMs;
    const successRe = /signed successfully|e-sign successful|successfully signed|request processed|submission successful|successfully submitted|e-?sign completed/i;
    const targetSelector = [
        '#proceed-button',
        '#proceed-link',
        'button:has-text("Send anyway")',
        'a:has-text("Send anyway")',
        '[role="button"]:has-text("Send anyway")',
        'input[value*="Send anyway" i]'
    ].join(", ");
    let lastSuccessCheck = 0;
    let warnedAboutInterstitial = false;

    while (Date.now() < deadline && !signal.stop) {
        const pagesToWatch = context.pages().filter(item =>
            !item.isClosed() && (item === page || !pagesAtStart.has(item))
        );

        for (const p of pagesToWatch) {
            if (isChromeSecurityInterstitial(p)) {
                if (!warnedAboutInterstitial) {
                    console.warn("[ESIGN] Chrome is showing a security warning. Review it manually; automation will not bypass it.");
                    warnedAboutInterstitial = true;
                }
                continue;
            }

            for (const frame of p.frames()) {
                try {
                    const matches = frame.locator(targetSelector);
                    const count = await matches.count().catch(() => 0);
                    for (let index = 0; index < count; index++) {
                        const target = matches.nth(index);
                        if (!(await target.isVisible().catch(() => false))) continue;

                        const visibleText = await target.innerText().catch(() => "");
                        const label = (visibleText || await target.getAttribute("value").catch(() => "") || "")
                            .replace(/\s+/g, " ").trim();
                        if (!/^send\s+anyway$/i.test(label)) continue;

                        await p.bringToFront().catch(() => undefined);
                        audit?.({ phase: "ESIGN", action: "SEND_ANYWAY", status: "START", data: { pageUrl: p.url() } });
                        try {
                            await target.click({ timeout: 5000 });
                            audit?.({ phase: "ESIGN", action: "SEND_ANYWAY", status: "PASS", data: { pageUrl: p.url() } });
                            console.log(`[ESIGN] Application Send anyway button clicked on ${p.url()}.`);
                            return true;
                        } catch (error) {
                            audit?.({ phase: "ESIGN", action: "SEND_ANYWAY", status: "FAIL", message: error instanceof Error ? error.message : String(error), data: { pageUrl: p.url() } });
                            signal.stop = true;
                            console.warn("[ESIGN] Send anyway click outcome is unclear; the action will not be repeated.");
                            return false;
                        }
                    }
                } catch {
                    // page/frame navigated or closed mid-check; keep watching
                }
            }
        }

        if (Date.now() - lastSuccessCheck > 1000) {
            lastSuccessCheck = Date.now();
            for (const p of pagesToWatch) {
                const body = (await p.locator("body").innerText({ timeout: 1000 }).catch(() => "")).replace(/\s+/g, " ");
                if (successRe.test(body)) {
                    audit?.({ phase: "ESIGN", action: "SUCCESS_VISIBLE", status: "PASS", data: { pageUrl: p.url() } });
                    return false;
                }
            }
        }

        await new Promise(resolve => setTimeout(resolve, 100));
    }

    if (!signal.stop) {
        console.log("[ESIGN] Application Send anyway button was not shown; continuing.");
        audit?.({ phase: "ESIGN", action: "SEND_ANYWAY", status: "NOT_FOUND" });
    }
    return false;
}

export async function completeEsignFlow(page: Page, onAudit?: EsignAudit): Promise<void> {
    const startedAt = Date.now();
    const emit: EsignAudit = event => onAudit?.({
        ...event,
        url: page.url()
    });
    emit({ phase: "ESIGN", action: "FLOW_START", status: "START" });
    try {
        await runCompleteEsignFlow(page, emit);
        emit({ phase: "ESIGN", action: "FLOW_COMPLETE", status: "PASS", durationMs: Date.now() - startedAt });
    } catch (error) {
        emit({
            phase: "ESIGN",
            action: "FLOW_COMPLETE",
            status: "FAIL",
            durationMs: Date.now() - startedAt,
            message: error instanceof Error ? error.message : String(error)
        });
        throw error;
    }
}

async function runCompleteEsignFlow(page: Page, audit: EsignAudit): Promise<void> {
    const context = page.context();
    const pagesBefore = new Set(context.pages());
    const esignSuccessPattern = /e-sign successful|signed successfully|successfully signed|request processed|submission successful|successfully submitted|e-?sign completed/i;
    const hasEsignSuccess = async (): Promise<boolean> => {
        for (const candidate of context.pages().filter(item =>
            !item.isClosed() && (item === page || !pagesBefore.has(item))
        )) {
            const text = (await candidate.locator("body").innerText().catch(() => "")).replace(/\s+/g, " ");
            if (esignSuccessPattern.test(text)) return true;
        }
        return false;
    };

    const confirm = page.getByRole("button", {
        name: /confirm\s*(?:&|and)\s*e-?sign|^e-?sign$/i
    }).last();
    if (await confirm.isVisible().catch(() => false)) {
        await expect(confirm, "Confirm eSign action").toBeEnabled();
        audit({ phase: "ESIGN", action: "CONFIRM_ESIGN", status: "START" });
        await confirm.click();
        audit({ phase: "ESIGN", action: "CONFIRM_ESIGN", status: "PASS" });
    }

    let esignPage: Page | undefined;
    let callbackDetected = false;
    await waitForCondition(async () => {
        const pages = context.pages().filter(candidate => !candidate.isClosed());
        esignPage = pages.find(candidate => !pagesBefore.has(candidate) && CDAC_ESIGN_URL.test(candidate.url()))
            || pages.find(candidate => CDAC_ESIGN_URL.test(candidate.url()))
            || pages.find(candidate => !pagesBefore.has(candidate) && /e-?sign/i.test(candidate.url()))
            || (CDAC_ESIGN_URL.test(page.url()) ? page : undefined);
        if (esignPage) return true;
        callbackDetected = await hasEsignSuccess();
        return callbackDetected;
    }, 90000, "the CDAC eSign page, popup, or application success callback");
    if (callbackDetected) {
        audit({ phase: "ESIGN", action: "APPLICATION_CALLBACK_CONFIRMED", status: "PASS", data: { detectedBeforeOtp: true } });
        return;
    }
    if (!esignPage) throw new Error("[ESIGN] The CDAC eSign page did not open.");
    await esignPage.bringToFront().catch(() => undefined);
    audit({ phase: "ESIGN", action: "CDAC_PAGE_OPENED", status: "PASS", data: { url: esignPage.url() } });

    const frames = () => esignPage!.frames();
    const findVisible = async (selectors: string[]) => {
        for (const frame of frames()) {
            for (const selector of selectors) {
                const items = frame.locator(selector);
                for (let i = 0; i < await items.count().catch(() => 0); i++) {
                    const item = items.nth(i);
                    if (await item.isVisible().catch(() => false)) return item;
                }
            }
        }
        return undefined;
    };
    const aadhaarSelectors = ["#VidId", 'input[id*="vid" i]', 'input[name*="aadhaar" i]', 'input[placeholder*="Aadhaar" i]', 'input[maxlength="12"]'];
    let aadhaar = await findVisible(aadhaarSelectors);
    if (!aadhaar) {
        await waitForCondition(async () => !!(aadhaar = await findVisible(aadhaarSelectors)), 60000, "the Aadhaar input");
    }

    const aadhaarValue = process.env.ESIGN_AADHAAR_NUMBER || TEST_DATA.esign.aadhaar;
    if (!/^\d{12}$/.test(aadhaarValue)) throw new Error("[ESIGN] Aadhaar must be exactly 12 digits.");
    await expect(aadhaar!, "CDAC Aadhaar input").toBeEditable();
    audit({ phase: "ESIGN", action: "AADHAAR_FIELD_FILL", status: "START" });
    await aadhaar!.fill(aadhaarValue);
    if ((await aadhaar!.inputValue()).replace(/\D/g, "") !== aadhaarValue) {
        throw new Error("[ESIGN] CDAC did not retain the complete Aadhaar number; OTP request was not sent.");
    }
    audit({ phase: "ESIGN", action: "AADHAAR_FIELD_FILL", status: "PASS" });

    const getOtpSelectors = ["#getOtpId", 'button:has-text("Get OTP")', 'input[value*="Get OTP" i]', 'input[id*="getotp" i]'];
    let getOtp = await findVisible(getOtpSelectors);
    if (!getOtp) await waitForCondition(async () => !!(getOtp = await findVisible(getOtpSelectors)), 30000, "the Get OTP control");
    await expect(getOtp!, "Get OTP control").toBeEnabled();
    audit({ phase: "ESIGN", action: "GET_OTP_CLICK", status: "START" });
    await getOtp!.click();
    audit({ phase: "ESIGN", action: "GET_OTP_CLICK", status: "PASS" });

    const otpSelectors = ["#OtpId", "#otpId", 'input[id*="otp" i]', 'input[name*="otp" i]', 'input[autocomplete="one-time-code"]'];
    let otp: Locator | undefined;
    callbackDetected = await hasEsignSuccess();
    if (!callbackDetected) {
        await waitForCondition(async () => {
            if (await hasEsignSuccess()) {
                callbackDetected = true;
                return true;
            }
            otp = await findVisible(otpSelectors);
            return !!otp;
        }, 180000, "the OTP input or an eSign success callback");
    }

    if (!callbackDetected) {
        audit({ phase: "ESIGN", action: "MANUAL_OTP_REQUIRED", status: "START" });
        console.log("[ESIGN] Enter the received OTP in the CDAC window.");
        await expect(otp!, "CDAC OTP input").toBeEditable();
        await waitForCondition(async () => {
            if (await hasEsignSuccess()) {
                callbackDetected = true;
                return true;
            }
            const value = (await otp!.inputValue().catch(() => "")).replace(/\D/g, "");
            return value.length === 6;
        }, 180000, "manual OTP entry or an eSign success callback");
        if (!callbackDetected) audit({ phase: "ESIGN", action: "MANUAL_OTP_ENTERED", status: "PASS" });
    }

    const appUrlBeforeSubmit = page.url();
    const listIconWasVisible = await page.locator("i.pi-file-edit:visible").count().catch(() => 0) > 0;
    const watcherSignal = { stop: false };
    let sendAnywayWatcher: Promise<boolean> | undefined;
    if (!callbackDetected) {
        const submitSelectors = ["#submitId", 'input[type="submit"][value="Submit" i]', 'button:has-text("Submit")'];
        let submit = await findVisible(submitSelectors);
        if (!submit) await waitForCondition(async () => !!(submit = await findVisible(submitSelectors)), 30000, "the OTP Submit control");
        await expect(submit!, "CDAC OTP Submit control").toBeEnabled();

        sendAnywayWatcher = clickSendAnywayIfPresent(esignPage, 120000, watcherSignal, audit)
            .catch(err => {
                console.warn("[ESIGN] Send anyway watcher stopped after an action error.");
                return false;
            });
        try {
            audit({ phase: "ESIGN", action: "OTP_SUBMIT", status: "START" });
            await submit!.click();
            audit({ phase: "ESIGN", action: "OTP_SUBMIT", status: "PASS" });
        } catch (err) {
            audit({ phase: "ESIGN", action: "OTP_SUBMIT", status: "FAIL", message: err instanceof Error ? err.message : String(err) });
            watcherSignal.stop = true;
            await sendAnywayWatcher.catch(() => false);
            throw err;
        }
    } else {
        console.log("[ESIGN] The application already shows eSign success; OTP entry is no longer needed.");
        audit({ phase: "ESIGN", action: "APPLICATION_CALLBACK_CONFIRMED", status: "PASS", data: { detectedBeforeOtpSubmit: true } });
    }

    let callbackError: Error | undefined;
    if (!callbackDetected) {
        try {
            await waitForCondition(async () => {
                if (await hasEsignSuccess()) return true;
                const listVisible = await page.locator("i.pi-file-edit:visible").count().catch(() => 0) > 0;
                const appReturnedToList = listVisible && (page.url() !== appUrlBeforeSubmit || !listIconWasVisible);
                return appReturnedToList;
            }, 120000, "the eSign callback or registration list");
            callbackDetected = true;
            audit({ phase: "ESIGN", action: "APPLICATION_CALLBACK_CONFIRMED", status: "PASS" });
            console.log("[ESIGN] eSign callback/return detected.");
        } catch (err) {
            callbackError = err instanceof Error ? err : new Error(String(err));
        } finally {
            watcherSignal.stop = true;
        }
    }
    const sendAnywayClicked = sendAnywayWatcher ? await sendAnywayWatcher : false;
    if (sendAnywayClicked) console.log("[ESIGN] Send anyway was clicked.");
    if (!callbackDetected) {
        throw new Error(`[ESIGN] Completion was not confirmed after OTP submission. ${callbackError?.message || "No success response or application-list return was detected."}`);
    }
}

export class ProfileAutomationEngine {

    constructor(
        private page: Page
    ) { }

    async scanFields() {

        console.log("===== SCANNING PROFILE FIELDS =====");

        const fields =
            await this.page.locator("[formcontrolname]")
                .evaluateAll(
                    (elements: any[]) => {
                        return elements.map(
                            (el: any) => ({
                                control: el.getAttribute("formcontrolname"),
                                tag: el.tagName,
                                type: el.type || "",
                                value: el.value || "",
                                disabled: el.disabled || false,
                                readonly: el.readonly || false
                            })
                        );
                    }
                );

        console.table(fields);

        return fields;
    }

    private analyzeField(field: any) {

        if (field.disabled || field.readonly) {
            return "SKIP";
        }

        if (field.tag === "MAT-SELECT") {
            return "DROPDOWN";
        }

        if (field.type === "checkbox" || field.type === "radio") {
            return "CHECKBOX";
        }

        if (field.tag === "INPUT" || field.tag === "TEXTAREA") {
            return "TEXT";
        }

        return "UNKNOWN";
    }

    async processFields(
        fields: any[],
        textData: any,
        dropdownData: any
    ) {

        console.log("===== PROCESSING SCANNED FIELDS =====");

        for (const field of fields) {

            const action = this.analyzeField(field);

            console.log(field.control, "=>", action);

            switch (action) {

                case "TEXT":

                    if (textData[field.control] !== undefined) {
                        await this.fillText(
                            field.control,
                            String(textData[field.control])
                        );
                    }

                    break;

                case "DROPDOWN":

                    if (dropdownData[field.control]) {

                        const selected =
                            await this.selectDropdown(
                                field.control,
                                dropdownData[field.control]
                            );

                        if (selected) {
                            console.log("WAITING AFTER DROPDOWN CHANGE", field.control);
                            await this.page.waitForTimeout(3000);
                        }
                    }

                    break;

                case "CHECKBOX":

                    await this.selectCheckbox();

                    break;

                case "SKIP":

                    console.log("SKIPPED", field.control);

                    break;

                default:

                    console.log("UNKNOWN CONTROL", field.control);
            }
        }
    }

    private async fillText(
        control: string,
        value: string
    ) {

        const field =
            this.page.locator(`[formcontrolname="${control}"]`).first();

        if (await field.count() === 0) {
            console.log("FIELD NOT FOUND", control);
            return false;
        }

        console.log("FILL", control, value);

        await field.scrollIntoViewIfNeeded();

        await field.fill(value);

        await field.dispatchEvent("input");
        await field.dispatchEvent("change");
        await field.dispatchEvent("blur");

        if (control === "pincode") {
            console.log("WAITING PINCODE RESPONSE");
            await this.page.waitForTimeout(8000);
        }

        await this.page.waitForTimeout(1500);

        console.log(
            "UPDATED",
            control,
            await field.inputValue().catch(() => "")
        );

        return true;
    }

    private async selectDropdown(
        control: string,
        pattern: RegExp
    ) {

        console.log("SELECT DROPDOWN", control);

        const dropdown =
            this.page.locator(`[formcontrolname="${control}"]`).first();

        if (await dropdown.count() === 0) {
            console.log("DROPDOWN NOT FOUND", control);
            return false;
        }

        await dropdown.scrollIntoViewIfNeeded();

        await dropdown.click({ force: true });

        await this.page.waitForTimeout(1500);

        console.log(
            "AVAILABLE OPTIONS",
            await this.page.locator("mat-option").allInnerTexts()
        );

        const option =
            this.page.locator("mat-option")
                .filter({ hasText: pattern })
                .last();

        if (await option.count() === 0) {

            console.log("OPTION NOT FOUND", control);

            await this.page.keyboard.press("Escape").catch(() => { });

            return false;
        }

        await option.click({ force: true });

        await this.page.waitForTimeout(3000);

        await this.page.evaluate(() => {
            document
                .querySelectorAll("mat-select")
                .forEach(
                    (el: any) => {
                        el.dispatchEvent(
                            new Event("change", { bubbles: true })
                        );
                    });
        });

        if (control === "stateId") {
            console.log("WAIT STATE API");
            await this.page.waitForTimeout(8000);
        }

        if (control === "districtId") {
            console.log("WAIT DISTRICT API");
            await this.page.waitForTimeout(8000);
        }

        if (control === "addressProffDocument") {
            console.log("WAIT ADDRESS PROOF FILE ENABLE");
            await this.page.waitForTimeout(8000);
        }

        console.log("SELECTED", control);

        return true;
    }

    private async selectCheckbox() {

        const inputs =
            this.page.locator('input[type="checkbox"],input[type="radio"]');

        const count = await inputs.count();

        for (let i = 0; i < count; i++) {

            const input = inputs.nth(i);

            if (await input.isVisible().catch(() => false)) {

                const checked =
                    await input.isChecked().catch(() => false);

                if (!checked) {

                    await input.check({ force: true })
                        .catch(async () => {
                            await input.click({ force: true }).catch(() => { });
                        });

                    console.log("CHECKED", i);
                }
            }
        }
    }
}
