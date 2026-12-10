import { PrgiModuleWorkflow } from "../../module-base";

export class NewEditionPrinterWorkflow extends PrgiModuleWorkflow {
  constructor() {
    super("new-edition/printer", "New Edition Printer", ["new-edition-printer"]);
  }
}
