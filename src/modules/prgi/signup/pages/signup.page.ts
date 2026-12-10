import { SELECTORS as ModuleSelectors } from "../selectors/index";
import type { SignupModuleModel } from "../models/index";
import type { Page } from "@playwright/test";
import { PrgiPage } from "../../module-base";

export type SignupOtpType = "email" | "mobile";

export class SignupPage extends PrgiPage<SignupModuleModel> {
  constructor(page: Page) {
    super(page, "signup");
  }

  async requestOtp(type: SignupOtpType, timeout = 25_000): Promise<void> {
    const sourceControl = type === "email" ? "email" : "mobileno";
    const otpControl = type === "email" ? "otpEmail" : "otpMob";
    const sourceInput = this.page
      .locator(`[formcontrolname="${sourceControl}"]`)
      .first();
    const otpInput = this.page
      .locator(`[formcontrolname="${otpControl}"]`)
      .first();

    await sourceInput.waitFor({ state: "visible", timeout: 15_000 });
    const sourceValue = (await sourceInput.inputValue().catch(() => "")).trim();
    if (!sourceValue) {
      throw new Error(
        `[OTP-${type.toUpperCase()}] ${sourceControl} must be filled before requesting an OTP.`,
      );
    }
    if (type === "email" && !/^\S+@\S+\.\S+$/.test(sourceValue)) {
      throw new Error(
        "[OTP-EMAIL] Email address is not valid; OTP request was not sent.",
      );
    }
    if (type === "mobile") {
      const digits = sourceValue.replace(/\D/g, "").slice(-10);
      if (!/^[6-9]\d{9}$/.test(digits)) {
        throw new Error(
          "[OTP-MOBILE] Mobile number must resolve to a valid 10-digit Indian number; OTP request was not sent.",
        );
      }
    }
    await sourceInput.focus();
    await sourceInput.blur();
    await otpInput.waitFor({ state: "visible", timeout: 15_000 });

    const buttonIndex = await this.page
      .locator(ModuleSelectors.S0001)
      .evaluateAll(
        (buttons, { otpControlName, sourceControlName }) => {
          const isVisible = (el: Element): boolean => {
            const rect = el.getBoundingClientRect();
            const style = window.getComputedStyle(el);
            return (
              rect.width > 0 &&
              rect.height > 0 &&
              style.display !== "none" &&
              style.visibility !== "hidden"
            );
          };

          const visibleGenerateButtons = buttons.filter((button) => {
            const text = (
              (button as HTMLElement).innerText ||
              button.textContent ||
              ""
            )
              .replace(/\s+/g, " ")
              .trim();
            return isVisible(button) && /generate\s+otp/i.test(text);
          });

          if (visibleGenerateButtons.length === 0) return -1;

          // 1. Direct shared-ancestor match
          const otpEl = document.querySelector(
            `[formcontrolname="${otpControlName}"]`,
          );
          if (otpEl) {
            let ancestor = otpEl.parentElement;
            while (ancestor && ancestor !== document.body) {
              const local = visibleGenerateButtons.filter((button) =>
                ancestor!.contains(button),
              );
              if (local.length === 1) {
                return buttons.indexOf(local[0]);
              }
              ancestor = ancestor.parentElement;
            }
          }

          // 2. Fallback: nearest visible "Generate OTP" button to the source/OTP field vertically
          const anchorEl =
            (document.querySelector(
              `[formcontrolname="${sourceControlName}"]`,
            ) as HTMLElement | null) || (otpEl as HTMLElement | null);

          if (anchorEl) {
            const anchorRect = anchorEl.getBoundingClientRect();
            const anchorCenterY = anchorRect.top + anchorRect.height / 2;

            let bestButtonIndex = -1;
            let bestScore = Number.POSITIVE_INFINITY;

            for (const btn of visibleGenerateButtons) {
              const btnRect = btn.getBoundingClientRect();
              const btnCenterY = btnRect.top + btnRect.height / 2;
              const dy = Math.abs(btnCenterY - anchorCenterY);
              const dx = Math.abs(btnRect.left - anchorRect.right) * 0.1;
              const belowPenalty =
                btnCenterY > anchorRect.bottom + 80 ? 250 : 0;
              const score = dy + dx + belowPenalty;

              if (score < bestScore) {
                bestScore = score;
                bestButtonIndex = buttons.indexOf(btn);
              }
            }

            if (bestButtonIndex !== -1) {
              return bestButtonIndex;
            }
          }

          return -1;
        },
        { otpControlName: otpControl, sourceControlName: sourceControl },
      );

    if (buttonIndex < 0) {
      const diagnostics = await this.page
        .locator(ModuleSelectors.S0001)
        .evaluateAll((buttons) =>
          buttons
            .map((button, index) => {
              const element = button as HTMLButtonElement;
              const rect = element.getBoundingClientRect();
              const style = window.getComputedStyle(element);
              return {
                index,
                text: (element.innerText || element.textContent || "")
                  .replace(/\s+/g, " ")
                  .trim(),
                visible:
                  rect.width > 0 &&
                  rect.height > 0 &&
                  style.display !== "none" &&
                  style.visibility !== "hidden",
                enabled: !element.disabled,
              };
            })
            .filter((item) => /generate\s+otp/i.test(item.text)),
        );
      throw new Error(
        `[OTP-${type.toUpperCase()}] Could not associate a unique Generate OTP button with formcontrolname="${otpControl}". Candidates=${JSON.stringify(diagnostics)}`,
      );
    }

    const generateButton = this.page
      .locator(ModuleSelectors.S0001)
      .nth(buttonIndex);
    await generateButton.waitFor({ state: "visible", timeout: 10_000 });
    if (!(await generateButton.isEnabled())) {
      throw new Error(
        `[OTP-${type.toUpperCase()}] Generate OTP button is disabled for ${sourceControl}.`,
      );
    }

    const initiallyEnabled = await otpInput.isEnabled().catch(() => false);
    const responses: Array<{ path: string; status: number }> = [];
    const responseListener = (
      response: import("@playwright/test").Response,
    ) => {
      const url = new URL(response.url());
      const request = response.request();
      const apiPost =
        request.method().toUpperCase() === "POST" &&
        ["xhr", "fetch"].includes(request.resourceType());
      if (
        /otp|email|sms|mobile|verification/i.test(
          `${url.pathname} ${url.search}`,
        ) ||
        apiPost
      ) {
        responses.push({ path: url.pathname, status: response.status() });
      }
    };

    this.page.on("response", responseListener);
    try {
      await generateButton.click();
      const startedAt = Date.now();
      let rejection = "";
      let confirmed = false;
      while (Date.now() - startedAt < timeout) {
        const enabled = await otpInput.isEnabled().catch(() => false);
        const bodyText = (
          await this.page
            .locator(ModuleSelectors.S0002)
            .innerText()
            .catch(() => "")
        )
          .replace(/\s+/g, " ")
          .trim();
        const match = bodyText.match(
          /(?:already registered|already exists|invalid email|email is invalid|invalid mobile|mobile number is invalid|failed to send|otp could not be sent|try after|rate limit|unable to send|something went wrong|maximum attempts)[^.！!\n]*/i,
        );
        if (match) {
          rejection = match[0];
          break;
        }
        const failedResponse = responses.find((item) => item.status >= 400);
        if (failedResponse) {
          rejection = `OTP request returned HTTP ${failedResponse.status} at ${failedResponse.path}`;
          break;
        }
        const successfulResponse = responses.some(
          (item) => item.status >= 200 && item.status < 300,
        );
        const successMessage =
          /(?:otp|verification code).{0,50}(?:sent|generated|success)|(?:sent|generated).{0,50}(?:otp|verification code)/i.test(
            bodyText,
          );
        const enabledTransition = !initiallyEnabled && enabled;
        if (
          (enabledTransition && (successfulResponse || successMessage)) ||
          (initiallyEnabled && (successfulResponse || successMessage))
        ) {
          confirmed = true;
          break;
        }
        await this.page.waitForTimeout(300);
      }
      if (confirmed) return;

      const screenshotPath = `artifacts/test-results/${type}-otp-request-failed.png`;
      await this.page
        .screenshot({ path: screenshotPath, fullPage: true })
        .catch(() => undefined);
      const bodyText = (
        await this.page
          .locator(ModuleSelectors.S0002)
          .innerText()
          .catch(() => "")
      ).slice(0, 1800);
      throw new Error(
        `[OTP-${type.toUpperCase()}] OTP request was not confirmed within ${timeout}ms. ` +
          `${rejection ? `Application response: ${rejection}. ` : "No matching rejection message or failed OTP response was detected. "}` +
          `Observed requests=${JSON.stringify(responses)}. Screenshot=${screenshotPath}. Page=${bodyText}`,
      );
    } finally {
      this.page.off("response", responseListener);
    }
  }
}
