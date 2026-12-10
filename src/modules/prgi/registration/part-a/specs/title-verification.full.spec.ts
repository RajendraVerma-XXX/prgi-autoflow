
import { test } from "../../../../../playwright/fixtures/prgi-test";
import { run_title_verification_full_1 } from "../workflows/title_verification_full.workflow";

const MODULE_NAME = "RNI Title Verification";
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
        "@full-workflow",
        "@end-to-end",
      ],
      annotation: [
        {
          type: "module",
          description: MODULE_NAME,
        },
        {
          type: "workflow",
          description: "Full Publication Title Verification",
        },
        {
          type: "execution-mode",
          description: "End-to-End",
        },
        {
          type: "automation-layer",
          description: "Playwright POM",
        },
      ],
    },
    async ({ page, browser }, testInfo) => {
      testInfo.setTimeout(WORKFLOW_TIMEOUT);

      const fixtures = { page, browser };

      testInfo.annotations.push({
        type: "execution-id",
        description: testInfo.testId,
      });

      let traceStarted = false;

      try {
        await test.step("Initialize Title Verification workflow", async () => {
          await page.context().tracing.startChunk({
            title: WORKFLOW_NAME,
          });

          traceStarted = true;
        });

        await test.step("Execute full Publication Title Verification pipeline", async () => {
          await run_title_verification_full_1(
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
          await test.step("Finalize Title Verification diagnostics", async () => {
            await page.context().tracing.stopChunk({
              path: testInfo.outputPath(
                "title-verification-full-trace.zip",
              ),
            });
          });
        }
      }
    },
  );
});
