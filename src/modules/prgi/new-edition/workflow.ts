import { PrgiModuleWorkflow } from "../module-base";

export class NewEditionWorkflow extends PrgiModuleWorkflow {
  constructor() {
    super("new-edition", "New Edition", ["new-edition", "new-edition-registration"]);
  }
}
