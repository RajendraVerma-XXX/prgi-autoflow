import { test } from "../../../../playwright/fixtures/prgi-test";
import { run_Prgi_webapplication_Help_Desk_1 } from "../workflows/Prgi_webapplication_Help_Desk.workflow";

test.describe("PRGI Helpdesk Appointment workflow", () => {
    test("Owner/Publisher books an online Helpdesk Appointment", async ({ page, browser }, testInfo) => {
    const fixtures = { page, browser };
    test.setTimeout(300000);
    await run_Prgi_webapplication_Help_Desk_1(fixtures, testInfo);
  });
});
