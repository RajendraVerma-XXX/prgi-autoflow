import { PrgiModuleWorkflow } from "../module-base";

export class HelpDeskModule extends PrgiModuleWorkflow {
  constructor() {
    super("help-desk", "Help Desk", ["help-desk", "help-desk-gr"]);
  }
}
