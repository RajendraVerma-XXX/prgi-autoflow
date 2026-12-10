
import fs from "node:fs";

import type { Page } from "@playwright/test";
import type { RegistrationPartAModuleModel } from "../models/index";

import { PrgiPage } from "../../../module-base";
import { writePartAHandoff } from "../handoff";

export class RegistrationPartAPage extends PrgiPage<RegistrationPartAModuleModel> {
  private readonly moduleName = "REGISTRATION PART-A";

  constructor(page: Page) {
    super(page, "registration/part-a");
  }

  savePublisherHandoff(email: string, mobile: string): string {
    const normalizedEmail = this.validateEmail(email);
    const normalizedMobile = this.validateMobile(mobile);

    try {
      const filePath = writePartAHandoff(
        normalizedEmail,
        normalizedMobile,
      );

      this.verifyHandoffArtifact(filePath);

      return filePath;
    } catch (error) {
      const reason =
        error instanceof Error ? error.message : String(error);

      throw new Error(
        `[${this.moduleName}] Failed to save publisher handoff. ${reason}`,
        { cause: error },
      );
    }
  }

  private validateEmail(email: string): string {
    const normalized = email?.trim().toLowerCase();

    if (!normalized) {
      throw new Error(
        `[${this.moduleName}] Publisher email is required.`,
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      throw new Error(
        `[${this.moduleName}] Publisher email format is invalid.`,
      );
    }

    return normalized;
  }

  private validateMobile(mobile: string): string {
    const digits = mobile?.replace(/\D/g, "") ?? "";

    const normalized =
      digits.length === 12 && digits.startsWith("91")
        ? digits.slice(2)
        : digits;

    if (!/^[6-9]\d{9}$/.test(normalized)) {
      throw new Error(
        `[${this.moduleName}] Publisher mobile must be a valid 10-digit Indian mobile number.`,
      );
    }

    return normalized;
  }

  private verifyHandoffArtifact(filePath: string): void {
    if (!filePath?.trim()) {
      throw new Error(
        `[${this.moduleName}] Handoff writer returned an empty artifact path.`,
      );
    }

    let stats: fs.Stats;

    try {
      stats = fs.statSync(filePath);
    } catch {
      throw new Error(
        `[${this.moduleName}] Handoff artifact was not created or cannot be accessed: ${filePath}.`,
      );
    }

    if (!stats.isFile() || stats.size === 0) {
      throw new Error(
        `[${this.moduleName}] Handoff artifact is invalid or empty: ${filePath}.`,
      );
    }
  }
}
