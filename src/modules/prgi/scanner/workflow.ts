import { PrgiModuleWorkflow } from "../module-base";

export class ScannerWorkflow extends PrgiModuleWorkflow {
  constructor() {
    super("scanner", "Application Scanner", ["scanner"]);
  }
}
