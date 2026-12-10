import type { Page as PlaywrightPage, BrowserContext as PlaywrightBrowserContext, Browser as PlaywrightBrowser, APIRequestContext as PlaywrightAPIRequestContext, TestInfo as PlaywrightTestInfo } from "@playwright/test";
import { TEST_DATA, BASE_URL, LOGIN_URL, REGISTRATION_LIST_URL, PUBLISHER_LOGIN_ID, PUBLISHER_PASSWORD, TIMEOUT, CDAC_ESIGN_REGEX, CDAC_OTP_REGEX, dialogInstalled, pageTracked, sleep, isVisible, isEnabled, textOf, normalizedUrl, isLoginUrl, isRniUrl, isCdacUrl, installDialogHandler, trackPage, trackAllPages, waitForApplication, ensurePageOpen, safeClick, fillInput, getVisibleApplicationDialogs, closeBlockingApplicationDialogs, debugLoginPage, findLoginUsername, findLoginPassword, findLoginButton, loginPublisher, openRegistrationList, openDmApplicationList, findRegistrationRows, findViewButton, openFirstRegistration, findExactButton, findExactButtonAcrossPages, waitForAction, clickEsign, findCdacPage, findAadhaarInput, findOtpInput, findCdacSubmit, findSendAnyway, clickSendAnywayOnce, waitForCallback, handleCdacEsign, findEditButton, findConfirmButton, reopenAndConfirm, paymentConfirm, checkTerms, clickPay, findFinalSubmit, findConfirmAndSubmit, waitForSuccess, findPaymentTermsPage, paymentFlow, completePublisherFlow, Page, Locator, BrowserContext } from "../processes/Prgi.webapplication.printerkeeperpublisher.submit.dm.approval.process";

export async function run_Prgi_webapplication_printerkeeperpublisher_submit_dm_approval_1(
  fixtures: { page: PlaywrightPage; [key: string]: any },
  _testInfo?: PlaywrightTestInfo
): Promise<void> {
  const { page } = fixtures;

                  trackPage(page);

                  await completePublisherFlow(
                      page
                  );

                  console.log("");
  console.log(
                      "=================================================="
                  );
  console.log(
                      "[BROWSER] Cleanup is intentionally not called by this script."
                  );
  console.log(
                      "[BROWSER] Current open pages:"
                  );
  for (
                      const openPage of page
                          .context()
                          .pages()
                  ) {

                      if (
                          !openPage.isClosed()
                      ) {

                          console.log(
                              `  - ${openPage.url()}`
                          );
                      }
                  }
  console.log(
                      "=================================================="
                  );
}

