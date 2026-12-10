import type { Page as PlaywrightPage, BrowserContext as PlaywrightBrowserContext, Browser as PlaywrightBrowser, APIRequestContext as PlaywrightAPIRequestContext, TestInfo as PlaywrightTestInfo } from "@playwright/test";
import { fs, path, WorkflowMode, CONFIG, BASE_URL, LOGIN_URL, MAX_PAGES, TIMEOUT, ARTIFACT_DIR, RUN_ID, AUDIT_FILE, DIALOG_SELECTOR, audit, step, captureFailure, waitForUi, closeRealDialogs, installBrowserDialogHandler, login, clickUnique, clickText, clickWorkflowCard, openDashboard, openRegularity, acknowledgeTitleDialogs, normalize, rowStatus, selectTargetRow, uploadIntoForm, fillLabeledField, findVisibleAction, validateRequiredFields, openRegularityAct, handleSubmissionFollowUp, submitWithGuard, routineFiling, selectFirstPrintCopyButton, fillKnownFirstCopyFields, firstPublishCopy, saveAndVerifyPdf, openRegularityReport, viewUploadedPeriodicals, uploadFirstPublishedCopyWorkflow, Page, Locator, TestInfo, Download } from "../processes/Prgi.webapplication.regularity.process";


export async function run_Prgi_webapplication_regularity_1(
  fixtures: { page: PlaywrightPage; [key: string]: any },
  testInfo: PlaywrightTestInfo
): Promise<void> {
  const { page } = fixtures;
  try {
              await step(
                  page,
                  "Login and verify authenticated state",
                  () => login(page)
              );
  
              await step(
                  page,
                  "Open Dashboard",
                  () => openDashboard(page)
              );
  
              await step(
                  page,
                  "Open Regularity module and verify actions",
                  () => openRegularity(page)
              );
  
              if (CONFIG.mode === "first-copy") {
                  await step(
                      page,
                      "Upload First Published Copy",
                      () => firstPublishCopy(page, testInfo)
                  );
              } else if (CONFIG.mode === "routine") {
                  await step(
                      page,
                      "Upload Copy Within 48 Hours of Publication",
                      () => routineFiling(page, testInfo)
                  );
              } else if (CONFIG.mode === "report") {
                  await step(
                      page,
                      "Download Regularity Report",
                      () => openRegularityReport(page)
                  );
              } else if (CONFIG.mode === "view-ecopy") {
                  await step(
                      page,
                      "View E-Copy Uploaded Periodicals",
                      () => viewUploadedPeriodicals(page)
                  );
              } else if (CONFIG.mode === "all") {
                  await step(
                      page,
                      "Upload First Published Copy",
                      () => firstPublishCopy(page, testInfo)
                  );
  
                  await page.goto(`${BASE_URL}/#/auth/dashboard`, {
                      waitUntil: "domcontentloaded",
                      timeout: 60000
                  });
  
                  await waitForUi(page);
  
                  await step(
                      page,
                      "Reopen Regularity after first-copy flow",
                      () => openRegularity(page)
                  );
  
                  await step(
                      page,
                      "Upload Copy Within 48 Hours of Publication",
                      () => routineFiling(page, testInfo)
                  );
  
                  await page.goto(`${BASE_URL}/#/auth/dashboard`, {
                      waitUntil: "domcontentloaded",
                      timeout: 60000
                  });
  
                  await waitForUi(page);
  
                  await step(
                      page,
                      "Reopen Regularity for report",
                      () => openRegularity(page)
                  );
  
                  await step(
                      page,
                      "Download Regularity Report",
                      () => openRegularityReport(page)
                  );
  
                  await page.goto(`${BASE_URL}/#/auth/dashboard`, {
                      waitUntil: "domcontentloaded",
                      timeout: 60000
                  });
  
                  await waitForUi(page);
  
                  await step(
                      page,
                      "Reopen Regularity for e-copy history",
                      () => openRegularity(page)
                  );
  
                  await step(
                      page,
                      "View E-Copy Uploaded Periodicals",
                      () => viewUploadedPeriodicals(page)
                  );
              } else if (CONFIG.mode === "navigation-only") {
                  audit({
                      step: "NAVIGATION_ONLY",
                      status: "PASS",
                      note: "Regularity module and actions verified; no filing form opened."
                  });
              } else {
                  throw new Error(`Unsupported CONFIG.mode="${CONFIG.mode}".`);
              }
  
              const successScreenshot = testInfo.outputPath("regularity-success.png");
  
              await page.screenshot({
                  path: successScreenshot,
                  fullPage: true,
                  animations: "disabled"
              });
  
              await testInfo.attach("regularity-success", {
                  path: successScreenshot,
                  contentType: "image/png"
              });
          } catch (error) {
              await captureFailure(page, testInfo);
              throw error;
          }
}


export async function run_Prgi_webapplication_regularity_2(
  fixtures: { page: PlaywrightPage; [key: string]: any },
  testInfo: PlaywrightTestInfo
): Promise<void> {
  const { page } = fixtures;
  try {
              await uploadFirstPublishedCopyWorkflow(page, testInfo);
  
              const successScreenshot = testInfo.outputPath(
                  "first-published-copy-success.png"
              );
  
              await page.screenshot({
                  path: successScreenshot,
                  fullPage: true,
                  animations: "disabled"
              });
  
  
              await testInfo.attach("first-published-copy-success", {
                  path: successScreenshot,
                  contentType: "image/png"
              });
          } catch (error) {
              await captureFailure(page, testInfo);
              throw error;
          }
}

