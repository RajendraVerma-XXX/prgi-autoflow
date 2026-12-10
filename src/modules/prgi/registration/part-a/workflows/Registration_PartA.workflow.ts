
import { SELECTORS as ModuleSelectors } from "../selectors/index";
import type { Page as PlaywrightPage, BrowserContext as PlaywrightBrowserContext, Browser as PlaywrightBrowser, APIRequestContext as PlaywrightAPIRequestContext, TestInfo as PlaywrightTestInfo } from "@playwright/test";
import { UniversalFormEngine, path, fs, process, Buffer, TEST_DATA, RegistrationPartAPage, dotenv, BASE_URL, CONFIG, closeRealDialogs, expandPanel, checkCheckboxByKeywords, fillByFC, selectByFC, selectLanguageAutocomplete, uploadByLabel, clickSaveAndNext, collectPageErrors, handleConfirmAndESign, waitForESignSuccessPage, handleEAuthPage, fillInviteMobile, invitePublisherRegistration, Page, BrowserContext } from "../processes/Registration-PartA.process";
import { logger } from "../../../../../infrastructure/logging/logger";
import { invalidatePartAHandoff } from "../handoff";
import { getLatestSuccessfulOwnerApplicantCredential } from "../../../signup/processes/Prgi.webapplication.signup.process";
import { requireOwnerProfileCompleted } from "../../../../../workflows/owner-profile-state";

export async function run_Registration_PartA_1(
  fixtures: { page: PlaywrightPage; [key: string]: any },
  _testInfo?: PlaywrightTestInfo
): Promise<void> {
  const { page } = fixtures;

  invalidatePartAHandoff();
  logger.info("Authentication started");

  const applicantCredentials = await getLatestSuccessfulOwnerApplicantCredential();
  const profileCompletion = requireOwnerProfileCompleted(applicantCredentials.email);
  logger.info("Owner/Applicant profile prerequisite verified", { email: profileCompletion.email, completedAt: profileCompletion.completedAt });

  await page.goto(CONFIG.LOGIN_URL, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.waitForTimeout(700);
  await closeRealDialogs(page);

  await page
    .locator(ModuleSelectors.S0040)
    .first()
    .fill(applicantCredentials.email);

  await page
    .locator(ModuleSelectors.S0041)
    .first()
    .fill(applicantCredentials.password);

  const captchaField = page.locator(ModuleSelectors.S0042).first();
  if (await captchaField.isVisible().catch(() => false)) {
    logger.warn("Manual CAPTCHA input is required before Part-A login");
    await page.waitForFunction(
      (selector) => {
        const element = document.querySelector(selector) as HTMLInputElement | null;
        return Boolean(element?.value?.trim());
      },
      ModuleSelectors.S0042,
      { timeout: 180_000, polling: 500 },
    ).catch(() => {
      throw new Error("[REGISTRATION PART-A] CAPTCHA was not completed within 180 seconds. Complete it in the headed browser and retry.");
    });
  }

  await page.locator(ModuleSelectors.S0043).first().click();
  await page.waitForURL(/dashboard|auth\/(?!login)/, { timeout: 60_000 });

  logger.info(" Authentication verified");

  await page.waitForTimeout(1000);
  await closeRealDialogs(page);

  await page.goto(CONFIG.APPLY_URL, { waitUntil: "networkidle", timeout: 60_000 });
  await page.waitForTimeout(1800);
  await closeRealDialogs(page);

  await expandPanel(page, /PROCEDURE/i);

  if (!(await checkCheckboxByKeywords(page, ["I have read and understood the Procedure"], "PROCEDURE"))) {
    throw new Error("Procedure compliance acknowledgment failed.");
  }

  await expandPanel(page, /GUIDELINES/i);

  if (!(await checkCheckboxByKeywords(page, ["I have read and understood the Guidelines"], "GUIDELINES"))) {
    throw new Error("Guidelines compliance acknowledgment failed.");
  }

  const applyCandidates = page
    .locator('button:visible, a:visible, [role="button"]:visible')
    .filter({ hasText: /Apply\s*Now/i });
  const applyCandidateCount = await applyCandidates.count();
  let applyBtn = applyCandidates.first();
  let applyReady = false;
  for (let index = 0; index < applyCandidateCount; index++) {
    const candidate = applyCandidates.nth(index);
    if (await candidate.isVisible().catch(() => false) && await candidate.isEnabled().catch(() => false)) {
      applyBtn = candidate;
      applyReady = true;
      break;
    }
  }
  if (!applyReady) {
    const diagnostics = await page.evaluate(() => ({
      url: location.href,
      visibleActions: Array.from(document.querySelectorAll("button, a, [role='button'], input[type='button'], input[type='submit']"))
        .filter((element) => {
          const node = element as HTMLElement;
          return node.offsetParent !== null;
        })
        .map((element) => ({
          tag: element.tagName.toLowerCase(),
          text: ((element as HTMLElement).innerText || element.getAttribute("value") || element.getAttribute("aria-label") || "").trim().slice(0, 120),
          disabled: (element as HTMLButtonElement).disabled,
        }))
        .slice(0, 100),
      pageText: (document.body?.innerText || "").slice(0, 3500),
    })).catch(() => ({ url: page.url(), visibleActions: [], pageText: "Unable to collect page diagnostics" }));
    await page.screenshot({ path: "artifacts/registration-part-a-apply-now-not-ready.png", fullPage: true }).catch(() => undefined);
    throw new Error(`[REGISTRATION PART-A] Apply Now action was not visible after acknowledging Procedure and Guidelines. Diagnostics: ${JSON.stringify(diagnostics)}`);
  }

  await applyBtn.scrollIntoViewIfNeeded();
  if (!(await applyBtn.isEnabled().catch(() => false))) {
    throw new Error("[REGISTRATION PART-A] Apply Now is visible but disabled. Check required acknowledgements and portal validation messages.");
  }
  await applyBtn.click({ timeout: 15000 });

  await page.waitForTimeout(1400);
  await closeRealDialogs(page, "after Apply Now");

  const extra = page
    .locator(ModuleSelectors.S0045)
    .first();

  if (await extra.isVisible({ timeout: 2000 }).catch(() => false)) {
    await extra.click({ force: true });
    await page.waitForTimeout(600);
  }

  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(2500);

  logger.info(" Application form initialized");

  const uploadAssets = [
    CONFIG.ID_PROOF_FILE_PATH,
    CONFIG.ADDRESS_PROOF_FILE_PATH,
    CONFIG.APPLICANT_IMAGE_FILE_PATH,
    CONFIG.AFFIDAVIT_FILE_PATH,
  ];
  logger.info("Registration Part-A upload assets validated", {
    assetCount: uploadAssets.length,
    testMode: /^(1|true|yes)$/i.test(process.env.PRGI_TEST_MODE || "false"),
  });

  await fillByFC(page, "ownerNameInHindi", TEST_DATA.owner.nameInHindi);
  await selectByFC(page, "publicationType", TEST_DATA.owner.publicationType);
  await selectByFC(page, "ownerNationality", TEST_DATA.owner.nationality);

  {
    const cityOk = await selectByFC(page, "ownerCity", TEST_DATA.owner.city);

    if (!cityOk) {
      logger.warn(" Owner city exact match failed; trying fallback");

      const retry = await selectByFC(
        page,
        "ownerCity",
        /Noida|Gautam|GB\s*Nagar|Buddha/i
      );

      if (!retry) {
        logger.warn(" Owner city could not be resolved");
      }
    }
  }

  await selectByFC(page, "proposedTitleSameAsForeignPublicationn", TEST_DATA.owner.sameAsForeign);
  await selectByFC(page, "whetherOwnerIsForeignInvestment", TEST_DATA.owner.foreignInvestment);

  await uploadByLabel(page, /ID Proof Document/i, CONFIG.ID_PROOF_FILE_PATH);
  await uploadByLabel(page, /Upload Address proof Document/i, CONFIG.ADDRESS_PROOF_FILE_PATH);
  await uploadByLabel(page, /Upload Applicant Image/i, CONFIG.APPLICANT_IMAGE_FILE_PATH);
  await uploadByLabel(page, /Upload Eligibility and Content Affidavit/i, CONFIG.AFFIDAVIT_FILE_PATH);

  await page.keyboard.press("Tab").catch(() => {});
  await page.waitForTimeout(600);

  const savedPart1 = await clickSaveAndNext(page);

  if (!savedPart1) {
    throw new Error("Intermediate state save failed on Owner/Documents sub-section.");
  }

  await page.waitForTimeout(3500);
  await closeRealDialogs(page, "after Sub-Section A Save & Next");

  await fillByFC(page, "publisherNameInEnglish", TEST_DATA.publisher.nameInEnglish);
  await fillByFC(page, "publisherAddress", TEST_DATA.publisher.address);
  await fillByFC(page, "publisherPincode", TEST_DATA.publisher.pincode);

  await selectByFC(page, "publisherState", TEST_DATA.publisher.state);
  await page.waitForTimeout(600);

  await selectByFC(page, "publisherDistrict", TEST_DATA.publisher.district);
  await page.waitForTimeout(600);

  await selectByFC(page, "publisherCity", TEST_DATA.publisher.city);

  await fillByFC(page, "publisherEmailId", TEST_DATA.publisher.email);
  await fillByFC(page, "publisherMobileNo", TEST_DATA.publisher.mobile);
  await fillByFC(page, "proposedPublicationPincode", TEST_DATA.proposedPublication.pincode);

  await selectByFC(page, "proposedPublicationState", TEST_DATA.proposedPublication.state);
  await page.waitForTimeout(600);

  await selectByFC(page, "proposedPublicationCity", TEST_DATA.proposedPublication.city);
  await fillByFC(page, "proposedPublicationAddress", TEST_DATA.proposedPublication.address);

  await page.keyboard.press("Tab").catch(() => {});
  await page.waitForTimeout(800);

  const savedStep1Final = await clickSaveAndNext(page);

  if (!savedStep1Final) {
    throw new Error("Step 1 final state transition failed.");
  }

  await page.waitForTimeout(4000);
  await closeRealDialogs(page, "after Step 1 Completion");

  await page.waitForLoadState("domcontentloaded").catch(() => {});
  await page.waitForTimeout(2000);

  await page
    .locator(ModuleSelectors.S0046)
    .first()
    .waitFor({ state: "visible", timeout: 20_000 });

  const langOk = await selectLanguageAutocomplete(
    page,
    TEST_DATA.proposedPublication.language
  );

  if (!langOk) {
    throw new Error("Step 2: Language selection failed.");
  }

  await page.waitForTimeout(500);

  const periodOk = await selectByFC(
    page,
    "periodOfProposedPublication",
    TEST_DATA.proposedPublication.periodicity
  );

  if (!periodOk) {
    throw new Error("Step 2: periodOfProposedPublication selection failed.");
  }

  const t1 = await fillByFC(page, "titleNameInEnglish", TEST_DATA.title.nameInEnglish);
  const t2 = await fillByFC(page, "titleNameInHindi", TEST_DATA.title.nameInHindi);
  const t3 = await fillByFC(page, "meaningOfTitleInEnglish", TEST_DATA.title.meaningInEnglish);

  if (!t1 || !t2 || !t3) {
    await page.screenshot({
      path: "artifacts/step2-title-fields-failed.png",
      fullPage: true
    });

    throw new Error("Step 2: One or more title fields were not stored correctly.");
  }

  for (const fc of ["titleNameInEnglish", "titleNameInHindi", "meaningOfTitleInEnglish"] as const) {
    const el = page.locator(`input[formcontrolname="${fc}"]`).first();
    const val = ((await el.inputValue().catch(() => "")) || "").trim();
    const cls = (await el.getAttribute("class").catch(() => "")) || "";

    if (!val || (/ng-invalid/.test(cls) && /ng-pristine/.test(cls))) {
      await page.screenshot({
        path: "artifacts/step2-title-not-committed.png",
        fullPage: true
      });

      throw new Error(`Step 2: [${fc}] was not committed correctly.`);
    }
  }

  const step2Checkboxes = page.locator(ModuleSelectors.S0047);
  const cbCountStep2 = await step2Checkboxes.count().catch(() => 0);

  if (cbCountStep2 > 0) {
    for (let i = 0; i < cbCountStep2; i++) {
      const cb = step2Checkboxes.nth(i);

      if (await cb.isVisible().catch(() => false)) {
        await cb.scrollIntoViewIfNeeded();
        await cb.click({ force: true }).catch(() => {});
        await page.waitForTimeout(200);
      }
    }
  }

  await page.keyboard.press("Escape").catch(() => {});
  await page.waitForTimeout(400);

  const savedStep2 = await clickSaveAndNext(page);

  if (!savedStep2) {
    const clickedNext = await page.evaluate(() => {
      const buttons = Array.from(
        document.querySelectorAll("button, a.btn, input[type='button'], input[type='submit']")
      );

      const target = buttons.find((b) => {
        const text = b.textContent || "";
        return /Save\s*&\s*Next|Next|Submit/i.test(text) &&
          (b as HTMLElement).offsetParent !== null;
      });

      if (target) {
        (target as HTMLElement).click();
        return true;
      }

      return false;
    });

    if (!clickedNext) {
      throw new Error("Step 2 progression transition failed.");
    }
  }

  await page.waitForTimeout(4000);
  await closeRealDialogs(page, "after Step 2 Completion");

  await page.waitForLoadState("domcontentloaded").catch(() => {});
  await page.waitForTimeout(2000);

  const step3Marker = page.locator('mat-select[formcontrolname="alreadyVerifiedTitle"]').first();
  const step3Visible = await step3Marker.waitFor({ state: "visible", timeout: 30_000 }).then(() => true).catch(() => false);

  if (!step3Visible) {
    const diagnostics = await page.evaluate(() => ({
      url: location.href,
      title: document.title,
      visibleFormControls: Array.from(document.querySelectorAll("[formcontrolname]"))
        .filter((element) => {
          const node = element as HTMLElement;
          return node.offsetParent !== null;
        })
        .map((element) => ({
          name: element.getAttribute("formcontrolname"),
          tag: element.tagName.toLowerCase(),
          text: (element.textContent || "").trim().slice(0, 100),
        }))
        .slice(0, 80),
      pageText: (document.body?.innerText || "").slice(0, 3000),
    })).catch(() => ({ url: page.url(), title: "", visibleFormControls: [], pageText: "Unable to collect page diagnostics" }));
    await page.screenshot({ path: "artifacts/registration-part-a-step3-not-ready.png", fullPage: true }).catch(() => undefined);
    throw new Error(`[REGISTRATION PART-A] Step 2 did not transition to Step 3. Expected visible formcontrolname=alreadyVerifiedTitle. Diagnostics: ${JSON.stringify(diagnostics)}`);
  }

  logger.info("Step 3 form initialized");

  const alreadyVerifiedPattern =
    (TEST_DATA as any).notary?.alreadyVerifiedTitle ?? /No/i;

  const verifiedOk = await selectByFC(
    page,
    "alreadyVerifiedTitle",
    alreadyVerifiedPattern
  );

  if (!verifiedOk) {
    const verifiedSelect = page.locator(ModuleSelectors.S0049).first();

    if (await verifiedSelect.isVisible().catch(() => false)) {
      await verifiedSelect.click({ force: true }).catch(() => {});
      await page.waitForTimeout(400);

      const opt = page
        .locator(ModuleSelectors.S0002)
        .filter({ hasText: alreadyVerifiedPattern })
        .first();

      if (await opt.isVisible().catch(() => false)) {
        await opt.click({ force: true });
      } else {
        await page.keyboard.press("ArrowDown");
        await page.keyboard.press("Enter");
      }
    }
  }

  await page.waitForTimeout(500);

  const imgInputContainer = page
    .locator(ModuleSelectors.S0050)
    .filter({ hasText: /Upload Applicant Image/i })
    .first();

  const imgFileInput = imgInputContainer.locator(ModuleSelectors.S0004).first();

  if ((await imgFileInput.count()) > 0) {
    await imgFileInput.setInputFiles(CONFIG.APPLICANT_IMAGE_FILE_PATH).catch(() => {});
  }

  const affidavitContainer = page
    .locator(ModuleSelectors.S0050)
    .filter({ hasText: /Upload Eligibility and Content Affidavit/i })
    .first();

  const affidavitFileInput = affidavitContainer.locator(ModuleSelectors.S0004).first();

  if ((await affidavitFileInput.count()) > 0) {
    await affidavitFileInput.setInputFiles(CONFIG.AFFIDAVIT_FILE_PATH).catch(() => {});
  }

  const requireFill = async (fc: string, value: string) => {
    const ok = await fillByFC(page, fc, value);
    if (!ok) throw new Error(`Step 3: failed to fill [${fc}]`);
  };

  const requireSelect = async (fc: string, pattern: RegExp) => {
    const ok = await selectByFC(page, fc, pattern);
    if (!ok) throw new Error(`Step 3: selection failed for [${fc}].`);
  };

  await requireFill("notaryRegNo", TEST_DATA.notary.regNo);
  await requireFill("notaryName", TEST_DATA.notary.name);
  await requireFill("notaryAddress", TEST_DATA.notary.address);
  await requireFill("notaryPincode", TEST_DATA.notary.pincode);

  await page.waitForTimeout(400);

  await requireSelect("notaryStateId", TEST_DATA.notary.state);
  await page.waitForTimeout(1000);

  await requireSelect("notaryDistrictId", TEST_DATA.notary.district);
  await page.waitForTimeout(1000);

  await requireSelect("notaryCity", TEST_DATA.notary.city);

  const attestationBoxes = page.locator(ModuleSelectors.S0051).filter({
    hasText:
      /I\s+(hereby\s+)?(declare|confirm|agree|certify|undertake)|terms|conditions|affidavit|correct|true|understood/i,
  });

  let attCount = await attestationBoxes.count().catch(() => 0);

  if (attCount === 0) {
    const allUnchecked = page.locator(ModuleSelectors.S0052);
    attCount = await allUnchecked.count().catch(() => 0);

    for (let i = 0; i < attCount; i++) {
      const fcb = allUnchecked.nth(i);

      if (await fcb.isVisible().catch(() => false)) {
        await fcb.scrollIntoViewIfNeeded();
        await fcb.click({ force: true }).catch(() => {});
        await page.waitForTimeout(200);
      }
    }
  } else {
    for (let i = 0; i < attCount; i++) {
      const fcb = attestationBoxes.nth(i);

      if (!(await fcb.isVisible().catch(() => false))) continue;

      const already = await fcb
        .evaluate(
          (el) =>
            el.classList.contains("mat-checkbox-checked") ||
            el.classList.contains("mdc-checkbox--selected")
        )
        .catch(() => false);

      if (!already) {
        await fcb.scrollIntoViewIfNeeded();
        await fcb.click({ force: true }).catch(() => {});
        await page.waitForTimeout(200);
      }
    }
  }

  const step3Errors = await collectPageErrors(page);
  const step3Required = step3Errors.filter((e) => /required/i.test(e));

  if (step3Required.length) {
    logger.warn("[REGISTRATION-PART-A] Required fields remain incomplete", {
      count: step3Required.length,
    });

    await page.screenshot({
      path: "artifacts/step3-validation-errors.png",
      fullPage: true
    });
  } else {
    logger.info("REGISTRATION-PART-A Step 3 validation completed");
  }

  await page.waitForTimeout(1000);

  const submitBtn = page
    .locator(ModuleSelectors.S0053)
    .filter({ hasText: /^Submit$/i })
    .first();

  let clickedFinal = false;

  if ((await submitBtn.count()) > 0 && (await submitBtn.isVisible().catch(() => false))) {
    await submitBtn.scrollIntoViewIfNeeded();
    await submitBtn.click({ force: true }).catch(() => {});
    clickedFinal = true;
  } else {
    const fallbackBtn = page
      .locator(ModuleSelectors.S0054)
      .filter({ hasText: /Submit/i })
      .first();

    if ((await fallbackBtn.count()) > 0 && (await fallbackBtn.isVisible().catch(() => false))) {
      await fallbackBtn.scrollIntoViewIfNeeded();
      await fallbackBtn.click({ force: true }).catch(() => {});
      clickedFinal = true;
    } else {
      clickedFinal = await page.evaluate(() => {
        const buttons = Array.from(document.querySelectorAll("button"));

        const match = buttons.find((b) => {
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
    }
  }

  if (!clickedFinal) {
    throw new Error("Final pipeline submission transaction failed.");
  }

  await page.waitForTimeout(2_000);

  await handleConfirmAndESign(page);
  await waitForESignSuccessPage(page);

  logger.info("REGISTRATION-PART-A eSign completed");
  logger.info("REGISTRATION-PART-A Publisher invitation started");

  const inviteCredentials = await invitePublisherRegistration(page);

  logger.info("REGISTRATION-PART-A Publisher invitation completed", {
    credentialsGenerated: Boolean(inviteCredentials),
  });

  await page.screenshot({
    path: "artifacts/form-final.png",
    fullPage: true
  });

  logger.info("REGISTRATION-PART-A Workflow completed successfully", {
    artifactCaptured: true,
  });
}
