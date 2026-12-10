import { PrgiModuleWorkflow } from "../module-base";

export class OwnershipTransferWorkflow extends PrgiModuleWorkflow {
  constructor() {
    super("ownership-transfer", "Ownership Transfer", ["owner-transfer-request"]);
  }
}
