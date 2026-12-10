import type { Locator, Page } from "@playwright/test";

export interface CalendarNavigation {
  previousMonth?: Locator;
  nextMonth?: Locator;
  monthLabel?: Locator;
  timeout?: number;
}

export class DatePickerAutomation {
  constructor(private readonly page: Page) {}

  async fill(locator: Locator, value: string): Promise<void> {
    if (!value.trim()) throw new Error("Date value is required");
    await locator.waitFor({ state: "visible" });
    await locator.fill(value);
    await locator.press("Tab");
    const actual = await locator.inputValue().catch(() => "");
    if (actual !== value) {
      throw new Error(`Date field value mismatch. Expected '${value}', received '${actual}'`);
    }
  }

  async selectCalendarDate(
    trigger: Locator,
    date: Date,
    navigation: CalendarNavigation = {},
  ): Promise<void> {
    if (Number.isNaN(date.getTime())) throw new Error("Invalid calendar date");
    const timeout = navigation.timeout ?? 10_000;
    await trigger.waitFor({ state: "visible" });
    await trigger.click();

    const targetMonth = date.getMonth();
    const targetYear = date.getFullYear();

    if (navigation.monthLabel && navigation.previousMonth && navigation.nextMonth) {
      for (let attempt = 0; attempt < 24; attempt += 1) {
        const label = (await navigation.monthLabel.textContent())?.trim() ?? "";
        const visibleDate = new Date(`${label} 1`);
        if (!Number.isNaN(visibleDate.getTime())) {
          const difference =
            (targetYear - visibleDate.getFullYear()) * 12 +
            targetMonth - visibleDate.getMonth();
          if (difference === 0) break;
          if (difference > 0) await navigation.nextMonth.click();
          else await navigation.previousMonth.click();
        } else {
          break;
        }
      }
    }

    const fullDate = date.toLocaleDateString("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
    });

    const accessibleCell = this.page.getByRole("gridcell", {
      name: fullDate,
      exact: true,
    }).first();

    if (await accessibleCell.count() > 0) {
      await accessibleCell.waitFor({ state: "visible", timeout });
      await accessibleCell.click();
      return;
    }

    const dayCells = this.page.getByRole("gridcell", {
      name: String(date.getDate()),
      exact: true,
    });
    const count = await dayCells.count();
    if (count !== 1) {
      throw new Error(
        `Could not uniquely identify ${fullDate} in the open calendar. ` +
        `Provide calendar navigation controls or a calendar with accessible full-date labels.`,
      );
    }
    await dayCells.first().waitFor({ state: "visible", timeout });
    await dayCells.first().click();
  }
}
