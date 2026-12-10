import { PrgiModuleWorkflow } from "../module-base";

export class PrinterKeeperWorkflow extends PrgiModuleWorkflow {
  constructor() {
    super("printer-keeper", "Printer Keeper & Publisher Submission", ["printer-keeper", "printer-publisher-submit", "printer-publisher-dm-approval"]);
  }
}
