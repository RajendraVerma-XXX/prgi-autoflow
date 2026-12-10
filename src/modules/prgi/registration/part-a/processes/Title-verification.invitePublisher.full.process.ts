import { SELECTORS as ModuleSelectors } from "../selectors/index";
import type { Page } from "@playwright/test";

import { UniversalFormEngine } from "../../../../../playwright/UniversalFormEngine";
import * as path from "path";
import * as fs from "fs";
import process from "node:process";
import { Buffer } from "node:buffer";
import { TEST_DATA } from "../../../../../../test-data";
import dotenv from "dotenv";
dotenv.config();
export const BASE_URL = process.env.BASE_URL;

export const CONFIG = {
  BASE_URL,
  LOGIN_URL: `${BASE_URL}/${process.env.LOGIN_PATH || "#/auth/login"}`,
  APPLY_URL: `${BASE_URL}/${process.env.APPLY_PATH || "#/auth/publisher/ivnite-publisher"}`,
  DUMMY_FILE_PATH: path.join(process.cwd(), "artifacts", "sample-doc.png"),
};

export async function closeRealDialogs(page: Page, label = "dialog") {
  const dialogs = page.locator(
    ModuleSelectors.S0019
  );
  const count = await dialogs.count().catch(() => 0);
  if (count === 0) return;
  console.log(`[SYS] Modal Intervention: Closing ${count} active overlay(s) [${label}]`);
  for (let i = 0; i < count; i++) {
    const d = dialogs.nth(i);
    if (!(await d.isVisible().catch(() => false))) continue;
    const btn = d
      .locator(
        ModuleSelectors.S0020
      )
      .first();
    if (await btn.isVisible().catch(() => false)) {
      await btn.click({ force: true }).catch(() => { });
    } else {
      await page.keyboard.press("Escape").catch(() => { });
    }
    await page.waitForTimeout(350);
  }
}

export async function fillByFC(page: Page, fc: string, value: string): Promise<boolean> {
  console.log(`[INPUT] Binding field [formcontrolname="${fc}"] -> Value: "${value}"`);
  try {
    const input = page.locator(`input[formcontrolname="${fc}"], textarea[formcontrolname="${fc}"]`).first();
    if ((await input.count()) === 0) {
      console.log(`[WARN] Form control reference missing from DOM: ${fc}`);
      return false;
    }
    const disabled = await input.isDisabled().catch(() => true);
    const readonly = await input.evaluate((el: HTMLInputElement) => el.readOnly).catch(() => true);
    if (disabled || readonly) {
      console.log(`[SKIP] Field locked or read-only: ${fc}`);
      return true;
    }
    await input.evaluate((el: HTMLElement) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.waitForTimeout(120);
    try {
      await input.fill("", { timeout: 1500 });
      await input.fill(value, { timeout: 2500 });
      console.log(`[SUCCESS] Field successfully populated: ${fc}`);
      return true;
    } catch {
      await input.evaluate((el: HTMLInputElement, v: string) => {
        el.focus();
        el.value = v;
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        el.dispatchEvent(new Event("blur", { bubbles: true }));
      }, value);
      console.log(`[SUCCESS] Field populated via event dispatch override: ${fc}`);
      return true;
    }
  } catch (e: any) {
    console.log(`[ERROR] Exception during field injection [${fc}]: ${e?.message?.slice(0, 80)}`);
    return false;
  }
}

export async function selectByFC(page: Page, fc: string, optionPattern: RegExp): Promise<boolean> {
  console.log(`[DROPDOWN] Resolving selection [formcontrolname="${fc}"] -> Pattern: ${optionPattern}`);
  try {
    await page.keyboard.press("Escape").catch(() => { });
    await page.waitForTimeout(100);

    const select = page.locator(`mat-select[formcontrolname="${fc}"]`).first();
    if ((await select.count()) === 0) {
      console.log(`[WARN] Select element missing from DOM: ${fc}`);
      return false;
    }

    const current = (await select.textContent().catch(() => "")) || "";
    if (optionPattern.test(current) && !/select|choose|none/i.test(current)) {
      console.log(`[SUCCESS] Selection already satisfied: "${current.trim()}"`);
      return true;
    }

    await select.evaluate((el: HTMLElement) => el.scrollIntoView({ block: "center", behavior: "instant" }));
    await page.waitForTimeout(200);

    try {
      await select.click({ force: true, timeout: 3000 });
    } catch {
      await select.evaluate((el: any) => el.click());
    }

    const overlay = page.locator(ModuleSelectors.S0001).last();
    try {
      await overlay.waitFor({ state: "visible", timeout: 4000 });
    } catch {
      await select.evaluate((el: any) => el.click());
      await overlay.waitFor({ state: "visible", timeout: 3000 }).catch(() => { });
    }
    await page.waitForTimeout(180);

    const option = page.locator(ModuleSelectors.S0002).filter({ hasText: optionPattern }).first();
    if ((await option.count()) === 0) {
      console.log(`[FAIL] Option constraint not found for matcher: ${optionPattern}`);
      await page.keyboard.press("Escape").catch(() => { });
      return false;
    }

    await option.evaluate((el: HTMLElement) => el.scrollIntoView({ block: "center" }));
    try {
      await option.click({ force: true, timeout: 2000 });
    } catch {
      await option.evaluate((el: any) => el.click());
    }

    await overlay.waitFor({ state: "hidden", timeout: 2000 }).catch(() => { });
    await page.waitForTimeout(250);
    console.log(`[SUCCESS] Dropdown selection applied successfully.`);
    return true;
  } catch (e: any) {
    console.log(`[ERROR] Dropdown interaction failed [${fc}]: ${e?.message?.slice(0, 80)}`);
    await page.keyboard.press("Escape").catch(() => { });
    return false;
  }
}

export { UniversalFormEngine, path, fs, process, Buffer, TEST_DATA, dotenv, Page };
