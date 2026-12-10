import type { RegistrationReviseModuleModel } from "../models/index";
import type { Page } from "@playwright/test";
import { PrgiPage } from "../../../module-base";

export class RegistrationRevisePage extends PrgiPage<RegistrationReviseModuleModel> {
  constructor(page: Page) {
    super(page, "registration/revise");
  }
}
