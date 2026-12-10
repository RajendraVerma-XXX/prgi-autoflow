import { test } from "@playwright/test";
import type { Page as PlaywrightPage, BrowserContext as PlaywrightBrowserContext, Browser as PlaywrightBrowser, APIRequestContext as PlaywrightAPIRequestContext, TestInfo as PlaywrightTestInfo } from "@playwright/test";
import { fs, path, TEST_DATA, completeEsignFlow, HUMAN_DELAY_MS, humanPause, CONFIG, BASE_URL, LOGIN_URL, TIMEOUT, ARTIFACT_DIR, RUN_ID, AUDIT_FILE, DIALOG_SELECTOR, audit, captureFailure, waitForUi, closeRealDialogs, installBrowserDialogHandler, clickUnique, clickText, openDashboard, normalize, selectPrimeNgDate, fillLabeledField, findVisibleAction, validateRequiredFields, loginForPeriodicalCeasing, ceasingStep, ceasingFieldContainer, getCeasingConfiguration, getCeasingSelectionData, readCeasingFieldValue, selectConfiguredRegistrationNumber, verifyCeasingAutoPopulatedDetails, resolveCeasingSupportingDocument, verifyCeasingSubmissionConfirmation, getCeasingInput, getCeasingSupportingFileInput, fillCeasingReason, fillCeasingLastPublishingDay, uploadCeasingSupportingDocument, periodicalCeasingWorkflow, Page, Locator, TestInfo } from "../processes/Prgi.webapplication.ceasing.request.process";

export async function run_Prgi_webapplication_ceasing_request_1(
  fixtures: { page: PlaywrightPage; [key: string]: any },
  testInfo: PlaywrightTestInfo
): Promise<void> {
  const { page } = fixtures;
  testInfo.annotations.push({
        type: "workflow",
        description: "PRGI Periodical Ceasing",
      });
  testInfo.annotations.push({
        type: "module",
        description: "Ceasing",
      });
  try {
        await periodicalCeasingWorkflow(page, testInfo);
      } catch (error) {
        audit({
          step: "PERIODICAL_CEASING_WORKFLOW_FAILED",
          status: "FAIL",
          message: error instanceof Error ? error.message : String(error),
          url: page.isClosed() ? "[CLOSED]" : page.url(),
        });
        await captureFailure(page, testInfo);
        throw error;
      }
}

export async function run_Prgi_webapplication_ceasing_request_afterEach_1(fixtures: Record<string,any>, testInfo: PlaywrightTestInfo): Promise<void> {
const {} = fixtures;
const auditExists = fs.existsSync(AUDIT_FILE);
if (auditExists) {
      await testInfo.attach("periodical-ceasing-audit-log", {
        path: AUDIT_FILE,
        contentType: "application/x-ndjson",
      });
    }
const reportMetadata = {
      application: "RNI Portal",
      project: testInfo.project.name,
      workflow: "PRGI Periodical Ceasing",
      module: "Ceasing",
      testTitle: testInfo.title,
      fullTitle: testInfo.titlePath.join(" > "),
      status: testInfo.status,
      expectedStatus: testInfo.expectedStatus,
      durationMs: testInfo.duration,
      retry: testInfo.retry,
      workerIndex: testInfo.workerIndex,
      parallelIndex: testInfo.parallelIndex,
      runId: RUN_ID,
      auditLogAttached: auditExists,
      error: testInfo.error
        ? {
            message: testInfo.error.message,
            stack: testInfo.error.stack,
          }
        : null,
    };
await testInfo.attach("periodical-ceasing-report-metadata", {
      body: Buffer.from(JSON.stringify(reportMetadata, null, 2), "utf8"),
      contentType: "application/json",
    });
audit({
      step: "PERIODICAL_CEASING_REPORT_ARTIFACTS_ATTACHED",
      status: "PASS",
      testStatus: testInfo.status,
      durationMs: testInfo.duration,
      auditLogAttached: auditExists,
    });
}
