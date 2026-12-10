import { test } from "../../../../playwright/fixtures/prgi-test";
import { run_Prgi_webapplication_Ownertransfer_request_1, run_Prgi_webapplication_Ownertransfer_request_2 } from "../workflows/Prgi_webapplication_Ownertransfer_request.workflow";

test.describe("PRGI Ownership Transfer workflows", () => {
  test("Ownership Transfer Request - Existing workflow", async ({ page, browser }, testInfo) => {
    const fixtures = { page, browser };
    await run_Prgi_webapplication_Ownertransfer_request_1(fixtures, testInfo);
  });

  test("Ownership Transfer Legal Heir - Reach Payment Stage", async ({ page, browser }, testInfo) => {
    const fixtures = { page, browser };
    await run_Prgi_webapplication_Ownertransfer_request_2(fixtures, testInfo);
  });
});
