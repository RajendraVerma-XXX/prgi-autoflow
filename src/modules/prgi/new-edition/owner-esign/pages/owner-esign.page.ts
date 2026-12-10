import type { NewEditionOwnerEsignModuleModel } from "../models/index";
import type { Page } from "@playwright/test";
import { PrgiPage } from "../../../module-base";

export class NewEditionOwnerEsignPage extends PrgiPage<NewEditionOwnerEsignModuleModel> {
  constructor(page: Page) {
    super(page, "new-edition/owner-esign");
  }
}
