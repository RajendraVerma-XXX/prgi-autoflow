import type { NewEditionPrinterModuleModel } from "../models/index";
import type { Page } from "@playwright/test";
import { PrgiPage } from "../../../module-base";

export class NewEditionPrinterPage extends PrgiPage<NewEditionPrinterModuleModel> {
  constructor(page: Page) {
    super(page, "new-edition/printer");
  }
}
