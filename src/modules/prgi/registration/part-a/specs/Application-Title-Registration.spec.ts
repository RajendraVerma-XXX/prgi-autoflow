
import { test } from "../../../../../playwright/fixtures/prgi-test";
import { run_Application_Title_Registration_1 } from "../workflows/Application_Title_Registration.workflow";

const MODULE_NAME = "Application Title Registration";
const WORKFLOW_NAME = "Application Title Registration Automation";
const WORKFLOW_TIMEOUT = 180_000;

test.describe(MODULE_NAME, () => {
  test.describe.configure({
    mode: "serial",
  });

  test(
    WORKFLOW_NAME,
    {
      tag: [
        "@prgi",
        "@registration",
        "@part-a",
        "@application-title-registration",
      ],
      annotation: [
        {
          type: "module",
          description: MODULE_NAME,
        },
        {
          type: "workflow",
          description: "Application Title Registration form automation",
        },
        {
          type: "execution-mode",
          description: "Standalone workflow execution",
        },
      ],
    },
    async ({ page, browser }, testInfo) => {
      testInfo.setTimeout(WORKFLOW_TIMEOUT);

      const fixtures = {
        page,
        browser,
      };

      await test.step("Initialize Application Title Registration", async () => {
        testInfo.annotations.push({
          type: "execution-id",
          description: testInfo.testId,
        });
      });

      await test.step("Execute Application Title Registration workflow", async () => {
        await run_Application_Title_Registration_1(
          fixtures,
          testInfo,
        );
      });

      await test.step("Complete Application Title Registration", async () => {
        testInfo.annotations.push({
          type: "workflow-status",
          description: "Completed",
        });
      });
    },
  );
});
