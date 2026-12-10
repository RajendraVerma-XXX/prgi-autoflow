import { test } from "../../../../../playwright/fixtures/prgi-test";
import { run_pr_verification_flow_1 } from "../workflows/pr_verification_flow.workflow";

test.describe(
    "ASO - PR Verification → Approve → E-Sign / Discard",
    () => {

        test(
            "PR verification complete flow",
            async ({ page, browser }, testInfo) => {
    const fixtures = { page, browser };
    test.setTimeout(
                    300000
                );
    await run_pr_verification_flow_1(fixtures, testInfo);
  }
        );
    }
);
