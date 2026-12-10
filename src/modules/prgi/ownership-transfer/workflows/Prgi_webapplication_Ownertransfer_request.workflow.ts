import type { Page as PlaywrightPage, BrowserContext as PlaywrightBrowserContext, Browser as PlaywrightBrowser, APIRequestContext as PlaywrightAPIRequestContext, TestInfo as PlaywrightTestInfo } from "@playwright/test";
import { fs, path, TEST_DATA, OwnershipTransferPage, completeEsignFlow, CONFIG, BASE_URL, LOGIN_URL, TIMEOUT, ARTIFACT_DIR, RUN_ID, AUDIT_FILE, OWNERSHIP_FLOW, DIALOG_SELECTOR, audit, step, captureFailure, waitForUi, closeRealDialogs, installBrowserDialogHandler, login, clickUnique, clickText, openDashboard, normalize, selectPrimeNgDate, fillLabeledField, findVisibleAction, validateRequiredFields, clickVisibleButton, expandOwnershipTransferAccordions, fillOwnershipTransferFields, selectOwnershipTransferTitleDetails, selectExistingOwnerCategory, uploadExistingOwnerDocuments, uploadNewOwnerDocuments, selectNewOwnerFromSearch, submitOwnershipTransferWithEsign, processOwnershipTransferDetails, LegalHeirUpload, LegalHeirResolvedUpload, legalHeirNormalize, legalHeirExtractPath, legalHeirFindDataPath, resolveLegalHeirUploads, legalHeirDialog, selectLegalHeirChecklist, acknowledgeLegalHeirDocuments, selectDeceasedOwnerProfileYes, locateLegalHeirUploadInput, uploadLegalHeirDocuments, verifyLegalHeirPaymentStage, uploadLegalHeirOcrLossAffidavit, uploadLegalHeirOcrLossAffidavitAfterTitleSearch, completeOwnershipTransferLegalHeirFlow, completeOwnershipTransferForm, ownershipTransferWorkflow, Page, Locator, TestInfo } from "../processes/Prgi.webapplication.Ownertransfer.request.process";


export async function run_Prgi_webapplication_Ownertransfer_request_1(
  fixtures: { page: PlaywrightPage; [key: string]: any },
  testInfo: PlaywrightTestInfo
): Promise<void> {
  const {
    page,
  } = fixtures;
  testInfo.skip(
        !["REQUEST", "BOTH"].includes(OWNERSHIP_FLOW),
        `Skipped because OWNERSHIP_FLOW=${OWNERSHIP_FLOW}`,
      );
  try {
        await ownershipTransferWorkflow(page, testInfo);
  
        const successScreenshot = testInfo.outputPath(
          "ownership-transfer-success.png",
        );
  
        await page.screenshot({
          path: successScreenshot,
          fullPage: true,
          animations: "disabled",
        });
  
        await testInfo.attach("ownership-transfer-success", {
          path: successScreenshot,
          contentType: "image/png",
        });
      } catch (error) {
        await captureFailure(page, testInfo);
        throw error;
      }
}


export async function run_Prgi_webapplication_Ownertransfer_request_2(
  fixtures: { page: PlaywrightPage; [key: string]: any },
  testInfo: PlaywrightTestInfo
): Promise<void> {
  const {
    page,
  } = fixtures;
  testInfo.skip(
        !["LEGAL_HEIR", "BOTH"].includes(OWNERSHIP_FLOW),
        `Skipped because OWNERSHIP_FLOW=${OWNERSHIP_FLOW}`,
      );
  try {
        await completeOwnershipTransferLegalHeirFlow(page, testInfo);
      } catch (error) {
        await captureFailure(page, testInfo);
        throw error;
      }
}

