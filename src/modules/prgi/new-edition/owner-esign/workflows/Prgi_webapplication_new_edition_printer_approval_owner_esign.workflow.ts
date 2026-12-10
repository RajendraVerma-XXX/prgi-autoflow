import type { Page as PlaywrightPage, BrowserContext as PlaywrightBrowserContext, Browser as PlaywrightBrowser, APIRequestContext as PlaywrightAPIRequestContext, TestInfo as PlaywrightTestInfo } from "@playwright/test";
import { fs, TEST_DATA, BASE_URL, LOGIN_URL, REGISTRATION_LIST_URL, CREDENTIALS_FILE, OWNER_EMAIL, OWNER_PASSWORD, REGISTRATION_SEARCH, AADHAAR_NUMBER, TIMEOUT, CDAC_URL, VIEW_SELECTOR, OwnerCredential, waitUntil, getOwnerCredentials, installDialogHandler, clickVerified, visibleCount, findVisibleLocator, findActionTarget, findActionAcrossPages, clickSendAnyway, closeInitialDialogs, loginOwner, isRegistrationListOpen, openPartBDashboard, openFirstRegistration, findEsignPage, readBodyAcrossFrames, runCdacEsign, submitOwnerEsign } from "../processes/printer-approval-owner-esign.process";


export async function run_Prgi_webapplication_new_edition_printer_approval_owner_esign_1(
  fixtures: { page: PlaywrightPage; [key: string]: any },
  testInfo: PlaywrightTestInfo
): Promise<void> {
  const { page } = fixtures;
  await installDialogHandler(page);
  try {
          await loginOwner(page);
          await openPartBDashboard(page);
          await openFirstRegistration(page);
          await submitOwnerEsign(page);
  
          console.log("[PASS] Owner Part-B E-Sign flow completed.");
        } catch (error) {
          const screenshot = testInfo.outputPath("owner-partb-esign-failure.png");
  
          await page.screenshot({
            path: screenshot,
            fullPage: true
          }).catch(() => { });
  
          await testInfo.attach("owner-partb-esign-failure", {
            path: screenshot,
            contentType: "image/png"
          }).catch(() => { });
  
          console.error(`[FAIL] Owner page URL=${page.url()}`);
          console.error(error instanceof Error ? error.stack : String(error));
  
          throw error;
        }
}

