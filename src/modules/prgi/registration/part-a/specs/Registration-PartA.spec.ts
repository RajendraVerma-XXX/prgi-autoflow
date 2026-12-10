
import { test } from "../../../../../playwright/fixtures/prgi-test";
import { run_Registration_PartA_1 } from "../workflows/Registration_PartA.workflow";

const MODULE_NAME = "RNI Registration Part-A";
const WORKFLOW_NAME = "End-to-End Publication Title Verification Pipeline";
const WORKFLOW_TIMEOUT = 600_000;

test.describe(MODULE_NAME, () => {
  test.describe.configure({
    mode: "serial",
    timeout: WORKFLOW_TIMEOUT,
  });

  test(
    WORKFLOW_NAME,
    {
      tag: [
        "@prgi",
        "@rni",
        "@registration",
        "@part-a",
        "@title-verification",
        "@end-to-end",
      ],
      annotation: [
        {
          type: "module",
          description: MODULE_NAME,
        },
        {
          type: "workflow",
          description: "Publication Title Verification Pipeline",
        },
        {
          type: "execution-mode",
          description: "End-to-End",
        },
      ],
    },
    async ({ page, browser }, testInfo) => {
      testInfo.setTimeout(WORKFLOW_TIMEOUT);

      const fixtures = {
        page,
        browser,
      };

      testInfo.annotations.push({
        type: "execution-id",
        description: testInfo.testId,
      });

      try {
        await test.step("Execute Publication Title Verification Pipeline", async () => {
          await run_Registration_PartA_1(fixtures, testInfo);
        });

        testInfo.annotations.push({
          type: "workflow-status",
          description: "Completed",
        });
      } catch (error) {
        const failure =
          error instanceof Error
            ? {
                name: error.name,
                message: error.message,
                stack: error.stack ?? "Stack trace unavailable",
              }
            : {
                name: "UnknownError",
                message: String(error),
                stack: "Stack trace unavailable",
              };

        testInfo.annotations.push({
          type: "workflow-status",
          description: "Failed",
        });

        testInfo.annotations.push({
          type: "workflow-error",
          description: `${failure.name}: ${failure.message}`,
        });

        await testInfo.attach("registration-part-a-error.txt", {
          body: [
            `Error: ${failure.name}`,
            `Message: ${failure.message}`,
            "",
            failure.stack,
          ].join("\n"),
          contentType: "text/plain",
        });

        const screenshot = await page
          .screenshot({
            fullPage: true,
            timeout: 15_000,
          })
          .catch(() => null);

        if (screenshot) {
          await testInfo.attach("registration-part-a-failure.png", {
            body: screenshot,
            contentType: "image/png",
          });
        }

        throw error;
      }
    },
  );
});
