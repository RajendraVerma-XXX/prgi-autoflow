import type { Page as PlaywrightPage, BrowserContext as PlaywrightBrowserContext, Browser as PlaywrightBrowser, APIRequestContext as PlaywrightAPIRequestContext, TestInfo as PlaywrightTestInfo } from "@playwright/test";
import { createHash, randomBytes, path, fs, completeEsignFlow, SIGNUP_CREDENTIALS_FILE, BASE_URL, LOGIN_URL, OWNER_LOGIN_ID_OVERRIDE, ESTABLISHED_OWNER_EMAIL, OWNER_PASSWORD_OVERRIDE, USE_DEFAULT_LOGIN, DEFAULT_OWNER_EMAIL, MAX_PAGES, ARTIFACT_DIR, RUN_ID, ROW_FINGERPRINT_SALT, AUDIT_FILE, artifactDirReady, SignupCredential, ensureArtifactDir, auditEvent, redact, rowFingerprint, registrationIdentityFingerprint, sanitizeAuditValue, recordStep, captureDiagnostics, RELIABILITY, isLoginUrl, isAuthenticatedPostLoginState, waitUntil, getLatestOwnerCredential, waitForPostLoginRouting, installBrowserDialogHandler, closeRealDialogs, loginOwner, waitForUi, LIST_ROW_SELECTOR, waitForRevisedRegistrationList, openRevisedRegistration, openPartBRevisedRegistration, getListPaginationScope, scrollCrawlList, getVisibleRows, CrawledRowsResult, crawlCurrentListRows, getPaginationMarker, getListDataSignature, NEXT_PAGE_SELECTORS, PREVIOUS_PAGE_SELECTORS, FIRST_PAGE_SELECTORS, getEnabledPaginatorControl, hasEnabledNextPage, nextPage, StatusScanResult, scanStatusAcrossPages, returnToFirstListPage, openTargetEdit, chooseRevisionOption, checkPriceDetails, fillRequiredOtherSpecifier, submitFirstStep, DEFAULT_NUMERIC_VALUE, PRICE_DETAILS_VALUES, OPTIONAL_OTHER_PRICE, locatePriceField, locateOptionalPriceField, fillPriceDetails, validateForm, finalSubmitAndVerify, completePartBEsignPendingApplication, findEsignAndSubmitButton, Page, Locator, TestInfo } from "../processes/Prgi.webapplication.revise.registration.process";


export async function run_Prgi_webapplication_revise_registration_1(
  fixtures: { page: PlaywrightPage; [key: string]: any },
  testInfo: PlaywrightTestInfo
): Promise<void> {
  const { page } = fixtures;
  ensureArtifactDir();
  const esignPendingOnly = process.env.ESIGN_PENDING_ONLY === "true";
  await installBrowserDialogHandler(page, event => auditEvent(event));
  const observedPages = new WeakSet<Page>();
  const observePage = (observedPage: Page): void => {
              if (observedPages.has(observedPage)) return;
              observedPages.add(observedPage);
              observedPage.on("pageerror", error => {
                  const message = redact(error.message);
                  console.error(`[PAGE ERROR] ${message}`);
                  auditEvent({ phase: "BROWSER", action: "PAGE_ERROR", status: "ERROR", message, url: observedPage.url() });
              });
              observedPage.on("console", message => {
                  if (message.type() !== "error") return;
                  const text = redact(message.text());
                  console.error(`[BROWSER CONSOLE] ${text}`);
                  auditEvent({ phase: "BROWSER", action: "CONSOLE_ERROR", status: "ERROR", message: text, url: observedPage.url() });
              });
              observedPage.on("requestfailed", request => {
                  auditEvent({
                      phase: "NETWORK",
                      action: "REQUEST_FAILED",
                      status: "ERROR",
                      data: { method: request.method(), url: request.url(), error: request.failure()?.errorText || "unknown" },
                      url: observedPage.url()
                  });
              });
              observedPage.on("response", response => {
                  if (response.status() < 400) return;
                  auditEvent({
                      phase: "NETWORK",
                      action: "HTTP_ERROR_RESPONSE",
                      status: "ERROR",
                      data: { statusCode: response.status(), url: response.url() },
                      url: observedPage.url()
                  });
              });
          };
  observePage(page);
  page.context().on("page", observePage);
  const started = Date.now();
  console.log(`[AUDIT] Writing run events to ${AUDIT_FILE}`);
  auditEvent({
              phase: "TEST",
              action: "TEST_START",
              status: "START",
              title: testInfo.title,
              data: {
                  baseUrl: BASE_URL,
                  loginSource: OWNER_LOGIN_ID_OVERRIDE ? "OWNER_LOGIN_ID_OVERRIDE" : (USE_DEFAULT_LOGIN && DEFAULT_OWNER_EMAIL ? "DEFAULT_OWNER_EMAIL" : "latest credentials file entry"),
                  targetFilterConfigured: !!process.env.REVISE_REGISTRATION_MATCH?.trim(),
                  esignBoundToRevisedRegistration: !!process.env.REVISE_REGISTRATION_MATCH?.trim(),
                  esignPendingOnly,
                  revisionOption: process.env.REVISE_OPTION?.trim() || "Price Details",
                  paginationFixtureEnabled: process.env.RUN_PAGINATION_FIXTURE === "true"
              }
          });
  try {
              await recordStep(page, testInfo, "Open login and authenticate", async () => {
                  await loginOwner(page);
                  await closeRealDialogs(page);
              }, { allowBlankStart: true });
  
              let eligibleRegistrationFound = false;
              let targetRegistrationFingerprint: string | undefined;
              let filledCount = 0;
              if (esignPendingOnly) {
                  console.log("[REVISE] ESIGN_PENDING_ONLY=true; skipping Price Details changes and final submission.");
              } else {
                  await recordStep(page, testInfo, "Open Revised Registration", async () => {
                      await closeRealDialogs(page);
                      await openRevisedRegistration(page);
                  });
  
                  await recordStep(page, testInfo, "Find intended registration and open edit", async () => {
                      const target = await openTargetEdit(page);
                      eligibleRegistrationFound = target.eligible;
                      targetRegistrationFingerprint = target.fingerprint;
                  });
  
                  if (eligibleRegistrationFound) {
                      await recordStep(page, testInfo, "Select revision option", async () => {
                          await chooseRevisionOption(page);
                      });
  
                      await recordStep(page, testInfo, "Select Price Details and first Submit", async () => {
                          await checkPriceDetails(page);
                          await submitFirstStep(page);
                      });
  
                      await recordStep(page, testInfo, "Fill and verify Price Details", async () => {
                          filledCount = await fillPriceDetails(page, targetRegistrationFingerprint);
                          await fillRequiredOtherSpecifier(page, targetRegistrationFingerprint);
                          await validateForm(page, targetRegistrationFingerprint);
                      });
  
                      await recordStep(page, testInfo, "Final Submit and verify status", async () => {
                          await finalSubmitAndVerify(page, targetRegistrationFingerprint);
                      });
                  } else {
                      console.log("[REVISE] No Registered with PRGI row is eligible for Price Details. Continuing to the Esign Pending scan without logging in again.");
                  }
              }
  
              await recordStep(page, testInfo, "Open Part-B Revised Registration list", async () => {
                  await openPartBRevisedRegistration(page);
              });
              const esignTargetFingerprint = process.env.REVISE_REGISTRATION_MATCH?.trim()
                  ? targetRegistrationFingerprint
                  : undefined;
              if (esignTargetFingerprint) {
                  console.log("[ESIGN] Matching the explicitly selected registration.");
              } else {
                  console.log("[ESIGN] Selecting the first eligible row with exact status \"Esign Pending\".");
              }
              await recordStep(page, testInfo, "Find Esign Pending row and complete CDAC eSign", async () => {
                  await completePartBEsignPendingApplication(page, esignTargetFingerprint);
              });
  
              auditEvent({ phase: "TEST", action: "TEST_COMPLETE", status: "PASS", durationMs: Date.now() - started, url: page.url(), data: { numericFieldsFilled: filledCount, priceDetailsEligible: eligibleRegistrationFound, targetRegistrationFingerprint, esignBoundToRevisedRegistration: !!esignTargetFingerprint, partBEsignCompleted: true } });
              await testInfo.attach("revise-registration-summary", {
                  body: JSON.stringify({
                      status: "PASSED",
                      elapsedMs: Date.now() - started,
                      numericFieldsFilled: filledCount,
                      priceDetailsEligible: eligibleRegistrationFound,
                      partBEsignCompleted: true,
                      finalUrl: redact(page.url()),
                      targetRegistrationFingerprint,
                      esignBoundToRevisedRegistration: !!esignTargetFingerprint,
                      finishedAt: new Date().toISOString()
                  }, null, 2),
                  contentType: "application/json"
              });
              const successScreenshot = testInfo.outputPath("revise-registration-success.png");
              await page.screenshot({ path: successScreenshot, fullPage: true, animations: "disabled" });
              await testInfo.attach("revise-registration-success", { path: successScreenshot, contentType: "image/png" });
          } catch (error) {
              if (testInfo.status === "skipped" || (error instanceof Error && /test is skipped/i.test(error.message))) {
                  throw error;
              }
              auditEvent({ phase: "TEST", action: "TEST_COMPLETE", status: "FAIL", durationMs: Date.now() - started, url: page.url(), message: redact(error instanceof Error ? error.message : String(error)) });
              await captureDiagnostics(page, testInfo, "revise-registration-failure");
              throw error;
          }
}


export async function run_Prgi_webapplication_revise_registration_2(
  fixtures: { page: PlaywrightPage; [key: string]: any },
  _testInfo?: PlaywrightTestInfo
): Promise<void> {
  const { page } = fixtures;
  const fixture = `<!doctype html>
  <html><head><style>
    body { margin: 0; font: 14px sans-serif; }
    #scroll-frame { height: 100px; width: 360px; overflow: auto; position: relative; }
    #spacer { position: relative; width: 700px; }
    #rows-table { position: absolute; left: 0; border-collapse: collapse; }
    #rows-table tr { height: 40px; }
    #rows-table td { width: 180px; }
  </style></head><body>
    <div id="list-root">
      <div id="scroll-frame"><div id="spacer"><table id="rows-table"><tbody id="rows"></tbody></table></div></div>
      <div class="p-paginator">
        <button type="button" class="p-paginator-first" aria-label="First Page">First</button>
        <span class="p-paginator-page p-highlight" aria-current="page">1</span>
        <button type="button" class="p-paginator-next" aria-label="Next Page">Next</button>
      </div>
    </div>
  <script>
    const pages = [
      Array.from({ length: 7 }, (_, i) => ({ id: "first-" + i, status: "Submitted" })),
      Array.from({ length: 7 }, (_, i) => ({ id: "second-" + i, status: i === 6 ? "Registered with PRGI" : "Submitted" })),
      Array.from({ length: 7 }, (_, i) => ({ id: "third-" + i, status: i === 6 ? "Esign Pending" : "Submitted" }))
    ];
    let pageIndex = 0;
    const frame = document.querySelector("#scroll-frame");
    const spacer = document.querySelector("#spacer");
    const table = document.querySelector("#rows-table");
    const tbody = document.querySelector("#rows");
    const pageMarker = document.querySelector(".p-paginator-page");
    const first = document.querySelector(".p-paginator-first");
    const next = document.querySelector(".p-paginator-next");
    function renderRows() {
      const items = pages[pageIndex];
      const start = Math.min(Math.floor(frame.scrollTop / 40), Math.max(0, items.length - 4));
      table.style.top = String(start * 40) + "px";
      tbody.replaceChildren(...items.slice(start, start + 4).map((item, offset) => {
        const row = document.createElement("tr");
        row.dataset.id = item.id;
        row.innerHTML = "<td>Record " + (start + offset + 1) + "</td><td>" + item.status + "</td>";
        return row;
      }));
    }
    function renderPage() {
      frame.scrollTop = 0;
      spacer.style.height = String(pages[pageIndex].length * 40) + "px";
      pageMarker.textContent = String(pageIndex + 1);
      first.disabled = pageIndex === 0;
      next.disabled = pageIndex === pages.length - 1;
      renderRows();
    }
    frame.addEventListener("scroll", renderRows);
    first.addEventListener("click", () => {
      pageIndex = 0;
      renderPage();
    });
    next.addEventListener("click", () => {
      if (pageIndex < pages.length - 1) {
        pageIndex++;
        renderPage();
      }
    });
    renderPage();
  </script></body></html>`;
  await page.setContent(fixture);
  const registeredPage: number[] = [];
  const registeredScan = await scanStatusAcrossPages(page, "Registered with PRGI", "PAGINATION_TEST_REGISTERED", async (_row, pageNo) => {
          registeredPage.push(pageNo);
          return true;
      });
  if (!registeredScan.handledMatch || registeredPage[0] !== 2 || registeredScan.rowsScanned < 14) {
          throw new Error(`Registered with PRGI scan did not crawl to page 2 and its final virtual row: ${JSON.stringify({ registeredPage, registeredScan })}`);
      }
  await returnToFirstListPage(page);
  const esignPage: number[] = [];
  const esignScan = await scanStatusAcrossPages(page, "Esign Pending", "PAGINATION_TEST_ESIGN", async (_row, pageNo) => {
          esignPage.push(pageNo);
          return true;
      });
  if (!esignScan.handledMatch || esignPage[0] !== 3 || esignScan.rowsScanned < 21) {
          throw new Error(`Esign Pending scan did not crawl to page 3 and its final virtual row: ${JSON.stringify({ esignPage, esignScan })}`);
      }
}

