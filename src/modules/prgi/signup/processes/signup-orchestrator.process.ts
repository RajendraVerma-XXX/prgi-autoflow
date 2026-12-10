import type { Page, TestInfo } from "@playwright/test";
import { run_Prgi_webapplication_signup_1 } from "../workflows/Prgi_webapplication_signup.workflow";
import { runRecursiveWorkflow, type RecursiveWorkflowCallbacks } from "../../../../workflows/callback-runner";

export interface SignupExecutionOptions {
  page: Page;
  testInfo?: TestInfo;
  callbacks?: RecursiveWorkflowCallbacks;
}

export async function executeSignupWorkflow(options: SignupExecutionOptions): Promise<void> {
  const { page, testInfo, callbacks = {} } = options;
  const result = await runRecursiveWorkflow(
    [
      {
        id: "signup",
        children: [
          {
            id: "signup-and-login",
            run: async () => {
              await run_Prgi_webapplication_signup_1({ page }, testInfo);
              return { completedAt: new Date().toISOString() };
            },
          },
        ],
      },
    ],
    { page, testInfo, values: new Map<string, unknown>() },
    callbacks,
  );

  if (result.failed) {
    throw new Error(`[SIGNUP] Recursive workflow failed at '${result.failed.id}': ${result.failed.message}`);
  }
}
