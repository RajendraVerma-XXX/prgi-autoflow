import type { HelpDeskModuleModel } from "../models/index";
import type { Page } from "@playwright/test";
import { PrgiPage } from "../../module-base";

export class HelpDeskPage extends PrgiPage<HelpDeskModuleModel> {
  constructor(page: Page) {
    super(page, "help-desk");
  }
}
