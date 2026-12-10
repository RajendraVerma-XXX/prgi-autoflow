import { test } from "../../../../../playwright/fixtures/prgi-test";
import { run_Prgi_webapplication_Help_Desk_grievance_1 } from "../workflows/Prgi_webapplication_Help_Desk_grievance.workflow";

test.describe("PRGI Helpdesk Grievance workflow", () => {
    test("Owner/Publisher submits a Helpdesk Grievance", async ({ page, browser }, testInfo) => {
    const fixtures = { page, browser };
    test.setTimeout(300000);
    await run_Prgi_webapplication_Help_Desk_grievance_1(fixtures, testInfo);
  });
});
