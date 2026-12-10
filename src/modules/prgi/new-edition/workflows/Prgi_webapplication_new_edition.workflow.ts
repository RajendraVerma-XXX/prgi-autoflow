import type { Page as PlaywrightPage, BrowserContext as PlaywrightBrowserContext, Browser as PlaywrightBrowser, APIRequestContext as PlaywrightAPIRequestContext, TestInfo as PlaywrightTestInfo } from "@playwright/test";
import { path, normalize, TEST_DATA, completeRegistrationPartA, fs, BASE_URL, LOGIN_URL, TITLE_VERIFICATION_LIST_URL, AADHAAR_NUMBER, APPROVAL_COMMENT, CDAC_URL_PATTERN, CHROME_ERROR_PREFIX, SIGNUP_CREDENTIALS_FILE, RELIABILITY, AuditEvent, RUN_ID, TEST_CASE_ID, QMS_DIR, QMS_AUDIT_FILE, QMS_REPORT_FILE, QMS_TRACEABILITY_FILE, safeAuditValue, ensureQmsDir, audit, withAudit, waitForUiSettled, waitUntil, safeClickVerified, qmsCsvEscape, writeQmsSummary, SignupCredential, getLatestOwnerCredential, USE_DEFAULT_LOGIN, DEFAULT_OWNER_EMAIL, OWNER_LOGIN_ID_OVERRIDE, OWNER_PASSWORD_OVERRIDE, isLoginUrl, isTitleVerificationListUrl, isEsignAppUrl, installBrowserDialogHandler, closeRealDialogs, safeClick, waitForPostLoginRouting, loginOwner, openTitleVerificationList, clickNewEdition, waitForNewEditionForm, lockNewEditionLocation, normalizeKey, flattenNewEditionData, getElementKeys, valueToString, fillNativeSelects, selectMaterialDropdowns, fillNewEditionInputs, fillNewEditionFields, findAndClickButtonByText, getNewEditionPopup, clickNewEditionConfirm, clickNewEditionAcknowledge, RegistrationViewDetails, clickLastTitleVerificationView, completeNewEditionFlow, completeNewEditionApprovalFlow, handlePartBConfirmAndSubmit, completeRegistrationPartB, waitForStablePage, waitForPartBMenuAfterPartA, openPartBFromDashboard, clickPartBProceed, openPartBRegistration, Page, Locator } from "../processes/Prgi.webapplication.new.edition.process";


export async function run_Prgi_webapplication_new_edition_1(
  fixtures: { page: PlaywrightPage; [key: string]: any },
  testInfo: PlaywrightTestInfo
): Promise<void> {
  const { page } = fixtures;
  ensureQmsDir();
  audit({ phase: "TEST", action: "TEST_START", status: "START", url: page.url(), data: { title: testInfo.title } });
  await installBrowserDialogHandler(page);
  try {
  
                      console.log("============================================================");
                      console.log("[FLOW] PHASE 1: PART-A START");
                      console.log("============================================================");
  
                      
                      await withAudit(page, "PART-A", "NEW_EDITION_AND_PART_A", () => completeNewEditionApprovalFlow(page));
  
                      console.log(
                          `[FLOW] Part-A routine returned. Current URL: ${page.url()}`
                      );
                      
  
                      console.log("============================================================");
                      console.log("[FLOW] PHASE 2: WAITING FOR PART-B MENU");
                      console.log("============================================================");
  
                      await withAudit(page, "PART-B-ENTRY", "OPEN_PART_B_MENU", async () => {
                          await waitForPartBMenuAfterPartA(page);
                          await openPartBFromDashboard(page);
                      });
  
                      console.log(
                          `[FLOW] Part-B registration list opened: ${page.url()}`
                      );
  
  
                      await withAudit(page, "PART-B-ENTRY", "OPEN_PART_B_REGISTRATION", () => openPartBRegistration(page));
  
                      console.log(
                          `[FLOW] Part-B registration opened: ${page.url()}`
                      );
  
                      await withAudit(page, "PART-B-ENTRY", "RESOLVE_DIRECT_OR_PROCEED_FLOW", () => clickPartBProceed(page));
  
                      console.log(
                          `[FLOW] Part-B form ready: ${page.url()}`
                      );
  
                      await withAudit(page, "PART-B", "FILL_VALIDATE_SUBMIT_ESIGN", () => completeRegistrationPartB(page));
  
                      console.log("============================================================");
                      console.log("[FLOW] PART-A → PART-B COMPLETED SUCCESSFULLY");
                      console.log("============================================================");
                      audit({ phase: "TEST", action: "TEST_COMPLETED", status: "PASS", url: page.url() });
                      writeQmsSummary("PASSED");
  
                  } catch (error) {
                      console.error(
                          `[FLOW FAILED] ${error instanceof Error ? error.stack : String(error)}`
                      );
  
                      console.error(
                          `[FLOW FAILED] Current URL: ${page.url()}`
                      );
  
                      const failureScreenshot = testInfo.outputPath("part-a-part-b-failure.png");
                      await page.screenshot({
                          path: failureScreenshot,
                          fullPage: true
                      }).catch(() => { });
                      await testInfo.attach("failure-screenshot", {
                          path: failureScreenshot,
                          contentType: "image/png"
                      }).catch(() => { });
                      audit({ phase: "TEST", action: "TEST_FAILED", status: "FAIL", url: page.url(), message: error instanceof Error ? error.message : String(error) });
                      writeQmsSummary("FAILED", error);
  
                      throw error;
                  }
}

