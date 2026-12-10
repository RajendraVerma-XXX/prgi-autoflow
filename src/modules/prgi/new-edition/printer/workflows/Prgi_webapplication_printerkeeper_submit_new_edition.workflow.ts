import type { Page as PlaywrightPage, BrowserContext as PlaywrightBrowserContext, Browser as PlaywrightBrowser, APIRequestContext as PlaywrightAPIRequestContext, TestInfo as PlaywrightTestInfo } from "@playwright/test";
import { TEST_DATA, BASE_URL, LOGIN_URL, KEEPER_LIST_URL, ESIGN_URL, PRINTER_LOGIN_ID, PRINTER_PASSWORD, APPROVAL_COMMENT, AADHAAR_NUMBER, CDAC_ESIGN_URL_REGEX, CDAC_OTP_URL_REGEX, normalizeUrl, isLoginUrl, isKeeperListUrl, isEsignAppUrl, installBrowserDialogHandler, closeRealDialogs, printPageData, safeClick, waitForPostLoginRouting, loginPrinterKeeper, openKeeperList, getVisibleTableRows, openFirstKeeperView, waitForEsignPage, scrollEsignPage, printFormFields, findActionDropdown, selectAcceptedAction, findCommentField, enterApprovalComment, printApprovalState, findEsignButton, findCdacAadhaarInput, findCdacSubmitButton, CHROME_ERROR_URL, isChromeWarningPage, waitForChromeSendAnyway, submitOtpAndSendAnyway, handleSendAnywayAfterCdac, waitForManualOtpEntry, handleCdacEsign, waitForCdacOtpManually, clickEsign, findSubmitButton, findConfirmAndSubmitButton, waitForSuccessMessage, clickSubmit, enterAadhaarAndGetOtp, completeKeeperApprovalFlow, processPublisherRequestsEsignPending, Page, Locator, BrowserContext } from "../processes/Prgi.webapplication.printerkeeper.submit.new.edition.process";


export async function run_Prgi_webapplication_printerkeeper_submit_new_edition_1(
  fixtures: { page: PlaywrightPage; [key: string]: any },
  _testInfo?: PlaywrightTestInfo
): Promise<void> {
  const { page } = fixtures;
  installBrowserDialogHandler(page);
  page.context().on("page", popup => installBrowserDialogHandler(popup));
  await completeKeeperApprovalFlow(page);
}

