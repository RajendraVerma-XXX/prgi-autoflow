import { credentialManager } from "../../../../../core/security/credential-manager";
import { SELECTORS as ModuleSelectors } from "../selectors/index";
import type { Page as PlaywrightPage, BrowserContext as PlaywrightBrowserContext, Browser as PlaywrightBrowser, APIRequestContext as PlaywrightAPIRequestContext, TestInfo as PlaywrightTestInfo } from "@playwright/test";
import { expect } from "@playwright/test";
import { UniversalFormEngine, path, fs, process, Buffer, TEST_DATA, dotenv, BASE_URL, CONFIG, closeRealDialogs, fillByFC, selectByFC, Page } from "../processes/Title-verification.invitePublisher.full.process";


export async function run_Title_verification_invitePublisher_full_1(
  fixtures: { page: PlaywrightPage; [key: string]: any },
  _testInfo?: PlaywrightTestInfo
): Promise<void> {
  const { page } = fixtures;
  console.log("[STAGE 1] Initializing secure authentication sequence...");
  await page.goto(CONFIG.LOGIN_URL, {
        waitUntil: "domcontentloaded",
        timeout: 60_000,
      });
  await page.waitForTimeout(1500);
  await closeRealDialogs(page);
  const username = page.locator(
        ModuleSelectors.S0040
      ).first();
  await expect(username).toBeVisible({
        timeout: 15_000,
      });
  const account = await credentialManager.get(TEST_DATA.auth.userStep2, "ownerApplicant");
  await username.fill(account.email);
  const password = page.locator(
        ModuleSelectors.S0041
      ).first();
  await password.fill(account.password);
  const captcha = page.locator(
        ModuleSelectors.S0042
      );
  if (await captcha.count() > 0) {
        console.log("[SECURITY] CAPTCHA checkpoint detected. Complete manually and resume.");
        await page.pause();
      }
  await page.locator(
        ModuleSelectors.S0043
      ).first().click({
        force: true,
      });
  await page.waitForURL(
        /dashboard|auth\/(?!login)/,
        {
          timeout: 60_000,
        }
      );
  console.log("[SUCCESS] Authentication completed successfully.");
  await page.waitForTimeout(2000);
  await closeRealDialogs(page);
  console.log("[STAGE 2] Navigating to Title Verification application page...");
  await page.goto(CONFIG.APPLY_URL, {
        waitUntil: "networkidle",
        timeout: 60_000,
      });
  await page.waitForTimeout(3000);
  await closeRealDialogs(page);
  console.log("[SUCCESS] Invite Publisher form loaded successfully.");
  await page.waitForLoadState("networkidle")
        .catch(() => {});
  await page.waitForTimeout(3000);
  console.log("[STAGE 3] Injecting Invite Publisher details...");
  await selectByFC(
        page,
        "titleApplicationNumber",
        TEST_DATA.invitePublisher.titleApplicationNumber
      );
  await fillByFC(
        page,
        "name",
        TEST_DATA.invitePublisher.name
      );
  await selectByFC(
        page,
        "nationality",
        TEST_DATA.invitePublisher.nationality
      );
  await fillByFC(
        page,
        "address",
        TEST_DATA.invitePublisher.address
      );
  await fillByFC(
        page,
        "pincode",
        TEST_DATA.invitePublisher.pincode
      );
  await selectByFC(
        page,
        "state",
        TEST_DATA.invitePublisher.state
      );
  await selectByFC(
        page,
        "district",
        TEST_DATA.invitePublisher.district
      );
  await fillByFC(
        page,
        "emailId",
        TEST_DATA.invitePublisher.email
      );
  await fillByFC(
        page,
        "mobileNumber",
        TEST_DATA.invitePublisher.mobile
      );
  console.log("[SUCCESS] Invite Publisher details populated successfully.");
  await page.keyboard.press("Tab").catch(() => {});
  await page.waitForTimeout(1000);
  console.log("[STAGE 4] Submitting Invite Publisher request...");
  const invitePublisherButton = page.getByRole(
        "button",
        {
          name: /Invite Publisher/i,
        }
      ).first();
  await expect(invitePublisherButton).toBeVisible({
        timeout: 15_000,
      });
  await invitePublisherButton.scrollIntoViewIfNeeded();
  await invitePublisherButton.click({
        force: true,
      });
  console.log("[SUCCESS] Invite Publisher button clicked successfully.");
  await page.waitForTimeout(3000);
  await closeRealDialogs(
        page,
        "after Invite Publisher submission"
      );
  console.log("[COMPLETE] Invite Publisher automation pipeline executed successfully.");
}

