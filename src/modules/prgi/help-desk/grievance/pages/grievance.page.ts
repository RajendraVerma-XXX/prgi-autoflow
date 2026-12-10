import type { HelpDeskGrievanceModel } from "../models";
import type { Page } from "@playwright/test";
import { PrgiPage } from "../../../module-base";

export class HelpDeskGrievancePage extends PrgiPage<HelpDeskGrievanceModel> {
  constructor(page: Page) {
    super(page, "help-desk");
  }
}
