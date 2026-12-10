import { SELECTORS as ModuleSelectors } from "../selectors/index";
import {
    test,
    expect,
    Page,
    Locator,
    BrowserContext
} from "@playwright/test";

import path from "path";
import fs from "fs";

import { TEST_DATA } from "../../../../../test-data";
import { ProfileAutomationEngine } from "./profile-automation-engine";
import { logger } from "../../../../infrastructure/logging/logger";

const BASE_URL =
    process.env.BASE_URL ||
    "http://35.244.3.22/rni-uat";

function isSupportedUploadFile(filePath: string): boolean {
    const extension = path.extname(filePath).toLowerCase();
    const signature = fs.readFileSync(filePath).subarray(0, 8);

    if (extension === ".png") {
        return signature.equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    }

    if (extension === ".jpg" || extension === ".jpeg") {
        return signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff;
    }

    if (extension === ".pdf") {
        const content = fs.readFileSync(filePath);
        return content.subarray(0, 5).toString("ascii") === "%PDF-" &&
            content.includes(Buffer.from("%%EOF"));
    }

    return false;
}

function resolveSupportedUploadPath(environmentKey: string, testFixture: string, allowedExtensions: string[]): string {
    const configuredPath = process.env[environmentKey]?.trim();
    const testMode = /^(1|true|yes)$/i.test(process.env.PRGI_TEST_MODE || "false");
    const candidates = [
        ...(configuredPath
            ? [path.isAbsolute(configuredPath) ? configuredPath : path.resolve(process.cwd(), configuredPath)]
            : []),
        ...(testMode ? [path.resolve(process.cwd(), testFixture)] : []),
    ];
    const rejected: string[] = [];

    for (const candidate of candidates) {
        try {
            const stat = fs.statSync(candidate);
            if (!stat.isFile() || stat.size < 1024) {
                rejected.push(`${candidate} (not a valid non-empty upload file)`);
                continue;
            }
            if (!allowedExtensions.includes(path.extname(candidate).toLowerCase()) || !isSupportedUploadFile(candidate)) {
                rejected.push(`${candidate} (extension/content mismatch or unsupported file)`);
                continue;
            }
            if (!testMode && fs.readFileSync(candidate).includes(Buffer.from("TEST ONLY"))) {
                rejected.push(`${candidate} (synthetic test fixture cannot be used when PRGI_TEST_MODE is disabled)`);
                continue;
            }
            return candidate;
        } catch {
            rejected.push(`${candidate} (missing or inaccessible)`);
        }
    }

    throw new Error(`[UPLOAD] No valid ${environmentKey} file was found. ${rejected.join(" | ")}. Configure ${environmentKey} in the selected environment file.`);
}

function resolveUploadFilePath(): string {
    return resolveSupportedUploadPath("PUBLISHER_PROFILE_UPLOAD_FILE", "test-data/assets/test-only-owner-profile.pdf", [".pdf", ".png", ".jpg", ".jpeg"]);
}

function resolveProfileImageFilePath(): string {
    return resolveSupportedUploadPath("PUBLISHER_PROFILE_IMAGE_FILE", "test-data/assets/test-only-applicant-image.png", [".png", ".jpg", ".jpeg"]);
}

function resolveAddressProofFilePath(): string {
    const configured = process.env.PUBLISHER_PROFILE_AADHAAR_FILE?.trim()
        || process.env.PUBLISHER_PROFILE_ADDRESS_PROOF_FILE?.trim()
        || process.env.PART_A_ID_PROOF_FILE?.trim();
    const testMode = /^(1|true|yes)$/i.test(process.env.PRGI_TEST_MODE || "false");
    const candidates = [
        ...(configured ? [path.isAbsolute(configured) ? configured : path.resolve(process.cwd(), configured)] : []),
        ...(testMode ? [path.resolve(process.cwd(), "test-data/assets/test-only-id-proof.pdf")] : []),
    ];
    for (const candidate of candidates) {
        try {
            const stat = fs.statSync(candidate);
            const extension = path.extname(candidate).toLowerCase();
            if (stat.isFile() && stat.size >= 1024 && [".pdf", ".png", ".jpg", ".jpeg"].includes(extension) && isSupportedUploadFile(candidate)) {
                if (!testMode && fs.readFileSync(candidate).includes(Buffer.from("TEST ONLY"))) continue;
                return candidate;
            }
        } catch {}
    }
    throw new Error(`[UPLOAD] No valid Aadhaar/address-proof document found. Configure PUBLISHER_PROFILE_AADHAAR_FILE or PART_A_ID_PROOF_FILE. Checked: ${candidates.join(" | ")}`);
}

function resolveProfileAffidavitFilePath(): string {
    const configured = process.env.PUBLISHER_PROFILE_AFFIDAVIT_FILE?.trim()
        || process.env.PART_A_AFFIDAVIT_FILE?.trim();
    const testMode = /^(1|true|yes)$/i.test(process.env.PRGI_TEST_MODE || "false");
    const candidates = [
        ...(configured ? [path.isAbsolute(configured) ? configured : path.resolve(process.cwd(), configured)] : []),
        ...(testMode ? [path.resolve(process.cwd(), "test-data/assets/sample-affidavit.pdf")] : []),
    ];
    for (const candidate of candidates) {
        try {
            const stat = fs.statSync(candidate);
            if (stat.isFile() && stat.size >= 1024 && path.extname(candidate).toLowerCase() === ".pdf" && isSupportedUploadFile(candidate)) {
                if (!testMode && fs.readFileSync(candidate).includes(Buffer.from("TEST ONLY"))) continue;
                return candidate;
            }
        } catch {}
    }
    throw new Error(`[UPLOAD] No valid Publisher Profile affidavit PDF found. Configure PUBLISHER_PROFILE_AFFIDAVIT_FILE. Checked: ${candidates.join(" | ")}`);
}

const CONFIG = {
    BASE_URL,

    PROFILE_URL:
        `${BASE_URL}/#/auth/profile/owner-profile`,

    get UPLOAD_FILE(): string {
        return resolveUploadFilePath();
    },

    get IMAGE_UPLOAD_FILE(): string {
        return resolveProfileImageFilePath();
    },

    get ADDRESS_PROOF_FILE(): string {
        return resolveAddressProofFilePath();
    },

    get AFFIDAVIT_FILE(): string {
        return resolveProfileAffidavitFilePath();
    },

    SCREENSHOT_DIR:
        path.join(
            process.cwd(),
            "artifacts"
        ),

    PROFILE_SCREENSHOT:
        path.join(
            process.cwd(),
            "artifacts",
            "profile-final.png"
        ),

    FAILURE_SCREENSHOT:
        path.join(
            process.cwd(),
            "artifacts",
            "profile-failure.png"
        ),

    ESIGN_FAILURE_SCREENSHOT:
        path.join(
            process.cwd(),
            "artifacts",
            "confirm-esign-failure.png"
        ),

    ESIGN_TIMEOUT_SCREENSHOT:
        path.join(
            process.cwd(),
            "artifacts",
            "esign-timeout.png"
        ),

    PAGE_TIMEOUT: 20000,

    FIELD_TIMEOUT: 12000,

    RADIO_TIMEOUT: 1500,

    RADIO_VERIFY_TIMEOUT: 1200,

    DROPDOWN_TIMEOUT: 2500,

    UPLOAD_TIMEOUT: 5000,

    UI_SETTLE: 30,

    MAX_ENGINE_PASSES: 1,

    ESIGN_TIMEOUT: 180000,

    TYPING_DELAY: 35,

    FAST_TYPING_DELAY: 15,

    SLOW_TYPING_DELAY: 55,

    AADHAAR_TYPING_DELAY: 60,

    DATE_TYPING_DELAY: 45
};

const PROFILE_OPTIONS = {

    natureOfOwnership:
        /^Individual$/i,

    categoryCode:
        /^Other Periodicals$/i,

    governmentOrganization:
        /^No$/i
};

const ADHAR_REGEX =
    /Adhar|Aadhar|Aadhaar/i;

function randomLetters(n: number): string {

    const chars =
        "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

    let s = "";

    for (let i = 0; i < n; i++) {

        s +=
            chars[
            Math.floor(
                Math.random() * chars.length
            )
            ];
    }

    return s;
}

function randomDigits(n: number): string {

    let s = "";

    for (let i = 0; i < n; i++) {

        s += Math.floor(
            Math.random() * 10
        ).toString();
    }

    return s;
}

function generateUniquePan(): string {

    return (
        `${randomLetters(5)}` +
        `${randomDigits(4)}` +
        `${randomLetters(1)}`
    );
}

function generateUniqueGst(
    pan: string
): string {

    const stateCodes = [
        "01", "02", "03", "04", "05",
        "06", "07", "08", "09", "10",
        "11", "12", "13", "14", "15",
        "16", "17", "18", "19", "20",
        "21", "22", "23", "24", "27",
        "29", "32", "33", "36", "37"
    ];

    const state =
        stateCodes[
        Math.floor(
            Math.random() * stateCodes.length
        )
        ];

    return (
        `${state}` +
        `${pan}` +
        `1Z` +
        `${randomLetters(1)}`
    );
}

const UNIQUE_PAN =
    generateUniquePan();

const UNIQUE_GST =
    generateUniqueGst(UNIQUE_PAN);

console.log(
    `[IDS] PAN=${UNIQUE_PAN} GST=${UNIQUE_GST}`
);

const PROFILE_DATA: Record<string, any> = {

    userName:
        TEST_DATA.publisher.nameInEnglish,

    panNo:
        UNIQUE_PAN,

    pincode:
        "201307",

    city:
        "Gautam Buddha Nagar",

    address:
        "Shop No 12 Main Street",

    gstNo:
        UNIQUE_GST,

    iec:
        randomDigits(10),

    dob:
        "01/01/1990",

    nomineeName:
        "Rajendra Verma",

    nomineeDob:
        "01/01/1995",

    nomineeEmail:
        "nominee@gov.in",

    nomineeMobile:
        "9876543210"
};

const NOMINEE_DATA = {

    name:
        "Rajendra Verma",

    dob:
        "01/01/1995",

    email:
        "nominee@example.com",

    mobile:
        "9876543210",

    relation:
        /Father|Mother|Spouse|Wife|Husband/i
};

const DROPDOWN_DATA:
    Record<string, RegExp> = {

    publisherNationality:
        /Indian/i,

    ownerNationality:
        /Indian/i,

    stateId:
        /Uttar Pradesh/i,

    districtId:
        /Gautam Buddha Nagar/i,

    addressProffDocument:
        ADHAR_REGEX,

    addressProofDocument:
        ADHAR_REGEX,

    addressProof:
        ADHAR_REGEX,

    nomineeRelation:
        NOMINEE_DATA.relation,

    categoryCode:
        PROFILE_OPTIONS.categoryCode
};

async function typeLikeUser(
    input: Locator,
    value: string,
    delay = CONFIG.TYPING_DELAY
): Promise<void> {

    if (!value) {
        return;
    }

    await input.waitFor({
        state: "visible",
        timeout: CONFIG.FIELD_TIMEOUT
    });

    const disabled =
        await input
            .isDisabled()
            .catch(() => false);

    if (disabled) {

        throw new Error(
            "[TYPE] Input is disabled"
        );
    }

    const readonly =
        await input
            .getAttribute("readonly")
            .catch(() => null);

    if (readonly !== null) {

        throw new Error(
            "[TYPE] Input is readonly"
        );
    }

    await input.scrollIntoViewIfNeeded()
        .catch(() => { });

    await input.click({
        force: true,
        timeout: CONFIG.FIELD_TIMEOUT
    });

    await input.press(
        process.platform === "darwin"
            ? "Meta+A"
            : "Control+A"
    ).catch(() => { });

    await input.press("Backspace")
        .catch(() => { });

    await input.page()
        .waitForTimeout(80);

    await input.pressSequentially(
        value,
        {
            delay,
            timeout: 15000
        }
    );

    await input.evaluate(
        (el: HTMLInputElement) => {

            el.dispatchEvent(
                new Event(
                    "input",
                    {
                        bubbles: true,
                        cancelable: true
                    }
                )
            );

            el.dispatchEvent(
                new Event(
                    "change",
                    {
                        bubbles: true,
                        cancelable: true
                    }
                )
            );

            el.dispatchEvent(
                new Event(
                    "blur",
                    {
                        bubbles: true,
                        cancelable: true
                    }
                )
            );
        }
    ).catch(() => { });

    await input.blur()
        .catch(() => { });

    const actual =
        (
            await input
                .inputValue()
                .catch(() => "")
        ).trim();

    if (actual !== value) {

        console.log(
            `[TYPE] Verification mismatch. ` +
            `Expected="${value}", Actual="${actual}"`
        );

        await input.click({
            force: true,
            timeout: CONFIG.FIELD_TIMEOUT
        }).catch(() => { });

        await input.press(
            process.platform === "darwin"
                ? "Meta+A"
                : "Control+A"
        ).catch(() => { });

        await input.press("Backspace")
            .catch(() => { });

        await input.pressSequentially(
            value,
            {
                delay,
                timeout: 15000
            }
        );

        await input.blur()
            .catch(() => { });
    }

    console.log(
        `[TYPE] ${value.length} character(s) entered`
    );
}

async function typeIntoControl(
    page: Page,
    control: string,
    value: string,
    delay = CONFIG.TYPING_DELAY
): Promise<boolean> {

    const input =
        page
            .locator(
                `[formcontrolname="${control}"]`
            )
            .first();

    if (!(await input.count())) {

        console.log(
            `[TYPE] ${control} not found`
        );

        return false;
    }

    if (
        !(await input
            .isVisible()
            .catch(() => false))
    ) {

        console.log(
            `[TYPE] ${control} not visible`
        );

        return false;
    }

    const current =
        (
            await input
                .inputValue()
                .catch(() => "")
        ).trim();

    if (current === value) {

        console.log(
            `[TYPE] ${control} already populated`
        );

        return true;
    }

    await typeLikeUser(
        input,
        value,
        delay
    );

    return true;
}

async function typeDateLikeUser(
    input: Locator,
    value: string
): Promise<void> {

    await input.waitFor({
        state: "visible",
        timeout: CONFIG.FIELD_TIMEOUT
    });

    const current =
        (
            await input
                .inputValue()
                .catch(() => "")
        ).trim();

    if (current === value)
        return;

    const readonly =
        await input
            .evaluate(
                el =>
                    (
                        el as HTMLInputElement
                    ).readOnly
            )
            .catch(() => false);

    if (
        current &&
        readonly
    ) {

        console.log(
            `[DATE] Already populated -> ${current}`
        );

        return;
    }

    try {

        await input.scrollIntoViewIfNeeded()
            .catch(() => { });

        await input.click({
            force: true,
            timeout: CONFIG.FIELD_TIMEOUT
        });

        await input.press(
            process.platform === "darwin"
                ? "Meta+A"
                : "Control+A"
        ).catch(() => { });

        await input.press("Backspace")
            .catch(() => { });

        await input.pressSequentially(
            value,
            {
                delay:
                    CONFIG.DATE_TYPING_DELAY,
                timeout: 10000
            }
        );

        await input.blur()
            .catch(() => { });

        const actual =
            (
                await input
                    .inputValue()
                    .catch(() => "")
            ).trim();

        if (actual === value) {

            console.log(
                `[DATE] ${value} typed successfully`
            );

            return;
        }

        console.log(
            `[DATE] Keyboard typing did not bind correctly. ` +
            `Expected="${value}", Actual="${actual}". Using fallback.`
        );

    } catch {

        console.log(
            "[DATE] Keyboard date entry failed -> fallback"
        );
    }

    await input.fill(
        value,
        {
            timeout:
                CONFIG.FIELD_TIMEOUT
        }
    );

    await input.dispatchEvent(
        "input"
    ).catch(() => { });

    await input.dispatchEvent(
        "change"
    ).catch(() => { });

    await input.blur()
        .catch(() => { });
}

function ensureArtifactsDirectory() {

    if (
        !fs.existsSync(
            CONFIG.SCREENSHOT_DIR
        )
    ) {

        fs.mkdirSync(
            CONFIG.SCREENSHOT_DIR,
            {
                recursive: true
            }
        );
    }
}

function validateUploadPath(filePath: string): void {
    if (!fs.existsSync(filePath)) throw new Error(`[UPLOAD] File not found: ${filePath}`);
    const stat = fs.statSync(filePath);
    if (!stat.isFile() || stat.size < 1024) throw new Error(`[UPLOAD] Upload file is missing, empty, or too small: ${filePath}`);
    if (!isSupportedUploadFile(filePath)) throw new Error(`[UPLOAD] File extension/content mismatch: ${filePath}`);
}

function validateUploadFile(): void {
    validateUploadPath(CONFIG.UPLOAD_FILE);
    logger.info("Publisher profile document upload validated", {
        fileName: path.basename(CONFIG.UPLOAD_FILE),
        sizeBytes: fs.statSync(CONFIG.UPLOAD_FILE).size,
    });
}

async function closeDialogs(page: Page, reason = "profile navigation"): Promise<void> {
    const deadline = Date.now() + 2500;
    const dialogSelector = ".p-dialog:visible, .mat-mdc-dialog-container:visible, .mat-dialog-container:visible, [role='dialog']:visible";

    while (Date.now() < deadline) {
        const dialogs = page.locator(dialogSelector);
        const count = await dialogs.count().catch(() => 0);
        if (!count) return;

        let closedAny = false;
        for (let index = count - 1; index >= 0; index--) {
            const dialog = dialogs.nth(index);
            const text = (await dialog.innerText().catch(() => "")).replace(/\s+/g, " ").trim();

            if (/confirm\s*&\s*e-?sign|confirm\s+and\s+e-?sign|enter\s+(your\s+)?otp|aadhaar\s+otp|cdac|e-authentication/i.test(text)) {
                continue;
            }

            const hasLoginField = await dialog.locator('input[type="password"], input[type="email"], input[formcontrolname*="user" i], input[name*="user" i]').count().catch(() => 0);
            if (hasLoginField) continue;

            const button = dialog.locator([
                "button[aria-label*='close' i]",
                "button[title*='close' i]",
                "button:has-text('Close')",
                "button:has-text('OK')",
                "button:has-text('Done')",
                "button:has-text('Continue')",
                "button:has-text('Got it')",
                "[role='button']:has-text('Close')",
                "[role='button']:has-text('OK')",
                "[role='button']:has-text('Continue')"
            ].join(",")).first();

            if (await button.isVisible().catch(() => false) && await button.isEnabled().catch(() => false)) {
                await button.click({ force: true, timeout: 700 }).catch(() => undefined);
                closedAny = true;
                logger.info("Transient profile dialog closed", { reason });
            } else {
                await page.keyboard.press("Escape").catch(() => undefined);
                closedAny = true;
            }
        }

        if (!closedAny) return;
        await page.waitForTimeout(100);
    }
}

async function closeRealDialogs(
    page: Page,
    reason = ""
) {

    logger.info("Checking transient profile dialogs", { reason });

    const dialogs =
        page.locator(
            [
                ".p-dialog:visible",
                ".mat-mdc-dialog-container:visible",
                ".mat-dialog-container:visible",
                "[role='dialog']:visible"
            ].join(",")
        );

    const count =
        await dialogs.count()
            .catch(() => 0);

    if (!count)
        return;

    for (
        let i = count - 1;
        i >= 0;
        i--
    ) {

        const dialog =
            dialogs.nth(i);

        const closeButton =
            dialog.locator(
                [
                    "button[aria-label*='close' i]",
                    "button:has-text('Close')",
                    "button:has-text('OK')",
                    "button:has-text('Done')"
                ].join(",")
            ).first();

        if (
            await closeButton
                .isVisible()
                .catch(() => false)
        ) {

            await closeButton
                .click({
                    force: true,
                    timeout: 1000
                })
                .catch(() => { });
        }
    }
}

async function collectPageErrors(
    page: Page
): Promise<string[]> {

    const errors: string[] = [];

    const body =
        await page
            .locator(ModuleSelectors.S0018)
            .innerText()
            .catch(() => "");

    const lines =
        body
            .split("\n")
            .map(x => x.trim())
            .filter(Boolean);

    for (const line of lines) {

        if (
            /Invalid transaction|ESP|e-authentication failed|e-authentication|esign failed|e-sign failed/i
                .test(line)
        ) {

            errors.push(line);
        }
    }

    return [
        ...new Set(errors)
    ];
}

async function settleUI(
    page: Page
) {

    await page.waitForTimeout(
        CONFIG.UI_SETTLE
    );
}

async function ensureOnLiveProfile(
    page: Page
) {
    const PROFILE_TIMEOUT =
        CONFIG.PAGE_TIMEOUT || 60000;

    const FIELD_TIMEOUT = 15000;

    let url = page.url();

    if (
        /#.*\/login|\/login/i.test(url)
    ) {
        throw new Error(
            `[GUARD] Still on login page -> ${url}`
        );
    }

    if (
        !/profile|owner-profile/i.test(url)
    ) {
        console.log(
            `[GUARD] Navigating to profile -> ${CONFIG.PROFILE_URL}`
        );

        await page.goto(
            CONFIG.PROFILE_URL,
            {
                waitUntil: "domcontentloaded",
                timeout: PROFILE_TIMEOUT
            }
        );
    }

    const urlStart =
        Date.now();

    while (
        Date.now() - urlStart <
        PROFILE_TIMEOUT
    ) {
        url = page.url();

        if (
            /profile|owner-profile/i.test(url)
        ) {
            break;
        }

        if (
            /#.*\/login|\/login/i.test(url)
        ) {
            throw new Error(
                `[GUARD] Redirected back to login page -> ${url}`
            );
        }

        await page.waitForTimeout(500);
    }

    url = page.url();

    if (
        !/profile|owner-profile/i.test(url)
    ) {
        throw new Error(
            `[GUARD] Profile URL was not reached within ${PROFILE_TIMEOUT}ms -> ${url}`
        );
    }

    console.log(
        `[GUARD] Profile route reached -> ${url}`
    );

    const username =
        page.locator(
            ModuleSelectors.S0011
        ).first();

    const fieldStart =
        Date.now();

    let usernameReady = false;

    while (
        Date.now() - fieldStart <
        FIELD_TIMEOUT
    ) {
        try {

            const currentUrl =
                page.url();

            if (
                /#.*\/login|\/login/i.test(
                    currentUrl
                )
            ) {
                throw new Error(
                    `[GUARD] Session redirected to login -> ${currentUrl}`
                );
            }

            if (
                await username.count() > 0
            ) {
                const visible =
                    await username.isVisible()
                        .catch(() => false);

                const enabled =
                    await username.isEnabled()
                        .catch(() => false);

                if (
                    visible &&
                    enabled
                ) {
                    usernameReady = true;
                    break;
                }
            }
        } catch (error) {
            if (
                error instanceof Error &&
                error.message.includes(
                    "[GUARD]"
                )
            ) {
                throw error;
            }
        }

        await page.waitForTimeout(500);
    }

    if (!usernameReady) {
        const currentUrl =
            page.url();

        const usernameCount =
            await username.count()
                .catch(() => 0);

        console.error(
            `[GUARD] Profile field not ready after ${FIELD_TIMEOUT}ms`
        );

        console.error(
            `[GUARD] Current URL -> ${currentUrl}`
        );

        console.error(
            `[GUARD] userName locator count -> ${usernameCount}`
        );

        await page
            .screenshot({
                path:
                    "artifacts/profile-load-failure.png",
                fullPage: true
            })
            .catch(() => { });

        throw new Error(
            `[GUARD] Profile page did not become ready within ${FIELD_TIMEOUT}ms -> ${currentUrl}`
        );
    }

    const enabled =
        await username
            .isEnabled()
            .catch(() => false);

    if (!enabled) {
        throw new Error(
            "[GUARD] Profile page appears frozen - userName disabled"
        );
    }

    console.log(
        `[GUARD] Live profile OK -> ${page.url()}`
    );
}

async function readFieldValue(
    page: Page,
    control: string
): Promise<string> {

    const field =
        page.locator(
            `[formcontrolname="${control}"]`
        ).first();

    if (
        !(await field.count())
    ) {

        return "";
    }

    const tag =
        await field
            .evaluate(
                el =>
                    el.tagName.toLowerCase()
            )
            .catch(() => "");

    if (tag === "mat-select") {

        const value =
            await field
                .locator(
                    ".mat-mdc-select-value-text," +
                    ".mat-select-value-text"
                )
                .first()
                .textContent()
                .catch(() => "");

        return (
            value || ""
        ).trim();
    }

    const inputValue =
        await field
            .inputValue()
            .catch(() => "");

    if (
        inputValue &&
        inputValue.trim()
    ) {

        return inputValue.trim();
    }

    const text =
        await field
            .textContent()
            .catch(() => "");

    return (
        text || ""
    ).trim();
}

async function hasField(
    page: Page,
    control: string
): Promise<boolean> {

    return (
        await page
            .locator(
                `[formcontrolname="${control}"]`
            )
            .count()
            .catch(() => 0)
    ) > 0;
}

async function fillDateField(
    page: Page,
    control: string,
    value: string
) {

    const input =
        page.locator(
            `input[formcontrolname="${control}"]`
        ).first();

    if (!(await input.count()))
        return;

    await input
        .waitFor({
            state: "visible",
            timeout:
                CONFIG.FIELD_TIMEOUT
        })
        .catch(() => { });

    const current =
        (
            await input
                .inputValue()
                .catch(() => "")
        ).trim();

    if (current === value)
        return;

    const readonly =
        await input
            .evaluate(
                el =>
                    (
                        el as HTMLInputElement
                    ).readOnly
            )
            .catch(() => false);

    if (
        current &&
        readonly
    ) {

        console.log(
            `[DATE] ${control} already populated -> ${current}`
        );

        return;
    }

    await typeDateLikeUser(
        input,
        value
    );
}

async function isMatRadioChecked(
    radio: Locator
): Promise<boolean> {

    const native =
        radio
            .locator(
                ModuleSelectors.S0019
            )
            .first();

    if (
        await native.count()
    ) {

        if (
            await native
                .isChecked()
                .catch(() => false)
        ) {

            return true;
        }
    }

    const aria =
        await radio
            .getAttribute(
                "aria-checked"
            )
            .catch(() => null);

    if (
        aria === "true"
    ) {

        return true;
    }

    const cls =
        (
            await radio
                .getAttribute("class")
                .catch(() => "")
        ) || "";

    return /checked/i.test(cls);
}

async function getRadioOptions(
    page: Page,
    controlName: string
): Promise<Locator> {

    const group =
        page.locator(
            `[formcontrolname="${controlName}"]`
        ).first();

    let radios =
        group.locator(
            ModuleSelectors.S0020
        );

    let count =
        await radios.count()
            .catch(() => 0);

    if (!count) {

        radios =
            group.locator(
                ModuleSelectors.S0021
            );

        count =
            await radios.count()
                .catch(() => 0);
    }

    if (!count) {

        radios =
            page.locator(
                `mat-radio-group[formcontrolname="${controlName}"] ` +
                `mat-radio-button`
            );
    }

    return radios;
}

async function selectRadioGroupOption(
    page: Page,
    controlName: string,
    wanted: RegExp,
    label: string
): Promise<boolean> {

    console.log(
        `[RADIO] Looking for ${label} -> ${wanted}`
    );

    const group =
        page.locator(
            `[formcontrolname="${controlName}"]`
        ).first();

    if (!(await group.count())) {

        console.log(
            `[RADIO] ${controlName} group not found`
        );

        return false;
    }

    await group
        .waitFor({
            state: "visible",
            timeout: 5000
        })
        .catch(() => { });

    const radios =
        await getRadioOptions(
            page,
            controlName
        );

    const count =
        await radios.count()
            .catch(() => 0);

    console.log(
        `[RADIO] ${controlName} -> detected ${count} option(s)`
    );

    if (!count) {

        throw new Error(
            `[RADIO] No radio options found for ${controlName}`
        );
    }

    let selectedRadio:
        Locator | null = null;

    const available: string[] = [];

    for (
        let i = 0;
        i < count;
        i++
    ) {

        const radio =
            radios.nth(i);

        const text =
            (
                await radio
                    .innerText({
                        timeout: 700
                    })
                    .catch(() => "")
            ).trim();

        available.push(text);

        if (
            !selectedRadio &&
            wanted.test(text)
        ) {

            selectedRadio =
                radio;
        }
    }

    console.log(
        `[RADIO] ${controlName} available options:`,
        available
    );

    if (!selectedRadio) {

        throw new Error(
            `[RADIO] ${label} option not found.\n` +
            `Requested: ${wanted}\n` +
            `Available: ${available.join(" | ")}`
        );
    }

    if (
        await isMatRadioChecked(
            selectedRadio
        )
    ) {

        console.log(
            `[RADIO] ${label} already selected`
        );

        return true;
    }

    try {

        await selectedRadio.click({
            force: true,
            timeout:
                CONFIG.RADIO_TIMEOUT
        });

    } catch {

        const native =
            selectedRadio
                .locator(
                    ModuleSelectors.S0019
                )
                .first();

        if (
            await native.count()
        ) {

            try {

                await native.check({
                    force: true,
                    timeout: 800
                });

            } catch {

                await native
                    .click({
                        force: true,
                        timeout: 800
                    })
                    .catch(() => { });
            }
        }
    }

    const start =
        Date.now();

    let checked = false;

    while (
        Date.now() - start <
        CONFIG.RADIO_VERIFY_TIMEOUT
    ) {

        checked =
            await isMatRadioChecked(
                selectedRadio
            );

        if (checked)
            break;

        await page.waitForTimeout(50);
    }

    if (!checked) {

        await selectedRadio.evaluate(
            (el: HTMLElement) => {

                const input =
                    el.querySelector(
                        'input[type="radio"]'
                    ) as HTMLInputElement | null;

                if (input) {

                    input.click();

                    input.dispatchEvent(
                        new Event(
                            "change",
                            {
                                bubbles: true
                            }
                        )
                    );
                }

                el.click();
            }
        ).catch(() => { });

        await page.waitForTimeout(100);

        checked =
            await isMatRadioChecked(
                selectedRadio
            );
    }

    const selectedText =
        (
            await selectedRadio
                .innerText()
                .catch(() => "")
        ).trim();

    console.log(
        `[RADIO] ${label} final selection -> ${selectedText} (checked=${checked})`
    );

    if (!checked) {

        throw new Error(
            `[RADIO] ${label} could not be selected`
        );
    }

    return true;
}

async function selectNatureOfOwnership(
    page: Page
) {

    await selectRadioGroupOption(
        page,
        "natureOfOwnership",
        PROFILE_OPTIONS.natureOfOwnership,
        "Nature of Ownership"
    );
}

async function selectCategoryCode(
    page: Page
) {

    const CONTROL =
        "categoryCode";

    const TARGET =
        PROFILE_OPTIONS.categoryCode;

    const candidates =
        page.locator(
            `[formcontrolname="${CONTROL}"]`
        );

    const candidateCount =
        await candidates.count()
            .catch(() => 0);

    if (!candidateCount) {

        throw new Error(
            "[CATEGORY] categoryCode dropdown not found"
        );
    }

    let select:
        Locator | null = null;

    for (
        let i = 0;
        i < candidateCount;
        i++
    ) {

        const candidate =
            candidates.nth(i);

        if (
            await candidate
                .isVisible()
                .catch(() => false)
        ) {

            select =
                candidate;

            break;
        }
    }

    if (!select) {

        throw new Error(
            "[CATEGORY] No visible categoryCode control"
        );
    }

    const current =
        await readFieldValue(
            page,
            CONTROL
        );

    if (
        current &&
        !/select|^--/i.test(current)
    ) {

        console.log(
            `[CATEGORY] Already selected -> ${current}`
        );

        return;
    }

    await page.keyboard
        .press("Escape")
        .catch(() => { });

    let opened = false;

    for (
        let attempt = 1;
        attempt <= 2;
        attempt++
    ) {

        console.log(
            `[CATEGORY] Opening dropdown attempt ${attempt}/2`
        );

        try {

            await select.click({
                force: true,
                timeout: 1500
            });

        } catch {

            continue;
        }

        const panel =
            page.locator(
                ".mat-mdc-select-panel:visible," +
                ".mat-select-panel:visible"
            ).last();

        if (
            await panel
                .isVisible()
                .catch(() => false)
        ) {

            opened = true;
            break;
        }

        await page.waitForTimeout(100);
    }

    if (!opened) {

        throw new Error(
            "[CATEGORY] Dropdown did not open"
        );
    }

    const panel =
        page.locator(
            ".mat-mdc-select-panel:visible," +
            ".mat-select-panel:visible"
        ).last();

    const options =
        panel.locator(
            ModuleSelectors.S0022
        );

    const optionCount =
        await options.count()
            .catch(() => 0);

    const available: string[] = [];

    let selectedOption:
        Locator | null = null;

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

        if (text)
            available.push(text);

        if (
            !selectedOption &&
            TARGET.test(text)
        ) {

            selectedOption =
                option;
        }
    }

    if (!selectedOption) {

        await page.keyboard
            .press("Escape")
            .catch(() => { });

        throw new Error(
            `[CATEGORY] Requested category not found.\n` +
            `Requested: ${TARGET}\n` +
            `Available: ${available.join(" | ")}`
        );
    }

    await selectedOption.click({
        force: true,
        timeout: 1500
    });

    await page.waitForTimeout(100);

    const selected =
        await readFieldValue(
            page,
            CONTROL
        );

    if (
        !selected ||
        /select|^--/i.test(selected)
    ) {

        throw new Error(
            "[CATEGORY] Category value was not bound"
        );
    }

    console.log(
        `[CATEGORY] Selected -> ${selected}`
    );
}

async function selectGovernmentOrganization(
    page: Page
) {

    if (
        !(await hasField(
            page,
            "governmentOrganization"
        ))
    ) {

        return;
    }

    await selectRadioGroupOption(
        page,
        "governmentOrganization",
        PROFILE_OPTIONS.governmentOrganization,
        "Government Organization"
    );
}

async function selectInitialProfileOptions(
    page: Page
) {

    console.log(
        "\n=================================================="
    );

    console.log(
        "[INITIAL OPTIONS] Starting required selection order"
    );

    console.log(
        "1. Nature of Ownership"
    );

    console.log(
        "2. Category"
    );

    console.log(
        "3. Government Organization"
    );

    console.log(
        "=================================================="
    );

    await selectNatureOfOwnership(page);

    await selectCategoryCode(page);

    await selectGovernmentOrganization(page);

    console.log(
        "[INITIAL OPTIONS] Completed"
    );
}

async function ensureGovernmentOrganizationBeforeSave(
    page: Page
) {

    if (
        !(await hasField(
            page,
            "governmentOrganization"
        ))
    ) {

        return;
    }

    const radios =
        await getRadioOptions(
            page,
            "governmentOrganization"
        );

    const count =
        await radios.count();

    for (
        let i = 0;
        i < count;
        i++
    ) {

        const radio =
            radios.nth(i);

        const text =
            (
                await radio
                    .innerText()
                    .catch(() => "")
            ).trim();

        if (
            PROFILE_OPTIONS
                .governmentOrganization
                .test(text)
        ) {

            const checked =
                await isMatRadioChecked(
                    radio
                );

            if (checked) {

                console.log(
                    "[GOV] Government Organization = No"
                );

                return;
            }

            await selectRadioGroupOption(
                page,
                "governmentOrganization",
                PROFILE_OPTIONS.governmentOrganization,
                "Government Organization"
            );

            return;
        }
    }

    throw new Error(
        "[GOV] 'No' radio not found"
    );
}

async function ensureDeclarationConsent(page: Page): Promise<void> {
    const declarationPattern = /I hereby declare that above entered information is valid and authenticated\.?/i;
    const declarationText = "I hereby declare that above entered information is valid and authenticated.";
    const isSelected = async (control: Locator): Promise<boolean> => {
        if (await control.isChecked().catch(() => false)) return true;
        const state = await control.evaluate((element: HTMLElement) => {
            const nodes = [element, ...Array.from(element.querySelectorAll<HTMLElement>("input, [role='checkbox'], .mat-checkbox, .mat-mdc-checkbox, .mdc-checkbox, .p-checkbox"))];
            return nodes.some(node => {
                if (node instanceof HTMLInputElement) return node.checked;
                const aria = node.getAttribute("aria-checked");
                const classes = node.className?.toString?.() || "";
                return aria === "true" || /mat-mdc-checkbox-checked|mat-checkbox-checked|mdc-checkbox--selected|p-checkbox-checked/.test(classes);
            });
        }).catch(() => false);
        return state;
    };

    const labelInput = page.getByLabel(declarationPattern).first();
    if (await labelInput.count().catch(() => 0)) {
        if (!(await isSelected(labelInput))) {
            await labelInput.check({ force: true, timeout: 3000 }).catch(async () => {
                const labels = await labelInput.evaluate((element: HTMLInputElement) => Array.from(element.labels || []).map(label => label.textContent || ""));
                const label = page.locator("label").filter({ hasText: declarationPattern }).first();
                if (labels.some(text => declarationPattern.test(text)) && await label.isVisible().catch(() => false)) {
                    await label.click({ force: true, timeout: 3000 });
                } else {
                    throw new Error("Associated declaration label is not clickable");
                }
            });
        }
        if (await isSelected(labelInput)) {
            logger.info("Declaration checkbox selected and verified");
            return;
        }
    }

    const roleCheckbox = page.getByRole("checkbox", { name: declarationPattern }).first();
    if (await roleCheckbox.count().catch(() => 0)) {
        if (!(await isSelected(roleCheckbox))) {
            await roleCheckbox.check({ force: true, timeout: 3000 }).catch(async () => {
                await roleCheckbox.click({ force: true, timeout: 3000 });
            });
        }
        if (await isSelected(roleCheckbox)) {
            logger.info("Declaration checkbox selected and verified");
            return;
        }
    }

    const nativeInputs = page.locator('input[type="checkbox"]');
    for (let index = 0; index < await nativeInputs.count(); index++) {
        const input = nativeInputs.nth(index);
        const details = await input.evaluate((element: HTMLInputElement) => {
            const labels = Array.from(element.labels || []).map(label => label.innerText || label.textContent || "").join(" ");
            let parent = element.parentElement;
            let matchingContainer = "";
            for (let depth = 0; parent && depth < 6; depth++, parent = parent.parentElement) {
                const text = (parent.innerText || "").replace(/\s+/g, " ").trim();
                const checkboxCount = parent.querySelectorAll('input[type="checkbox"]').length;
                if (text && checkboxCount === 1) {
                    matchingContainer = text;
                    break;
                }
            }
            return { labels, matchingContainer, checked: element.checked, disabled: element.disabled };
        }).catch(() => ({ labels: "", matchingContainer: "", checked: false, disabled: true }));

        if (!declarationPattern.test(details.labels) && !declarationPattern.test(details.matchingContainer)) continue;
        if (details.disabled) throw new Error("[CONSENT] Declaration checkbox is disabled");
        if (details.checked || await input.isChecked().catch(() => false)) {
            logger.info("Declaration checkbox already selected and verified");
            return;
        }

        let clicked = false;
        try {
            await input.check({ force: true, timeout: 2500 });
            clicked = true;
        } catch {
            const associatedLabel = page.locator("label").filter({ hasText: declarationPattern }).first();
            if (await associatedLabel.isVisible().catch(() => false)) {
                await associatedLabel.click({ force: true, timeout: 2500 });
                clicked = true;
            }
        }
        if (!clicked) {
            const container = input.locator('xpath=ancestor::*[.//input[@type="checkbox"]][1]');
            if (await container.count()) {
                await container.click({ force: true, timeout: 2500 });
            }
        }

        const deadline = Date.now() + 2000;
        while (Date.now() < deadline) {
            if (await input.isChecked().catch(() => false)) {
                logger.info("Declaration checkbox selected and verified");
                return;
            }
            await page.waitForTimeout(75);
        }
        throw new Error(`[CONSENT] Declaration checkbox was located but did not become checked: "${declarationText}"`);
    }

    const customControls = page.locator('mat-checkbox, .mat-mdc-checkbox, .mat-checkbox, [role="checkbox"], p-checkbox');
    for (let index = 0; index < await customControls.count(); index++) {
        const control = customControls.nth(index);
        if (!(await control.isVisible().catch(() => false))) continue;
        const text = (await control.innerText().catch(() => "")).replace(/\s+/g, " ").trim();
        if (!declarationPattern.test(text)) continue;
        if (!(await isSelected(control))) {
            const clickTarget = control.locator('label, .mat-mdc-checkbox-touch-target, .mdc-checkbox, .mat-checkbox-inner-container, [role="checkbox"]').first();
            if (await clickTarget.count()) await clickTarget.click({ force: true, timeout: 2500 });
            else await control.click({ force: true, timeout: 2500 });
        }
        const deadline = Date.now() + 2000;
        while (Date.now() < deadline) {
            if (await isSelected(control)) {
                logger.info("Declaration checkbox selected and verified");
                return;
            }
            await page.waitForTimeout(75);
        }
        throw new Error(`[CONSENT] Declaration checkbox did not become checked: "${declarationText}"`);
    }

    throw new Error(`[CONSENT] Could not find the checkbox associated with declaration: "${declarationText}"`);
}

async function ensureAllCheckboxes(page: Page): Promise<void> {
    await ensureDeclarationConsent(page);
}

async function enableAddressProof(
    page: Page
): Promise<boolean> {
    if (await getAddressProofDropdown(page)) return true;

    const declarationPattern = /i hereby declare that above entered information is valid and authenticated/i;
    const candidates = page.locator('mat-checkbox, .mat-mdc-checkbox, .mat-checkbox, [role="checkbox"], label, input[type="checkbox"]');
    const count = await candidates.count();
    let addressControl: Locator | null = null;

    for (let index = 0; index < count; index++) {
        const candidate = candidates.nth(index);
        if (!(await candidate.isVisible().catch(() => false))) continue;

        const text = await candidate.evaluate((element) => {
            const parts = [element.textContent || '', element.getAttribute('aria-label') || '', element.getAttribute('title') || ''];
            let parent = element.parentElement;
            for (let depth = 0; parent && depth < 3; depth++, parent = parent.parentElement) {
                parts.push(parent.innerText || '');
            }
            return parts.join(' ').replace(/\s+/g, ' ').trim().slice(0, 600);
        }).catch(() => '');

        if (!/address\s*proof|proof\s*of\s*address|aadhaar\s*proof|aadhar\s*proof|identity\s*proof/i.test(text)) continue;
        if (declarationPattern.test(text)) continue;

        addressControl = candidate;
        break;
    }

    if (!addressControl) {
        const generatedDropdown = await waitForAddressProofDropdown(page, 1200);
        if (generatedDropdown) return true;
        throw new Error('[ADDRESS] Address-proof checkbox was not found by its label, and the address-proof document field is not available.');
    }

    const nativeInput = addressControl.locator('input[type="checkbox"]').first();
    const isChecked = async (): Promise<boolean> => {
        if (await nativeInput.count()) {
            if (await nativeInput.isChecked().catch(() => false)) return true;
        }
        const state = await addressControl!.evaluate((element: HTMLElement) => {
            const nodes = [element, ...Array.from(element.querySelectorAll<HTMLElement>('[role="checkbox"], .mat-checkbox, .mat-mdc-checkbox, .mdc-checkbox'))];
            return nodes.some(node =>
                node.getAttribute('aria-checked') === 'true' ||
                node.classList.contains('mat-checkbox-checked') ||
                node.classList.contains('mat-mdc-checkbox-checked') ||
                node.classList.contains('mdc-checkbox--selected') ||
                (node instanceof HTMLInputElement && node.checked)
            );
        }).catch(() => false);
        return state;
    };

    if (!(await isChecked())) {
        await addressControl.scrollIntoViewIfNeeded().catch(() => undefined);
        const targets = [
            addressControl.locator('label').first(),
            addressControl.locator('.mat-mdc-checkbox-touch-target, .mdc-checkbox, .mat-checkbox-inner-container').first(),
            nativeInput,
            addressControl
        ];
        let clicked = false;
        for (const target of targets) {
            if (!(await target.count())) continue;
            try {
                await target.click({ force: true, timeout: 1200 });
                clicked = true;
                break;
            } catch {
                continue;
            }
        }
        if (!clicked) throw new Error('[ADDRESS] Address-proof checkbox was located but could not be clicked.');
    }

    const deadline = Date.now() + 1800;
    while (Date.now() < deadline) {
        if (await isChecked()) {
            logger.info('Address-proof checkbox verified', { checked: true });
            return true;
        }
        if (await getAddressProofDropdown(page)) return true;
        await page.waitForTimeout(100);
    }

    const state = await addressControl.evaluate((element: HTMLElement) => ({
        text: (element.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 180),
        ariaChecked: element.getAttribute('aria-checked'),
        className: element.className,
        nativeChecked: (element.querySelector('input[type="checkbox"]') as HTMLInputElement | null)?.checked ?? null
    })).catch(() => null);

    if (await getAddressProofDropdown(page)) return true;
    throw new Error(`[ADDRESS] Address-proof checkbox did not reach checked state. Details: ${JSON.stringify(state)}`);
}

async function getAddressProofDropdown(
    page: Page
): Promise<Locator | null> {

    const selectors = [

        '[formcontrolname="addressProffDocument"]',

        '[formcontrolname="addressProofDocument"]',

        '[formcontrolname="addressProof"]'
    ];

    for (
        const selector of selectors
    ) {

        const locator =
            page
                .locator(selector)
                .first();

        if (
            await locator.count() &&
            await locator
                .isVisible()
                .catch(() => false)
        ) {

            return locator;
        }
    }

    return null;
}

async function selectAddressProof(
    page: Page
) {

    const dropdown =
        await getAddressProofDropdown(
            page
        );

    if (!dropdown) {

        console.log(
            "[ADDRESS] Address proof dropdown unavailable"
        );

        return false;
    }

    for (
        const control of [
            "addressProffDocument",
            "addressProofDocument",
            "addressProof"
        ]
    ) {

        if (
            await hasField(
                page,
                control
            )
        ) {

            const current =
                await readFieldValue(
                    page,
                    control
                );

            if (
                current &&
                ADHAR_REGEX.test(current)
            ) {

                console.log(
                    `[ADDRESS] Aadhaar already selected -> ${current}`
                );

                return true;
            }
        }
    }

    await dropdown.click({
        force: true,
        timeout: 1500
    });

    const panel =
        page.locator(
            ".mat-mdc-select-panel:visible," +
            ".mat-select-panel:visible"
        ).last();

    await panel.waitFor({
        state: "visible",
        timeout:
            CONFIG.DROPDOWN_TIMEOUT
    });

    const option =
        panel
            .locator(
                ModuleSelectors.S0022
            )
            .filter({
                hasText:
                    ADHAR_REGEX
            })
            .first();

    if (!(await option.count())) {

        const available =
            await panel
                .locator(
                    ModuleSelectors.S0022
                )
                .allTextContents()
                .catch(() => []);

        await page.keyboard
            .press("Escape")
            .catch(() => { });

        throw new Error(
            `[ADDRESS] Aadhaar option not found -> ${available.join(", ")}`
        );
    }

    await option.click({
        force: true,
        timeout: 1500
    });

    const selectedDeadline = Date.now() + 1500;
    let selectedValue = "";
    while (Date.now() < selectedDeadline) {
        for (const control of ["addressProffDocument", "addressProofDocument", "addressProof"]) {
            if (await hasField(page, control)) {
                selectedValue = await readFieldValue(page, control);
                if (ADHAR_REGEX.test(selectedValue)) break;
            }
        }
        if (ADHAR_REGEX.test(selectedValue)) break;
        await page.waitForTimeout(75);
    }

    if (!ADHAR_REGEX.test(selectedValue)) {
        throw new Error(`[ADDRESS] Aadhaar option was clicked but selection was not bound. Current value: ${selectedValue || "empty"}`);
    }

    logger.info("Address-proof document type verified", { documentType: selectedValue });
    return true;
}

async function fillNomineeDetails(
    page: Page
) {

    console.log(
        "[NOMINEE] Checking nominee section..."
    );

    let nomineeName =
        page
            .locator(
                ModuleSelectors.S0023
            )
            .first();

    if (!(await nomineeName.count())) {

        const addButton =
            page
                .locator(
                    ModuleSelectors.S0024
                )
                .first();

        if (
            await addButton.count() &&
            await addButton
                .isVisible()
                .catch(() => false)
        ) {

            await addButton.click({
                force: true,
                timeout: 1500
            });

            await page.waitForTimeout(200);
        }
    }

    nomineeName =
        page
            .locator(
                ModuleSelectors.S0023
            )
            .first();

    if (!(await nomineeName.count())) {

        console.log(
            "[NOMINEE] Nominee section unavailable -> skipped"
        );

        return false;
    }

    const nomineeDob =
        page.locator(
            ModuleSelectors.S0025
        ).first();

    const nomineeEmail =
        page.locator(
            ModuleSelectors.S0026
        ).first();

    const nomineeMobile =
        page.locator(
            ModuleSelectors.S0027
        ).first();

    const nomineeRelation =
        page.locator(
            ModuleSelectors.S0028
        ).first();

    if (
        await nomineeName
            .isVisible()
            .catch(() => false)
    ) {

        const current =
            (
                await nomineeName
                    .inputValue()
                    .catch(() => "")
            ).trim();

        if (!current) {

            await typeLikeUser(
                nomineeName,
                NOMINEE_DATA.name,
                CONFIG.TYPING_DELAY
            );
        }
    }

    if (
        await nomineeDob.count() &&
        await nomineeDob
            .isVisible()
            .catch(() => false)
    ) {

        const current =
            (
                await nomineeDob
                    .inputValue()
                    .catch(() => "")
            ).trim();

        if (!current) {

            await fillDateField(
                page,
                "nomineeDob",
                NOMINEE_DATA.dob
            );
        }
    }

    if (
        await nomineeEmail.count() &&
        await nomineeEmail
            .isVisible()
            .catch(() => false)
    ) {

        const current =
            (
                await nomineeEmail
                    .inputValue()
                    .catch(() => "")
            ).trim();

        if (!current) {

            await typeLikeUser(
                nomineeEmail,
                NOMINEE_DATA.email,
                CONFIG.TYPING_DELAY
            );
        }
    }

    if (
        await nomineeMobile.count() &&
        await nomineeMobile
            .isVisible()
            .catch(() => false)
    ) {

        const current =
            (
                await nomineeMobile
                    .inputValue()
                    .catch(() => "")
            ).trim();

        if (!current) {

            await typeLikeUser(
                nomineeMobile,
                NOMINEE_DATA.mobile,
                CONFIG.TYPING_DELAY
            );
        }
    }

    if (
        await nomineeRelation.count() &&
        await nomineeRelation
            .isVisible()
            .catch(() => false)
    ) {

        const current =
            await readFieldValue(
                page,
                "nomineeRelation"
            );

        if (
            !current ||
            /select/i.test(current)
        ) {

            await nomineeRelation.click({
                force: true,
                timeout: 1500
            });

            const panel =
                page.locator(
                    ".mat-mdc-select-panel:visible," +
                    ".mat-select-panel:visible"
                ).last();

            await panel.waitFor({
                state: "visible",
                timeout:
                    CONFIG.DROPDOWN_TIMEOUT
            });

            const option =
                panel
                    .locator(
                        ModuleSelectors.S0022
                    )
                    .filter({
                        hasText:
                            NOMINEE_DATA.relation
                    })
                    .first();

            if (!(await option.count())) {

                throw new Error(
                    "[NOMINEE] Relation option not found"
                );
            }

            await option.click({
                force: true,
                timeout: 1500
            });
        }
    }

    console.log(
        "[NOMINEE] Nominee details completed"
    );

    return true;
}

async function fileInputHasFile(
    input: Locator
): Promise<boolean> {

    return input
        .evaluate(
            (
                el: HTMLInputElement
            ) =>
                !!(
                    el.files &&
                    el.files.length > 0
                )
        )
        .catch(() => false);
}

async function uploadOneFile(
    page: Page,
    input: Locator,
    filePath: string,
    index: number,
    total: number
) {

    if (
        !(await input
            .isEnabled()
            .catch(() => false))
    ) {

        return false;
    }

    if (
        await fileInputHasFile(input)
    ) {

        console.log(
            `[UPLOAD] ${index}/${total} already populated`
        );

        return false;
    }

    validateUploadPath(filePath);
    await input.setInputFiles(filePath);

    const start =
        Date.now();

    while (
        Date.now() - start <
        CONFIG.UPLOAD_TIMEOUT
    ) {

        if (
            await fileInputHasFile(input)
        ) {

            break;
        }

        await page.waitForTimeout(50);
    }

    if (
        !(await fileInputHasFile(input))
    ) {

        throw new Error(
            `[UPLOAD] File was not attached ${index}/${total}`
        );
    }

    console.log(
        `[UPLOAD] ${index}/${total} completed`
    );

    return true;
}

async function uploadFiles(
    page: Page
) {

    validateUploadFile();

    const inputs =
        page.locator(
            ModuleSelectors.S0012
        );

    const total =
        await inputs.count();

    console.log(
        `[UPLOAD] Detected ${total} file input(s)`
    );

    let uploaded = 0;

    validateUploadFile();
    const imageFile = CONFIG.IMAGE_UPLOAD_FILE;
    validateUploadPath(imageFile);

    for (let i = 0; i < total; i++) {
        const input = inputs.nth(i);
        const metadata = await input.evaluate((element) => {
            const node = element as HTMLInputElement;
            const id = node.id;
            const linkedLabels = id
                ? Array.from(document.querySelectorAll(`label[for="${CSS.escape(id)}"]`)).map((label) => label.textContent || "").join(" ")
                : "";
            const parentText = node.closest(".form-group, .form-field, mat-form-field, .p-field, .field, section, div")?.textContent || "";
            return {
                accept: node.accept || "",
                label: `${linkedLabels} ${parentText}`.replace(/\s+/g, " ").trim().slice(0, 500),
            };
        }).catch(() => ({ accept: "", label: "" }));
        if (/affidavit/i.test(metadata.label)) {
            logger.info("Deferring affidavit upload to second-login profile update");
            continue;
        }
        const imageInput = /image|photo|photograph|passport.?size/i.test(metadata.label)
            || /image\//i.test(metadata.accept)
            || /\.(png|jpe?g)(,|$)/i.test(metadata.accept);
        const filePath = imageInput ? imageFile : CONFIG.UPLOAD_FILE;
        if (await uploadOneFile(page, input, filePath, i + 1, total)) uploaded++;
    }

    console.log(
        `[UPLOAD] New documents uploaded: ${uploaded}`
    );
}

async function runDynamicEngine(
    page: Page,
    engine: ProfileAutomationEngine
) {

    const fields =
        await engine.scanFields();

    console.log(
        `[ENGINE] Pass 1 -> ${fields.length} field(s)`
    );

    if (!fields.length)
        return;

    await engine.processFields(
        fields,
        PROFILE_DATA,
        DROPDOWN_DATA
    );
}

async function validateInitialSelections(
    page: Page
) {

    const category =
        await readFieldValue(
            page,
            "categoryCode"
        );

    if (
        !category ||
        /select|^--/i.test(category)
    ) {

        throw new Error(
            "[VALIDATE] Category is not selected"
        );
    }

    console.log(
        `[VALIDATE] Category -> ${category}`
    );

    const government =
        page
            .locator(
                ModuleSelectors.S0029
            )
            .first();

    if (await government.count()) {

        const radios =
            await getRadioOptions(
                page,
                "governmentOrganization"
            );

        const count =
            await radios.count();

        let selected = "";

        for (
            let i = 0;
            i < count;
            i++
        ) {

            const radio =
                radios.nth(i);

            if (
                await isMatRadioChecked(
                    radio
                )
            ) {

                selected =
                    (
                        await radio
                            .innerText()
                            .catch(() => "")
                    ).trim();

                break;
            }
        }

        console.log(
            `[VALIDATE] Government Organization -> ${selected}`
        );

        if (
            selected &&
            !PROFILE_OPTIONS
                .governmentOrganization
                .test(selected)
        ) {

            throw new Error(
                `[VALIDATE] Government Organization is ${selected}, expected No`
            );
        }
    }

    console.log(
        "[VALIDATE] Initial selections OK"
    );
}

async function validateRequired(
    page: Page
) {

    const critical = [
        "userName",
        "panNo",
        "pincode",
        "address"
    ];

    const missing: string[] = [];

    for (
        const control of critical
    ) {

        if (
            !(await hasField(
                page,
                control
            ))
        ) {

            continue;
        }

        const value =
            await readFieldValue(
                page,
                control
            );

        if (
            !value ||
            /select|^--/i.test(value)
        ) {

            missing.push(control);
        }
    }

    if (missing.length) {

        throw new Error(
            "[VALIDATE] Required fields empty:\n" +
            missing.join(", ")
        );
    }

    console.log(
        "[VALIDATE] Required fields OK"
    );
}

async function validateNomineeDetails(
    page: Page
) {

    const fields = [
        "nomineeName",
        "nomineeDob",
        "nomineeEmail",
        "nomineeMobile",
        "nomineeRelation"
    ];

    const missing: string[] = [];

    for (
        const control of fields
    ) {

        if (
            !(await hasField(
                page,
                control
            ))
        ) {

            missing.push(control);
            continue;
        }

        const value =
            await readFieldValue(
                page,
                control
            );

        if (
            !value ||
            /select|^--/i.test(value)
        ) {

            missing.push(control);
        }
    }

    if (missing.length) {

        throw new Error(
            "[NOMINEE] Missing:\n" +
            missing.join(", ")
        );
    }

    const email =
        await readFieldValue(
            page,
            "nomineeEmail"
        );

    if (
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/
            .test(email)
    ) {

        throw new Error(
            `[NOMINEE] Invalid email -> ${email}`
        );
    }

    const mobile =
        await readFieldValue(
            page,
            "nomineeMobile"
        );

    if (
        !/^\d{10}$/.test(mobile)
    ) {

        throw new Error(
            `[NOMINEE] Invalid mobile -> ${mobile}`
        );
    }

    console.log(
        "[VALIDATE] Nominee details OK"
    );
}

async function validateAddressProof(
    page: Page
) {

    const controls = [
        "addressProffDocument",
        "addressProofDocument",
        "addressProof"
    ];

    for (
        const control of controls
    ) {

        if (
            !(await hasField(
                page,
                control
            ))
        ) {

            continue;
        }

        const value =
            await readFieldValue(
                page,
                control
            );

        if (
            value &&
            ADHAR_REGEX.test(value)
        ) {

            console.log(
                `[VALIDATE] Address proof -> ${value}`
            );

            return;
        }
    }

    throw new Error(
        "[VALIDATE] Aadhaar/Address Proof not selected"
    );
}

async function validateFileInputs(
    page: Page
) {

    const inputs =
        page.locator(
            ModuleSelectors.S0012
        );

    const count =
        await inputs.count();

    if (!count)
        return;

    let populated = 0;

    for (
        let i = 0;
        i < count;
        i++
    ) {

        if (
            await fileInputHasFile(
                inputs.nth(i)
            )
        ) {

            populated++;
        }
    }

    console.log(
        `[VALIDATE] File inputs populated: ${populated}/${count}`
    );
}

const ESIGN_AADHAAR =
    TEST_DATA.esign.aadhaar?.trim() || "";

async function findOtpInput(
    page: Page
): Promise<Locator | null> {

    const selectors = [
        "#otp",
        "#OtpId",
        "#otpId",
        "#OTP",
        "input[name='otp']",
        "input[name='OTP']",
        "input[name*='otp' i]",
        "input[id*='otp' i]",
        "input[placeholder*='OTP' i]",
        "input[placeholder*='otp' i]",
        "input[maxlength='6']",
        "input[inputmode='numeric']"
    ];

    for (const selector of selectors) {

        const input =
            page.locator(selector).first();

        if (
            await input.count() &&
            await input.isVisible().catch(() => false)
        ) {

            return input;
        }
    }

    for (const frame of page.frames()) {

        if (frame === page.mainFrame())
            continue;

        for (const selector of selectors) {

            const input =
                frame.locator(selector).first();

            if (
                await input.count() &&
                await input.isVisible().catch(() => false)
            ) {

                return input;
            }
        }
    }

    return null;
}

async function waitForOtpInput(
    page: Page,
    timeout = 30000
): Promise<Locator | null> {

    const start =
        Date.now();

    while (
        Date.now() - start <
        timeout
    ) {

        const otp =
            await findOtpInput(page);

        if (otp)
            return otp;

        await page.waitForTimeout(500);
    }

    return null;
}

async function handleEAuthPage(
    authPage: Page
): Promise<void> {

    console.log(
        "\n=================================================="
    );

    console.log(
        "[E-AUTH] CDAC eSign page handling started"
    );

    console.log(
        "=================================================="
    );

    const aadhaar =
        TEST_DATA.esign.aadhaar || "";

    if (!aadhaar) {

        throw new Error(
            "[E-AUTH] ESIGN_AADHAAR is missing in .env"
        );
    }

    if (!/^\d{12}$/.test(aadhaar)) {

        throw new Error(
            "[E-AUTH] ESIGN_AADHAAR must contain exactly 12 digits"
        );
    }

    await authPage.waitForLoadState(
        "domcontentloaded",
        {
            timeout: 30000
        }
    ).catch(() => { });

    await authPage.waitForTimeout(2000);

    console.log(
        "[E-AUTH] URL ->",
        authPage.url()
    );

    await authPage.bringToFront()
        .catch(() => { });

    console.log(
        "[E-AUTH] Page title ->",
        await authPage.title().catch(() => "")
    );

    const aadhaarSelectors = [
        "#VidId",
        "#vidId",
        "#AadhaarNo",
        "#aadhaarNo",
        "#aadhaarNumber",
        "#AadhaarNumber",
        "input[name='VidId']",
        "input[name='vid']",
        "input[name='aadhaar']",
        "input[name='aadhaarNo']",
        "input[name='aadhaarNumber']",
        "input[id*='Vid' i]",
        "input[id*='aadhaar' i]",
        "input[name*='aadhaar' i]",
        "input[placeholder*='Aadhaar' i]",
        "input[placeholder*='VID' i]",
        "input[type='tel']"
    ];

    let aadhaarInput: Locator | null = null;

    for (const selector of aadhaarSelectors) {

        const locator =
            authPage.locator(selector).first();

        if (
            await locator.count() &&
            await locator.isVisible().catch(() => false)
        ) {

            aadhaarInput = locator;

            console.log(
                `[E-AUTH] Aadhaar input found -> ${selector}`
            );

            break;
        }
    }

    if (!aadhaarInput) {

        console.log(
            "[E-AUTH] Aadhaar input not found in main document. Searching frames..."
        );

        for (const frame of authPage.frames()) {

            if (frame === authPage.mainFrame())
                continue;

            for (const selector of aadhaarSelectors) {

                const locator =
                    frame.locator(selector).first();

                if (
                    await locator.count() &&
                    await locator.isVisible().catch(() => false)
                ) {

                    aadhaarInput = locator;

                    console.log(
                        `[E-AUTH] Aadhaar input found inside frame -> ${selector}`
                    );

                    break;
                }
            }

            if (aadhaarInput)
                break;
        }
    }

    if (!aadhaarInput) {

        const otp =
            await findOtpInput(authPage);

        if (otp) {

            console.log(
                "[E-AUTH] OTP page already visible"
            );

            return;
        }

        const body =
            await authPage
                .locator(ModuleSelectors.S0018)
                .innerText()
                .catch(() => "");

        console.log(
            "[E-AUTH] Page text:",
            body.substring(0, 2000)
        );

        throw new Error(
            "[E-AUTH] Aadhaar/VID input was not found on CDAC page"
        );
    }

    console.log(
        "[E-AUTH] Filling Aadhaar / VID using visible keyboard typing..."
    );

    await aadhaarInput
        .scrollIntoViewIfNeeded()
        .catch(() => { });

    await aadhaarInput
        .click({
            force: true,
            timeout: 5000
        })
        .catch(() => { });

    await aadhaarInput
        .press(
            process.platform === "darwin"
                ? "Meta+A"
                : "Control+A"
        )
        .catch(() => { });

    await aadhaarInput
        .press("Backspace")
        .catch(() => { });

    console.log(
        "[E-AUTH] Starting Aadhaar keyboard entry..."
    );

    await aadhaarInput.pressSequentially(
        aadhaar,
        {
            delay:
                CONFIG.AADHAAR_TYPING_DELAY,
            timeout:
                15000
        }
    );

    console.log(
        "[E-AUTH] Aadhaar keyboard entry completed"
    );

    await aadhaarInput.evaluate(
        (
            el: HTMLInputElement
        ) => {

            for (
                const type of [
                    "input",
                    "change",
                    "keyup"
                ]
            ) {

                el.dispatchEvent(
                    new Event(
                        type,
                        {
                            bubbles: true,
                            cancelable: true
                        }
                    )
                );
            }
        }
    ).catch(() => { });

    await authPage.waitForTimeout(700);

    const enteredValue =
        (
            await aadhaarInput
                .inputValue()
                .catch(() => "")
        ).replace(/\D/g, "");

    console.log(
        `[E-AUTH] Aadhaar entered -> ${enteredValue.length} digits`
    );

    if (enteredValue !== aadhaar) {

        throw new Error(
            `[E-AUTH] Aadhaar was not filled correctly. ` +
            `Expected=${aadhaar.length}, Actual=${enteredValue.length}`
        );
    }

    console.log(
        "[E-AUTH] Aadhaar filled successfully"
    );

    const otpButtonSelectors = [
        "#getOtpId",
        "#getOTPId",
        "#getOtp",
        "#getOTP",
        "button:has-text('Get OTP')",
        "button:has-text('GET OTP')",
        "input[value*='Get OTP' i]",
        "button:has-text('Generate OTP')",
        "button:has-text('Send OTP')"
    ];

    let getOtpButton: Locator | null = null;

    for (const selector of otpButtonSelectors) {

        const button =
            authPage.locator(selector).first();

        if (
            await button.count() &&
            await button.isVisible().catch(() => false)
        ) {

            getOtpButton = button;

            console.log(
                `[E-AUTH] Get OTP button found -> ${selector}`
            );

            break;
        }
    }

    if (!getOtpButton) {

        console.log(
            "[E-AUTH] Searching frames for Get OTP button..."
        );

        for (const frame of authPage.frames()) {

            if (frame === authPage.mainFrame())
                continue;

            for (const selector of otpButtonSelectors) {

                const button =
                    frame.locator(selector).first();

                if (
                    await button.count() &&
                    await button.isVisible().catch(() => false)
                ) {

                    getOtpButton = button;

                    console.log(
                        `[E-AUTH] Get OTP found inside frame -> ${selector}`
                    );

                    break;
                }
            }

            if (getOtpButton)
                break;
        }
    }

    if (!getOtpButton) {

        throw new Error(
            "[E-AUTH] Get OTP button not found after Aadhaar entry"
        );
    }

    console.log(
        "[E-AUTH] Waiting for Get OTP button to become enabled..."
    );

    const buttonStart =
        Date.now();

    let buttonEnabled =
        false;

    while (
        Date.now() - buttonStart < 15000
    ) {

        const visible =
            await getOtpButton
                .isVisible()
                .catch(() => false);

        if (!visible) {

            await authPage.waitForTimeout(200);

            continue;
        }

        const disabled =
            await getOtpButton
                .isDisabled()
                .catch(() => false);

        const ariaDisabled =
            await getOtpButton
                .getAttribute("aria-disabled")
                .catch(() => null);

        const className =
            await getOtpButton
                .getAttribute("class")
                .catch(() => "");

        console.log(
            `[E-AUTH] Get OTP state -> disabled=${disabled}, ` +
            `aria-disabled=${ariaDisabled}, class=${className}`
        );

        if (
            !disabled &&
            ariaDisabled !== "true"
        ) {

            buttonEnabled = true;

            break;
        }

        await aadhaarInput
            .focus()
            .catch(() => { });

        await aadhaarInput
            .press("End")
            .catch(() => { });

        await aadhaarInput
            .press("ArrowLeft")
            .catch(() => { });

        await aadhaarInput
            .press("ArrowRight")
            .catch(() => { });

        await aadhaarInput
            .dispatchEvent("input")
            .catch(() => { });

        await aadhaarInput
            .dispatchEvent("change")
            .catch(() => { });

        await authPage.waitForTimeout(300);
    }

    if (!buttonEnabled) {

        const buttonHtml =
            await getOtpButton
                .evaluate(
                    el => el.outerHTML
                )
                .catch(() => "");

        throw new Error(
            "[E-AUTH] Get OTP button remained disabled after Aadhaar entry.\n" +
            `Button HTML:\n${buttonHtml.substring(0, 3000)}`
        );
    }

    console.log(
        "[E-AUTH] Get OTP button is ENABLED"
    );

    await getOtpButton
        .scrollIntoViewIfNeeded()
        .catch(() => { });

    try {

        await getOtpButton.click({
            timeout: 10000,
            noWaitAfter: true
        });

    } catch {

        console.log(
            "[E-AUTH] Normal Get OTP click failed -> force click"
        );

        await getOtpButton.click({
            force: true,
            timeout: 10000,
            noWaitAfter: true
        });
    }

    console.log(
        "[E-AUTH] Get OTP clicked successfully"
    );

    const otpInput =
        await waitForOtpInput(
            authPage,
            30000
        );

    if (!otpInput) {

        const body =
            await authPage
                .locator(ModuleSelectors.S0018)
                .innerText()
                .catch(() => "");

        throw new Error(
            "[E-AUTH] OTP input did not appear after Get OTP\n" +
            body.substring(0, 1500)
        );
    }

    console.log(
        "[E-AUTH] OTP input is visible"
    );

    console.log(
        "=================================================="
    );

    console.log(
        "[E-AUTH] WAITING FOR MANUAL OTP ENTRY"
    );

    console.log(
        "=================================================="
    );
}

function isCdacESignPage(
    page: Page
): boolean {

    return /esignservice\.cdac\.in\/esign2\.1/i.test(
        page.url()
    );
}

function isRniPage(
    page: Page
): boolean {

    return (
        /rni-uat/i.test(page.url()) &&
        !/esignservice\.cdac\.in/i.test(page.url())
    );
}

async function readActionLabel(control: Locator): Promise<string> {
    const values = await Promise.all([
        control.innerText().catch(() => ""),
        control.getAttribute("value").catch(() => null),
        control.getAttribute("aria-label").catch(() => null),
        control.getAttribute("title").catch(() => null)
    ]);
    const label = values.find((value): value is string => typeof value === "string" && value.trim().length > 0) || "";
    return label.replace(/\s+/g, " ").trim();
}

async function findConfirmESignDialog(
    page: Page
): Promise<Locator | null> {

    const dialogs = page.locator(
        [
            ".p-dialog:visible",
            ".mat-mdc-dialog-container:visible",
            ".mat-dialog-container:visible",
            "[role='dialog']:visible"
        ].join(",")
    );

    const count =
        await dialogs.count()
            .catch(() => 0);

    for (let i = 0; i < count; i++) {

        const dialog =
            dialogs.nth(i);

        const text = (
            await dialog
                .innerText()
                .catch(() => "")
        ).trim();

        if (
            /confirm.{0,40}e-?sign|complete.{0,30}e-?sign|proceed.{0,30}e-?sign|e-?sign.{0,40}confirm|digital.{0,20}sign|electronic.{0,20}sign|\be-?sign\b/i
                .test(text)
        ) {

            return dialog;
        }
    }

    return null;
}

async function waitForESignEntry(
    page: Page,
    context: BrowserContext,
    timeout = 60000
): Promise<{
    authPage: Page;
    confirmDialog?: Locator;
    confirmButton?: Locator;
}> {

    const start = Date.now();

    while (
        Date.now() - start < timeout
    ) {

        const pages =
            context.pages();

        for (const currentPage of pages) {

            if (currentPage.isClosed())
                continue;

            if (isCdacESignPage(currentPage)) {

                console.log(
                    "[ESIGN] CDAC detected ->",
                    currentPage.url()
                );

                return {
                    authPage: currentPage
                };
            }
        }

        if (
            !page.isClosed() &&
            !isCdacESignPage(page)
        ) {

            const dialog = await findConfirmESignDialog(page);
            if (dialog) {
                logger.info("Confirm & E-sign dialog detected");
                return { authPage: page, confirmDialog: dialog };
            }

            const pageActions = page.locator('button:visible, a:visible, [role="button"]:visible, input[type="button"]:visible, input[type="submit"]:visible');
            const actionCount = await pageActions.count().catch(() => 0);
            for (let index = 0; index < actionCount; index++) {
                const candidate = pageActions.nth(index);
                const label = await readActionLabel(candidate);
                if (/\be-?sign\b|confirm.{0,40}e-?sign|complete.{0,30}e-?sign|proceed.{0,30}e-?sign|digital.{0,20}sign|electronic.{0,20}sign/i.test(label) && await candidate.isEnabled().catch(() => false)) {
                    logger.info("eSign action detected outside dialog", { label });
                    return { authPage: page, confirmButton: candidate };
                }
            }
        }

        await page.waitForTimeout(250);
    }

    const urls =
        context
            .pages()
            .filter(p => !p.isClosed())
            .map(p => p.url())
            .join("\n");

    throw new Error(
        "[ESIGN] Neither CDAC nor Confirm & E-sign was detected " +
        `within ${timeout}ms.\nOpen pages:\n${urls}`
    );
}

async function handleConfirmAndESign(
    page: Page,
    context?: BrowserContext
): Promise<boolean> {

    const browserContext =
        context ?? page.context();

    console.log(
        "[ESIGN] Starting reliable eSign flow..."
    );

    try {

        if (isCdacESignPage(page)) {

            console.log(
                "[ESIGN] Already on CDAC ->",
                page.url()
            );

            await handleEAuthPage(page);

            await waitForESignSuccessPage(
                page,
                browserContext
            );

            return true;
        }

        const entry =
            await waitForESignEntry(
                page,
                browserContext,
                25000
            );

        if (
            entry.authPage &&
            isCdacESignPage(entry.authPage)
        ) {

            console.log(
                "[ESIGN] Direct CDAC flow detected"
            );

            await handleEAuthPage(
                entry.authPage
            );

            await waitForESignSuccessPage(
                entry.authPage,
                browserContext
            );

            return true;
        }

        const dialog = entry.confirmDialog;
        if (!dialog && !entry.confirmButton) {
            throw new Error("[ESIGN] Confirm & E-sign action disappeared before handling");
        }

        logger.info("Confirm & E-sign action is ready");

        let confirmButton: Locator | null = entry.confirmButton || null;
        if (!confirmButton && dialog) {
            const dialogButtons = dialog.locator("button:visible, a:visible, [role='button']:visible, input[type='button']:visible, input[type='submit']:visible");
            const direct = dialogButtons.filter({ hasText: /confirm.{0,40}e-?sign|complete.{0,30}e-?sign|proceed.{0,30}e-?sign|e-?sign.{0,40}confirm/i }).first();
            if (await direct.isVisible().catch(() => false)) {
                confirmButton = direct;
            } else {
                const count = await dialogButtons.count().catch(() => 0);
                for (let index = count - 1; index >= 0; index--) {
                    const candidate = dialogButtons.nth(index);
                    const label = await readActionLabel(candidate);
                    if (!label || /cancel|close|back|later|no/i.test(label)) continue;
                    if (/confirm|continue|proceed|complete|submit|e-?sign|yes|^ok$/i.test(label) && await candidate.isEnabled().catch(() => false)) {
                        confirmButton = candidate;
                        break;
                    }
                }
            }
        }

        if (!confirmButton) {
            throw new Error("[ESIGN] Confirm dialog was found, but no enabled confirmation action was resolved");
        }

        await confirmButton.waitFor({
            state: "visible",
            timeout: 10000
        });
        if (!(await confirmButton.isEnabled().catch(() => false))) {
            throw new Error("[ESIGN] Confirm & E-sign action is disabled");
        }

        const buttonText =
            await readActionLabel(confirmButton);

        console.log(
            `[ESIGN] Confirm button -> ${buttonText}`
        );

        await confirmButton
            .scrollIntoViewIfNeeded()
            .catch(() => { });

        await confirmButton.click({
            force: true,
            timeout: 10000,
            noWaitAfter: true
        });

        console.log(
            "[ESIGN] Confirm & E-sign clicked"
        );

        const start =
            Date.now();

        let authPage: Page | null = null;

        while (
            Date.now() - start < 25000
        ) {

            const pages =
                browserContext.pages();

            for (const currentPage of pages) {

                if (currentPage.isClosed())
                    continue;

                if (
                    isCdacESignPage(
                        currentPage
                    )
                ) {

                    authPage =
                        currentPage;

                    break;
                }
            }

            if (authPage)
                break;

            await page.waitForTimeout(300);
        }

        if (!authPage) {

            const urls =
                browserContext
                    .pages()
                    .filter(p => !p.isClosed())
                    .map(p => p.url())
                    .join("\n");

            throw new Error(
                "[ESIGN] CDAC page was not reached after Confirm & E-sign.\n" +
                "Open pages:\n" +
                urls
            );
        }

        console.log(
            "[ESIGN] CDAC page detected ->",
            authPage.url()
        );

        await authPage.waitForLoadState(
            "domcontentloaded",
            {
                timeout: 30000
            }
        ).catch(() => { });

        await authPage.bringToFront()
            .catch(() => { });

        await handleEAuthPage(
            authPage
        );

        await waitForESignSuccessPage(
            authPage,
            browserContext
        );

        console.log(
            "[ESIGN] RNI callback received"
        );

        if (
            !page.isClosed()
        ) {

            await page
                .bringToFront()
                .catch(() => { });

            await page.waitForTimeout(
                250
            );
        }

        const errors =
            await collectPageErrors(
                page
            );

        if (errors.length) {

            const relevant =
                errors.filter(
                    x =>
                        /invalid transaction|e-authentication failed|esign failed|e-sign failed/i
                            .test(x)
                );

            if (relevant.length) {

                throw new Error(
                    `[ESIGN] ${relevant.join(" | ")}`
                );
            }
        }

        console.log(
            "[ESIGN] COMPLETE"
        );

        return true;

    } catch (err: any) {

        console.error(
            "[ESIGN] Confirm & E-sign failed:",
            err?.message || err
        );

        ensureArtifactsDirectory();

        await page
            .screenshot({
                path:
                    CONFIG.ESIGN_FAILURE_SCREENSHOT,
                fullPage:
                    true
            })
            .catch(() => { });

        throw err;
    }
}

async function waitForESignSuccessPage(
    authPage: Page,
    browserContext?: BrowserContext
): Promise<boolean> {

    const context =
        browserContext ?? authPage.context();

    console.log(
        "[ESIGN] Waiting for OTP completion / RNI callback..."
    );

    const timeout =
        CONFIG.ESIGN_TIMEOUT;

    const start =
        Date.now();

    let finalResponseDetected = false;
    let sendAnywayHandled = false;

    async function handleChromeSendAnyway(
        currentPage: Page
    ): Promise<boolean> {

        if (
            currentPage.isClosed()
        ) {
            return false;
        }

        const url =
            currentPage.url();

        if (
            !url.includes(
                "chrome-error://chromewebdata"
            )
        ) {
            return false;
        }

        console.log(
            "[ESIGN] Chrome insecure connection warning detected"
        );

        console.log(
            "[ESIGN] Warning page ->",
            url
        );

        try {

            const proceedButton =
                currentPage.locator(
                    ModuleSelectors.S0030
                );

            if (
                await proceedButton.count()
            ) {

                console.log(
                    "[ESIGN] Send anyway button found"
                );

                await proceedButton
                    .waitFor({
                        state: "visible",
                        timeout: 3000
                    })
                    .catch(() => {});

                await proceedButton
                    .scrollIntoViewIfNeeded()
                    .catch(() => {});

                await proceedButton
                    .click({
                        force: true,
                        timeout: 3000
                    })
                    .catch(() => {});

                await currentPage
                    .waitForTimeout(1000);

                if (
                    !currentPage.url().includes(
                        "chrome-error://chromewebdata"
                    )
                ) {

                    console.log(
                        "[ESIGN] Send anyway clicked successfully"
                    );

                    return true;
                }
            }

        } catch (error) {

            console.log(
                "[ESIGN] Normal Send anyway click failed"
            );
        }

        try {

            const clicked =
                await currentPage
                    .evaluate(() => {

                        const button =
                            document.querySelector(
                                "#proceed-button"
                            ) as HTMLElement | null;

                        if (!button) {
                            return false;
                        }

                        button.click();

                        return true;
                    })
                    .catch(() => false);

            if (clicked) {

                console.log(
                    "[ESIGN] Send anyway DOM click attempted"
                );

                await currentPage
                    .waitForTimeout(1000);

                if (
                    !currentPage.url().includes(
                        "chrome-error://chromewebdata"
                    )
                ) {

                    console.log(
                        "[ESIGN] Send anyway completed"
                    );

                    return true;
                }
            }

        } catch {
            // Continue with keyboard attempt
        }

        try {

            console.log(
                "[ESIGN] Attempting Send anyway using keyboard"
            );

            await currentPage
                .bringToFront()
                .catch(() => {});

            await currentPage
                .keyboard
                .press("Tab")
                .catch(() => {});

            await currentPage
                .waitForTimeout(300);

            await currentPage
                .keyboard
                .press("Enter")
                .catch(() => {});

            await currentPage
                .waitForTimeout(1500);

            if (
                !currentPage.url().includes(
                    "chrome-error://chromewebdata"
                )
            ) {

                console.log(
                    "[ESIGN] Send anyway completed through keyboard"
                );

                return true;
            }

        } catch {
            // Continue polling
        }

        try {

            await currentPage
                .keyboard
                .press("Tab")
                .catch(() => {});

            await currentPage
                .waitForTimeout(200);

            await currentPage
                .keyboard
                .press("Enter")
                .catch(() => {});

            await currentPage
                .waitForTimeout(1500);

            if (
                !currentPage.url().includes(
                    "chrome-error://chromewebdata"
                )
            ) {

                console.log(
                    "[ESIGN] Send anyway completed on retry"
                );

                return true;
            }

        } catch {
            // Continue polling
        }

        console.log(
            "[ESIGN] Chrome warning still active"
        );

        return false;
    }

    while (
        Date.now() - start < timeout
    ) {

        const pages =
            context
                .pages()
                .filter(
                    p =>
                        !p.isClosed()
                );

        for (
            const currentPage of pages
        ) {

            if (
                currentPage.isClosed()
            ) {
                continue;
            }

            const url =
                currentPage.url();

            if (
                url.includes(
                    "chrome-error://chromewebdata"
                )
            ) {

                const handled =
                    await handleChromeSendAnyway(
                        currentPage
                    );

                if (handled) {

                    sendAnywayHandled = true;

                    console.log(
                        "[ESIGN] Browser warning cleared"
                    );

                    continue;
                }

                continue;
            }

            if (
                url.includes(
                    "/esign/finalResponse"
                )
            ) {

                if (
                    !finalResponseDetected
                ) {

                    finalResponseDetected = true;

                    console.log(
                        "[ESIGN] RNI finalResponse detected ->",
                        url
                    );
                }

                continue;
            }

            if (
                isRniPage(currentPage)
            ) {

                console.log(
                    "[ESIGN] RNI callback detected ->",
                    url
                );

                await currentPage
                    .waitForLoadState(
                        "domcontentloaded",
                        {
                            timeout: 30000
                        }
                    )
                    .catch(() => {});

                await currentPage
                    .waitForTimeout(1500);

                const finalUrl =
                    currentPage.url();

                console.log(
                    "[ESIGN] RNI final URL ->",
                    finalUrl
                );

                if (
                    finalUrl.includes(
                        "/esign/finalResponse"
                    )
                ) {
                    continue;
                }

                if (
                    finalUrl.includes(
                        "chrome-error://chromewebdata"
                    )
                ) {
                    continue;
                }

                const body =
                    await currentPage
                        .locator(ModuleSelectors.S0018)
                        .innerText()
                        .catch(() => "");

                if (
                    /e-authentication failed|invalid transaction|transaction failed|esign failed|e-sign failed|authentication failed/i
                        .test(body)
                ) {

                    throw new Error(
                        "[ESIGN] RNI returned eSign error:\n" +
                        body.substring(
                            0,
                            2500
                        )
                    );
                }

                const isESignStatusPage =
                    /e-sign-status|esign-status/i
                        .test(finalUrl);

                if (
                    isESignStatusPage
                ) {

                    console.log(
                        "[ESIGN] RNI eSign status page reached"
                    );

                    console.log(
                        "[ESIGN] RNI callback SUCCESS"
                    );

                    return true;
                }

                console.log(
                    "[ESIGN] RNI page detected but final eSign status not reached yet ->",
                    finalUrl
                );

                continue;
            }

            if (
                /esignservice\.cdac\.in\/esign2\.1/i
                    .test(url)
            ) {

                const body =
                    await currentPage
                        .locator(ModuleSelectors.S0018)
                        .innerText()
                        .catch(() => "");

                if (
                    /invalid transaction|transaction failed|e-authentication failed|authentication failed|esign failed|e-sign failed/i
                        .test(body)
                ) {

                    throw new Error(
                        "[ESIGN] CDAC authentication failed:\n" +
                        body.substring(
                            0,
                            2500
                        )
                    );
                }

                const otp =
                    await findOtpInput(
                        currentPage
                    );

                if (otp) {

                    console.log(
                        "[ESIGN] CDAC OTP page active - waiting for manual OTP..."
                    );

                } else {

                    console.log(
                        "[ESIGN] CDAC page active - waiting for callback..."
                    );
                }

                continue;
            }
        }

        await authPage
            .waitForTimeout(500)
            .catch(() => {});
    }

    ensureArtifactsDirectory();

    await authPage
        .screenshot({
            path:
                CONFIG.ESIGN_TIMEOUT_SCREENSHOT,
            fullPage:
                true
        })
        .catch(() => {});

    const openPages =
        context
            .pages()
            .filter(
                p =>
                    !p.isClosed()
            )
            .map(
                (p, index) =>
                    `${index + 1}. ${p.url()}`
            )
            .join("\n");

    throw new Error(
        `[ESIGN] Timeout after ${Math.round(timeout / 1000)}s.\n` +
        `finalResponseDetected=${finalResponseDetected}\n` +
        `sendAnywayHandled=${sendAnywayHandled}\n` +
        `Open pages:\n${openPages}`
    );
}

type ProfilePrimaryAction = {
    kind: "esign" | "update" | "save";
    locator: Locator;
    label: string;
};

async function findProfilePrimaryAction(page: Page): Promise<ProfilePrimaryAction | null> {
    const dialog = await findConfirmESignDialog(page);
    if (dialog) {
        const controls = dialog.locator('button:visible, a:visible, [role="button"]:visible, input[type="button"]:visible, input[type="submit"]:visible');
        const count = await controls.count().catch(() => 0);
        let explicitESign: ProfilePrimaryAction | null = null;
        let updateInDialog: ProfilePrimaryAction | null = null;
        let affirmative: ProfilePrimaryAction | null = null;

        for (let index = 0; index < count; index++) {
            const candidate = controls.nth(index);
            const label = await readActionLabel(candidate);
            if (!label || !(await candidate.isEnabled().catch(() => false))) continue;
            if (/^update(?:\s+profile)?$/i.test(label)) {
                updateInDialog = { kind: "update", locator: candidate, label };
                continue;
            }
            if (/e\s*-?\s*sign|digital\s*sign|sign\s*electronically/i.test(label)) {
                explicitESign = { kind: "esign", locator: candidate, label };
                break;
            }
            if (!/cancel|close|back|later|no|dismiss/i.test(label) && /confirm|continue|proceed|complete|submit|yes|^ok$/i.test(label)) {
                affirmative = { kind: "esign", locator: candidate, label };
            }
        }

        if (explicitESign) return explicitESign;
        if (updateInDialog) return updateInDialog;
        if (affirmative) return affirmative;
        return { kind: "esign", locator: dialog, label: "Confirm & eSign dialog" };
    }

    const controls = page.locator('button:visible, a:visible, [role="button"]:visible, input[type="button"]:visible, input[type="submit"]:visible');
    const count = await controls.count().catch(() => 0);
    let updateAction: ProfilePrimaryAction | null = null;
    let eSignAction: ProfilePrimaryAction | null = null;
    let saveAction: ProfilePrimaryAction | null = null;

    for (let index = 0; index < count; index++) {
        const candidate = controls.nth(index);
        const label = await readActionLabel(candidate);
        if (!label || /delete|close|add|cancel|logout|back|dismiss/i.test(label) || !(await candidate.isEnabled().catch(() => false))) continue;

        if (/^update(?:\s+profile)?$/i.test(label)) {
            updateAction = { kind: "update", locator: candidate, label };
            continue;
        }
        if (/e\s*-?\s*sign|digital\s*sign|sign\s*electronically/i.test(label)) {
            eSignAction = { kind: "esign", locator: candidate, label };
            continue;
        }
        if (/^(?:save(?:\s+profile)?|submit|save\s*&\s*next|save\s+and\s+next)$/i.test(label) && !saveAction) {
            saveAction = { kind: "save", locator: candidate, label };
        }
    }

    return updateAction || eSignAction || saveAction;
}

async function waitForProfileUpdateConfirmation(page: Page, timeout = 12000): Promise<void> {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
        const body = await page.locator("body").innerText().catch(() => "");
        if (/profile\s+(?:details\s+)?updated\s+successfully|updated\s+successfully|saved\s+successfully|successfully\s+(?:updated|saved)|update\s+successful|record\s+updated/i.test(body)) {
            logger.info("Publisher Profile update confirmed by portal");
            return;
        }
        if (/update\s+failed|failed\s+to\s+update|something\s+went\s+wrong|error\s+occurred/i.test(body)) {
            throw new Error(`[SAVE] Portal reported an update failure: ${body.replace(/\s+/g, " ").slice(0, 600)}`);
        }
        await page.waitForTimeout(250);
    }
    await page.screenshot({ path: CONFIG.FAILURE_SCREENSHOT, fullPage: true }).catch(() => undefined);
    throw new Error("[SAVE] Update was clicked, but no successful update confirmation appeared within the timeout.");
}

async function saveProfile(page: Page): Promise<"esign" | "updated"> {
    logger.info("Resolving Publisher Profile primary action");
    if (page.context().pages().some((currentPage) => !currentPage.isClosed() && isCdacESignPage(currentPage))) {
        const completed = await handleConfirmAndESign(page, page.context());
        if (!completed) throw new Error("[SAVE] Existing CDAC eSign session did not complete.");
        return "esign";
    }
    const action = await findProfilePrimaryAction(page);
    if (!action) {
        throw new Error("[SAVE] No enabled eSign, Update, Save or Submit action was found.");
    }

    if (action.kind === "esign") {
        logger.info("eSign action detected; starting eSign workflow", { label: action.label });
        const completed = await handleConfirmAndESign(page, page.context());
        if (!completed) throw new Error("[SAVE] eSign workflow did not complete.");
        return "esign";
    }

    await action.locator.scrollIntoViewIfNeeded().catch(() => undefined);
    await action.locator.click({ timeout: 10000 });
    logger.info("Publisher Profile action clicked", { action: action.kind, label: action.label });

    if (action.kind === "update") {
        await waitForProfileUpdateConfirmation(page);
        return "updated";
    }

    const started = Date.now();
    while (Date.now() - started < 5000) {
        if (page.context().pages().some((currentPage) => !currentPage.isClosed() && isCdacESignPage(currentPage))) {
            const completed = await handleConfirmAndESign(page, page.context());
            if (!completed) throw new Error("[SAVE] CDAC eSign workflow did not complete after Save.");
            return "esign";
        }
        if (await findConfirmESignDialog(page)) {
            const completed = await handleConfirmAndESign(page, page.context());
            if (!completed) throw new Error("[SAVE] eSign workflow did not complete after Save.");
            return "esign";
        }
        const postSaveControls = page.locator('button:visible, a:visible, [role="button"]:visible, input[type="button"]:visible, input[type="submit"]:visible');
        let eSignActionVisible = false;
        for (let index = 0; index < await postSaveControls.count().catch(() => 0); index++) {
            const candidate = postSaveControls.nth(index);
            const label = await readActionLabel(candidate);
            if (/e\s*-?\s*sign|digital\s*sign|sign\s*electronically/i.test(label) && await candidate.isEnabled().catch(() => false)) {
                eSignActionVisible = true;
                break;
            }
        }
        if (eSignActionVisible) {
            const completed = await handleConfirmAndESign(page, page.context());
            if (!completed) throw new Error("[SAVE] eSign workflow did not complete after Save.");
            return "esign";
        }
        await page.waitForTimeout(200);
    }

    await waitForProfileUpdateConfirmation(page);
    return "updated";
}

async function verifyProfile(
    page: Page
) {

    await page.goto(
        CONFIG.PROFILE_URL,
        {
            waitUntil:
                "domcontentloaded",

            timeout:
                CONFIG.PAGE_TIMEOUT
        }
    );

    await closeDialogs(
        page
    );

    await ensureOnLiveProfile(
        page
    );

    const username =
        await readFieldValue(
            page,
            "userName"
        );

    const pan =
        await readFieldValue(
            page,
            "panNo"
        );

    expect(username)
        .toBe(
            TEST_DATA
                .publisher
                .nameInEnglish
        );

    expect(pan)
        .toBe(
            UNIQUE_PAN
        );

    const nomineeName =
        await readFieldValue(
            page,
            "nomineeName"
        );

    const nomineeEmail =
        await readFieldValue(
            page,
            "nomineeEmail"
        );

    const nomineeMobile =
        await readFieldValue(
            page,
            "nomineeMobile"
        );

    const nomineeRelation =
        await readFieldValue(
            page,
            "nomineeRelation"
        );

    console.log(
        "[VERIFY] Nominee:"
    );

    console.log(
        ` Name -> ${nomineeName}`
    );

    console.log(
        ` Email -> ${nomineeEmail}`
    );

    console.log(
        ` Mobile -> ${nomineeMobile}`
    );

    console.log(
        ` Relation -> ${nomineeRelation}`
    );

    expect(nomineeName)
        .toBe(
            NOMINEE_DATA.name
        );

    expect(nomineeEmail)
        .toBe(
            NOMINEE_DATA.email
        );

    expect(nomineeMobile)
        .toBe(
            NOMINEE_DATA.mobile
        );

    expect(nomineeRelation)
        .toMatch(
            NOMINEE_DATA.relation
        );

    console.log(
        "[VERIFY] Saved profile and nominee verified"
    );
}

async function findAffidavitFileInput(page: Page): Promise<Locator> {
    const inputs = page.locator('input[type="file"]');
    const count = await inputs.count();
    for (let i = 0; i < count; i++) {
        const input = inputs.nth(i);
        const metadata = await input.evaluate((element) => {
            const node = element as HTMLInputElement;
            const linkedLabels = node.id
                ? Array.from(document.querySelectorAll(`label[for="${CSS.escape(node.id)}"]`)).map((label) => label.textContent || "").join(" ")
                : "";
            const parts = [node.id, node.name, node.accept, node.getAttribute("aria-label") || "", linkedLabels];
            let parent: HTMLElement | null = node.parentElement;
            for (let depth = 0; parent && depth < 7; depth++, parent = parent.parentElement) {
                parts.push((parent.innerText || "").slice(0, 1200));
                if (/affidavit/i.test(parts.join(" "))) break;
            }
            return parts.join(" ").replace(/\s+/g, " ").trim();
        }).catch(() => "");
        if (/affidavit/i.test(metadata) && await input.isEnabled().catch(() => false)) return input;
    }
    throw new Error(`[AFFIDAVIT UPDATE] No enabled file input associated with an affidavit label was found. File inputs detected: ${count}`);
}

async function findAffidavitAcknowledgement(page: Page, input: Locator): Promise<Locator> {
    const section = input.locator("xpath=ancestor::*[.//input[@type='checkbox']][1]");
    if (await section.count()) {
        const checkbox = section.locator('input[type="checkbox"]:visible').first();
        if (await checkbox.count()) return checkbox;
    }
    const candidates = page.locator('input[type="checkbox"]:visible');
    const count = await candidates.count();
    for (let i = 0; i < count; i++) {
        const checkbox = candidates.nth(i);
        const text = await checkbox.evaluate((element) => {
            let parent: HTMLElement | null = element.parentElement;
            const parts: string[] = [];
            for (let depth = 0; parent && depth < 5; depth++, parent = parent.parentElement) {
                parts.push(parent.innerText || "");
            }
            return parts.join(" ").replace(/\s+/g, " ").slice(0, 1200);
        }).catch(() => "");
        if (/affidavit|declaration|undertak|i agree|confirm/i.test(text)) return checkbox;
    }
    throw new Error("[AFFIDAVIT UPDATE] The affidavit acknowledgement checkbox was not found.");
}

async function findAddressProofFileInput(page: Page): Promise<Locator> {
    const inputs = page.locator('input[type="file"]');
    const count = await inputs.count();
    const addressDropdown = await getAddressProofDropdown(page);
    if (addressDropdown) {
        const groupedInputs = addressDropdown.locator("xpath=ancestor::*[.//input[@type='file']][1]").locator('input[type="file"]');
        if (await groupedInputs.count() === 1 && await groupedInputs.first().isEnabled().catch(() => false)) {
            return groupedInputs.first();
        }
    }
    const candidates: Array<{ locator: Locator; score: number }> = [];

    for (let index = 0; index < count; index++) {
        const input = inputs.nth(index);
        const metadata = await input.evaluate((element) => {
            const node = element as HTMLInputElement;
            const labels = node.id
                ? Array.from(document.querySelectorAll(`label[for="${CSS.escape(node.id)}"]`)).map((item) => item.textContent || "").join(" ")
                : "";
            const parts = [node.id, node.name, node.accept, node.getAttribute("aria-label") || "", labels];
            let parent: HTMLElement | null = node.parentElement;
            for (let depth = 0; parent && depth < 6; depth++, parent = parent.parentElement) parts.push(parent.innerText || "");
            return parts.join(" ").replace(/\s+/g, " ").trim().slice(0, 1200);
        }).catch(() => "");

        if (/affidavit|photo|photograph|passport.?size|profile.?image/i.test(metadata)) continue;
        let score = 0;
        if (/aadhaar|aadhar|adhar/i.test(metadata)) score += 5;
        if (/address.?proof|identity.?proof|id.?proof/i.test(metadata)) score += 4;
        if (/document|upload/i.test(metadata)) score += 1;
        if (score > 0 && await input.isEnabled().catch(() => false)) candidates.push({ locator: input, score });
    }

    candidates.sort((left, right) => right.score - left.score);
    if (candidates.length) return candidates[0].locator;

    const visibleFallbacks: Locator[] = [];
    for (let index = 0; index < count; index++) {
        const candidate = inputs.nth(index);
        if (await candidate.isVisible().catch(() => false) && await candidate.isEnabled().catch(() => false)) {
            const metadata = await candidate.evaluate((element) => {
                const node = element as HTMLInputElement;
                return `${node.id} ${node.name} ${node.accept}`.toLowerCase();
            }).catch(() => "");
            if (!/affidavit|image|photo/i.test(metadata)) visibleFallbacks.push(candidate);
        }
    }
    if (visibleFallbacks.length === 1) return visibleFallbacks[0];

    throw new Error(`[AADHAAR UPDATE] Address-proof file input not found or ambiguous. File inputs detected: ${count}`);
}

async function addressProofAlreadyUploaded(input: Locator): Promise<boolean> {
    if (await fileInputHasFile(input).catch(() => false)) return true;
    const state = await input.evaluate((element) => {
        let parent: HTMLElement | null = element.parentElement;
        const parts: string[] = [];
        for (let depth = 0; parent && depth < 7; depth++, parent = parent.parentElement) {
            parts.push(parent.innerText || "");
            if (parent.querySelector("a[href], [download], button[aria-label*='view' i]")) break;
        }
        const links = parent ? Array.from(parent.querySelectorAll("a[href], [download]")).map((item) => `${item.textContent || ""} ${(item as HTMLAnchorElement).getAttribute("href") || ""}`) : [];
        return `${parts.join(" ")} ${links.join(" ")}`.replace(/\s+/g, " ").trim();
    }).catch(() => "");
    return /uploaded|view\s+(document|file)|download|remove\s+(file|document)|[\w.-]+\.(pdf|png|jpe?g)(?:\b|$)/i.test(state);
}

async function ensureAadhaarAddressProof(page: Page): Promise<void> {
    if (!(await enableAddressProof(page))) {
        throw new Error("[AADHAAR UPDATE] Address-proof control is not available on the Owner Profile.");
    }

    if (!(await selectAddressProof(page))) {
        throw new Error("[AADHAAR UPDATE] Aadhaar could not be selected as the address-proof document.");
    }

    const input = await findAddressProofFileInput(page);
    if (await addressProofAlreadyUploaded(input)) {
        logger.info("Aadhaar/address-proof document already attached; upload skipped");
    } else {
        const filePath = CONFIG.ADDRESS_PROOF_FILE;
        validateUploadPath(filePath);
        await input.setInputFiles(filePath, { timeout: 10000 });
        const attached = await input.evaluate((element) => (element as HTMLInputElement).files?.[0]?.name || "").catch(() => "");
        if (attached !== path.basename(filePath)) {
            throw new Error(`[AADHAAR UPDATE] Upload verification failed. Expected ${path.basename(filePath)}, received ${attached || "no file"}`);
        }
        logger.info("Aadhaar/address-proof document attached", { fileName: attached, sizeBytes: fs.statSync(filePath).size });
    }

    await ensureGovernmentOrganizationBeforeSave(page);
    await ensureAllCheckboxes(page);
}

async function uploadAffidavitAndUpdateProfile(page: Page): Promise<void> {
    const affidavitPath = CONFIG.AFFIDAVIT_FILE;
    validateUploadPath(affidavitPath);
    if (path.extname(affidavitPath).toLowerCase() !== ".pdf") {
        throw new Error(`[AFFIDAVIT UPDATE] Expected a PDF affidavit: ${affidavitPath}`);
    }

    await ensureOnLiveProfile(page);
    await closeDialogs(page, "after eSign return to Owner Profile");
    await ensureAadhaarAddressProof(page);

    const fileInputs = page.locator('input[type="file"]');
    let affidavitReady = false;
    for (let i = 0; i < await fileInputs.count(); i++) {
        const candidate = fileInputs.nth(i);
        const label = await candidate.evaluate((element) => {
            const node = element as HTMLInputElement;
            const linked = node.id ? Array.from(document.querySelectorAll(`label[for="${CSS.escape(node.id)}"]`)).map((item) => item.textContent || "").join(" ") : "";
            let parent: HTMLElement | null = node.parentElement;
            const parts = [node.id, node.name, linked];
            for (let depth = 0; parent && depth < 6; depth++, parent = parent.parentElement) parts.push(parent.innerText || "");
            return parts.join(" ").replace(/\s+/g, " ").slice(0, 1200);
        }).catch(() => "");
        if (/affidavit/i.test(label) && await candidate.isEnabled().catch(() => false)) {
            affidavitReady = true;
            break;
        }
    }
    if (!affidavitReady) {
        const changeAction = page.locator('button:visible, a:visible, [role="button"]:visible')
            .filter({ hasText: /^(changes?|edit|modify|change details|edit profile|change scenario|change scenarios)$/i }).first();
        if (await changeAction.isVisible().catch(() => false) && await changeAction.isEnabled().catch(() => false)) {
            await changeAction.click({ timeout: 10000 });
            await page.waitForTimeout(300);
        }
    }

    const affidavitInput = await findAffidavitFileInput(page);
    if (await addressProofAlreadyUploaded(affidavitInput)) {
        logger.info("Affidavit already attached; upload skipped");
    } else {
        await affidavitInput.setInputFiles(affidavitPath, { timeout: 10000 });
        const attached = await affidavitInput.evaluate((element) => {
            const input = element as HTMLInputElement;
            return input.files?.[0]?.name || "";
        }).catch(() => "");
        if (attached !== path.basename(affidavitPath)) {
            throw new Error(`[AFFIDAVIT UPDATE] Selected file verification failed. Expected ${path.basename(affidavitPath)}, received ${attached || "no file"}`);
        }
        logger.info("Second-login affidavit attached", { fileName: attached, sizeBytes: fs.statSync(affidavitPath).size });
    }

    const acknowledgement = await findAffidavitAcknowledgement(page, affidavitInput);
    if (!(await acknowledgement.isChecked().catch(() => false))) {
        await acknowledgement.check({ force: true, timeout: 10000 });
    }
    if (!(await acknowledgement.isChecked().catch(() => false))) {
        throw new Error("[AFFIDAVIT UPDATE] Acknowledgement checkbox could not be checked.");
    }

    const updateButtons = page.locator('button:visible, input[type="submit"]:visible, [role="button"]:visible');
    const buttonCount = await updateButtons.count();
    let updateButton: Locator | null = null;
    for (let i = 0; i < buttonCount; i++) {
        const button = updateButtons.nth(i);
        const label = await readActionLabel(button);
        if (/^update(?:\s+profile)?$/i.test(label) && await button.isEnabled().catch(() => false)) {
            updateButton = button;
            break;
        }
    }
    if (!updateButton) throw new Error("[AFFIDAVIT UPDATE] Enabled Update button was not found after affidavit and checkbox selection.");

    await updateButton.scrollIntoViewIfNeeded();
    await updateButton.click({ timeout: 15000 });

    const deadline = Date.now() + 12000;
    let saved = false;
    while (Date.now() < deadline) {
        const body = await page.locator("body").innerText().catch(() => "");
        if (/profile updated successfully|updated successfully|saved successfully|update successful/i.test(body)) {
            saved = true;
            break;
        }
        if (/update failed|something went wrong|error occurred/i.test(body)) {
            throw new Error(`[AFFIDAVIT UPDATE] Portal reported an update failure: ${body.slice(0, 800)}`);
        }
        await page.waitForTimeout(250);
    }
    if (!saved) {
        await page.screenshot({ path: CONFIG.FAILURE_SCREENSHOT, fullPage: true }).catch(() => undefined);
        throw new Error("[AFFIDAVIT UPDATE] Update was clicked, but the portal success confirmation was not detected within 12 seconds.");
    }
    logger.info("Second-login affidavit update confirmed by portal");
}

async function closeCompletedESignWindows(page: Page, context: BrowserContext): Promise<void> {
    const pages = context.pages().filter(currentPage => !currentPage.isClosed());
    const profilePage = /profile|owner-profile/i.test(page.url())
        ? page
        : pages.find(currentPage => /profile|owner-profile/i.test(currentPage.url())) || page;

    for (const currentPage of pages) {
        if (currentPage.isClosed() || currentPage === profilePage) continue;
        const url = currentPage.url();
        const isESignWindow = isCdacESignPage(currentPage) || /\/esign(?:\/|[-_]?status)|digital.?sign|cdac/i.test(url);
        if (isESignWindow) {
            await currentPage.close().catch(() => undefined);
        }
    }

    if (!profilePage.isClosed()) {
        const dialogs = profilePage.locator(
            ".p-dialog:visible, .mat-mdc-dialog-container:visible, .mat-dialog-container:visible, [role='dialog']:visible"
        );
        const count = await dialogs.count().catch(() => 0);

        for (let index = count - 1; index >= 0; index--) {
            const dialog = dialogs.nth(index);
            const text = (await dialog.innerText().catch(() => "")).replace(/\s+/g, " ").trim();
            if (!/(e-?sign|digital signature|authentication).*(success|complete)|(success|complete).*(e-?sign|digital signature|authentication)/i.test(text)) continue;

            const closeButton = dialog.locator(
                "button:visible, a:visible, [role='button']:visible"
            ).filter({ hasText: /^(close|done|ok|finish)$/i }).first();

            if (await closeButton.isVisible().catch(() => false) && await closeButton.isEnabled().catch(() => false)) {
                await closeButton.click({ timeout: 1500 }).catch(() => undefined);
            }
        }

        await profilePage.bringToFront().catch(() => undefined);
        await profilePage.screenshot({ path: CONFIG.PROFILE_SCREENSHOT, fullPage: true }).catch(() => undefined);
    }

    logger.info("eSign success confirmed; authentication window closed and workflow stopped");
}

export async function completePublisherProfile(
    page: Page,
    afterInitialEsignRelogin?: () => Promise<void>
) {

    console.log(
        "\n=================================================="
    );

    console.log(
        "RNI PUBLISHER PROFILE AUTOMATION"
    );

    console.log(
        "=================================================="
    );

    page.setDefaultTimeout(10000);
    page.setDefaultNavigationTimeout(CONFIG.PAGE_TIMEOUT);
    page.on("dialog", async (dialog) => {
        logger.warn("Portal browser dialog detected", { type: dialog.type(), message: dialog.message().slice(0, 160) });
        await dialog.accept().catch(() => dialog.dismiss().catch(() => undefined));
    });

    ensureArtifactsDirectory();

    validateUploadFile();

    console.log(
        "[STEP 1] Opening live profile"
    );

    await ensureOnLiveProfile(
        page
    );

    await closeDialogs(
        page
    );

    console.log(
        "[STEP 2] Selecting initial options"
    );

    await selectInitialProfileOptions(
        page
    );

    await validateInitialSelections(
        page
    );

    console.log(
        "[STEP 3] Dynamic field scan"
    );

    const engine =
        new ProfileAutomationEngine(
            page
        );

    await runDynamicEngine(
        page,
        engine
    );

    console.log(
        "[STEP 4] Address proof detection"
    );

    await enableAddressProof(
        page
    );

    console.log(
        "[STEP 5] Address proof selection"
    );

    await selectAddressProof(
        page
    );

    console.log(
        "[STEP 6] Filling nominee details"
    );

    await fillNomineeDetails(
        page
    );

    console.log(
        "[STEP 7] Document upload"
    );

    await uploadFiles(
        page
    );

    console.log(
        "[STEP 8] Ensure Government Organization + checkboxes"
    );

    await ensureGovernmentOrganizationBeforeSave(
        page
    );

    await ensureAllCheckboxes(
        page
    );

    console.log(
        "[STEP 9] Final validation"
    );

    await validateRequired(
        page
    );

    await validateAddressProof(
        page
    );

    await validateNomineeDetails(
        page
    );

    await validateFileInputs(
        page
    );

    console.log(
        "[STEP 10] Save / Update"
    );

    const saveOutcome = await saveProfile(page);

    if (saveOutcome === "esign") {
        await closeCompletedESignWindows(page, page.context());
        console.log("PUBLISHER PROFILE ESIGN COMPLETED. WORKFLOW STOPPED.");
        return;
    }

    logger.info("Publisher Profile Update completed; eSign flow skipped because no eSign action was present");
    await page
        .screenshot({
            path: CONFIG.PROFILE_SCREENSHOT,
            fullPage: true
        })
        .catch(() => { });

    console.log(
        "\n=================================================="
    );

    console.log("PROFILE AUTOMATION + PROFILE UPDATE COMPLETED SUCCESSFULLY");

    console.log(
        "==================================================\n"
    );
}

async function handleInsecureConnectionWarning(
    context: BrowserContext,
    timeout = 1500
): Promise<boolean> {
    const deadline = Date.now() + timeout;

    while (Date.now() < deadline) {
        for (const page of context.pages()) {
            if (page.isClosed() || !page.url().includes("/esign/finalResponse")) continue;

            const proceedButton = page.locator(ModuleSelectors.S0030).first();
            if (await proceedButton.isVisible().catch(() => false)) {
                await proceedButton.click({ force: true, timeout: 1500 });
                logger.info("eSign browser warning accepted");
                return true;
            }
        }

        await new Promise((resolve) => setTimeout(resolve, 100));
    }

    return false;
}

