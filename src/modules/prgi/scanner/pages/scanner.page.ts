import type { ScannerModuleModel } from "../models/index";
import type { Page } from "@playwright/test";
import { PrgiPage } from "../../module-base";

export class ScannerPage extends PrgiPage<ScannerModuleModel> {
  constructor(page: Page) {
    super(page, "scanner");
  }
}
