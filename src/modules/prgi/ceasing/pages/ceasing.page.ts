import type { CeasingModuleModel } from "../models/index";
import type { Page } from "@playwright/test";
import { PrgiPage } from "../../module-base";

export class CeasingPage extends PrgiPage<CeasingModuleModel> {
  constructor(page: Page) {
    super(page, "ceasing");
  }
}
