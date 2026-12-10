import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

export function normalize(value: string): string {
    return value.replace(/\s+/g, " ").trim().toLowerCase();
}

export async function sleep(
    page: Page,
    ms: number
): Promise<void> {

    if (page.isClosed()) {
        await new Promise<void>(
            resolve =>
                setTimeout(
                    resolve,
                    ms
                )
        );

        return;
    }

    await page
        .waitForTimeout(ms)
        .catch(() => { });
}

export async function isVisible(
    locator: Locator
): Promise<boolean> {

    return locator
        .isVisible()
        .catch(() => false);
}

export async function isEnabled(
    locator: Locator
): Promise<boolean> {

    return locator
        .isEnabled()
        .catch(() => false);
}

export async function textOf(
    locator: Locator
): Promise<string> {

    return (
        await locator
            .innerText()
            .catch(() => "")
    )
        .replace(/\s+/g, " ")
        .trim();
}

export function normalizedUrl(
    url: string
): string {

    return String(url || "")
        .trim()
        .toLowerCase();
}

export function isLoginUrl(
    url: string
): boolean {

    return normalizedUrl(url)
        .includes("/#/auth/login");
}

export async function clickUnique(locator: Locator, label: string): Promise<void> {
    const matches: Locator[] = [];

    for (let i = 0; i < await locator.count().catch(() => 0); i++) {
        const item = locator.nth(i);

        if (
            await item.isVisible().catch(() => false)
            && await item.isEnabled().catch(() => false)
        ) {
            matches.push(item);
        }
    }

    if (matches.length !== 1) {
        throw new Error(
            `${label}: expected exactly one visible enabled match, found ${matches.length}.`
        );
    }

    await matches[0].scrollIntoViewIfNeeded();
    await matches[0].click({ timeout: 10000 });
}

export async function selectPrimeNgDate(
    page: Page,
    field: Locator,
    parsed: Date,
    description: string
): Promise<boolean> {
    const isPrimeNg = await field.evaluate(node => {
        const element = node as HTMLInputElement;
        return Boolean(element.closest("p-calendar, p-datepicker, .p-calendar, .p-datepicker") || element.getAttribute("data-pc-name") === "datepicker");
    }).catch(() => false);

    if (!isPrimeNg) return false;

    const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
    const targetMonth = parsed.getMonth();
    const targetYear = parsed.getFullYear();
    const targetDay = String(parsed.getDate());
    const targetLabel = `${monthNames[targetMonth]} ${targetYear}`;
    const toggle = field.locator("xpath=ancestor::*[self::p-calendar or self::p-datepicker or contains(@class,'p-calendar') or contains(@class,'p-datepicker')][1]").locator(".p-datepicker-trigger, button[aria-label*='calendar' i]").first();

    if (await toggle.isVisible().catch(() => false)) await toggle.click({ timeout: 10000 });
    else await field.click({ timeout: 10000, force: true });

    const calendar = page.locator(".p-datepicker:visible, .p-calendar:visible, [data-pc-section='calendar']:visible").last();
    await expect(calendar).toBeVisible({ timeout: 5000 });

    let reached = false;
    for (let attempt = 0; attempt < 36; attempt++) {
        const header = calendar.locator(".p-datepicker-title, .p-datepicker-month, [data-pc-section='title']").first();
        const headerText = (await header.innerText().catch(() => "")).replace(/\s+/g, " ").trim();
        const match = headerText.match(/([A-Za-z]+)\s+(\d{4})/);
        if (!match) throw new Error(`${description}: could not read PrimeNG calendar header '${headerText}'.`);
        const currentMonth = monthNames.findIndex(name => name.toLowerCase().startsWith(match[1].toLowerCase()));
        const currentYear = Number(match[2]);
        if (currentMonth === targetMonth && currentYear === targetYear) { reached = true; break; }
        const delta = targetYear * 12 + targetMonth - (currentYear * 12 + currentMonth);
        const navigation = calendar.locator(delta < 0 ? ".p-datepicker-prev, button[aria-label*='previous' i]" : ".p-datepicker-next, button[aria-label*='next' i]").first();
        if (!(await navigation.isVisible().catch(() => false)) || !(await navigation.isEnabled().catch(() => false))) throw new Error(`${description}: PrimeNG calendar cannot navigate to ${targetLabel}.`);
        await navigation.click();
        await page.waitForTimeout(100);
    }

    if (!reached) throw new Error(`${description}: PrimeNG calendar did not reach ${targetLabel}.`);

    const dayCells = calendar.locator("td:not(.p-datepicker-other-month):not(.p-disabled) a, td:not(.p-datepicker-other-month):not(.p-disabled) button, [data-pc-section='day']");
    const matches: Locator[] = [];
    for (let index = 0; index < await dayCells.count().catch(() => 0); index++) {
        const cell = dayCells.nth(index);
        if ((await cell.innerText().catch(() => "")).trim() === targetDay && await cell.isVisible().catch(() => false) && await cell.isEnabled().catch(() => true)) matches.push(cell);
    }
    if (matches.length !== 1) throw new Error(`${description}: expected one selectable PrimeNG date for ${targetLabel} ${targetDay}, found ${matches.length}.`);
    await matches[0].click({ timeout: 10000 });
    return true;
}

export async function fillLabeledField(
    page: Page,
    labelPattern: RegExp,
    value: string,
    description: string
): Promise<void> {
    const candidates = page.locator(
        'input:visible:not([type="file"]):not([type="hidden"]):not([type="radio"]):not([type="checkbox"]):not([type="submit"]):not([type="button"]), textarea:visible'
    );
    const matches: Locator[] = [];

    for (let i = 0; i < await candidates.count().catch(() => 0); i++) {
        const field = candidates.nth(i);
        const evidence = await field.evaluate(node => {
            const element = node as HTMLInputElement;
            const associated = element.id
                ? Array.from(document.querySelectorAll(`label[for="${CSS.escape(element.id)}"]`)).map(item => item.textContent || "").join(" ")
                : "";
            const materialField = element.closest("mat-form-field, .mat-mdc-form-field, .form-group, .form-field, .field, .form-item, .p-field, .p-float-label, .p-inputwrapper, .p-datepicker, .p-calendar");
            const localText = materialField?.textContent || element.parentElement?.textContent || "";
            return [element.getAttribute("placeholder"), element.getAttribute("aria-label"), element.getAttribute("name"), element.getAttribute("formcontrolname"), element.id, element.getAttribute("matlabel"), associated, localText].join(" ");
        }).catch(() => "");
        labelPattern.lastIndex = 0;
        if (labelPattern.test(evidence)) matches.push(field);
    }

    if (matches.length !== 1) {
        const evidence = await candidates.evaluateAll(nodes => nodes.map(node => {
            const element = node as HTMLInputElement;
            const parent = element.closest("mat-form-field, .mat-mdc-form-field, .form-group, .form-field, .p-field, .p-float-label, .p-inputwrapper, .p-datepicker, .p-calendar") || element.parentElement;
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
        if (await selectPrimeNgDate(page, field, parsed, description)) {
            const selectedValue = (await field.inputValue().catch(() => "")).trim();
            if (!selectedValue) throw new Error(`${description}: PrimeNG calendar selection did not populate the date field.`);
            return;
        }
        await field.click();
        const calendar = page.locator("mat-datepicker-content:visible, .mat-datepicker-content:visible").last();
        await expect(calendar).toBeVisible({ timeout: 5000 });
        const targetMonth = parsed.getMonth();
        const targetYear = parsed.getFullYear();
        const monthNames = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
        const monthYear = `${monthNames[targetMonth]} ${targetYear}`;
        const header = calendar.locator(".mat-calendar-period-button").first();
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
                const currentLabel = await calendar.locator("[aria-live]").first().innerText().catch(() => "");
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
        const dayButtons = calendar.locator("button.mat-calendar-body-cell, button[aria-label]");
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
