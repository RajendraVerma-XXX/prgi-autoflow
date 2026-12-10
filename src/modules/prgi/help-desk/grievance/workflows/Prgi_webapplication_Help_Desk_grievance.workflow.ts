import type { Page as PlaywrightPage, BrowserContext as PlaywrightBrowserContext, Browser as PlaywrightBrowser, APIRequestContext as PlaywrightAPIRequestContext, TestInfo as PlaywrightTestInfo } from "@playwright/test";
import { fs, path, TEST_DATA, APPOINTMENT_TEST_DATA, configString, CONFIG, HELP_DESK_CONFIG, BASE_URL, LOGIN_URL, TIMEOUT, ARTIFACT_DIR, RUN_ID, AUDIT_FILE, DIALOG_SELECTOR, audit, step, captureFailure, waitForUi, closeRealDialogs, installBrowserDialogHandler, login, clickUnique, clickText, openDashboard, normalize, selectPrimeNgDate, fillLabeledField, findVisibleAction, validateRequiredFields, clickHelpDeskNavigation, selectAppointmentDropdown, chooseAppointmentRadio, isAppointmentFormReady, fillAppointmentTextField, fillAppointmentForm, helpDeskAppointmentWorkflow, GrievanceTestData, GRIEVANCE_TEST_DATA, GRIEVANCE_CONFIG, GRIEVANCE_ARTIFACT_DIR, selectGrievanceDropdown, fillGrievanceField, fillGrievanceForm, helpDeskGrievanceWorkflow, Page, Locator, TestInfo } from "../processes/Prgi.webapplication.Help.Desk.grievance.process";


export async function run_Prgi_webapplication_Help_Desk_grievance_1(
  fixtures: { page: PlaywrightPage; [key: string]: any },
  testInfo: PlaywrightTestInfo
): Promise<void> {
  const { page } = fixtures;
  try {
              await helpDeskGrievanceWorkflow(page, testInfo);
              const successScreenshot = testInfo.outputPath("helpdesk-grievance-success.png");
              await page.screenshot({ path: successScreenshot, fullPage: true, animations: "disabled" });
              await testInfo.attach("helpdesk-grievance-success", { path: successScreenshot, contentType: "image/png" });
          } catch (error) {
              await captureFailure(page, testInfo);
              throw error;
          }
}

