import { test } from "../../../../playwright/fixtures/prgi-test";
import { run_Prgi_webapplication_regularity_1, run_Prgi_webapplication_regularity_2 } from "../workflows/Prgi_webapplication_regularity.workflow";

test.describe("PRGI Regularity workflow", () => {
    test("Owner/Publisher completes configured Regularity flow", async ({ page, browser }, testInfo) => {
    const fixtures = { page, browser };
    test.setTimeout(300000);
    await run_Prgi_webapplication_regularity_1(fixtures, testInfo);
  });
});

test.describe("PRGI First Published Copy workflow", () => {
    test("Owner/Publisher uploads First Published Copy", async ({ page, browser }, testInfo) => {
    const fixtures = { page, browser };
    test.setTimeout(300000);
    await run_Prgi_webapplication_regularity_2(fixtures, testInfo);
  });
});
