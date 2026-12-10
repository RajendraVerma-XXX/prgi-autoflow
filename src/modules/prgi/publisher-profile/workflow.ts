import { PrgiModuleWorkflow } from "../module-base";

export class PublisherProfileWorkflow extends PrgiModuleWorkflow {
  constructor() {
    super("publisher-profile", "Publisher Profile", ["publisher-profile"]);
  }
}
