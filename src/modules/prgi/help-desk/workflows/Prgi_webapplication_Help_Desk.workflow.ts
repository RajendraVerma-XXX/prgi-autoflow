import type { Page as PlaywrightPage, BrowserContext as PlaywrightBrowserContext, Browser as PlaywrightBrowser, APIRequestContext as PlaywrightAPIRequestContext, TestInfo as PlaywrightTestInfo } from "@playwright/test";
import { fs, path, TEST_DATA, APPOINTMENT_TEST_DATA, configString, CONFIG, HELP_DESK_CONFIG, BASE_URL, LOGIN_URL, TIMEOUT, ARTIFACT_DIR, RUN_ID, AUDIT_FILE, DIALOG_SELECTOR, audit, step, captureFailure, waitForUi, closeRealDialogs, installBrowserDialogHandler, login, clickUnique, clickText, openDashboard, normalize, selectPrimeNgDate, fillLabeledField, findVisibleAction, validateRequiredFields, clickHelpDeskNavigation, selectAppointmentDropdown, chooseAppointmentRadio, isAppointmentFormReady, fillAppointmentTextField, fillAppointmentForm, helpDeskAppointmentWorkflow, Page, Locator, TestInfo } from "../processes/Prgi.webapplication.Help.Desk.process";


export async function run_Prgi_webapplication_Help_Desk_1(
  fixtures: { page: PlaywrightPage; [key: string]: any },
  testInfo: PlaywrightTestInfo
): Promise<void> {
  const { page } = fixtures;
  try {
              await helpDeskAppointmentWorkflow(page, testInfo);
              const successScreenshot = testInfo.outputPath("helpdesk-appointment-success.png");
              await page.screenshot({ path: successScreenshot, fullPage: true, animations: "disabled" });
              await testInfo.attach("helpdesk-appointment-success", { path: successScreenshot, contentType: "image/png" });
          } catch (error) {
              await captureFailure(page, testInfo);
              throw error;
          }
}

