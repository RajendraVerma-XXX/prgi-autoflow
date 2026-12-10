import { credentialManager } from "../../../../../core/security/credential-manager";
import { SELECTORS as ModuleSelectors } from "../selectors/index";
import type { Page as PlaywrightPage, BrowserContext as PlaywrightBrowserContext, Browser as PlaywrightBrowser, APIRequestContext as PlaywrightAPIRequestContext, TestInfo as PlaywrightTestInfo } from "@playwright/test";
import { expect } from "@playwright/test";
import { UniversalFormEngine, path, fs, process, Buffer, TEST_DATA, dotenv, BASE_URL, CONFIG, closeRealDialogs, expandPanel, checkCheckboxByKeywords, fillByFC, selectByFC, uploadByLabel, clickSaveAndNext, Page } from "../processes/title-verification.full.process";


export async function run_title_verification_full_1(
  fixtures: { page: PlaywrightPage; [key: string]: any },
  _testInfo?: PlaywrightTestInfo
): Promise<void> {
  const { page } = fixtures;
  console.log("[STAGE 1] Initializing secure authentication sequence...");
  await page.goto(CONFIG.LOGIN_URL, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForTimeout(700);
  await closeRealDialogs(page);
  const account = await credentialManager.get(TEST_DATA.auth.userStep1, "ownerApplicant");
  await page.locator(ModuleSelectors.S0040).first().fill(account.email);
  await page.locator(ModuleSelectors.S0041).first().fill(account.password);
  if ((await page.locator(ModuleSelectors.S0042).count()) > 0) {
        console.log("[SECURITY] Manual CAPTCHA checkpoint encountered. Please complete authentication challenge and resume execution (F8)...");
        await page.pause();
      }
  await page.locator(ModuleSelectors.S0043).first().click();
  await page.waitForURL(/dashboard|auth\/(?!login)/, { timeout: 60_000 });
  console.log("[SUCCESS] Authentication verified. Session active.");
  await page.waitForTimeout(1000);
  await closeRealDialogs(page);
  console.log("[STAGE 2] Navigating to title verification portal application interface...");
  await page.goto(CONFIG.APPLY_URL, { waitUntil: "networkidle", timeout: 60_000 });
  await page.waitForTimeout(1800);
  await closeRealDialogs(page);
  console.log("[STAGE 3] Processing compliance procedure acknowledgment...");
  await expandPanel(page, /PROCEDURE/i);
  if (!(await checkCheckboxByKeywords(page, ["I have read and understood the Procedure"], "PROCEDURE"))) {
        throw new Error("Procedure compliance acknowledgment failed.");
      }
  console.log("[STAGE 4] Processing compliance guidelines acknowledgment...");
  await expandPanel(page, /GUIDELINES/i);
  if (!(await checkCheckboxByKeywords(page, ["I have read and understood the Guidelines"], "GUIDELINES"))) {
        throw new Error("Guidelines compliance acknowledgment failed.");
      }
  console.log("[STAGE 5] Triggering application submission initialization...");
  const applyBtn = page.locator(ModuleSelectors.S0044).last();
  await applyBtn.scrollIntoViewIfNeeded();
  await expect(applyBtn).toBeVisible({ timeout: 12_000 });
  await applyBtn.click({ force: true });
  await page.waitForTimeout(1400);
  await closeRealDialogs(page, "after Apply Now");
  const extra = page.locator(ModuleSelectors.S0045).first();
  if (await extra.isVisible({ timeout: 2000 }).catch(() => false)) {
        await extra.click({ force: true });
        await page.waitForTimeout(600);
      }
  console.log("[STAGE 6] Verifying form initialization for Step 1...");
  await page.waitForLoadState("networkidle").catch(() => { });
  await page.waitForTimeout(2500);
  console.log("[SUCCESS] Form context loaded. Beginning Step 1 data injection.");
  if (!fs.existsSync(path.dirname(CONFIG.DUMMY_FILE_PATH))) fs.mkdirSync(path.dirname(CONFIG.DUMMY_FILE_PATH), { recursive: true });
  if (!fs.existsSync(CONFIG.DUMMY_FILE_PATH)) {
        fs.writeFileSync(
          CONFIG.DUMMY_FILE_PATH,
          Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64")
        );
      }
  console.log("[STAGE 7.1] Executing data injection: Owner Profile & Verification Documents...");
  await fillByFC(page, "ownerNameInHindi", TEST_DATA.owner.nameInHindi);
  await selectByFC(page, "publicationType", TEST_DATA.owner.publicationType);
  await selectByFC(page, "ownerNationality", TEST_DATA.owner.nationality);
  await selectByFC(page, "ownerCity", TEST_DATA.owner.city);
  await selectByFC(page, "proposedTitleSameAsForeignPublicationn", TEST_DATA.owner.sameAsForeign);
  await selectByFC(page, "whetherOwnerIsForeignInvestment", TEST_DATA.owner.foreignInvestment);
  await uploadByLabel(page, /ID Proof Document/i, CONFIG.DUMMY_FILE_PATH);
  await uploadByLabel(page, /Upload Address proof Document/i, CONFIG.DUMMY_FILE_PATH);
  await uploadByLabel(page, /Upload Applicant Image/i, CONFIG.DUMMY_FILE_PATH);
  await uploadByLabel(page, /Upload Eligibility and Content Affidavit/i, CONFIG.DUMMY_FILE_PATH);
  console.log("[FLOW] Saving intermediate sub-section state...");
  await page.keyboard.press("Tab").catch(() => { });
  await page.waitForTimeout(600);
  const savedPart1 = await clickSaveAndNext(page);
  if (!savedPart1) {
        throw new Error("Intermediate state save failed on Owner/Documents sub-section.");
      }
  await page.waitForTimeout(3500);
  await closeRealDialogs(page, "after Sub-Section A Save & Next");
  console.log("[STAGE 7.2] Executing data injection: Publisher Details & Proposed Publication Parameters...");
  await fillByFC(page, "publisherNameInEnglish", TEST_DATA.publisher.nameInEnglish);
  await fillByFC(page, "publisherAddress", TEST_DATA.publisher.address);
  await fillByFC(page, "publisherPincode", TEST_DATA.publisher.pincode);
  await selectByFC(page, "publisherState", TEST_DATA.publisher.state);
  await selectByFC(page, "publisherDistrict", TEST_DATA.publisher.district);
  await selectByFC(page, "publisherCity", TEST_DATA.publisher.city);
  await fillByFC(page, "publisherEmailId", TEST_DATA.publisher.email);
  await fillByFC(page, "publisherMobileNo", TEST_DATA.publisher.mobile);
  await fillByFC(page, "proposedPublicationPincode", TEST_DATA.proposedPublication.pincode);
  await selectByFC(page, "proposedPublicationState", TEST_DATA.proposedPublication.state);
  await selectByFC(page, "proposedPublicationCity", TEST_DATA.proposedPublication.city);
  await fillByFC(page, "proposedPublicationAddress", TEST_DATA.proposedPublication.address);
  console.log("[FLOW] Committing Step 1 final state transition...");
  await page.keyboard.press("Tab").catch(() => { });
  await page.waitForTimeout(800);
  const savedStep1Final = await clickSaveAndNext(page);
  if (!savedStep1Final) {
        throw new Error("Step 1 final state transition failed.");
      }
  await page.waitForTimeout(4000);
  await closeRealDialogs(page, "after Step 1 Completion");
  console.log("[STAGE 8] Initializing Step 2: Periodical Language, Periodicity & Title Metadata...");
  await page.waitForLoadState("domcontentloaded").catch(() => { });
  await page.waitForTimeout(2000);
  const container = page.locator(ModuleSelectors.S0025).filter({ hasText: /Language in which Proposed Periodical/i }).first();
  const comboboxInput = container.locator(ModuleSelectors.S0024).first();
  const langToSelect = TEST_DATA.proposedPublication.language;
  if (await comboboxInput.count() > 0 && (await comboboxInput.isVisible().catch(() => false))) {
        await comboboxInput.scrollIntoViewIfNeeded();
        await comboboxInput.click({ force: true });
        await comboboxInput.fill("");
        await comboboxInput.type(langToSelect, { delay: 150 });
        await page.waitForTimeout(1000);
  
        const option = page.locator(ModuleSelectors.S0082).filter({ hasText: new RegExp(`^${langToSelect}$`, "i") }).first();
        if (await option.isVisible().catch(() => false)) {
          await option.click({ force: true });
          console.log(`[SUCCESS] Language token matched and selected: "${langToSelect}"`);
        } else {
          await page.keyboard.press("Enter");
          console.log(`[SUCCESS] Language token injected via fallback commit: "${langToSelect}"`);
        }
      } else {
        const fallbackInput = page.locator(ModuleSelectors.S0083).first();
        if (await fallbackInput.count() > 0) {
          await fallbackInput.click({ force: true });
          await fallbackInput.fill(langToSelect);
          await page.waitForTimeout(600);
          await page.keyboard.press("Enter");
          console.log(`[SUCCESS] Language token injected via general combobox fallback.`);
        }
      }
  await page.waitForTimeout(500);
  await selectByFC(page, "periodOfProposedPublication", TEST_DATA.proposedPublication.periodicity);
  await fillByFC(page, "titleNameInEnglish", TEST_DATA.title.nameInEnglish);
  await fillByFC(page, "titleNameInHindi", TEST_DATA.title.nameInHindi);
  await fillByFC(page, "meaningOfTitleInEnglish", TEST_DATA.title.meaningInEnglish);
  const step2Checkboxes = page.locator(ModuleSelectors.S0047);
  const cbCountStep2 = await step2Checkboxes.count().catch(() => 0);
  if (cbCountStep2 > 0) {
        console.log(`[COMPLIANCE] Resolving ${cbCountStep2} verification checkbox(es) for Step 2...`);
        for (let i = 0; i < cbCountStep2; i++) {
          const cb = step2Checkboxes.nth(i);
          if (await cb.isVisible().catch(() => false)) {
            await cb.scrollIntoViewIfNeeded();
            await cb.click({ force: true }).catch(() => {});
            await page.waitForTimeout(200);
          }
        }
      }
  console.log("[FLOW] Committing Step 2 progression...");
  await page.keyboard.press("Escape").catch(() => {});
  await page.waitForTimeout(400);
  const clickedNext = await page.evaluate(() => {
        const buttons = Array.from(document.querySelectorAll("button, a.btn, input[type='button'], input[type='submit']"));
        const target = buttons.find(b => {
          const text = b.textContent || "";
          return /Save\s*&\s*Next|Next|Submit/i.test(text) && (b as HTMLElement).offsetParent !== null;
        });
        if (target) {
          (target as HTMLElement).click();
          return true;
        }
        return false;
      });
  if (!clickedNext) {
        const savedStep2 = await clickSaveAndNext(page);
        if (!savedStep2) {
          throw new Error("Step 2 progression transition failed.");
        }
      }
  await page.waitForTimeout(4000);
  await closeRealDialogs(page, "after Step 2 Completion");
  console.log("[STAGE 9] Initializing Step 3: Verification History, Document Attestation, & Legal Notary Details...");
  await page.waitForLoadState("domcontentloaded").catch(() => { });
  await page.waitForTimeout(2000);
  const verifiedSelect = page.locator(ModuleSelectors.S0049).first();
  if (await verifiedSelect.isVisible().catch(() => false)) {
        await verifiedSelect.click();
        await page.waitForTimeout(400);
        const optionYes = page.locator(ModuleSelectors.S0002).filter({ hasText: /^Yes$/i }).first();
        if (await optionYes.isVisible().catch(() => false)) {
          await optionYes.click();
          console.log("[SUCCESS] Previous title verification status set to: Yes");
        } else {
          await page.keyboard.press("ArrowDown");
          await page.keyboard.press("Enter");
          console.log("[SUCCESS] Previous title verification status set via keyboard mapping.");
        }
      }
  await page.waitForTimeout(400);
  const imgInputContainer = page.locator(ModuleSelectors.S0050).filter({ hasText: /Upload Applicant Image/i }).first();
  const imgFileInput = imgInputContainer.locator(ModuleSelectors.S0004).first();
  if (await imgFileInput.count() > 0) {
        await imgFileInput.setInputFiles(CONFIG.DUMMY_FILE_PATH).catch(() => {});
        console.log("[SUCCESS] Applicant Image attachment completed.");
      }
  const affidavitContainer = page.locator(ModuleSelectors.S0050).filter({ hasText: /Upload Eligibility and Content Affidavit/i }).first();
  const affidavitFileInput = affidavitContainer.locator(ModuleSelectors.S0004).first();
  if (await affidavitFileInput.count() > 0) {
        await affidavitFileInput.setInputFiles(CONFIG.DUMMY_FILE_PATH).catch(() => {});
        console.log("[SUCCESS] Eligibility Affidavit attachment completed.");
      }
  await fillByFC(page, "notaryRegNo", TEST_DATA.notary.regNo);
  await fillByFC(page, "notaryName", TEST_DATA.notary.name);
  await fillByFC(page, "notaryAddress", TEST_DATA.notary.address);
  await fillByFC(page, "notaryPincode", TEST_DATA.notary.pincode);
  await page.waitForTimeout(600);
  const selectNotaryDropdown = async (controlName: string, textPattern: RegExp) => {
        const dropdown = page.locator(`mat-select[formcontrolname="${controlName}"]`).first();
        if (await dropdown.isVisible().catch(() => false)) {
          await dropdown.click();
          await page.waitForTimeout(400);
          const opt = page.locator(ModuleSelectors.S0002).filter({ hasText: textPattern }).first();
          if (await opt.isVisible().catch(() => false)) {
            await opt.click();
          } else {
            await page.keyboard.press("ArrowDown");
            await page.keyboard.press("Enter");
          }
          await page.waitForTimeout(300);
        }
      };
  await selectNotaryDropdown("notaryStateId", TEST_DATA.notary.state);
  await selectNotaryDropdown("notaryDistrictId", TEST_DATA.notary.district);
  await selectNotaryDropdown("notaryCity", TEST_DATA.notary.city);
  const finalCheckboxes = page.locator(ModuleSelectors.S0047);
  const cbCountFinal = await finalCheckboxes.count().catch(() => 0);
  if (cbCountFinal > 0) {
        console.log(`[COMPLIANCE] Resolving ${cbCountFinal} final attestation confirmation checkbox(es)...`);
        for (let i = 0; i < cbCountFinal; i++) {
          const fcb = finalCheckboxes.nth(i);
          if (await fcb.isVisible().catch(() => false)) {
            await fcb.scrollIntoViewIfNeeded();
            await fcb.click({ force: true }).catch(() => { });
            await page.waitForTimeout(200);
          }
        }
      }
  console.log("[STAGE 10] Executing final pipeline submission transaction...");
  await page.waitForTimeout(1000);
  const submitBtn = page.locator(ModuleSelectors.S0053).filter({ hasText: /^Submit$/i }).first();
  let clickedFinal = false;
  if (await submitBtn.count() > 0 && (await submitBtn.isVisible().catch(() => false))) {
        await submitBtn.scrollIntoViewIfNeeded();
        await submitBtn.click({ force: true }).catch(() => {});
        clickedFinal = true;
        console.log("[SUCCESS] Final submission transaction committed via primary locator.");
      } else {
        const fallbackBtn = page.locator(ModuleSelectors.S0054).filter({ hasText: /Submit/i }).first();
        if (await fallbackBtn.count() > 0 && (await fallbackBtn.isVisible().catch(() => false))) {
          await fallbackBtn.scrollIntoViewIfNeeded();
          await fallbackBtn.click({ force: true }).catch(() => {});
          clickedFinal = true;
          console.log("[SUCCESS] Final submission transaction committed via class fallback matcher.");
        } else {
          clickedFinal = await page.evaluate(() => {
            const buttons = Array.from(document.querySelectorAll("button"));
            const match = buttons.find(b => {
              const labelSpan = b.querySelector(".mdc-button__label");
              const txt = labelSpan ? labelSpan.textContent?.trim() : b.textContent?.trim();
              return txt === "Submit" && (b as HTMLElement).offsetParent !== null;
            });
            if (match) {
              (match as HTMLElement).click();
              return true;
            }
            return false;
          });
          if (clickedFinal) {
            console.log("[SUCCESS] Final submission transaction committed via structural DOM label match.");
          }
        }
      }
  if (!clickedFinal) {
        throw new Error("Final pipeline submission transaction failed.");
      }
  await page.waitForTimeout(4000);
  await closeRealDialogs(page, "after Final Submission");
  await page.screenshot({ path: "artifacts/form-final.png", fullPage: true });
  console.log("[COMPLETE] Title Verification Automation Pipeline executed successfully. Artifact captured.");
}

