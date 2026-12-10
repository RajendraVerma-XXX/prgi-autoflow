import { test } from "../../../../playwright/fixtures/prgi-test";
import { run_Prgi_webapplication_printerkeeperpublisher_submit_1 } from "../workflows/Prgi_webapplication_printerkeeperpublisher_submit.workflow";

test.describe(
    "Publisher - Complete E-Sign / Payment / Submit",
    () => {

        test(
            "Publisher complete flow",
            async ({ page, browser }, testInfo) => {
    const fixtures = { page, browser };
    test.setTimeout(
                    300000
                );
    await run_Prgi_webapplication_printerkeeperpublisher_submit_1(fixtures, testInfo);
  }
        );
    }
);
