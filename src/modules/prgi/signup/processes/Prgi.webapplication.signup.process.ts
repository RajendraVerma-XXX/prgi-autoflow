import { expect } from "@playwright/test";
import { SELECTORS as ModuleSelectors } from "../selectors/index";
import type { Page, Locator, Response } from "@playwright/test";

import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import { logger } from "../../../../infrastructure/logging/logger";
import { credentialVault } from "../../../../core/security/credential-vault";
import { credentialManager } from "../../../../core/security/credential-manager";

dotenv.config();

export let XLSX: typeof import("xlsx") | null = null;
try {
    XLSX = require("xlsx");
} catch {
    logger.warn("[CONFIG] Excel export disabled because xlsx is unavailable");
}

import { getSignupTestData, type SignupRegistrationData, type SignupTestData } from "../test-data";
import { SignupPage } from "../pages";

export const BASE_URL =
    process.env.BASE_URL ||
    "http://35.244.3.22/rni-uat";

export const SIGNUP_URL =
    `${BASE_URL}/#/register`;

export const LOGIN_URL =
    process.env.LOGIN_URL ||
    `${BASE_URL}/#/auth/login`;

export const ARTIFACT_DIR =
    path.resolve(
        process.cwd(),
        "test",
        "artifacts",
        "signup-registration"
    );

export function envBool(name: string, fallback: boolean): boolean {
    const v = process.env[name];
    if (v === undefined || v === "") return fallback;
    return /^(1|true|yes|on)$/i.test(v.trim());
}

export const MANUAL = {
    EMAIL_OTP: envBool("MANUAL_EMAIL_OTP", false),
    MOBILE_OTP: envBool("MANUAL_MOBILE_OTP", false),
    CAPTCHA: envBool("MANUAL_CAPTCHA", true)
};

export const AUTOMATION_DIR =
    process.env.AUTOMATION_DIR?.trim() ||
    path.resolve(process.cwd(), "artifacts");

export const SIGNUP_CREDENTIALS_FILE =
    path.join(
        AUTOMATION_DIR,
        "signup-credentials.json"
    );

export const SIGNUP_CREDENTIALS_EXCEL =
    path.join(
        AUTOMATION_DIR,
        "signup-credentials.xlsx"
    );

export interface LoginAttempt {
    attemptedAt: string;
    success: boolean;
    loginUrl: string;
    error?: string;
}

export interface CreatedRegistration {
    testId: string;
    environment?: string;
    role: string;
    dob: string;
    email: string;
    mobile: string;
    password?: string;
    createdAt: string;
    signupUrl: string;
    success: boolean;
    loginAttempted: boolean;
    loginSuccess: boolean;
    loginAt?: string;
    loginUrl?: string;
    lastError?: string;
    loginHistory?: LoginAttempt[];
    updatedAt: string;
}

export interface SignupResult {
    success: boolean;
    message: string;
    source: "api" | "url" | "toast" | "body" | "form-state";
}

export function ensureDir(dir: string): void {
    fs.mkdirSync(dir, { recursive: true });
}

export function atomicWriteJson(filePath: string, data: unknown): void {
    const dir = path.dirname(filePath);
    ensureDir(dir);

    const tempPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    const json = JSON.stringify(data, null, 2);

    fs.writeFileSync(tempPath, json, { encoding: "utf8", flag: "w" });

    if (!fs.existsSync(tempPath)) {
        throw new Error(`[STORAGE] Temp file was not created: ${tempPath}`);
    }

    const tempSize = fs.statSync(tempPath).size;
    if (tempSize < 2) {
        throw new Error(`[STORAGE] Temp file is empty/too small: ${tempPath}`);
    }

    if (fs.existsSync(filePath)) {
        try {
            fs.unlinkSync(filePath);
        } catch {
            // ignore
        }
    }

    try {
        fs.renameSync(tempPath, filePath);
    } catch {
        fs.writeFileSync(filePath, json, { encoding: "utf8", flag: "w" });
        try { fs.unlinkSync(tempPath); } catch { /* ignore */ }
    }

    if (!fs.existsSync(filePath)) {
        throw new Error(`[STORAGE] Atomic write verification failed – file missing: ${filePath}`);
    }

    const finalRaw = fs.readFileSync(filePath, "utf8");
    const finalParsed = JSON.parse(finalRaw);
    if (!Array.isArray(finalParsed)) {
        throw new Error(`[STORAGE] Written file is not a valid JSON array`);
    }
}

export function readCredentials(): CreatedRegistration[] {
    ensureDir(AUTOMATION_DIR);

    if (!fs.existsSync(SIGNUP_CREDENTIALS_FILE)) {
        atomicWriteJson(SIGNUP_CREDENTIALS_FILE, []);
        return [];
    }

    try {
        const raw = fs.readFileSync(SIGNUP_CREDENTIALS_FILE, "utf8").trim();

        if (!raw) {
            atomicWriteJson(SIGNUP_CREDENTIALS_FILE, []);
            return [];
        }

        const parsed = JSON.parse(raw);

        if (!Array.isArray(parsed)) {
            logger.warn("[STORAGE] Credentials file had an invalid structure; reset completed");
            atomicWriteJson(SIGNUP_CREDENTIALS_FILE, []);
            return [];
        }

        const records = parsed as CreatedRegistration[];
        const sanitized = records.map((record) => {
            const { password: _legacyPassword, ...metadata } = record as CreatedRegistration & { password?: string };
            return metadata as CreatedRegistration;
        });

        if (records.some((record) => typeof record.password === "string" && record.password.length > 0)) {
            atomicWriteJson(SIGNUP_CREDENTIALS_FILE, sanitized);
            if (fs.existsSync(SIGNUP_CREDENTIALS_EXCEL)) {
                fs.unlinkSync(SIGNUP_CREDENTIALS_EXCEL);
            }
            logger.warn("[SECURITY] Legacy plaintext signup passwords were removed from credential exports");
        }

        return sanitized;
    } catch {
        logger.warn("[STORAGE] Credentials file was unreadable; backup and reset completed");
        const backup = `${SIGNUP_CREDENTIALS_FILE}.corrupt.${Date.now()}.bak`;
        try {
            fs.copyFileSync(SIGNUP_CREDENTIALS_FILE, backup);
        } catch {
            // ignore
        }

        atomicWriteJson(SIGNUP_CREDENTIALS_FILE, []);
        return [];
    }
}

export function writeCredentialsExcel(records: CreatedRegistration[]): void {
    if (!XLSX) return;

    try {
        ensureDir(AUTOMATION_DIR);

        const sorted = [...records].sort((a, b) => {
            const ta = a.updatedAt || a.createdAt || "";
            const tb = b.updatedAt || b.createdAt || "";
            return tb.localeCompare(ta);
        });

        const rows = sorted.map((r, idx) => ({
            "#": idx + 1,
            "Test ID": r.testId || "",
            "Role": r.role || "",
            "Email": r.email || "",
            "Mobile": r.mobile || "",
            "DOB": r.dob || "",
            "Signup Success": r.success ? "Yes" : "No",
            "Login Attempted": r.loginAttempted ? "Yes" : "No",
            "Login Success": r.loginSuccess ? "Yes" : "No",
            "Login URL": r.loginUrl || "",
            "Last Error": r.lastError || "",
            "Created At": r.createdAt || "",
            "Updated At": r.updatedAt || "",
            "Signup URL": r.signupUrl || "",
            "Login History Count": (r.loginHistory || []).length
        }));

        const ws = XLSX.utils.json_to_sheet(rows);

        const colWidths = [
            { wch: 5 },   // #
            { wch: 18 },  // Test ID
            { wch: 48 },  // Role
            { wch: 38 },  // Email
            { wch: 14 },  // Mobile
            { wch: 12 },  // DOB
            { wch: 14 },  // Signup Success
            { wch: 15 },  // Login Attempted
            { wch: 13 },  // Login Success
            { wch: 40 },  // Login URL
            { wch: 40 },  // Last Error
            { wch: 24 },  // Created At
            { wch: 24 },  // Updated At
            { wch: 40 },  // Signup URL
            { wch: 18 }
        ];
        ws["!cols"] = colWidths;
        ws["!freeze"] = { xSplit: 0, ySplit: 1 };

        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Credentials");

        const successCount = records.filter((r) => r.success).length;
        const loginOkCount = records.filter((r) => r.loginSuccess).length;
        const summaryRows = [
            { Metric: "Total Credentials", Value: records.length },
            { Metric: "Signup Successful", Value: successCount },
            { Metric: "Login Successful", Value: loginOkCount },
            { Metric: "Login Failed / Not Tried", Value: records.length - loginOkCount },
            { Metric: "Last Updated", Value: new Date().toISOString() },
            { Metric: "Source File", Value: SIGNUP_CREDENTIALS_FILE },
            { Metric: "Excel File", Value: SIGNUP_CREDENTIALS_EXCEL }
        ];
        const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
        wsSummary["!cols"] = [{ wch: 28 }, { wch: 55 }];
        XLSX.utils.book_append_sheet(wb, wsSummary, "Summary");

        XLSX.writeFile(wb, SIGNUP_CREDENTIALS_EXCEL);
    } catch (err) {
        logger.warn("[EXCEL] Credential export failed", { errorName: err instanceof Error ? err.name : "UnknownError" });
    }
}

export async function upsertCredential(record: CreatedRegistration): Promise<CreatedRegistration> {
    const emailKey = (record.email || "").trim().toLowerCase();

    if (!emailKey) {
        throw new Error("[STORAGE] Cannot upsert – email is empty");
    }
    const signupPassword = record.password;
    if (!signupPassword?.trim()) {
        throw new Error("[STORAGE] Cannot save signup account without a password");
    }

    await credentialVault.save({
        email: emailKey,
        mobile: record.mobile,
        password: signupPassword,
        identity: "ownerApplicant",
        createdAt: record.createdAt || new Date().toISOString(),
    });

    const list = readCredentials();

    const index = list.findIndex(
        (item) =>
            typeof item?.email === "string" &&
            item.email.trim().toLowerCase() === emailKey
    );

    const now = new Date().toISOString();
    const { password: _password, ...safeRecord } = record;
    const toSave: CreatedRegistration = {
        ...safeRecord,
        email: record.email.trim(),
        updatedAt: now
    };

    if (index >= 0) {
        const existing = list[index];
        toSave.loginHistory = [
            ...(existing.loginHistory || []),
            ...(record.loginHistory || [])
        ];
        if (toSave.loginHistory.length > 1) {
            const last = toSave.loginHistory[toSave.loginHistory.length - 1];
            const prev = toSave.loginHistory[toSave.loginHistory.length - 2];
            if (
                last.attemptedAt === prev.attemptedAt &&
                last.success === prev.success
            ) {
                toSave.loginHistory.pop();
            }
        }
        list[index] = { ...existing, ...toSave };
    } else {
        list.push(toSave);
    }

    atomicWriteJson(SIGNUP_CREDENTIALS_FILE, list);
    writeCredentialsExcel(list);

    const verified = readCredentials();
    const found = verified.find(
        (item) => item.email.trim().toLowerCase() === emailKey
    );

    if (!found) {
        throw new Error(`[STORAGE] Post-write verification failed – email not found: ${emailKey}`);
    }
    if (!(await credentialVault.exists(emailKey, "ownerApplicant"))) {
        throw new Error(`[STORAGE] Secure credential vault verification failed for ${emailKey}`);
    }

    logger.info("[STORAGE] Signup account metadata and secure credentials saved", { testId: found.testId });
    return found;
}

export function recordLoginResult(
    email: string,
    loginSuccess: boolean,
    loginUrl: string,
    error?: string
): void {
    const list = readCredentials();
    const emailKey = email.trim().toLowerCase();
    const index = list.findIndex(
        (item) =>
            typeof item?.email === "string" &&
            item.email.trim().toLowerCase() === emailKey
    );

    if (index === -1) {
        logger.warn("[STORAGE] Login result could not be recorded because the credential was not found");
        return;
    }

    const now = new Date().toISOString();
    const existing = list[index];

    const attempt: LoginAttempt = {
        attemptedAt: now,
        success: loginSuccess,
        loginUrl,
        error: error || undefined
    };

    const updated: CreatedRegistration = {
        ...existing,
        loginAttempted: true,
        loginSuccess,
        loginAt: now,
        loginUrl,
        lastError: error || undefined,
        loginHistory: [...(existing.loginHistory || []), attempt],
        updatedAt: now
    };

    list[index] = updated;
    atomicWriteJson(SIGNUP_CREDENTIALS_FILE, list);
    writeCredentialsExcel(list);
}

export function ensureAutomationStorage(): void {
    try {
        ensureDir(AUTOMATION_DIR);
        ensureDir(ARTIFACT_DIR);

        if (!fs.existsSync(SIGNUP_CREDENTIALS_FILE)) {
            atomicWriteJson(SIGNUP_CREDENTIALS_FILE, []);
        }

        const testPath = path.join(AUTOMATION_DIR, ".write-test.tmp");
        fs.writeFileSync(testPath, "ok", "utf8");
        fs.unlinkSync(testPath);
    } catch (error) {
        throw new Error(
            "[CONFIG] Cannot initialize automation storage.\n" +
            `Tried path: ${SIGNUP_CREDENTIALS_FILE}\n` +
            `Reason: ${error instanceof Error ? error.message : String(error)}`
        );
    }
}

ensureAutomationStorage();

export function loadSignupData(): SignupTestData {
    return getSignupTestData();
}

export function randomDigits(length: number): string {
    let value = "";
    for (let i = 0; i < length; i++) {
        value += Math.floor(Math.random() * 10);
    }
    return value;
}

export function resolveDynamicValue(value: string): string {
    return value
        .replace(/\$\{timestamp\}/g, Date.now().toString())
        .replace(/\$\{random10\}/g, randomDigits(10));
}

export function resolveEmail(value: string): string {
    return resolveDynamicValue(value).trim();
}

export function resolveMobile(value: string): string {
    const resolved = resolveDynamicValue(value);
    let digits = resolved.replace(/\D/g, "");

    if (digits.length > 10) {
        digits = digits.slice(-10);
    }

    while (digits.length < 10) {
        digits += randomDigits(1);
    }

    if (!/^[6-9]/.test(digits)) {
        digits =
            (Math.floor(Math.random() * 4) + 6).toString() +
            digits.slice(1);
    }

    if (!/^[6-9]\d{9}$/.test(digits)) {
        throw new Error(`[MOBILE] Invalid generated mobile number: ${digits}`);
    }

    return digits;
}

export async function waitForStableUI(page: Page): Promise<void> {
    await page.waitForLoadState("domcontentloaded").catch(() => {});
    await page.waitForTimeout(500);
}

export async function closeRealDialogs(page: Page): Promise<void> {
    page.on("dialog", async (dialog) => {
        await dialog.dismiss().catch(() => {});
    });
}

export function normalizeRole(value: string): string {
    return value
        .toLowerCase()
        .replace(/[-–—]/g, " ")
        .replace(/[^\w\s]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
}

export async function openRoleDropdown(page: Page, select: Locator, _attempt: number): Promise<Locator> {
    await select.scrollIntoViewIfNeeded().catch(() => {});
    await page.waitForTimeout(300);

    try {
        await select.click({ force: true, timeout: 5000 });
    } catch {
        await select.evaluate((el: HTMLElement) => el.click()).catch(() => {});
    }
    await page.waitForTimeout(400);

    let options = page.locator(ModuleSelectors.S0003);
    if ((await options.count()) === 0) {
        await select.focus().catch(() => {});
        await page.keyboard.press("Space").catch(() => {});
        await page.waitForTimeout(300);
        await page.keyboard.press("ArrowDown").catch(() => {});
        await page.waitForTimeout(400);
    }

    try {
        await page
            .locator(ModuleSelectors.S0004)
            .first()
            .waitFor({ state: "visible", timeout: 8000 });
    } catch {
        // continue
    }

    options = page.locator(ModuleSelectors.S0003);
    return options;
}

export async function collectAvailableRoles(options: Locator): Promise<string[]> {
    const count = await options.count();
    const availableRoles: string[] = [];
    for (let i = 0; i < count; i++) {
        const text = (await options.nth(i).textContent().catch(() => "")) || "";
        const clean = text.replace(/\s+/g, " ").trim();
        if (clean) availableRoles.push(clean);
    }
    return availableRoles;
}

export function roleMatches(requested: string, candidate: string): boolean {
    const req = normalizeRole(requested);
    const cand = normalizeRole(candidate);

    if (cand === req) return true;

    if (
        (req.includes("owner applicant") || req.includes("owner of newspapers")) &&
        (cand.includes("owner") || cand.includes("applicant")) &&
        (cand.includes("newspaper") || cand.includes("periodical") || cand.includes("periodicals"))
    ) {
        return true;
    }

    if (
        req.includes("printer keeper") &&
        cand.includes("printer") &&
        (cand.includes("keeper") || cand.includes("owner of printing press") || cand.includes("printing press"))
    ) {
        return true;
    }

    if (req.includes("chartered accountant") && cand.includes("chartered accountant")) {
        return true;
    }

    if (req.length > 8 && (cand.includes(req) || req.includes(cand))) {
        return true;
    }

    const reqTokens = req.split(" ").filter((t) => t.length > 3);
    const candTokens = new Set(cand.split(" ").filter((t) => t.length > 3));
    const overlap = reqTokens.filter((t) => candTokens.has(t)).length;
    if (overlap >= 2) return true;

    return false;
}

export async function selectSignupRole(page: Page, role: string): Promise<void> {
    const select = page
        .locator(
            [
                'mat-select[formcontrolname="userType"]',
                'mat-select[formcontrolname*="userType" i]',
                'mat-select[formcontrolname*="role" i]',
                'mat-select[aria-label*="user" i]',
                'mat-select[aria-label*="type" i]',
                "mat-select"
            ].join(",")
        )
        .first();

    await select.waitFor({ state: "visible", timeout: 20000 });
    await expect(select).toBeEnabled({ timeout: 10000 }).catch(() => {});

    const maxAttempts = 3;
    let availableRoles: string[] = [];
    let matched: Locator | null = null;
    let options: Locator = page.locator(ModuleSelectors.S0005);

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        await page.keyboard.press("Escape").catch(() => {});
        await page.waitForTimeout(250);

        options = await openRoleDropdown(page, select, attempt);
        availableRoles = await collectAvailableRoles(options);

        if (availableRoles.length === 0) {
            if (attempt < maxAttempts) {
                await page.waitForTimeout(800);
                continue;
            }
            break;
        }

        const count = await options.count();
        for (let i = 0; i < count; i++) {
            const option = options.nth(i);
            const text = (await option.textContent().catch(() => "")) || "";
            const clean = text.replace(/\s+/g, " ").trim();
            if (!clean) continue;

            if (roleMatches(role, clean)) {
                matched = option;
                break;
            }
        }

        if (matched) break;

        await page.keyboard.press("Escape").catch(() => {});
        await page.waitForTimeout(400);
    }

    if (!matched) {
        await page.keyboard.press("Escape").catch(() => {});
        throw new Error(
            `[ROLE] Could not find role "${role}" after ${maxAttempts} attempts. Available: ${availableRoles.join(" | ") || "(none)"}`
        );
    }

    await matched.scrollIntoViewIfNeeded().catch(() => {});
    try {
        await matched.click({ force: true, timeout: 5000 });
    } catch {
        await matched.evaluate((el: HTMLElement) => el.click()).catch(() => {});
    }

    await page.waitForTimeout(600);

    const selectedText = (await select.textContent().catch(() => "")) || "";
    const cleanSelected = selectedText.replace(/\s+/g, " ").trim();
    const selectedNormalized = normalizeRole(cleanSelected);
    const requestedNormalized = normalizeRole(role);

    const isAcceptable =
        selectedNormalized === requestedNormalized ||
        roleMatches(role, cleanSelected) ||
        (requestedNormalized.includes("printer keeper") &&
            selectedNormalized.includes("printer") &&
            (selectedNormalized.includes("keeper") || selectedNormalized.includes("printing press")));

    if (!isAcceptable) {
        throw new Error(`[ROLE] Selection mismatch: requested="${role}", selected="${cleanSelected}"`);
    }
}

export function parseDate(value: string): { year: number; month: number; day: number } {
    const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) {
        throw new Error(`[DATE] Invalid DOB "${value}". Expected YYYY-MM-DD`);
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);

    if (month < 1 || month > 12 || day < 1 || day > 31) {
        throw new Error(`[DATE] Invalid DOB "${value}".`);
    }

    return { year, month, day };
}

export async function selectDateOfBirth(page: Page, dateValue: string): Promise<void> {
    const target = parseDate(dateValue);

    const dobInput = page.locator(ModuleSelectors.S0008).first();
    await dobInput.scrollIntoViewIfNeeded();
    await dobInput.click({ force: true });

    const calendar = page.locator(ModuleSelectors.S0009).last();
    await expect(calendar).toBeVisible({ timeout: 10000 });

    const periodButton = calendar.locator(ModuleSelectors.S0010).first();
    if ((await periodButton.count()) === 0) {
        const fallback = calendar.locator(ModuleSelectors.S0011).first();
        if ((await fallback.count()) === 0) {
            throw new Error("[DOB] Calendar month/year button not found.");
        }
        await fallback.click();
    } else {
        await periodButton.click();
    }

    await page.waitForTimeout(300);

    let yearSelected = false;

    const exactYearButton = calendar.locator(`button[aria-label="${target.year}"]`).first();
    if ((await exactYearButton.count()) > 0 && (await exactYearButton.isVisible())) {
        await exactYearButton.click();
        yearSelected = true;
    }

    if (!yearSelected) {
        const yearTextButton = calendar
            .locator(ModuleSelectors.S0012)
            .filter({ hasText: new RegExp(`^\\s*${target.year}\\s*$`) })
            .first();

        if ((await yearTextButton.count()) > 0 && (await yearTextButton.isVisible())) {
            await yearTextButton.click();
            yearSelected = true;
        }
    }

    if (!yearSelected) {
        for (let attempt = 0; attempt < 30; attempt++) {
            const yearButton = calendar.locator(`button[aria-label="${target.year}"]`).first();
            if ((await yearButton.count()) > 0 && (await yearButton.isVisible())) {
                await yearButton.click();
                yearSelected = true;
                break;
            }

            const visibleYears = calendar.locator(ModuleSelectors.S0012);
            const yearValues: number[] = [];
            const yearCount = await visibleYears.count();

            for (let i = 0; i < yearCount; i++) {
                const text = (await visibleYears.nth(i).innerText().catch(() => "")).trim();
                const numeric = Number(text);
                if (Number.isInteger(numeric) && numeric >= 1900 && numeric <= 2100) {
                    yearValues.push(numeric);
                }
            }

            if (yearValues.length > 0) {
                const minYear = Math.min(...yearValues);
                const maxYear = Math.max(...yearValues);

                if (target.year < minYear) {
                    const previousButton = calendar.locator(ModuleSelectors.S0013).first();
                    if ((await previousButton.count()) === 0) {
                        throw new Error(`[DOB] Previous button not found for year ${target.year}`);
                    }
                    await previousButton.click();
                    await page.waitForTimeout(100);
                    continue;
                }

                if (target.year > maxYear) {
                    const nextButton = calendar.locator(ModuleSelectors.S0014).first();
                    if ((await nextButton.count()) === 0) {
                        throw new Error(`[DOB] Next button not found for year ${target.year}`);
                    }
                    await nextButton.click();
                    await page.waitForTimeout(100);
                    continue;
                }
            }

            const previousButton = calendar.locator(ModuleSelectors.S0013).first();
            if (target.year < new Date().getFullYear() && (await previousButton.count()) > 0) {
                await previousButton.click();
                await page.waitForTimeout(100);
                continue;
            }
            break;
        }
    }

    if (!yearSelected) {
        throw new Error(`[DOB] Could not select year ${target.year}`);
    }

    await page.waitForTimeout(300);

    const monthNames = [
        "January", "February", "March", "April", "May", "June",
        "July", "August", "September", "October", "November", "December"
    ];
    const targetMonth = monthNames[target.month - 1];

    let monthSelected = false;

    const monthAriaButton = calendar.locator(`button[aria-label="${targetMonth} ${target.year}"]`).first();
    if ((await monthAriaButton.count()) > 0 && (await monthAriaButton.isVisible())) {
        await monthAriaButton.click();
        monthSelected = true;
    }

    if (!monthSelected) {
        const monthButton = calendar
            .locator(ModuleSelectors.S0012)
            .filter({ hasText: new RegExp(`^\\s*${targetMonth}\\s*$`, "i") })
            .first();
        if ((await monthButton.count()) > 0 && (await monthButton.isVisible())) {
            await monthButton.click();
            monthSelected = true;
        }
    }

    if (!monthSelected) {
        const monthContent = calendar
            .locator(ModuleSelectors.S0015)
            .filter({ hasText: new RegExp(`^\\s*${targetMonth}\\s*$`, "i") })
            .first();
        if ((await monthContent.count()) > 0 && (await monthContent.isVisible())) {
            await monthContent.click();
            monthSelected = true;
        }
    }

    if (!monthSelected) {
        throw new Error(`[DOB] Could not select month ${targetMonth} ${target.year}`);
    }

    await page.waitForTimeout(300);

    const dateLabel = `${targetMonth} ${target.day}, ${target.year}`;

    const exactDate = calendar.locator(`button[aria-label="${dateLabel}"]`).first();
    if ((await exactDate.count()) > 0 && (await exactDate.isVisible())) {
        await exactDate.click();
    } else {
        const dayCells = calendar.locator(ModuleSelectors.S0016);
        let daySelected = false;
        const count = await dayCells.count();

        for (let i = 0; i < count; i++) {
            const cell = dayCells.nth(i);
            if (!(await cell.isVisible())) continue;

            const ariaLabel = await cell.getAttribute("aria-label");
            const text = (await cell.innerText().catch(() => "")).trim();

            if (ariaLabel === dateLabel || (!ariaLabel && text === String(target.day))) {
                await cell.click();
                daySelected = true;
                break;
            }
        }

        if (!daySelected) {
            const dayContent = calendar
                .locator(ModuleSelectors.S0015)
                .filter({ hasText: new RegExp(`^\\s*${target.day}\\s*$`) })
                .first();
            if ((await dayContent.count()) > 0 && (await dayContent.isVisible())) {
                await dayContent.click();
                daySelected = true;
            }
        }

        if (!daySelected) {
            throw new Error(`[DOB] Could not select day ${target.day} for ${targetMonth} ${target.year}`);
        }
    }

    await page.waitForTimeout(500);

    const selectedValue = await dobInput.inputValue();
    if (!selectedValue) {
        throw new Error(`[DOB] DOB input is empty after selection. Expected ${dateValue}`);
    }
}

export async function fillEmail(page: Page, email: string): Promise<void> {
    const input = page.locator(ModuleSelectors.S0017).first();
    await input.waitFor({ state: "visible", timeout: 15000 });
    await input.fill(email);
    await expect(input).toHaveValue(email);
}

export async function fillMobile(page: Page, mobile: string): Promise<void> {
    const input = page.locator(ModuleSelectors.S0018).first();
    await input.waitFor({ state: "visible", timeout: 15000 });
    await input.fill(mobile);
    await expect(input).toHaveValue(mobile);
}

export async function fillPassword(page: Page, password: string): Promise<void> {
    const passwordInput = page.locator(ModuleSelectors.S0019).first();
    const confirmInput = page.locator(ModuleSelectors.S0020).first();

    await passwordInput.waitFor({ state: "visible", timeout: 15000 });
    await confirmInput.waitFor({ state: "visible", timeout: 15000 });

    await passwordInput.fill(password);
    await confirmInput.fill(password);

    await expect(passwordInput).toHaveValue(password);
    await expect(confirmInput).toHaveValue(password);
}

export const DEFAULT_OTP = process.env.DEFAULT_OTP || "123456";

export async function waitForManualInput(
    page: Page,
    inputLocator: () => Locator,
    opts: {
        label: string;
        minLength?: number;
        needSame?: number;
        timeoutMs?: number;
        pollMs?: number;
    }
): Promise<string> {
    const minLength = opts.minLength ?? 4;
    const needSame = opts.needSame ?? 3;
    const timeoutMs = opts.timeoutMs ?? 10 * 60 * 1000;
    const pollMs = opts.pollMs ?? 500;

    logger.info("[MANUAL] Waiting for user input", { inputType: opts.label });

    const start = Date.now();
    let lastValue = "";
    let sameCount = 0;

    while (Date.now() - start < timeoutMs) {
        if (page.isClosed()) {
            throw new Error(`[MANUAL:${opts.label}] Page was closed while waiting.`);
        }

        try {
            const input = inputLocator();
            const visible = await input.isVisible().catch(() => false);
            if (!visible) {
                await new Promise((r) => setTimeout(r, pollMs));
                continue;
            }

            const value = (await input.inputValue().catch(() => "")).trim();

            if (value && value.length >= minLength) {
                if (value === lastValue) {
                    sameCount++;
                    if (sameCount >= needSame) {
                        return value;
                    }
                } else {
                    lastValue = value;
                    sameCount = 1;
                }
            } else {
                lastValue = "";
                sameCount = 0;
            }
        } catch (e) {
            const msg = e instanceof Error ? e.message : String(e);
            if (/Test ended|Target closed|Protocol error/i.test(msg)) {
                throw e;
            }
        }

        await new Promise((r) => setTimeout(r, pollMs));
    }

    throw new Error(
        `[MANUAL:${opts.label}] Not entered within ${Math.round(timeoutMs / 60000)} minutes.`
    );
}

export async function handleOtp(
    page: Page,
    type: "email" | "mobile",
    configuredOtp?: string
): Promise<void> {
    const fieldName = type === "email" ? "otpEmail" : "otpMob";
    const label = type.toUpperCase();
    const isManual =
        type === "email" ? MANUAL.EMAIL_OTP : MANUAL.MOBILE_OTP;

    const otpInput = page.locator(`[formcontrolname="${fieldName}"]`).first();
    await expect(otpInput).toBeVisible({ timeout: 15000 });

    const signupPage = page.prgi instanceof SignupPage ? page.prgi : new SignupPage(page);
    await signupPage.requestOtp(type);

    let otp: string;

    if (isManual) {
        otp = await waitForManualInput(
            page,
            () => page.locator(`[formcontrolname="${fieldName}"]`).first(),
            {
                label: `${label} OTP`,
                minLength: 4,
                needSame: 3,
                timeoutMs: 10 * 60 * 1000
            }
        );
    } else {
        otp =
            configuredOtp ||
            (type === "email" ? process.env.EMAIL_OTP : process.env.MOBILE_OTP) ||
            DEFAULT_OTP;

        await otpInput.fill(otp);
        await expect(otpInput).toHaveValue(otp);
    }

    const verifyButton = page
        .locator(ModuleSelectors.S0021)
        .filter({ hasText: /^Verify$/i })
        .first();

    await expect(verifyButton).toBeVisible({ timeout: 10000 });
    await expect(verifyButton).toBeEnabled({ timeout: 10000 });
    await verifyButton.click();
    await page.waitForTimeout(1500);

    const bodyText = (await page.locator(ModuleSelectors.S0002).innerText().catch(() => ""));
    if (
        /invalid otp|incorrect otp|wrong otp|expired otp|otp verification failed/i.test(
            bodyText
        )
    ) {
        throw new Error(`[OTP-${label}] Verification failed`);
    }
}

export async function handleCaptcha(page: Page, configuredCaptcha?: string): Promise<void> {
    if (page.isClosed()) {
        throw new Error("[CAPTCHA] Page is already closed.");
    }

    const input = page.locator(ModuleSelectors.S0022).first();
    await expect(input).toBeVisible({ timeout: 15000 });

    const autoCaptcha = configuredCaptcha || process.env.CAPTCHA;

    if (!MANUAL.CAPTCHA && autoCaptcha) {
        await input.fill(autoCaptcha);
        await expect(input).toHaveValue(autoCaptcha, { timeout: 10000 });
        return;
    }

    await waitForManualInput(
        page,
        () => page.locator(ModuleSelectors.S0022).first(),
        {
            label: "CAPTCHA",
            minLength: 3,
            needSame: 3,
            timeoutMs: 12 * 60 * 1000,
            pollMs: 500
        }
    );
}

export async function getBodyText(page: Page): Promise<string> {
    return (await page.locator(ModuleSelectors.S0002).innerText().catch(() => ""))
        .replace(/\s+/g, " ")
        .trim();
}

export const SIGNUP_SUCCESS_REGEX =
    /successfully\s*(registered|created|signed\s*up)|registration\s*(successful|completed|complete|successfully)|account\s*(created|successfully\s*created)|user\s*(created|successfully\s*created)|signup\s*(successful|completed|complete|successfully)|sign\s*up\s*(successful|completed|complete|successfully)|registration\s*has\s*been\s*submitted/i;

export const SIGNUP_ERROR_REGEX =
    /registration\s*failed|signup\s*failed|sign\s*up\s*failed|already\s*registered|already\s*exists|email\s*already|mobile\s*already|invalid\s*email|invalid\s*mobile|something\s*went\s*wrong|failed\s*to\s*register|unable\s*to\s*register|registration\s*error|error\s*occurred|internal\s*server\s*error|bad\s*request|unauthorized/i;

export async function getResponseText(response: Response): Promise<string> {
    try {
        const contentType = response.headers()["content-type"] || "";
        if (contentType.includes("application/json")) {
            const json = await response.json().catch(() => null);
            if (json) return JSON.stringify(json);
        }
        return await response.text();
    } catch {
        return "";
    }
}

export async function inspectSignupResponse(response: Response): Promise<SignupResult | null> {
    const url = response.url();
    const status = response.status();
    const method = response.request().method().toUpperCase();

    if (!["POST", "PUT", "PATCH"].includes(method)) return null;
    if (/login|signin|logout|captcha|otp|generateotp|verifyotp|refresh|token/i.test(url)) return null;

    const responseText = await getResponseText(response);
    if (!responseText) return null;

    const normalized = responseText.replace(/\s+/g, " ").trim();

    if (status >= 400) {
        return {
            success: false,
            message: `Signup API failed (${status}): ${normalized.slice(0, 4000)}`,
            source: "api"
        };
    }

    if (SIGNUP_ERROR_REGEX.test(normalized)) {
        return {
            success: false,
            message: `Signup API error: ${normalized.slice(0, 4000)}`,
            source: "api"
        };
    }

    if (status >= 200 && status < 300 && SIGNUP_SUCCESS_REGEX.test(normalized)) {
        return {
            success: true,
            message: `Signup API success: ${normalized.slice(0, 4000)}`,
            source: "api"
        };
    }

    try {
        const json = JSON.parse(responseText);
        const apiStatus = json?.status ?? json?.success ?? json?.isSuccess;

        if (apiStatus === true || apiStatus === "true") {
            return {
                success: true,
                message: `Signup API status=true: ${normalized.slice(0, 4000)}`,
                source: "api"
            };
        }
        if (apiStatus === false || apiStatus === "false") {
            return {
                success: false,
                message: `Signup API status=false: ${normalized.slice(0, 4000)}`,
                source: "api"
            };
        }
    } catch {
        // not JSON
    }

    return null;
}

export async function detectSignupResult(
    page: Page,
    beforeUrl: string,
    capturedApiResult?: SignupResult | null
): Promise<SignupResult> {
    if (capturedApiResult) {
        return capturedApiResult;
    }

    await page.waitForTimeout(1000);

    const url = page.url();
    if (/#\/auth\/login|#\/login|#\/signin|\/login|\/signin/i.test(url)) {
        return {
            success: true,
            message: "Registration redirected to login page.",
            source: "url"
        };
    }

    const selectors = [
        ".mat-mdc-snack-bar-container",
        ".mat-snack-bar-container",
        ".mat-mdc-simple-snack-bar",
        ".toast",
        ".toast-message",
        ".alert",
        ".alert-success",
        ".alert-danger",
        ".notification",
        ".notification-container",
        '[role="alert"]',
        '[role="dialog"]'
    ];

    for (const selector of selectors) {
        const loc = page.locator(selector);
        const count = await loc.count();
        if (count === 0) continue;

        const text = (await loc.allInnerTexts().catch(() => []))
            .join(" ")
            .replace(/\s+/g, " ")
            .trim();
        if (!text) continue;

        if (SIGNUP_ERROR_REGEX.test(text)) {
            return { success: false, message: text, source: "toast" };
        }
        if (SIGNUP_SUCCESS_REGEX.test(text)) {
            return { success: true, message: text, source: "toast" };
        }
    }

    const body = await getBodyText(page);
    if (SIGNUP_ERROR_REGEX.test(body)) {
        return { success: false, message: body.slice(-4000), source: "body" };
    }
    if (SIGNUP_SUCCESS_REGEX.test(body)) {
        return { success: true, message: body.slice(-4000), source: "body" };
    }

    const registrationInputs = [
        '[formcontrolname="userType"]',
        '[formcontrolname="dob"]',
        '[formcontrolname="email"]',
        '[formcontrolname="mobileno"]',
        '[formcontrolname="password"]',
        '[formcontrolname="password_confirmation"]',
        '[formcontrolname="captcha"]'
    ];

    let visibleRegistrationFields = 0;
    for (const selector of registrationInputs) {
        const locator = page.locator(selector);
        if (
            (await locator.count()) > 0 &&
            (await locator.first().isVisible().catch(() => false))
        ) {
            visibleRegistrationFields++;
        }
    }

    if (visibleRegistrationFields === 0 && url !== beforeUrl) {
        return {
            success: true,
            message: "Registration form disappeared after submission and application navigated away from signup.",
            source: "form-state"
        };
    }

    return {
        success: false,
        message:
            "Registration success could not be confirmed.\n" +
            `Current URL: ${url}\n` +
            `Visible registration fields: ${visibleRegistrationFields}\n` +
            `Page text: ${body.slice(-4000)}`,
        source: "body"
    };
}

async function findVisibleInput(
    scope: Locator,
    selectors: string[],
    label: string
): Promise<Locator> {
    for (const selector of selectors) {
        const candidates = scope.locator(selector);
        const count = await candidates.count();
        for (let index = 0; index < count; index++) {
            const candidate = candidates.nth(index);
            if (await candidate.isVisible().catch(() => false) && await candidate.isEnabled().catch(() => false)) {
                return candidate;
            }
        }
    }
    throw new Error(`[LOGIN] Visible and enabled ${label} input was not found in the active login form.`);
}

async function findActiveLoginForm(page: Page): Promise<Locator> {
    const passwordSelector = [
        'input[type="password"]',
        '[formcontrolname="password" i]',
        '[name="password" i]',
        '[name*="password" i]',
        '[autocomplete="current-password"]',
        'input[placeholder*="password" i]',
        'input[aria-label*="password" i]',
        '[data-placeholder*="password" i]'
    ].join(", ");

    const findInScope = async (scope: Locator): Promise<Locator | null> => {
        const forms = scope.locator("form:visible");
        const formCount = await forms.count().catch(() => 0);

        for (let index = 0; index < formCount; index++) {
            const form = forms.nth(index);
            const passwords = form.locator(passwordSelector);
            const passwordCount = await passwords.count().catch(() => 0);

            for (let passwordIndex = 0; passwordIndex < passwordCount; passwordIndex++) {
                const password = passwords.nth(passwordIndex);
                if (
                    await password.isVisible().catch(() => false) &&
                    await password.isEnabled().catch(() => false)
                ) {
                    return form;
                }
            }
        }

        const visiblePassword = scope.locator(passwordSelector);
        const passwordCount = await visiblePassword.count().catch(() => 0);

        for (let index = 0; index < passwordCount; index++) {
            const password = visiblePassword.nth(index);
            if (
                await password.isVisible().catch(() => false) &&
                await password.isEnabled().catch(() => false)
            ) {
                return scope;
            }
        }

        return null;
    };

    const startedAt = Date.now();
    while (Date.now() - startedAt < 8000) {
        const mainDocument = await findInScope(page.locator("body"));
        if (mainDocument) return mainDocument;

        for (const frame of page.frames()) {
            if (frame === page.mainFrame()) continue;
            const frameScope = await findInScope(frame.locator("body"));
            if (frameScope) return frameScope;
        }

        await page.waitForTimeout(150);
    }

    const visibleInputs: string[] = [];
    for (const frame of page.frames()) {
        const inputs = frame.locator("input:visible");
        const count = await inputs.count().catch(() => 0);
        for (let index = 0; index < Math.min(count, 12); index++) {
            const input = inputs.nth(index);
            visibleInputs.push(
                `${frame.url()} :: type=${await input.getAttribute("type").catch(() => "") || ""}, name=${await input.getAttribute("name").catch(() => "") || ""}, formcontrolname=${await input.getAttribute("formcontrolname").catch(() => "") || ""}, placeholder=${await input.getAttribute("placeholder").catch(() => "") || ""}, aria-label=${await input.getAttribute("aria-label").catch(() => "") || ""}`
            );
        }
    }

    throw new Error(
        `[LOGIN] Active login form was not found. Current URL: ${page.url()}. Visible inputs: ${visibleInputs.join(" | ") || "none"}. Frames: ${page.frames().map(frame => frame.url()).join(" | ")}`
    );
}

export async function findLoginEmailInput(page: Page): Promise<Locator> {
    const form = await findActiveLoginForm(page);
    return findVisibleInput(
        form,
        [
            '[formcontrolname="email"]',
            '[formcontrolname="username"]',
            '[formcontrolname="userName"]',
            'input[type="email"]',
            'input[name="email"]',
            'input[name="username"]',
            'input[placeholder*="email" i]',
            'input[placeholder*="username" i]'
        ],
        "User ID / Email"
    );
}

export async function findLoginPasswordInput(page: Page): Promise<Locator> {
    const form = await findActiveLoginForm(page);
    return findVisibleInput(
        form,
        [
            '[formcontrolname="password"]',
            'input[type="password"]',
            'input[name="password"]',
            'input[placeholder*="password" i]'
        ],
        "password"
    );
}

export async function findLoginButton(page: Page): Promise<Locator> {
    const form = await findActiveLoginForm(page);
    const candidates = form.locator(
        'button[type="submit"], input[type="submit"], button.mat-mdc-raised-button, button.mat-raised-button, button'
    );
    const count = await candidates.count();

    for (let index = 0; index < count; index++) {
        const button = candidates.nth(index);
        if (!(await button.isVisible().catch(() => false))) continue;
        const text = [
            await button.innerText().catch(() => ""),
            await button.getAttribute("aria-label").catch(() => ""),
            await button.getAttribute("value").catch(() => "")
        ].join(" ").replace(/\s+/g, " ").trim();
        const isSubmit = await button.getAttribute("type").catch(() => "") === "submit";
        if (/^\s*(login|log\s*in|sign\s*in|signin)\s*$/i.test(text) || (isSubmit && !text)) {
            return button;
        }
    }

    throw new Error("[LOGIN] A Login/Sign In submit button was not found inside the active login form.");
}

async function dismissBlockingLoginDialog(page: Page): Promise<void> {
    const dialogs = page.locator('[role="dialog"], mat-dialog-container, .modal.show, .modal[aria-modal="true"]');
    const count = await dialogs.count();

    for (let index = count - 1; index >= 0; index--) {
        const dialog = dialogs.nth(index);
        if (!(await dialog.isVisible().catch(() => false))) continue;
        const containsLoginPassword = await dialog.locator(
            '[formcontrolname="password"], input[type="password"], input[name="password"]'
        ).first().isVisible().catch(() => false);
        if (containsLoginPassword) return;

        const action = dialog.getByRole("button", {
            name: /^(ok|close|continue|got it|proceed)$/i
        }).first();
        if (await action.isVisible().catch(() => false)) {
            await action.click({ timeout: 5000 });
            await dialog.waitFor({ state: "hidden", timeout: 5000 }).catch(() => {});
            return;
        }

        const close = dialog.locator(
            '[aria-label="Close"], [data-dismiss="modal"], button[mat-dialog-close], .close'
        ).first();
        if (await close.isVisible().catch(() => false)) {
            await close.click({ timeout: 5000 });
            await dialog.waitFor({ state: "hidden", timeout: 5000 }).catch(() => {});
            return;
        }

        throw new Error(
            `[LOGIN] A blocking dialog is visible but has no safe close/continue action. Dialog text: ${(await dialog.innerText().catch(() => "")).slice(0, 500)}`
        );
    }
}

export async function getCredentialFromFile(email: string): Promise<CreatedRegistration & { password: string }> {
    const list = readCredentials();
    const emailKey = email.trim().toLowerCase();
    const found = list.find(
        (item) =>
            typeof item?.email === "string" &&
            item.email.trim().toLowerCase() === emailKey
    );

    if (!found) {
        throw new Error(`[LOGIN] Credential not found for email: ${email}`);
    }

    const secureCredential = await credentialVault.get(emailKey, "ownerApplicant");
    if (!secureCredential.password?.trim()) {
        throw new Error(`[LOGIN] Secure password is unavailable for email: ${email}`);
    }

    return { ...found, password: secureCredential.password };
}

export async function getLatestSuccessfulOwnerApplicantRegistration(): Promise<CreatedRegistration> {
    const environment = (process.env.TEST_ENV || process.env.NODE_ENV || "development").trim().toLowerCase();
    const record = readCredentials()
        .filter((item) => item.success && item.loginSuccess && (item.environment || "").trim().toLowerCase() === environment && /owner\s*\/\s*applicant|owner of newspapers and periodicals/i.test(item.role || ""))
        .sort((a, b) => (b.updatedAt || b.createdAt || "").localeCompare(a.updatedAt || a.createdAt || ""))[0];

    if (!record) {
        throw new Error(`A successfully registered and authenticated Signup Owner/Applicant account is required for ${environment.toUpperCase()}. Run Signup once in this environment.`);
    }

    const secureCredential = await credentialVault.get(record.email, "ownerApplicant", environment);
    if (secureCredential.email.trim().toLowerCase() !== record.email.trim().toLowerCase() || !secureCredential.password?.trim()) {
        throw new Error(`The latest Signup Owner/Applicant account has no matching secure credential in ${environment.toUpperCase()}. Re-enroll the exact account.`);
    }

    return { ...record, password: secureCredential.password };
}

export async function getLatestSuccessfulOwnerApplicantCredential(): Promise<{ email: string; mobile: string; password: string }> {
    const record = await getLatestSuccessfulOwnerApplicantRegistration();
    return {
        email: record.email.trim().toLowerCase(),
        mobile: record.mobile.replace(/\D/g, ""),
        password: String(record.password || ""),
    };
}

export async function loginWithSavedCredential(
    page: Page,
    registration: CreatedRegistration
): Promise<void> {
    const cred = await getCredentialFromFile(registration.email);
    const loginResponses: Array<{ url: string; status: number; body: string }> = [];
    const responseListener = async (response: Response) => {
        if (!/login|auth|token|session/i.test(response.url())) return;
        loginResponses.push({
            url: response.url(),
            status: response.status(),
            body: (await response.text().catch(() => "")).slice(0, 1200)
        });
    };

    try {
        if (!/#\/(auth\/login|login|signin)|\/(login|signin)/i.test(page.url())) {
            await page.goto(LOGIN_URL, {
                waitUntil: "domcontentloaded",
                timeout: 30000
            });
        }

        await waitForStableUI(page);
        await dismissBlockingLoginDialog(page);

        let emailInput = await findLoginEmailInput(page);
        let passwordInput = await findLoginPasswordInput(page);

        await emailInput.fill(cred.email);
        await passwordInput.fill(cred.password);

        const actualEmail = (await emailInput.inputValue()).trim();
        const actualPassword = await passwordInput.inputValue();
        if (actualEmail.toLowerCase() !== cred.email.trim().toLowerCase()) {
            throw new Error(`[LOGIN] User ID / Email value mismatch. Expected ${cred.email}, received ${actualEmail}.`);
        }
        if (actualPassword !== cred.password) {
            throw new Error("[LOGIN] Password value mismatch after filling the login form.");
        }

        const loginButton = await findLoginButton(page);
        await loginButton.waitFor({ state: "visible", timeout: 10000 });
        if (!(await loginButton.isEnabled())) {
            throw new Error("[LOGIN] Login button is disabled after credentials were entered.");
        }

        page.on("response", responseListener);
        await loginButton.click();

        const startedAt = Date.now();
        let authenticated = false;
        let authenticationError = "";

        while (Date.now() - startedAt < 25000) {
            const currentUrl = page.url();
            const passwordCandidates = page.locator(
                '[formcontrolname="password"], input[type="password"], input[name="password"]'
            );
            let loginFormStillVisible = false;
            for (let inputIndex = 0; inputIndex < await passwordCandidates.count(); inputIndex++) {
                if (await passwordCandidates.nth(inputIndex).isVisible().catch(() => false)) {
                    loginFormStillVisible = true;
                    break;
                }
            }
            const bodyText = (await page.locator("body").innerText().catch(() => "")).replace(/\s+/g, " ").trim();
            const errorMatch = bodyText.match(/(invalid (?:user ?id|username|email|password|credentials)|incorrect password|authentication failed|login failed|account is locked|user does not exist)[^.\n]*/i);
            if (errorMatch) {
                authenticationError = errorMatch[0];
                break;
            }

            const failedAuthResponse = loginResponses.find(item => item.status >= 400);
            if (failedAuthResponse) {
                authenticationError = `Authentication request returned HTTP ${failedAuthResponse.status}: ${failedAuthResponse.url} ${failedAuthResponse.body}`;
                break;
            }

            const routeLeftLogin = !/#\/(auth\/login|login|signin)|\/(login|signin)/i.test(currentUrl);
            if (routeLeftLogin && !loginFormStillVisible) {
                authenticated = true;
                break;
            }
            if (!loginFormStillVisible && !routeLeftLogin) {
                const dashboardEvidence = /dashboard|welcome|my profile|application list|publisher/i.test(bodyText);
                if (dashboardEvidence) {
                    authenticated = true;
                    break;
                }
            }
            await page.waitForTimeout(400);
        }

        if (!authenticated) {
            const bodyText = (await page.locator("body").innerText().catch(() => "")).slice(-1800);
            throw new Error(
                `[LOGIN] Authentication could not be verified within 25000ms. ${authenticationError ? `Application error: ${authenticationError}. ` : "Login form remained visible or authenticated route was not reached. "}URL=${page.url()} Responses=${JSON.stringify(loginResponses)} Page=${bodyText}`
            );
        }

        recordLoginResult(cred.email, true, page.url());
        logger.info("[LOGIN] Authentication verified", { url: page.url() });
    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        recordLoginResult(cred.email, false, page.url(), errorMessage);
        logger.error("[LOGIN] Authentication failed", { errorName: error instanceof Error ? error.name : "UnknownError", url: page.url() });
        throw error;
    } finally {
        page.off("response", responseListener);
    }
}

export async function saveFailureArtifact(
    page: Page,
    data: SignupRegistrationData,
    error: unknown
): Promise<void> {
    ensureAutomationStorage();

    const safeTestId = data.testId.replace(/[^\w.-]/g, "_");
    const screenshot = path.join(ARTIFACT_DIR, `${safeTestId}-failure.png`);

    await page.screenshot({ path: screenshot, fullPage: true }).catch(() => {});

    const failureFile = path.join(ARTIFACT_DIR, `${safeTestId}-failure.json`);
    const failureData = {
        testId: data.testId,
        role: data.role,
        email: resolveEmail(data.email),
        mobile: resolveMobile(data.mobile),
        timestamp: new Date().toISOString(),
        url: page.url(),
        error: error instanceof Error ? error.message : String(error),
        screenshot
    };

    fs.writeFileSync(failureFile, JSON.stringify(failureData, null, 2), "utf-8");
    logger.error("[SIGNUP] Failure evidence saved", { testId: data.testId, artifact: failureFile });
}

export function isRedirectedToLoginUrl(url: string): boolean {
    const targetLogin = LOGIN_URL || "http://35.244.3.22/rni-uat/#/auth/login";
    return url.startsWith(targetLogin) || url.includes("/#/auth/login");
}

export async function registerUser(
    page: Page,
    data: SignupRegistrationData
): Promise<CreatedRegistration> {
    const email = resolveEmail(data.email);
    const mobile = resolveMobile(data.mobile);

    logger.info("[SIGNUP] Workflow started", { testId: data.testId, role: data.role });

    await page.goto(SIGNUP_URL, {
        waitUntil: "domcontentloaded",
        timeout: 30000
    });
    await waitForStableUI(page);
    await expect(page).toHaveTitle(/Press Sewa Portal/i);

    const beforeSignupUrl = page.url();

    await selectSignupRole(page, data.role);
    await selectDateOfBirth(page, data.dob);
    await fillEmail(page, email);
    await handleOtp(page, "email", data.emailOtp);
    await fillMobile(page, mobile);
    await handleOtp(page, "mobile", data.mobileOtp);
    const signupPassword = await credentialManager.getTemplate("ownerApplicant");
    await fillPassword(page, signupPassword);
    await handleCaptcha(page, data.captcha);

    const signUpButton = page.locator(
        [
            'button[type="submit"]',
            'button:has-text("Sign Up")',
            'button:has-text("Signup")',
            'button:has-text("Register")',
            'button:has-text("Submit")',
            "button.mat-mdc-raised-button",
            "button.mat-raised-button"
        ].join(", ")
    )
        .filter({ hasText: /sign\s*up|signup|register|submit/i })
        .first();

    await expect(signUpButton).toBeVisible({ timeout: 15000 });
    await expect(signUpButton).toBeEnabled({ timeout: 15000 });

    const apiResponses: Response[] = [];
    const responseListener = (response: Response) => {
        try {
            const method = response.request().method().toUpperCase();
            if (!["POST", "PUT", "PATCH"].includes(method)) return;

            const url = response.url();
            if (/login|signin|logout|captcha|otp|generateotp|verifyotp|refresh|token/i.test(url)) return;

            apiResponses.push(response);
        } catch {
            // ignore
        }
    };

    page.on("response", responseListener);

    try {
        await signUpButton.click({ force: true });

        let capturedApiResult: SignupResult | null = null;
        const verificationStart = Date.now();
        const verificationTimeout = 30000;

        while (Date.now() - verificationStart < verificationTimeout) {
            for (const response of apiResponses) {
                const result = await inspectSignupResponse(response);
                if (result) {
                    capturedApiResult = result;
                    break;
                }
            }
            if (capturedApiResult) break;

            const currentUrl = page.url();
            if (/#\/auth\/login|#\/login|#\/signin|\/login|\/signin/i.test(currentUrl)) {
                capturedApiResult = {
                    success: true,
                    message: "Application redirected to login page after signup.",
                    source: "url"
                };
                break;
            }

            const currentBody = await getBodyText(page);
            if (SIGNUP_ERROR_REGEX.test(currentBody)) {
                capturedApiResult = {
                    success: false,
                    message: currentBody.slice(-4000),
                    source: "body"
                };
                break;
            }
            if (SIGNUP_SUCCESS_REGEX.test(currentBody)) {
                capturedApiResult = {
                    success: true,
                    message: currentBody.slice(-4000),
                    source: "body"
                };
                break;
            }

            await page.waitForTimeout(500);
        }

        const result = await detectSignupResult(page, beforeSignupUrl, capturedApiResult);

        if (!result.success) {
            throw new Error(
                "[SIGNUP] Registration was not confirmed successfully.\n" + result.message
            );
        }

        logger.info("[SIGNUP] Registration confirmed", { testId: data.testId, confirmationSource: result.source });

        const registration: CreatedRegistration = {
            testId: data.testId,
            environment: (process.env.TEST_ENV || process.env.NODE_ENV || "development").trim().toLowerCase(),
            role: data.role,
            dob: data.dob,
            email,
            mobile,
            password: signupPassword,
            createdAt: new Date().toISOString(),
            signupUrl: SIGNUP_URL,
            success: true,
            loginAttempted: false,
            loginSuccess: false,
            updatedAt: new Date().toISOString()
        };

        const saved = await upsertCredential(registration);

        try {
            ensureDir(ARTIFACT_DIR);
            const artifact = path.join(ARTIFACT_DIR, `${data.testId}.json`);
            fs.writeFileSync(artifact, JSON.stringify(saved, null, 2), "utf-8");
            fs.writeFileSync(
                path.join(ARTIFACT_DIR, "latest-created.json"),
                JSON.stringify(saved, null, 2),
                "utf-8"
            );
        } catch (artErr) {
            logger.warn("[SIGNUP] Artifact write failed", { errorName: artErr instanceof Error ? artErr.name : "UnknownError" });
        }

        const diskCheck = readCredentials();
        const foundOnDisk = diskCheck.find(
            (r) => r.email.toLowerCase() === email.toLowerCase()
        );

        if (!foundOnDisk) {
            throw new Error(
                `[SIGNUP] CRITICAL: Credential was NOT found on disk after save!\n` +
                `Expected file: ${SIGNUP_CREDENTIALS_FILE}`
            );
        }

        await page.waitForLoadState("domcontentloaded").catch(() => {});
        const postSignupUrl = page.url();
        if (isRedirectedToLoginUrl(postSignupUrl)) {
            logger.info("[SIGNUP] Redirected to login; continuing with saved credentials");
        }

        await loginWithSavedCredential(page, registration);

        return registration;
    } finally {
        page.off("response", responseListener);
    }
}

export { fs, path, dotenv, getSignupTestData, SignupRegistrationData, SignupTestData, SignupPage, Page, Locator, Response };
