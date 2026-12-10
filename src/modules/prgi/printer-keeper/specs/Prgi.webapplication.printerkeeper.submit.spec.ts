import { test } from "../../../../playwright/fixtures/prgi-test";
import { run_Prgi_webapplication_printerkeeper_submit_1 } from "../workflows/Prgi_webapplication_printerkeeper_submit.workflow";

test.describe(
    "Printer Keeper - Direct Keeper Approval",
    () => {

        test(
            "Login → Keeper List → First View → Accepted → Comment → E-Sign → Submit",
            async ({ page, browser }, testInfo) => {
    const fixtures = { page, browser };
    test.setTimeout(
                    180000
                );
    await run_Prgi_webapplication_printerkeeper_submit_1(fixtures, testInfo);
  }
        );
    }
);
