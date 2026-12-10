import { test } from "../../../../playwright/fixtures/prgi-test";
import { run_Prgi_webapplication_new_edition_1 } from "../workflows/Prgi_webapplication_new_edition.workflow";

test.describe(
    "Owner - New Edition → Registration Part-A → Part-B",
    () => {
        test(
            "Login → New Edition → Part-A → verified completion → Part-B",
            async ({ page, browser }, testInfo) => {
    const fixtures = { page, browser };
    test.setTimeout(360000);
    await run_Prgi_webapplication_new_edition_1(fixtures, testInfo);
  }
        );
    }
);
