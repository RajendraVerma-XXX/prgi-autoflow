
import { test } from "../../../../playwright/fixtures/prgi-test";
import { run_Application_singup_1 } from "../workflows/Application_singup.workflow";

const MODULE_NAME = "RNI Signup Registration";
const WORKFLOW_NAME = "Complete Signup Registration Using External Test Data";
const WORKFLOW_TIMEOUT = 900_000;

test.describe(MODULE_NAME, () => {
  test.describe.configure({
    mode: "serial",
    timeout: WORKFLOW_TIMEOUT,
  });

  test(
    "SIGNUP - Complete registration from external test data",
    {
      tag: [
        "@prgi",
        "@rni",
        "@signup",
        "@registration",
        "@external-test-data",
        "@end-to-end",
      ],
      annotation: [
        {
          type: "module",
          description: MODULE_NAME,
        },
        {
          type: "workflow",
          description: WORKFLOW_NAME,
        },
        {
          type: "execution-mode",
          description: "End-to-End",
        },
        {
          type: "automation-architecture",
          description: "Playwright POM",
        },
      ],
    },
    async ({ page, browser }, testInfo) => {
      testInfo.setTimeout(WORKFLOW_TIMEOUT);

      const fixtures = { page, browser };
      let traceStarted = false;

      testInfo.annotations.push({
        type: "execution-id",
        description: testInfo.testId,
      });

      try {
        await test.step("Initialize Signup registration workflow", async () => {
          await page.context().tracing.startChunk({
            title: WORKFLOW_NAME,
          });

          traceStarted = true;
        });

        await test.step("Execute Signup registration using external test data", async () => {
          await run_Application_singup_1(
            fixtures,
            testInfo,
          );
        });

        testInfo.annotations.push({
          type: "workflow-status",
          description: "Completed",
        });
      } catch (error) {
        testInfo.annotations.push({
          type: "workflow-status",
          description: "Failed",
        });

        testInfo.annotations.push({
          type: "workflow-error",
          description:
            error instanceof Error
              ? error.message
              : String(error),
        });

        throw error;
      } finally {
        if (traceStarted) {
          await test.step("Finalize Signup execution diagnostics", async () => {
            await page.context().tracing.stopChunk({
              path: testInfo.outputPath(
                "application-signup-trace.zip",
              ),
            });
          });
        }
      }
    },
  );
});
