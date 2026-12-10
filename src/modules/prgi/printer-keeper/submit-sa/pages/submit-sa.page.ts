import type { PrinterKeeperSubmitSaModuleModel } from "../models/index";
import type { Page } from "@playwright/test";
import { PrgiPage } from "../../../module-base";

export class PrinterKeeperSubmitSaPage extends PrgiPage<PrinterKeeperSubmitSaModuleModel> {
  constructor(page: Page) {
    super(page, "printer-keeper/submit-sa");
  }
}
