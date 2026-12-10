
import { test } from "../../../../../playwright/fixtures/prgi-test";
import { run_Title_verification_invitePublisher_full_1 } from "../workflows/Title_verification_invitePublisher_full.workflow";

const MODULE_NAME = "RNI Invite Publisher Title Verification";
const WORKFLOW_NAME = "End-to-End Invite Publisher Pipeline";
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
        "@invite-publisher",
        "@end-to-end",
      ],
      annotation: [
        {
          type: "module",
          description: MODULE_NAME,
        },
        {
          type: "workflow",
          description: "Invite Publisher Title Verification",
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
        await test.step("Initialize Invite Publisher workflow", async () => {
          await page.context().tracing.startChunk({
            title: WORKFLOW_NAME,
          });

          traceStarted = true;
        });

        await test.step("Execute Invite Publisher title verification pipeline", async () => {
          await run_Title_verification_invitePublisher_full_1(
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
          await test.step("Finalize Invite Publisher diagnostics", async () => {
            await page.context().tracing.stopChunk({
              path: testInfo.outputPath(
                "invite-publisher-title-verification-trace.zip",
              ),
            });
          });
        }
      }
    },
  );
});
