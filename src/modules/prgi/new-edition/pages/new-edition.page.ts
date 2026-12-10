import type { NewEditionModuleModel } from "../models/index";
import type { Page } from "@playwright/test";
import { PrgiPage } from "../../module-base";

export class NewEditionPage extends PrgiPage<NewEditionModuleModel> {
  constructor(page: Page) {
    super(page, "new-edition");
  }
}
