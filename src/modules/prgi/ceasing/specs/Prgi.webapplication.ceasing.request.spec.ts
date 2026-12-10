import { test } from "../../../../playwright/fixtures/prgi-test";
import { run_Prgi_webapplication_ceasing_request_afterEach_1 } from "../workflows/Prgi_webapplication_ceasing_request.workflow";
import { run_Prgi_webapplication_ceasing_request_1 } from "../workflows/Prgi_webapplication_ceasing_request.workflow";

test.describe("PRGI Periodical Ceasing workflow", () => {
  test("Periodical Ceasing - Submit Request", async ({ page, browser }, testInfo) => {
    const fixtures = { page, browser };
    await run_Prgi_webapplication_ceasing_request_1(fixtures, testInfo);
  });

  test.afterEach(async ({ page, browser }, testInfo) => {
    const fixtures = { page, browser }; await run_Prgi_webapplication_ceasing_request_afterEach_1(fixtures, testInfo); });
});
