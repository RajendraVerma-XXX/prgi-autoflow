import type { RegularityModuleModel } from "../models/index";
import type { Page } from "@playwright/test";
import { PrgiPage } from "../../module-base";

export class RegularityPage extends PrgiPage<RegularityModuleModel> {
  constructor(page: Page) {
    super(page, "regularity");
  }
}
