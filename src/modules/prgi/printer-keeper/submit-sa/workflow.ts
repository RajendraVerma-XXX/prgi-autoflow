import { PrgiModuleWorkflow } from "../../module-base";

export class PrinterKeeperSubmitSaWorkflow extends PrgiModuleWorkflow {
  constructor() {
    super("printer-keeper/submit-sa", "Submit SA", ["submit-sa"]);
  }
}
