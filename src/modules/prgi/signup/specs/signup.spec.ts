
import { test } from "../../../../playwright/fixtures/prgi-test";
import { executeSignupWorkflow } from "../workflows/signup.workflow";

const MODULE_NAME = "PRGI Signup";
const WORKFLOW_NAME = "Account Creation and Login Verification";
const WORKFLOW_TIMEOUT = 40 * 60 * 1000;

type WorkflowNode = {
  id: string;
};

type WorkflowEvent = {
  executionId: string;
  sequence: number;
  node: string;
  depth: number;
  event: "STARTED" | "COMPLETED" | "FAILED";
  timestamp: string;
  durationMs?: number;
  error?: {
    name: string;
    message: string;
    stack?: string;
  };
};

function normalizeError(error: unknown): WorkflowEvent["error"] {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      stack: error.stack,
    };
  }

  return {
    name: "WorkflowError",
    message: String(error),
  };
}

function safeAttachmentName(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 100);
}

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
        "@signup",
        "@account-creation",
        "@login-verification",
        "@recursive-workflow",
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
          type: "execution-engine",
          description: "Recursive Workflow Engine",
        },
        {
          type: "automation-architecture",
          description: "Playwright POM",
        },
      ],
    },
    async ({ page }, testInfo) => {
      testInfo.setTimeout(WORKFLOW_TIMEOUT);

      const executionId = testInfo.testId;
      const startedAt = Date.now();
      const nodeStartTimes = new Map<string, number>();

      let sequence = 0;
      let completedNodes = 0;
      let failedNodes = 0;

      const attachEvent = async (
        event: WorkflowEvent,
      ): Promise<void> => {
        const attachmentName = [
          "workflow",
          String(event.sequence).padStart(4, "0"),
          safeAttachmentName(event.node),
          event.event.toLowerCase(),
        ].join("-");

        await testInfo.attach(attachmentName, {
          body: JSON.stringify(event, null, 2),
          contentType: "application/json",
        });
      };

      const recordEvent = async (
        node: WorkflowNode,
        depth: number,
        event: WorkflowEvent["event"],
        error?: unknown,
      ): Promise<void> => {
        sequence += 1;

        const timestamp = Date.now();
        const nodeKey = `${depth}:${node.id}`;

        let durationMs: number | undefined;

        if (event === "STARTED") {
          nodeStartTimes.set(nodeKey, timestamp);
        } else {
          const nodeStartedAt = nodeStartTimes.get(nodeKey);

          if (nodeStartedAt !== undefined) {
            durationMs = timestamp - nodeStartedAt;
            nodeStartTimes.delete(nodeKey);
          }
        }

        if (event === "COMPLETED") {
          completedNodes += 1;
        }

        if (event === "FAILED") {
          failedNodes += 1;
        }

        await attachEvent({
          executionId,
          sequence,
          node: node.id,
          depth,
          event,
          timestamp: new Date(timestamp).toISOString(),
          durationMs,
          error:
            error !== undefined
              ? normalizeError(error)
              : undefined,
        });
      };

      testInfo.annotations.push({
        type: "execution-id",
        description: executionId,
      });

      testInfo.annotations.push({
        type: "workflow-timeout",
        description: `${WORKFLOW_TIMEOUT / 60_000} minutes`,
      });

      try {
        await test.step("Initialize PRGI Signup execution", async () => {
          await page.context().setDefaultTimeout(30_000);
          await page.context().setDefaultNavigationTimeout(60_000);

          await testInfo.attach("signup-execution-context", {
            body: JSON.stringify(
              {
                executionId,
                module: MODULE_NAME,
                workflow: WORKFLOW_NAME,
                startedAt: new Date(startedAt).toISOString(),
                timeoutMs: WORKFLOW_TIMEOUT,
                project: testInfo.project.name,
                retry: testInfo.retry,
                workerIndex: testInfo.workerIndex,
              },
              null,
              2,
            ),
            contentType: "application/json",
          });
        });

        await test.step("Execute recursive Signup workflow", async () => {
          await executeSignupWorkflow({
            page,
            testInfo,
            callbacks: {
              onStart: async (node, depth) => {
                await recordEvent(
                  node,
                  depth,
                  "STARTED",
                );
              },

              onComplete: async (node, depth) => {
                await recordEvent(
                  node,
                  depth,
                  "COMPLETED",
                );
              },

              onError: async (node, depth, error) => {
                await recordEvent(
                  node,
                  depth,
                  "FAILED",
                  error,
                );
              },
            },
          });
        });

        testInfo.annotations.push({
          type: "workflow-status",
          description: "COMPLETED",
        });
      } catch (error) {
        testInfo.annotations.push({
          type: "workflow-status",
          description: "FAILED",
        });

        testInfo.annotations.push({
          type: "workflow-error",
          description: normalizeError(error)?.message ?? "Unknown error",
        });

        throw error;
      } finally {
        await testInfo.attach("signup-execution-summary", {
          body: JSON.stringify(
            {
              executionId,
              module: MODULE_NAME,
              workflow: WORKFLOW_NAME,
              startedAt: new Date(startedAt).toISOString(),
              completedAt: new Date().toISOString(),
              totalDurationMs: Date.now() - startedAt,
              totalEvents: sequence,
              completedNodes,
              failedNodes,
              unfinishedNodes: nodeStartTimes.size,
              retry: testInfo.retry,
              status:
                failedNodes > 0
                  ? "FAILED"
                  : "EXECUTION_FINISHED",
            },
            null,
            2,
          ),
          contentType: "application/json",
        });
      }
    },
  );
});
