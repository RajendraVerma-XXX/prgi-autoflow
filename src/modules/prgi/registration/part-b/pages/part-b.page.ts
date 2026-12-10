
import fs from "node:fs";

import type { Page } from "@playwright/test";
import type { RegistrationPartBModuleModel } from "../models/index";

import { PrgiPage } from "../../../module-base";
import {
  validatePartAHandoff,
  type RegistrationHandoff,
} from "../../part-a/handoff";

export class RegistrationPartBPage extends PrgiPage<RegistrationPartBModuleModel> {
  private readonly moduleName = "REGISTRATION PART-B";

  constructor(page: Page) {
    super(page, "registration/part-b");
  }

  requirePublisherHandoff(): RegistrationHandoff {
    const result = validatePartAHandoff();

    if (!result.present) {
      throw new Error(
        `[${this.moduleName}] Required Part-A handoff artifact is missing. ` +
          `Expected artifact: ${result.filePath}. ` +
          `Complete Registration Part-A before starting Part-B.`,
      );
    }

    if (!result.valid || !result.handoff) {
      throw new Error(
        `[${this.moduleName}] Part-A handoff validation failed. ` +
          `Reason: ${result.message}. ` +
          `Artifact: ${result.filePath}.`,
      );
    }

    this.validateHandoffArtifact(result.filePath);

    return result.handoff;
  }

  private validateHandoffArtifact(filePath: string): void {
    let stats: fs.Stats;

    try {
      stats = fs.statSync(filePath);
    } catch {
      throw new Error(
        `[${this.moduleName}] Unable to access the Part-A handoff artifact: ${filePath}.`,
      );
    }

    if (!stats.isFile()) {
      throw new Error(
        `[${this.moduleName}] Part-A handoff path is not a file: ${filePath}.`,
      );
    }

    if (stats.size === 0) {
      throw new Error(
        `[${this.moduleName}] Part-A handoff artifact is empty: ${filePath}.`,
      );
    }
  }

  async verifyPublisherHandoff(): Promise<RegistrationHandoff> {
    const handoff = this.requirePublisherHandoff();

    await this.page.waitForLoadState("domcontentloaded");

    return handoff;
  }
}
