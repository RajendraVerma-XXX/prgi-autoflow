import { test } from "../../../../playwright/fixtures/prgi-test";
import { run_publisher_profile_1 } from "../workflows/publisher_profile.workflow";

test.describe(
    "Publisher Profile Automation",
    () => {
        test(
            "Complete Publisher Profile",
            async ({ page, browser }, testInfo) => {
    const fixtures = { page, browser };
    test.setTimeout(240000);
    await run_publisher_profile_1(fixtures, testInfo);
  }
        );
    }
);
