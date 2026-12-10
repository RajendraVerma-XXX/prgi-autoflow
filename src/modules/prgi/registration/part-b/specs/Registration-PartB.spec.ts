
import { test } from "../../../../../playwright/fixtures/prgi-test";
import { run_Registration_PartB_1 } from "../workflows/Registration_PartB.workflow";

const MODULE_NAME = "Registration Part-B";
const WORKFLOW_NAME = "Registration Part-B Auto-Fill";
const WORKFLOW_TIMEOUT = 180_000;

test.describe(MODULE_NAME, () => {
  test.describe.configure({
    mode: "serial",
  });

  test(
    WORKFLOW_NAME,
    {
      tag: ["@prgi", "@registration", "@part-b"],
      annotation: [
        {
          type: "module",
          description: MODULE_NAME,
        },
        {
          type: "workflow",
          description: "Registration Part-B form automation",
        },
      ],
    },
    async ({ page, browser }, testInfo) => {
      testInfo.setTimeout(WORKFLOW_TIMEOUT);

      const fixtures = {
        page,
        browser,
      };

      await test.step("Initialize Registration Part-B execution", async () => {
        testInfo.annotations.push({
          type: "execution",
          description: testInfo.testId,
        });
      });

      await test.step("Execute Registration Part-B form automation", async () => {
        await run_Registration_PartB_1(
          fixtures,
          testInfo,
        );
      });

      await test.step("Complete Registration Part-B execution", async () => {
        testInfo.annotations.push({
          type: "result",
          description: "Registration Part-B workflow completed",
        });
      });
    },
  );
});
