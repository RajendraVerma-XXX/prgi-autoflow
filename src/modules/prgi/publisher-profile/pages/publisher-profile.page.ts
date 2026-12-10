import type { PublisherProfileModuleModel } from "../models/index";
import type { Page } from "@playwright/test";
import { PrgiPage } from "../../module-base";

export class PublisherProfilePage extends PrgiPage<PublisherProfileModuleModel> {
  constructor(page: Page) {
    super(page, "publisher-profile");
  }
}
