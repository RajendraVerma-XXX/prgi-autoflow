import type { PrinterKeeperModuleModel } from "../models/index";
import type { Page } from "@playwright/test";
import { PrgiPage } from "../../module-base";

export class PrinterKeeperPage extends PrgiPage<PrinterKeeperModuleModel> {
  constructor(page: Page) {
    super(page, "printer-keeper");
  }
}
