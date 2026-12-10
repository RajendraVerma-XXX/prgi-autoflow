import { test } from "../../../../../playwright/fixtures/prgi-test";
import { run_Prgi_webapplication_revise_registration_1, run_Prgi_webapplication_revise_registration_2 } from "../workflows/Prgi_webapplication_revise_registration.workflow";

test.describe("PRGI Revised Registration - Price Details and eSign", () => {
    test("Login once -> Price Details submission -> Esign Pending eSign", async ({ page, browser }, testInfo) => {
    const fixtures = { page, browser };
    test.setTimeout(900000);
    await run_Prgi_webapplication_revise_registration_1(fixtures, testInfo);
  });
});

test.describe("Pagination scanner fixture", () => {
test.skip(process.env.RUN_PAGINATION_FIXTURE !== "true", "Set RUN_PAGINATION_FIXTURE=true to run the isolated pagination fixture.");

test("@pagination crawls scroll-rendered rows and paginates both target statuses", async ({ page, browser }, testInfo) => {
    const fixtures = { page, browser };
    test.setTimeout(90_000);
    await run_Prgi_webapplication_revise_registration_2(fixtures, testInfo);
  });
});
