import { test } from "../../../../../playwright/fixtures/prgi-test";
import { run_Prgi_webapplication_new_edition_printer_approval_owner_esign_1 } from "../workflows/Prgi_webapplication_new_edition_printer_approval_owner_esign.workflow";

test.describe("PRGI Owner Part-B Approval E-Sign", () => {
  test(
    "Owner login → Part-B → registration → Aadhaar → OTP → Send anyway → callback",
    async ({ page, browser }, testInfo) => {
    const fixtures = { page, browser };
    test.setTimeout(480000);
    await run_Prgi_webapplication_new_edition_printer_approval_owner_esign_1(fixtures, testInfo);
  }
  );
});
