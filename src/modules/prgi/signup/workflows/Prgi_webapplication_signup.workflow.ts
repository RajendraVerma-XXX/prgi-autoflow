
import type {
  Page as PlaywrightPage,
  TestInfo as PlaywrightTestInfo,
  Request as PlaywrightRequest,
} from "@playwright/test";
import {
  ensureAutomationStorage,
  loadSignupData,
  readCredentials,
  writeCredentialsExcel,
  saveFailureArtifact,
  registerUser,
} from "../processes/Prgi.webapplication.signup.process";
import { logger } from "../../../../infrastructure/logging/logger";

function attachPageGuards(
  targetPage: PlaywrightPage,
  testId: string
): () => Promise<void> {
  const onRequestFailed = (request: PlaywrightRequest) => {
    const failureText = request.failure()?.errorText ?? "";

    if (/ERR_BLOCKED_BY_CLIENT/i.test(failureText)) {
      logger.warn("[SIGNUP] Browser blocked a request", {
        testId,
        method: request.method(),
        resourceType: request.resourceType(),
      });
    }
  };

  targetPage.on("requestfailed", onRequestFailed);

  return async () => {
    targetPage.off("requestfailed", onRequestFailed);
  };
}

export async function run_Prgi_webapplication_signup_1(
  fixtures: { page: PlaywrightPage; [key: string]: any },
  _testInfo?: PlaywrightTestInfo
): Promise<void> {
  const { page } = fixtures;
  const testData = loadSignupData();

  const registrations = testData.registrations.filter(
    (item) => item.enabled !== false
  );

  if (registrations.length === 0) {
    throw new Error("[DATA] No enabled registration records found.");
  }

  logger.info("[SIGNUP] Registration batch started", {
    total: registrations.length,
  });

  for (const registrationData of registrations) {
    const registrationPage = await page.context().newPage();
    const detachGuards = attachPageGuards(
      registrationPage,
      registrationData.testId
    );

    try {
      await registerUser(registrationPage, registrationData);

      logger.info("[SIGNUP] Registration and login verified", {
        testId: registrationData.testId,
      });
    } catch (error) {
      if (!registrationPage.isClosed()) {
        await saveFailureArtifact(
          registrationPage,
          registrationData,
          error
        );
      }

      logger.error("[SIGNUP] Registration workflow failed", {
        testId: registrationData.testId,
        errorName:
          error instanceof Error ? error.name : "UnknownError",
      });

      throw error;
    } finally {
      await detachGuards();

      if (!registrationPage.isClosed()) {
        await registrationPage.close().catch(() => {});
      }
    }
  }

  ensureAutomationStorage();

  const finalCredentials = readCredentials();

  writeCredentialsExcel(finalCredentials);

  if (finalCredentials.length === 0) {
    throw new Error(
      "[FINAL] Signup automation completed but no credentials were saved."
    );
  }

  logger.info("[SIGNUP] Automation batch completed", {
    registrationsProcessed: registrations.length,
    credentialsSaved: finalCredentials.length,
  });
}
