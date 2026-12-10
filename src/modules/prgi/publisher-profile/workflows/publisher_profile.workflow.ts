import type { Page as PlaywrightPage, TestInfo as PlaywrightTestInfo } from "@playwright/test";
import { completePublisherProfile } from "../processes/publisher-profile.process";
import { getLatestSuccessfulOwnerApplicantRegistration, loginWithSavedCredential } from "../../signup/processes/Prgi.webapplication.signup.process";
import { logger } from "../../../../infrastructure/logging/logger";
import { markOwnerProfileCompleted } from "../../../../workflows/owner-profile-state";

const BASE_URL = (process.env.BASE_URL || "http://35.244.3.22/rni-uat").replace(/\/$/, "");
const LOGIN_URL = `${BASE_URL}/${process.env.LOGIN_PATH || "#/auth/login"}`;
const PROFILE_URL = `${BASE_URL}/#/auth/profile/owner-profile`;

async function closeLoginBlockingDialogs(page: PlaywrightPage): Promise<void> {
  const dialogs = page.locator('.p-dialog:visible, .mat-mdc-dialog-container:visible, .mat-dialog-container:visible, [role="dialog"]:visible');
  const count = await dialogs.count().catch(() => 0);
  for (let i = count - 1; i >= 0; i--) {
    const dialog = dialogs.nth(i);
    const hasPasswordField = await dialog.locator('input[type="password"]').count().catch(() => 0);
    const hasUserField = await dialog.locator('input[type="email"], input[formcontrolname*="user" i], input[name*="user" i]').count().catch(() => 0);
    if (hasPasswordField && hasUserField) continue;
    const close = dialog.locator('button.p-dialog-header-close, button.mat-mdc-dialog-close, button[aria-label*="close" i], button:has-text("OK"), button:has-text("Continue"), button:has-text("Got it"), button:has-text("Dismiss"), button:has-text("Close"), button:has-text("Proceed")').first();
    if (await close.isVisible().catch(() => false)) await close.click({ force: true, timeout: 2000 }).catch(() => undefined);
    else await page.keyboard.press("Escape").catch(() => undefined);
  }
}

async function ensureOwnerApplicantSession(page: PlaywrightPage, secondLogin = false): Promise<void> {
  const registration = await getLatestSuccessfulOwnerApplicantRegistration();
  await closeLoginBlockingDialogs(page);
  if (!secondLogin && /profile\/owner-profile|owner-profile/i.test(page.url())) return;

  if (secondLogin) {
    const logout = page.locator('button:visible, a:visible, [role="button"]:visible').filter({ hasText: /^(log out|logout|sign out)$/i }).first();
    if (await logout.isVisible().catch(() => false)) {
      await logout.click({ timeout: 3000 }).catch(() => undefined);
      await page.waitForURL(/login|signin/i, { timeout: 5000 }).catch(() => undefined);
    }
  }

  if (secondLogin || !/login|signin/i.test(page.url())) {
    await page.goto(LOGIN_URL, { waitUntil: "domcontentloaded", timeout: 30000 });
  }
  await closeLoginBlockingDialogs(page);
  if (secondLogin) {
    const loginPassword = page.locator('input[type="password"], [formcontrolname="password"], input[name*="password" i]');
    let loginReady = false;
    const loginReadyDeadline = Date.now() + 12000;
    while (Date.now() < loginReadyDeadline) {
      for (let index = 0; index < await loginPassword.count().catch(() => 0); index++) {
        if (await loginPassword.nth(index).isVisible().catch(() => false)) {
          loginReady = true;
          break;
        }
      }
      if (loginReady) break;
      await page.waitForTimeout(200);
    }
    if (!loginReady) {
      await page.screenshot({ path: "artifacts/publisher-profile-login-after-esign.png", fullPage: true }).catch(() => undefined);
      const visibleInputs = await page.locator('input:visible').evaluateAll((items) => items.map((item) => ({ type: (item as HTMLInputElement).type, name: (item as HTMLInputElement).name, placeholder: (item as HTMLInputElement).placeholder, formcontrolname: item.getAttribute("formcontrolname") })));
      throw new Error(`[PUBLISHER PROFILE] Login route was re-opened after eSign, but the login form did not render. URL: ${page.url()}. Visible inputs: ${JSON.stringify(visibleInputs)}`);
    }
  }
  await loginWithSavedCredential(page, registration);
  await closeLoginBlockingDialogs(page);

  if (/login|signin/i.test(page.url())) {
    throw new Error(`[PUBLISHER PROFILE] Owner/Applicant authentication was not established. Current URL: ${page.url()}`);
  }

  await page.goto(PROFILE_URL, { waitUntil: "domcontentloaded", timeout: 30000 });
  await closeLoginBlockingDialogs(page);
  if (/login|signin/i.test(page.url())) {
    throw new Error(`[PUBLISHER PROFILE] Portal did not retain the Owner/Applicant session after opening the profile. Current URL: ${page.url()}`);
  }
  logger.info(secondLogin ? "Owner/Applicant second login/session established" : "Owner/Applicant first login established", { email: registration.email });
}

export async function run_publisher_profile_1(
  fixtures: { page: PlaywrightPage; [key: string]: any },
  _testInfo?: PlaywrightTestInfo
): Promise<void> {
  const { page } = fixtures;
  page.on("dialog", async (dialog) => {
    logger.warn("Browser dialog detected before/during profile login", { type: dialog.type(), message: dialog.message().slice(0, 160) });
    await dialog.accept().catch(() => dialog.dismiss().catch(() => undefined));
  });
  try {
    await ensureOwnerApplicantSession(page);
    await completePublisherProfile(page, async () => ensureOwnerApplicantSession(page, true));
    const owner = await getLatestSuccessfulOwnerApplicantRegistration();
    const completion = markOwnerProfileCompleted(owner.email);
    logger.info("Owner/Applicant profile completion recorded", { email: completion.email, completedAt: completion.completedAt });
  } catch (error) {
    logger.error("Publisher Profile workflow failed", {
      currentUrl: page.url(),
      error: error instanceof Error ? error.message : String(error),
    });
    await page.screenshot({ path: "artifacts/publisher-profile-workflow-failure.png", fullPage: true }).catch(() => undefined);
    throw error;
  }
}
